// Solange man den Laden betritt, warten die Auftritte auf der Startseite (Markise, Schild, Schachteln,
// hochzählende Zahlen), damit sie nicht hinter der Tür verpuffen.

let entering = false;
let waiters: (() => void)[] = [];

export function startEntrance() {
  entering = true;
  document.documentElement.classList.add('entering');
}

export function finishEntrance() {
  if (!entering) return;
  entering = false;
  document.documentElement.classList.remove('entering');
  const w = waiters;
  waiters = [];
  w.forEach((f) => f());
}

/** wird sofort erfüllt, wenn gerade niemand hereinkommt */
export function afterEntrance(): Promise<void> {
  return entering ? new Promise((res) => waiters.push(res)) : Promise.resolve();
}
