// Anleitungssuche über die eigene Supabase-Funktion „anleitung-suchen“ (Tavily-Websuche + PDF-Abruf).
import { SUPABASE_PUBLISHABLE_KEY, SUPABASE_URL } from "../config";
import type { Manufacturer } from "../data/manufacturers";
import type { BrickSet } from "../types";
import { getAccessToken } from "./cloud";

export interface Found {
  title: string;
  url: string;
  domain: string;
  pdf: boolean;
  official: boolean;
  snippet: string;
  score: number;
}

export type FinderErrorKind =
  | "auth"
  | "blocked"
  | "notPdf"
  | "tooLarge"
  | "setup"
  | "other";

export class FinderError extends Error {
  constructor(
    message: string,
    public kind: FinderErrorKind,
  ) {
    super(message);
  }
}

const ENDPOINT = `${SUPABASE_URL}/functions/v1/anleitung-suchen`;
const MAX_BYTES = 80 * 1024 * 1024;

function hostOf(url?: string): string {
  if (!url) return "";
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Offizielle Domain eines Herstellers (für die gezielte Suche auf dessen Seite). */
export function officialDomain(m: Manufacturer): string {
  const fromSite = hostOf(m.website);
  if (fromSite) return fromSite;
  const direct = hostOf(m.instructionsUrl?.("1"));
  return direct && !/google\./.test(direct) ? direct : "";
}

async function call(
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  const token = await getAccessToken();
  if (!token)
    throw new FinderError(
      "Die Suche gibt es nur mit Online-Konto. Bitte in den Einstellungen anmelden.",
      "auth",
    );
  let res: Response;
  try {
    res = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        apikey: SUPABASE_PUBLISHABLE_KEY,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new FinderError(
      "Keine Verbindung zum Suchdienst. Bist du online?",
      "other",
    );
  }
  if (res.ok) return res;
  let data: {
    error?: string;
    blocked?: boolean;
    notPdf?: boolean;
    tooLarge?: boolean;
  } = {};
  try {
    data = await res.json();
  } catch {
    /* keine JSON-Antwort */
  }
  if (res.status === 401)
    throw new FinderError(
      data.error || "Anmeldung abgelaufen. Bitte neu anmelden.",
      "auth",
    );
  if (data.blocked)
    throw new FinderError(
      data.error || "Diese Seite erlaubt keinen automatischen Download.",
      "blocked",
    );
  if (data.notPdf)
    throw new FinderError(
      data.error || "Unter diesem Link liegt keine PDF-Datei.",
      "notPdf",
    );
  if (data.tooLarge || res.status === 413)
    throw new FinderError(data.error || "Die Datei ist zu groß.", "tooLarge");
  if (res.status === 404 || res.status === 503) {
    throw new FinderError(
      data.error || "Der Suchdienst ist noch nicht eingerichtet.",
      "setup",
    );
  }
  throw new FinderError(
    data.error || `Fehler ${res.status} beim Suchdienst.`,
    "other",
  );
}

export async function findInstructions(
  m: Manufacturer,
  set: Pick<BrickSet, "setNumber" | "name">,
  signal?: AbortSignal,
): Promise<Found[]> {
  const brand = m.id === "sonstige" || m.custom ? "" : m.name;
  const res = await call(
    {
      action: "search",
      brand,
      setNumber: set.setNumber.trim(),
      name: set.name.trim(),
      domain: officialDomain(m),
    },
    signal,
  );
  const data = (await res.json()) as { results?: Found[] };
  return Array.isArray(data.results) ? data.results : [];
}

/** PDF über die Funktion laden (umgeht CORS, prüft Adresse und Dateiart). */
export async function downloadPdf(
  url: string,
  onProgress?: (loaded: number, total: number) => void,
  signal?: AbortSignal,
): Promise<File> {
  const res = await call({ action: "fetch", url }, signal);
  let name = "anleitung.pdf";
  try {
    name = decodeURIComponent(res.headers.get("X-Filename") ?? "") || name;
  } catch {
    /* Name bleibt Standard */
  }
  const total = Number(res.headers.get("Content-Length") ?? 0);
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  const reader = res.body?.getReader();
  if (!reader) throw new FinderError("Leere Antwort vom Suchdienst.", "other");
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      loaded += value.length;
      if (loaded > MAX_BYTES)
        throw new FinderError("Die Datei ist zu groß.", "tooLarge");
      chunks.push(value);
      onProgress?.(loaded, total);
    }
  } catch (e) {
    reader.cancel().catch(() => undefined);
    if (e instanceof FinderError || (e as Error).name === "AbortError") throw e;
    throw new FinderError(
      "Download abgebrochen. Bitte nochmal versuchen.",
      "other",
    );
  }
  const head = chunks[0];
  if (
    !head ||
    head[0] !== 0x25 ||
    head[1] !== 0x50 ||
    head[2] !== 0x44 ||
    head[3] !== 0x46
  ) {
    throw new FinderError("Unter diesem Link liegt keine PDF-Datei.", "notPdf");
  }
  return new File(chunks as BlobPart[], name, { type: "application/pdf" });
}
