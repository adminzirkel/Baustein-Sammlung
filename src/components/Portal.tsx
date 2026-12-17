// Inhalt direkt unter <body> zeichnen: Ebenen mit position: fixed dürfen nicht in einem Element mit
// transform stecken (z. B. Ladenschild oder Sheet), sonst kleben sie an diesem Element.
import type { ComponentChildren } from 'preact';
import { render } from 'preact';
import { useEffect, useMemo } from 'preact/hooks';

export function Portal({ children }: { children: ComponentChildren }) {
  const host = useMemo(() => document.createElement('div'), []);
  useEffect(() => {
    document.body.appendChild(host);
    return () => {
      render(null, host);
      host.remove();
    };
  }, [host]);
  useEffect(() => {
    render(<>{children}</>, host);
  });
  return null;
}
