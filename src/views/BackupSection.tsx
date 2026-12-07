// Sicherung erstellen und einspielen (Einstellungen) sowie Noppis Erinnerung auf der Startseite.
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
import { navigate } from '../lib/router';
import { formatBytes, nf } from '../lib/util';

const GOTO_KEY = 'bs-goto';
const SNOOZE_KEY = 'bs-backup-snooze';
const REMIND_DAYS = 30;
const SNOOZE_DAYS = 14;

type Job = { label: string; done: number; total: number } | null;

const dateTime = (at: number) =>
  new Date(at).toLocaleString('de-DE', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function since(at: number): string {
  const days = Math.floor((Date.now() - at) / 864e5);
  if (days <= 0) return 'heute';
  if (days === 1) return 'gestern';
  return `vor ${days} Tagen`;
}

function countLine(label: string, c: Counts): string | null {
  const parts = [
    c.neu && `${nf.format(c.neu)} neu`,
    c.neuer && `${nf.format(c.neuer)} aktualisiert`,
    c.aktuell && `${nf.format(c.aktuell)} schon aktuell`,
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
  const sectionRef = useRef<HTMLElement>(null);

  const refresh = async () => {
    const s = await storePromise;
    setPlan(await planBackup(s));
    setLast(await lastBackup(s));
  };

  useEffect(() => {
    void refresh();
    // Von der Erinnerung auf der Startseite hierher gesprungen
    try {
      if (sessionStorage.getItem(GOTO_KEY) === 'sicherung') {
        sessionStorage.removeItem(GOTO_KEY);
        setTimeout(() => sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 150);
      }
    } catch {
      /* kein sessionStorage */
    }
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
    setJob({ label: 'Sicherung wird erstellt', done: 0, total: 1 });
    try {
      const s = await storePromise;
      const made = await createBackup(s, {
        withFiles,
        signal: ac.signal,
        onProgress: (done, total) => setJob({ label: 'Dateien werden geprüft', done, total }),
      });
      setReady(made);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setError('Die Sicherung konnte nicht erstellt werden. Ist genug Speicher frei?');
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
    toast('Sicherung gespeichert (Ordner „Downloads“).');
  };

  const shareFile = ready ? new File([ready.blob], ready.fileName, { type: 'application/zip' }) : null;
  const canShare = !!shareFile && typeof navigator.canShare === 'function' && navigator.canShare({ files: [shareFile] });
  const share = async () => {
    if (!shareFile || !ready) return;
    try {
      await navigator.share({ files: [shareFile], title: ready.fileName });
      await markBackupSaved(await storePromise, ready.info);
      setLast(ready.info);
    } catch (e) {
      if ((e as Error).name !== 'AbortError') toast('Teilen hat nicht geklappt – bitte „Speichern“ nutzen.');
    }
  };

  const choose = async (file: File) => {
    resetReady();
    setResult(null);
    setPreview(null);
    setError('');
    setJob({ label: 'Sicherung wird gelesen', done: 0, total: 0 });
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
      setError(e instanceof BackupError ? e.message : 'Die Datei kann nicht gelesen werden.');
    } finally {
      setJob(null);
    }
  };

  const apply = async () => {
    if (!preview) return;
    setError('');
    setJob({ label: 'Sicherung wird eingespielt', done: 0, total: preview.addBytes });
    try {
      const r = await importBackup(await storePromise, preview, (done, total) =>
        setJob({ label: 'Dateien werden übernommen', done, total }),
      );
      setResult(r);
      setPreview(null);
      notifyChange();
      await refresh();
    } catch {
      setError(
        'Beim Einspielen ist ein Fehler aufgetreten. Bereits Übernommenes bleibt erhalten; du kannst es einfach noch einmal versuchen.',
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
    !preview.addFiles.length;

  return (
    <section class="section backup" id="sicherung" ref={sectionRef}>
      <h3 class="section-title">Sicherung</h3>
      <div class="help-entry">
        <Noppi pose="point" size={64} bob={false} />
        <div class="help-entry-text">
          <p>
            Speichere deine ganze Sammlung als eine Datei – mit allen PDF-Anleitungen, Fotos, Schritten und deinem Fortschritt. Damit kannst
            du auch PDFs vom Handy auf den PC bringen: Sicherung dort einspielen.
          </p>
        </div>
      </div>

      <p class="backup-last">
        <Icon name="shield" size={18} /> Letzte Sicherung:{' '}
        {last ? (
          <strong>
            {since(last.at)} ({formatBytes(last.size)}
            {last.withFiles ? '' : ', ohne Dateien'})
          </strong>
        ) : (
          <strong>noch keine</strong>
        )}
      </p>

      {plan && plan.sets === 0 && <p class="muted small">Noch keine Sets auf diesem Gerät – du kannst aber eine Sicherung einspielen.</p>}
      {plan && plan.sets > 0 && (
        <p class="muted small">
          {nf.format(plan.sets)} {plan.sets === 1 ? 'Set' : 'Sets'} · {nf.format(plan.pdfs)} {plan.pdfs === 1 ? 'PDF' : 'PDFs'}
          {plan.photos ? ` · ${nf.format(plan.photos)} ${plan.photos === 1 ? 'Foto' : 'Fotos'}` : ''}
          {fileBytes ? ` · ${formatBytes(fileBytes)}` : ''}
          {plan.missingPdfs > 0 &&
            ` · ${plan.missingPdfs === 1 ? '1 PDF fehlt' : `${plan.missingPdfs} PDFs fehlen`} auf diesem Gerät und ${plan.missingPdfs === 1 ? 'kann' : 'können'} nicht mitgesichert werden`}
        </p>
      )}

      {plan && plan.sets > 0 && (
        <Toggle
          label="PDFs und Fotos mitsichern"
          hint={
            !withFiles
              ? 'Nur Daten (Sets, Schritte, Fortschritt) – die Datei bleibt klein.'
              : fileBytes
                ? `Datei wird etwa ${formatBytes(fileBytes)} groß.`
                : 'Auf diesem Gerät gibt es noch keine PDFs oder Fotos.'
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
                Abbrechen
              </button>
            )}
          </div>
          {job.total > 0 && <Progress value={job.done} max={job.total} />}
        </div>
      ) : (
        <div class="btn-row">
          <button class="btn btn-primary" onClick={create} disabled={!plan || plan.sets === 0}>
            <Icon name="download" /> Sicherung erstellen
          </button>
          <label class="btn btn-secondary">
            <Icon name="upload" /> Sicherung einspielen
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
          <h3>Sicherung fertig</h3>
          <p>
            <strong>{ready.fileName}</strong> · {formatBytes(ready.blob.size)}
          </p>
          <div class="btn-row">
            <button class="btn btn-primary" onClick={save}>
              <Icon name="download" /> Speichern
            </button>
            {canShare && (
              <button class="btn btn-secondary" onClick={share}>
                <Icon name="link" /> Teilen …
              </button>
            )}
          </div>
          <p class="muted small">
            Die Datei landet im Ordner „Downloads“. Am besten danach zusätzlich woanders ablegen, z. B. in Google Drive oder auf dem PC –
            dann ist sie auch sicher, wenn das Handy verloren geht.
          </p>
        </div>
      )}

      {preview && !job && (
        <div class="info-box backup-preview">
          <h3>Sicherung vom {preview.manifest.exportedAt ? dateTime(preview.manifest.exportedAt) : 'unbekannten Datum'}</h3>
          {nothingToDo ? (
            <p>Alles aus dieser Sicherung ist schon auf diesem Gerät. Es gibt nichts zu tun.</p>
          ) : (
            <ul class="plain-list">
              {[
                countLine('Sets', preview.sets),
                countLine('Anleitungen', preview.instructions),
                countLine('Eigene Hersteller', preview.manufacturers),
                countLine('Teilelisten', preview.parts),
              ]
                .filter(Boolean)
                .map((line) => (
                  <li>{line}</li>
                ))}
              {preview.addFiles.length > 0 && (
                <li>
                  <strong>
                    {nf.format(preview.addFiles.length)} {preview.addFiles.length === 1 ? 'Datei' : 'Dateien'} (PDFs/Fotos) werden ergänzt ·{' '}
                    {formatBytes(preview.addBytes)}
                  </strong>
                </li>
              )}
              {!preview.manifest.withFiles && <li>Diese Sicherung enthält keine PDFs.</li>}
            </ul>
          )}
          {preview.invalid > 0 && <p class="muted small">{preview.invalid} unvollständige Einträge werden übersprungen.</p>}
          {space !== null && preview.addBytes > space * 0.9 && (
            <p class="form-error">Auf dem Gerät ist vermutlich nicht genug Platz frei ({formatBytes(space)} verfügbar).</p>
          )}
          <p class="muted small">Es wird nichts gelöscht: Fehlendes kommt dazu, neuere Stände auf diesem Gerät bleiben erhalten.</p>
          <div class="btn-row">
            {!nothingToDo && (
              <button class="btn btn-primary" onClick={apply}>
                <Icon name="check" /> Einspielen
              </button>
            )}
            <button class="btn btn-ghost" onClick={() => setPreview(null)}>
              {nothingToDo ? 'Schließen' : 'Abbrechen'}
            </button>
          </div>
        </div>
      )}

      {result && !job && (
        <div class="info-box backup-done">
          <h3>Fertig!</h3>
          <p>
            Übernommen: {nf.format(result.sets)} Sets, {nf.format(result.instructions)} Anleitungen, {nf.format(result.pdfs)} PDFs
            {result.photos ? `, ${nf.format(result.photos)} Fotos` : ''}.
          </p>
          {result.badFiles > 0 && (
            <p class="form-error">
              {result.badFiles === 1 ? 'Eine Datei war beschädigt' : `${result.badFiles} Dateien waren beschädigt`} und wurde übersprungen.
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
  const go = () => {
    try {
      sessionStorage.setItem(GOTO_KEY, 'sicherung');
    } catch {
      /* egal */
    }
    navigate('/einstellungen');
  };
  return (
    <div class="noppi-tip backup-reminder" role="note">
      <Noppi pose="think" size={56} bob={false} />
      <div class="bubble">
        <p>Deine PDF-Anleitungen liegen nur auf diesem Gerät. Mach mal wieder eine Sicherung – dann gehen sie nicht verloren!</p>
        <div class="btn-row">
          <button class="btn btn-ghost btn-small" onClick={later}>
            Später
          </button>
          <button class="btn btn-primary btn-small" onClick={go}>
            Jetzt sichern
          </button>
        </div>
      </div>
    </div>
  );
}
