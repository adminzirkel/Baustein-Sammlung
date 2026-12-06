import { useEffect, useState } from 'preact/hooks';
import { onChange, storePromise } from './db';

/** Lädt Daten und lädt sie bei jeder Datenänderung neu. */
export function useData<T>(loader: () => Promise<T>, deps: unknown[] = []): T | undefined {
  const [value, setValue] = useState<T | undefined>(undefined);
  useEffect(() => {
    let alive = true;
    const run = () =>
      loader()
        .then((v) => alive && setValue(v))
        .catch((e) => console.error(e));
    run();
    const off = onChange(run);
    return () => {
      alive = false;
      off();
    };
  }, deps);
  return value;
}

/** Objekt-URL für eine gespeicherte Datei (z. B. ein Foto). */
export function useFileUrl(fileId: string | undefined): string | undefined {
  const [url, setUrl] = useState<string>();
  useEffect(() => {
    if (!fileId) {
      setUrl(undefined);
      return;
    }
    let u: string | undefined;
    let alive = true;
    storePromise
      .then((s) => s.files.get(fileId))
      .then((f) => {
        if (f && alive) {
          u = URL.createObjectURL(f.blob);
          setUrl(u);
        }
      });
    return () => {
      alive = false;
      if (u) URL.revokeObjectURL(u);
    };
  }, [fileId]);
  return url;
}
