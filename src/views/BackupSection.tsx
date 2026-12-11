// Sicherung erstellen und einspielen (Einstellungen) sowie Noppis Erinnerung auf der Startseite.
import { birthdayBackup, mergeBirthdayBackup, newBirthdaysIn } from '../lib/birthdays';
import { applyFeasts } from '../lib/feasts';
import { mergeStickerBackup, stickerBackup } from '../lib/stickers';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Noppi } from '../components/Noppi';
import { Icon, Progress, toast, Toggle } from '../components/ui';
import {
  BackupError,
  createBackup,
  importBackup,
  inspectBackup,
  lastBackup,
  markBackupSaved,
  planBackup,
  type BackupPlan,
  type BackupPreview,
  type Counts,
  type CreatedBackup,
  type ImportResult,
  type LastBackup,
} from '../lib/backup';
import { notifyChange, storePromise } from '../lib/db';
import { gotoSettings } from '../lib/settingsNav';
import { formatBytes, nf } from '../lib/util';

import { LOCALE, t } from '../i18n';

const SNOOZE_KEY = 'bs-backup-snooze';
const REMIND_DAYS = 30;
const SNOOZE_DAYS = 14;

type Job = { label: string; done: number; total: number } | null;

const dateTime = (at: number) =>
  new Date(at).toLocaleString(LOCALE, { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function since(at: number): string {
  const days = Math.floor((Date.now() - at) / 864e5);
  if (days <= 0) return t('heute');
  if (days === 1) return t('gestern');
  return t('vor {0} Tagen', [days]);
}

function countLine(label: string, c: Counts): string | null {
  const parts = [
    c.neu && t('{0} neu', [nf.format(c.neu)]),
    c.neuer && t('{0} aktualisiert', [nf.format(c.neuer)]),
    c.aktuell && t('{0} schon aktuell', [nf.format(c.aktuell)]),
  ].filter(Boolean);
  return parts.length ? `${label}: ${parts.join(', ')}` : null;
}

function download(blob: Blob, name: string): string {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  return url;
}

export function BackupSection() {
  const [plan, setPlan] = useState<BackupPlan | null>(null);
  const [last, setLast] = useState<LastBackup | undefined>();
  const [withFiles, setWithFiles] = useState(true);
  const [job, setJob] = useState<Job>(null);
  const [ready, setReady] = useState<CreatedBackup | null>(null);
  const [preview, setPreview] = useState<BackupPreview | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState('');
  const [space, setSpace] = useState<number | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const urlRef = useRef<string | null>(null);

  const refresh = async () => {
    const s = await storePromise;
    setPlan(await planBackup(s));
    setLast(await lastBackup(s));
  };

  useEffect(() => {
    void refresh();
    return () => {
      abortRef.current?.abort();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  const resetReady = () => {
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = null;
    setReady(null);
  };

  const create = async () => {
    resetReady();
    setResult(null);
    setPreview(null);
    setError('');
    const ac = new AbortController();
    abortRef.current = ac;
    setJob({ label: t('Sicherung wird erstellt'), done: 0, total: 1 });
    try {
      const s = await storePromise;
      const made = await createBackup(s, {
        withFiles,
        extras: { birthdays: birthdayBackup(), stickers: stickerBackup() },
        signal: ac.signal,
        onProgress: (done, total) => setJob({ label: t('Dateien werden geprüft'), done, total }),
      });
      setReady(made);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError(t('Die Sicherung konnte nicht erstellt werden. Ist genug Speicher frei?'));
    } finally {
      setJob(null);
      abortRef.current = null;
    }
  };

  const save = async () => {
    if (!ready) return;
    if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    urlRef.current = download(ready.blob, ready.fileName);
    await markBackupSaved(await storePromise, ready.info);
    setLast(ready.info);
    notifyChange();
    toast(t('Sicherung gespeichert (Ordner „Downloads“).'));
  };

  const shareFile = ready ? new File([ready.blob], ready.fileName, { type: 'application/zip' }) : null;
  const canShare = !!shareFile && typeof navigator.canShare === 'function' && navigator.canShare({ files: [shareFile] });
  const share = async () => {
    if (!shareFile || !ready) return;
    try {
      await navigator.share({ files: [shareFile], title: ready.fileName });
      await markBackupSaved(await storePromise, ready.info);
      setLast(ready.info);
      notifyChange();
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast(t('Teilen hat nicht geklappt – bitte „Speichern“ nutzen.'));
    }
  };

  const choose = async (file: File) => {
    resetReady();
    setResult(null);
    setPreview(null);
    setError('');
    setJob({ label: t('Sicherung wird gelesen'), done: 0, total: 0 });
    try {
      const p = await inspectBackup(await storePromise, file);
      setPreview(p);
      try {
        const est = await navigator.storage?.estimate?.();
        setSpace(est?.quota != null && est.usage != null ? est.quota - est.usage : null);
      } catch {
        setSpace(null);
      }
    } catch (e) {
      setError(e instanceof BackupError ? e.message : t('Die Datei kann nicht gelesen werden.'));
    } finally {
      setJob(null);
    }
  };

  const apply = async () => {
    if (!preview) return;
    setError('');
    setJob({ label: t('Sicherung wird eingespielt'), done: 0, total: preview.addBytes });
    try {
      const r = await importBackup(await storePromise, preview, (done, total) =>
        setJob({ label: t('Dateien werden übernommen'), done, total }),
      );
      // Geburtstage und Stickerheft liegen nur auf dem Gerät: aus der Sicherung dazunehmen
      if (mergeBirthdayBackup(preview.manifest.extras?.birthdays)) applyFeasts();
      mergeStickerBackup(preview.manifest.extras?.stickers);
      setResult(r);
      setPreview(null);
      notifyChange();
      await refresh();
    } catch {
      setError(
        t('Beim Einspielen ist ein Fehler aufgetreten. Bereits Übernommenes bleibt erhalten; du kannst es einfach noch einmal versuchen.'),
      );
    } finally {
      setJob(null);
    }
  };

  const fileBytes = plan ? plan.pdfBytes + plan.photoBytes : 0;
  const pct = job && job.total ? Math.round((job.done / job.total) * 100) : null;
  const nothingToDo =
    preview &&
    !preview.plan.sets.length &&
    !preview.plan.instructions.length &&
    !preview.plan.manufacturers.length &&
    !preview.plan.parts.length &&
    !preview.addFiles.length &&
    !newBirthdaysIn(preview.manifest.extras?.birthdays);

  return (
    <section class="section backup" id="sicherung">
      <h3 class="section-title">{t('Sicherung')}</h3>
      <div class="help-entry">
        <Noppi pose="point" size={64} bob={false} />
        <div class="help-entry-text">
          <p>
            {t(
              'Speichere deine ganze Sammlung als eine Datei – mit allen PDF-Anleitungen, Fotos, Schritten und deinem Fortschritt. Damit kannst du auch PDFs vom Handy auf den PC bringen: Sicherung dort einspielen.',
            )}
          </p>
        </div>
      </div>

      <p class="backup-last">
        <Icon name="shield" size={18} /> {t('Letzte Sicherung:')}{' '}
        {last ? (
          <strong>
            {since(last.at)} ({formatBytes(last.size)}
            {last.withFiles ? '' : t(', ohne Dateien')})
          </strong>
        ) : (
          <strong>{t('noch keine')}</strong>
        )}
      </p>

      {plan && plan.sets === 0 && (
        <p class="muted small">{t('Noch keine Sets auf diesem Gerät – du kannst aber eine Sicherung einspielen.')}</p>
      )}
      {plan && plan.sets > 0 && (
        <p class="muted small">
          {nf.format(plan.sets)} {plan.sets === 1 ? t('Set||Anzahl') : t('Sets||Anzahl')} · {nf.format(plan.pdfs)}{' '}
          {plan.pdfs === 1 ? t('PDF') : t('PDFs')}
          {plan.photos ? ` · ${nf.format(plan.photos)} ${plan.photos === 1 ? t('Foto') : t('Fotos')}` : ''}
          {fileBytes ? ` · ${formatBytes(fileBytes)}` : ''}
          {plan.missingPdfs > 0 &&
            (plan.missingPdfs === 1
              ? t(' · 1 PDF fehlt auf diesem Gerät und kann nicht mitgesichert werden')
              : t(' · {0} PDFs fehlen auf diesem Gerät und können nicht mitgesichert werden', [plan.missingPdfs]))}
        </p>
      )}

      {plan && plan.sets > 0 && (
        <Toggle
          label={t('PDFs und Fotos mitsichern')}
          hint={
            !withFiles
              ? t('Nur Daten (Sets, Schritte, Fortschritt) – die Datei bleibt klein.')
              : fileBytes
                ? t('Datei wird etwa {0} groß.', [formatBytes(fileBytes)])
                : t('Auf diesem Gerät gibt es noch keine PDFs oder Fotos.')
          }
          checked={withFiles}
          onChange={(v) => {
            setWithFiles(v);
            resetReady();
          }}
        />
      )}

      {job ? (
        <div class="backup-job" role="status">
          <div class="finder-status">
            <span class="mini-spin" aria-hidden="true" /> {job.label}
            {pct !== null ? ` … ${pct} %` : ' …'}
            {abortRef.current && (
              <button class="btn btn-ghost btn-small" onClick={() => abortRef.current?.abort()}>
                {t('Abbrechen')}
              </button>
            )}
          </div>
          {job.total > 0 && <Progress value={job.done} max={job.total} />}
        </div>
      ) : (
        <div class="btn-row">
          <button class="btn btn-primary" onClick={create} disabled={!plan || plan.sets === 0}>
            <Icon name="download" /> {t('Sicherung erstellen')}
          </button>
          <label class="btn btn-secondary">
            <Icon name="upload" /> {t('Sicherung einspielen')}
            <input
              type="file"
              accept=".zip,application/zip,application/x-zip-compressed"
              hidden
              onChange={(e) => {
                const f = (e.target as HTMLInputElement).files?.[0];
                (e.target as HTMLInputElement).value = '';
                if (f) void choose(f);
              }}
            />
          </label>
        </div>
      )}

      {error && <p class="form-error">{error}</p>}

      {ready && !job && (
        <div class="info-box backup-ready">
          <h3>{t('Sicherung fertig')}</h3>
          <p>
            <strong>{ready.fileName}</strong> · {formatBytes(ready.blob.size)}
          </p>
          <div class="btn-row">
            <button class="btn btn-primary" onClick={save}>
              <Icon name="download" /> {t('Speichern')}
            </button>
            {canShare && (
              <button class="btn btn-secondary" onClick={share}>
                <Icon name="link" /> {t('Teilen …')}
              </button>
            )}
          </div>
          <p class="muted small">
            {t(
              'Die Datei landet im Ordner „Downloads“. Am besten danach zusätzlich woanders ablegen, z. B. in Google Drive oder auf dem PC – dann ist sie auch sicher, wenn das Handy verloren geht.',
            )}
          </p>
        </div>
      )}

      {preview && !job && (
        <div class="info-box backup-preview">
          <h3>{t('Sicherung vom {0}', [preview.manifest.exportedAt ? dateTime(preview.manifest.exportedAt) : t('unbekannten Datum')])}</h3>
          {nothingToDo ? (
            <p>{t('Alles aus dieser Sicherung ist schon auf diesem Gerät. Es gibt nichts zu tun.')}</p>
          ) : (
            <ul class="plain-list">
              {[
                countLine(t('Sets'), preview.sets),
                countLine(t('Anleitungen'), preview.instructions),
                countLine(t('Eigene Hersteller'), preview.manufacturers),
                countLine(t('Teilelisten'), preview.parts),
                ((n) => (n === 1 ? t('Geburtstage: 1 neu') : n > 1 ? t('Geburtstage: {0} neu', [n]) : null))(
                  newBirthdaysIn(preview.manifest.extras?.birthdays),
                ),
              ]
                .filter(Boolean)
                .map((line) => (
                  <li>{line}</li>
                ))}
              {preview.addFiles.length > 0 && (
                <li>
                  <strong>
                    {t('{0} {1} (PDFs/Fotos) werden ergänzt · {2}', [
                      nf.format(preview.addFiles.length),
                      preview.addFiles.length === 1 ? t('Datei') : t('Dateien'),
                      formatBytes(preview.addBytes),
                    ])}
                  </strong>
                </li>
              )}
              {!preview.manifest.withFiles && <li>{t('Diese Sicherung enthält keine PDFs.')}</li>}
            </ul>
          )}
          {preview.invalid > 0 && <p class="muted small">{t('{0} unvollständige Einträge werden übersprungen.', [preview.invalid])}</p>}
          {space !== null && preview.addBytes > space * 0.9 && (
            <p class="form-error">{t('Auf dem Gerät ist vermutlich nicht genug Platz frei ({0} verfügbar).', [formatBytes(space)])}</p>
          )}
          <p class="muted small">{t('Es wird nichts gelöscht: Fehlendes kommt dazu, neuere Stände auf diesem Gerät bleiben erhalten.')}</p>
          <div class="btn-row">
            {!nothingToDo && (
              <button class="btn btn-primary" onClick={apply}>
                <Icon name="check" /> {t('Einspielen')}
              </button>
            )}
            <button class="btn btn-ghost" onClick={() => setPreview(null)}>
              {nothingToDo ? t('Schließen') : t('Abbrechen')}
            </button>
          </div>
        </div>
      )}

      {result && !job && (
        <div class="info-box backup-done">
          <h3>{t('Fertig!')}</h3>
          <p>
            {t('Übernommen: {0} Sets, {1} Anleitungen, {2} PDFs{3}.', [
              nf.format(result.sets),
              nf.format(result.instructions),
              nf.format(result.pdfs),
              result.photos ? t(', {0} Fotos', [nf.format(result.photos)]) : '',
            ])}
          </p>
          {result.badFiles > 0 && (
            <p class="form-error">
              {result.badFiles === 1
                ? t('Eine Datei war beschädigt und wurde übersprungen.')
                : t('{0} Dateien waren beschädigt und wurden übersprungen.', [result.badFiles])}
            </p>
          )}
        </div>
      )}
    </section>
  );
}

/** Erinnerung auf der Startseite, wenn PDFs nur auf diesem Gerät liegen und länger nicht gesichert wurde. */
export function BackupReminder() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        if (Number(localStorage.getItem(SNOOZE_KEY) ?? 0) > Date.now()) return;
      } catch {
        return;
      }
      const s = await storePromise;
      if (!s.persistent) return;
      const instructions = await s.instructions.all();
      // Erst wenn es Anleitungen gibt, die schon ein paar Tage alt sind
      const oldest = Math.min(...instructions.map((i) => i.createdAt));
      if (!instructions.length || Date.now() - oldest < 7 * 864e5) return;
      const last = await lastBackup(s);
      if (last && Date.now() - last.at < REMIND_DAYS * 864e5) return;
      if (alive) setShow(true);
    })();
    return () => {
      alive = false;
    };
  }, []);

  if (!show) return null;
  const later = () => {
    try {
      localStorage.setItem(SNOOZE_KEY, String(Date.now() + SNOOZE_DAYS * 864e5));
    } catch {
      /* egal */
    }
    setShow(false);
  };
  const go = () => gotoSettings('sicherung');
  return (
    <div class="noppi-tip backup-reminder" role="note">
      <Noppi pose="think" size={56} bob={false} />
      <div class="bubble">
        <p>{t('Deine PDF-Anleitungen liegen nur auf diesem Gerät. Mach mal wieder eine Sicherung – dann gehen sie nicht verloren!')}</p>
        <div class="btn-row">
          <button class="btn btn-ghost btn-small" onClick={later}>
            {t('Später')}
          </button>
          <button class="btn btn-primary btn-small" onClick={go}>
            {t('Jetzt sichern')}
          </button>
        </div>
      </div>
    </div>
  );
}
