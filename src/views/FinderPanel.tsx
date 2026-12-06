// „In der App suchen“: Websuche nach der Anleitung, Treffer übernehmen.
import { useEffect, useRef, useState } from "preact/hooks";
import { Icon, toast } from "../components/ui";
import type { Manufacturer } from "../data/manufacturers";
import { useCloud } from "../lib/cloud";
import {
  FinderError,
  downloadPdf,
  findInstructions,
  type Found,
} from "../lib/finder";
import { navigate } from "../lib/router";
import { putSharedFile } from "../lib/shared";
import { formatBytes } from "../lib/util";
import type { BrickSet } from "../types";

type Busy = { url: string; loaded: number; total: number } | null;

export function FinderPanel({
  m,
  set,
  onDone,
}: {
  m: Manufacturer;
  set: BrickSet;
  onDone: () => void;
}) {
  const cloud = useCloud();
  const [results, setResults] = useState<Found[] | null>(null);
  const [searching, setSearching] = useState(false);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<Busy>(null);
  const [failed, setFailed] = useState<Record<string, string>>({});
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => () => abortRef.current?.abort(), []);

  if (cloud.phase !== "bereit") {
    return (
      <div class="finder finder-off">
        <p class="muted small">
          <Icon name="cloud" size={18} /> Mit Online-Konto (Einstellungen) sucht
          die App selbst im Netz und lädt gefundene PDFs direkt herunter.
        </p>
      </div>
    );
  }

  const search = async () => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setSearching(true);
    setError("");
    setFailed({});
    try {
      setResults(await findInstructions(m, set, ac.signal));
    } catch (e) {
      if ((e as Error).name !== "AbortError") setError((e as Error).message);
    } finally {
      if (abortRef.current === ac) setSearching(false);
    }
  };

  const take = async (r: Found) => {
    abortRef.current?.abort();
    const ac = new AbortController();
    abortRef.current = ac;
    setBusy({ url: r.url, loaded: 0, total: 0 });
    try {
      const file = await downloadPdf(
        r.url,
        (loaded, total) => setBusy({ url: r.url, loaded, total }),
        ac.signal,
      );
      if (!(await putSharedFile(file)))
        throw new FinderError("Zwischenspeicher nicht verfügbar.", "other");
      onDone();
      navigate(`/set/${set.id}/anleitung/geteilt`);
    } catch (e) {
      if ((e as Error).name === "AbortError") return;
      const msg = (e as Error).message;
      setFailed((f) => ({ ...f, [r.url]: msg }));
      if (
        !(
          e instanceof FinderError &&
          (e.kind === "blocked" || e.kind === "notPdf")
        )
      )
        toast(msg);
    } finally {
      if (abortRef.current === ac) setBusy(null);
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    setBusy(null);
    setSearching(false);
  };

  return (
    <div class="finder">
      {results === null && !searching && (
        <button class="btn btn-primary btn-wide" onClick={search}>
          <Icon name="search" /> In der App suchen
        </button>
      )}
      {searching && (
        <div class="finder-status">
          <span class="mini-spin" aria-hidden="true" /> Suche im Netz …
          <button class="btn btn-ghost btn-small" onClick={cancel}>
            Abbrechen
          </button>
        </div>
      )}
      {error && <p class="form-error">{error}</p>}
      {results && !searching && (
        <>
          <div class="finder-head">
            <h3>
              {results.length ? `${results.length} Treffer` : "Nichts gefunden"}
            </h3>
            <button
              class="btn btn-ghost btn-small"
              onClick={search}
              disabled={!!busy}
            >
              <Icon name="refresh" size={18} /> Neu suchen
            </button>
          </div>
          {!results.length && (
            <p class="muted small">
              Probier die Links unten – oder ergänze Setnummer bzw. Namen.
            </p>
          )}
          <ul class="finder-list">
            {results.map((r) => {
              const loading = busy?.url === r.url;
              const fail = failed[r.url];
              return (
                <li class={"found" + (r.pdf ? " found-pdf" : "")}>
                  <div class="found-title">
                    <strong>{r.title || r.domain}</strong>
                    <span class="found-badges">
                      {r.pdf && <span class="tag tag-pdf">PDF</span>}
                      {r.official && (
                        <span class="tag tag-official">Hersteller</span>
                      )}
                    </span>
                  </div>
                  <small class="muted found-domain">{r.domain}</small>
                  {r.snippet && <p class="found-snippet">{r.snippet}</p>}
                  {fail && <p class="found-fail">{fail}</p>}
                  {loading ? (
                    <div class="finder-status">
                      <span class="mini-spin" aria-hidden="true" />
                      {busy!.loaded
                        ? `${formatBytes(busy!.loaded)}${busy!.total ? ` von ${formatBytes(busy!.total)}` : ""}`
                        : "Lade PDF …"}
                      <button class="btn btn-ghost btn-small" onClick={cancel}>
                        Abbrechen
                      </button>
                    </div>
                  ) : (
                    <div class="found-actions">
                      {r.pdf && !fail && (
                        <button
                          class="btn btn-primary btn-small"
                          onClick={() => take(r)}
                          disabled={!!busy}
                        >
                          <Icon name="download" size={18} /> Übernehmen
                        </button>
                      )}
                      <a
                        class="btn btn-secondary btn-small"
                        href={r.url}
                        target="_blank"
                        rel="noopener noreferrer"
                      >
                        <Icon name="link" size={18} /> Öffnen
                      </a>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
          <p class="muted small">
            Treffer kommen aus einer Websuche – bitte prüfen, ob es wirklich die
            passende Anleitung ist.
          </p>
        </>
      )}
    </div>
  );
}
