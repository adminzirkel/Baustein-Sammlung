// Abruf von Set-Daten (LEGO, Duplo) über die Rebrickable-API.
// Der API-Schlüssel wird nur auf dem Gerät gespeichert.

export interface RebrickableSet {
  setNum: string;
  name: string;
  year: number;
  pieces: number;
  imageUrl?: string;
  theme?: string;
}

export class RebrickableError extends Error {}

async function call<T>(path: string, key: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`https://rebrickable.com/api/v3${path}`, {
      headers: { Authorization: `key ${key}`, Accept: 'application/json' },
    });
  } catch {
    throw new RebrickableError('Keine Verbindung zu Rebrickable. In der Vorschau sind Online-Abfragen gesperrt.');
  }
  if (res.status === 401) throw new RebrickableError('Der Rebrickable-Schlüssel ist ungültig.');
  if (res.status === 404) throw new RebrickableError('Set bei Rebrickable nicht gefunden. Setnummer prüfen.');
  if (res.status === 429) throw new RebrickableError('Zu viele Anfragen. Bitte kurz warten.');
  if (!res.ok) throw new RebrickableError(`Rebrickable antwortet mit Fehler ${res.status}.`);
  return res.json() as Promise<T>;
}

export async function lookupSet(setNumber: string, key: string): Promise<RebrickableSet> {
  const num = setNumber.trim();
  const setNum = /-\d+$/.test(num) ? num : `${num}-1`;
  const s = await call<{ set_num: string; name: string; year: number; num_parts: number; set_img_url: string | null; theme_id: number }>(
    `/lego/sets/${encodeURIComponent(setNum)}/`,
    key,
  );
  let theme: string | undefined;
  try {
    const t = await call<{ name: string }>(`/lego/themes/${s.theme_id}/`, key);
    theme = t.name;
  } catch {
    /* Thema ist optional */
  }
  return {
    setNum: s.set_num,
    name: s.name,
    year: s.year,
    pieces: s.num_parts,
    imageUrl: s.set_img_url ?? undefined,
    theme,
  };
}
