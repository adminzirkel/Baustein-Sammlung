// Teileliste eines einzelnen Sets.
import { useState } from "preact/hooks";
import { Icon, TopBar, toast } from "../components/ui";
import type { Manufacturer } from "../data/manufacturers";
import { getSettings, storePromise } from "../lib/db";
import { useData } from "../lib/hooks";
import { loadParts, partsAvailable } from "../lib/parts";
import { toSetNum } from "../lib/rebrickable";
import { back } from "../lib/router";
import { nf } from "../lib/util";
import type { BrickSet } from "../types";
import { AltList } from "./BricksView";
import { PartsBrowser } from "./PartsBrowser";

export function SetParts({ id }: { id: string }) {
  const data = useData(async () => {
    const s = await storePromise;
    return { set: await s.sets.get(id), list: await s.parts.get(id) };
  }, [id]);
  const [busy, setBusy] = useState(false);

  if (!data) return <div class="loading">Lade …</div>;
  const { set, list } = data;

  const reload = async () => {
    if (!set) return;
    setBusy(true);
    try {
      await loadParts(set);
      toast("Teileliste aktualisiert");
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const total = list?.lots.reduce((n, l) => n + l.qty, 0) ?? 0;
  const spare = list?.lots.reduce((n, l) => n + (l.spare ?? 0), 0) ?? 0;

  return (
    <div class="view">
      <TopBar
        title={set ? `Teile: ${set.name}` : "Teile"}
        onBack={() => back(`/set/${id}`)}
        actions={
          set && (
            <button
              class="icon-btn"
              onClick={reload}
              disabled={busy}
              aria-label="Teileliste neu laden"
            >
              <Icon name="refresh" />
            </button>
          )
        }
      />
      {!list ? (
        <p class="pad">Für dieses Set gibt es noch keine Teileliste.</p>
      ) : (
        <section class="section">
          <p class="muted small">
            {nf.format(list.lots.length)} Teilearten · {nf.format(total)} Teile
            {spare ? ` · dazu ${nf.format(spare)} Ersatzteile` : ""} · Stand{" "}
            {new Date(list.fetchedAt).toLocaleDateString("de-DE")} · Daten:
            Rebrickable
          </p>
          <PartsBrowser lots={list.lots} showSpare />
        </section>
      )}
    </div>
  );
}

/** Abschnitt „Teile & Bauideen“ in der Set-Ansicht. */
export function SetPartsSection({
  set,
  m,
}: {
  set: BrickSet;
  m: Manufacturer;
}) {
  const data = useData(async () => {
    const s = await storePromise;
    return {
      list: await s.parts.get(set.id),
      hasKey: !!(await getSettings()).rebrickableKey,
    };
  }, [set.id]);
  const [busy, setBusy] = useState(false);
  if (!data || !partsAvailable(set, m)) return null;
  const list =
    data.list && data.list.setNum === toSetNum(set.setNumber)
      ? data.list
      : undefined;

  const load = async () => {
    setBusy(true);
    try {
      await loadParts(set);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  if (!list) {
    return (
      <section class="section">
        <h3 class="section-title">Teile &amp; Bauideen</h3>
        {data.hasKey ? (
          <button class="btn btn-secondary" onClick={load} disabled={busy}>
            {busy ? (
              <span class="mini-spin" aria-hidden="true" />
            ) : (
              <Icon name="download" size={18} />
            )}{" "}
            Teileliste laden
          </button>
        ) : (
          <p class="muted small">
            Mit einem Rebrickable-Schlüssel (Einstellungen) lädt die App die
            Teileliste und alternative Modelle.
          </p>
        )}
      </section>
    );
  }
  const total = list.lots.reduce((n, l) => n + l.qty, 0);
  const alts = list.alternates ?? [];
  return (
    <section class="section">
      <h3 class="section-title">Teile &amp; Bauideen</h3>
      <a class="source" href={`#/set/${set.id}/teile`}>
        <Icon name="grid" />
        <span>
          <strong>Teileliste</strong>
          <small class="muted">
            {nf.format(list.lots.length)} Teilearten · {nf.format(total)} Teile
          </small>
        </span>
        <Icon name="next" />
      </a>
      {alts.length > 0 && (
        <>
          <p class="muted small alt-intro">
            {alts.length === 1
              ? "1 alternatives Modell"
              : `${alts.length} alternative Modelle`}{" "}
            aus diesen Teilen:
          </p>
          <AltList alts={alts.slice(0, 6)} />
          {alts.length > 6 && (
            <a class="btn btn-ghost btn-small" href="#/steine">
              Alle im Tab „Steine“ → Bauideen
            </a>
          )}
        </>
      )}
    </section>
  );
}
