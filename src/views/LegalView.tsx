import { TopBar } from '../components/ui';
import { imprintDoc, parseInline, privacyDoc, type Block } from '../legal/content';
import { OPERATOR } from '../legal/operator';
import { back } from '../lib/router';

function Text({ s }: { s: string }) {
  return (
    <>
      {parseInline(s).map((p) =>
        'href' in p ? (
          <a href={p.href} target="_blank" rel="noopener noreferrer">
            {p.text}
          </a>
        ) : (
          p.text
        ),
      )}
    </>
  );
}

function BlockView({ b }: { b: Block }) {
  if (typeof b !== 'string')
    return (
      <ul>
        {b.list.map((li) => (
          <li>
            <Text s={li} />
          </li>
        ))}
      </ul>
    );
  return (
    <p class="legal-p">
      <Text s={b} />
    </p>
  );
}

/** Datenschutzerklärung oder Impressum */
export function LegalView({ kind }: { kind: 'datenschutz' | 'impressum' }) {
  const doc = kind === 'datenschutz' ? privacyDoc(OPERATOR) : imprintDoc(OPERATOR);
  return (
    <div class="view">
      <TopBar title={doc.title} onBack={() => back('/einstellungen')} />
      <article class="pad legal">
        {doc.intro && <p class="muted small">{doc.intro}</p>}
        {doc.sections.map((s) => (
          <section>
            <h2>{s.title}</h2>
            {s.blocks.map((b) => (
              <BlockView b={b} />
            ))}
          </section>
        ))}
      </article>
    </div>
  );
}
