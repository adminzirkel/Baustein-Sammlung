// Strichcode vom Set-Karton mit der Handykamera lesen (BarcodeDetector des Browsers),
// ersatzweise die Ziffern unter dem Strichcode eintippen.
import { useEffect, useRef, useState } from 'preact/hooks';
import { BARCODE_FORMATS, normalizeGtin } from '../lib/barcode';
import { Noppi } from './Noppi';
import { Icon } from './ui';

import { t } from '../i18n';

interface DetectedBarcode {
  rawValue: string;
  format: string;
}
interface BarcodeDetectorLike {
  detect(source: CanvasImageSource): Promise<DetectedBarcode[]>;
}
interface BarcodeDetectorCtor {
  new (options?: { formats?: string[] }): BarcodeDetectorLike;
  getSupportedFormats?(): Promise<string[]>;
}

type Phase = 'start' | 'scan' | 'nocam' | 'unsupported';

/** Zwei gleiche Lesungen kurz hintereinander, bevor der Code gilt (gegen Fehllesungen bei Bewegung) */
const CONFIRM_MS = 2500;

export function BarcodeScanner({ onResult, onClose }: { onResult: (ean: string) => void; onClose: () => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const trackRef = useRef<MediaStreamTrack | null>(null);
  const done = useRef(false);
  const [phase, setPhase] = useState<Phase>('start');
  const [torch, setTorch] = useState<boolean | null>(null);
  const [typed, setTyped] = useState('');
  const [typedErr, setTypedErr] = useState('');
  const [found, setFound] = useState('');

  const finish = (ean: string) => {
    if (done.current) return;
    done.current = true;
    navigator.vibrate?.(60);
    setFound(ean);
    trackRef.current?.stop();
    setTimeout(() => onResult(ean), 450);
  };

  useEffect(() => {
    const Ctor = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    if (!Ctor || !navigator.mediaDevices?.getUserMedia) {
      setPhase('unsupported');
      return;
    }
    let stopped = false;
    let stream: MediaStream | null = null;
    let timer = 0;
    (async () => {
      try {
        const supported = (await Ctor.getSupportedFormats?.()) ?? [...BARCODE_FORMATS];
        const formats = BARCODE_FORMATS.filter((f) => supported.includes(f));
        if (!formats.length) {
          setPhase('unsupported');
          return;
        }
        const detector = new Ctor({ formats });
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } },
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current!;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        const track = stream.getVideoTracks()[0];
        trackRef.current = track;
        const caps = (track?.getCapabilities?.() ?? {}) as { torch?: boolean; focusMode?: string[] };
        if (caps.torch) setTorch(false);
        if (caps.focusMode?.includes('continuous')) {
          track.applyConstraints({ advanced: [{ focusMode: 'continuous' } as MediaTrackConstraintSet] }).catch(() => undefined);
        }
        setPhase('scan');
        let last = '';
        let lastAt = 0;
        const tick = async () => {
          if (stopped || done.current) return;
          if (video.readyState >= 2) {
            try {
              for (const code of await detector.detect(video)) {
                const ean = normalizeGtin(code.rawValue, code.format);
                if (!ean) continue;
                const now = performance.now();
                if (ean === last && now - lastAt < CONFIRM_MS) return finish(ean);
                last = ean;
                lastAt = now;
              }
            } catch {
              /* dieses Bild war nicht lesbar – nächstes versuchen */
            }
          }
          timer = window.setTimeout(tick, 150);
        };
        void tick();
      } catch {
        if (!stopped) setPhase('nocam');
      }
    })();
    return () => {
      stopped = true;
      clearTimeout(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toggleTorch = () => {
    const next = !torch;
    trackRef.current
      ?.applyConstraints({ advanced: [{ torch: next } as MediaTrackConstraintSet] })
      .then(() => setTorch(next))
      .catch(() => setTorch(null));
  };

  const submitTyped = (e: Event) => {
    e.preventDefault();
    const ean = normalizeGtin(typed);
    if (!ean) {
      setTypedErr(t('Die Nummer passt nicht. Bitte alle Ziffern unter dem Strichcode eintippen (meist 13).'));
      return;
    }
    finish(ean);
  };

  const live = phase === 'start' || phase === 'scan';
  return (
    <div class="scanner" role="dialog" aria-modal="true" aria-label={t('Strichcode scannen')}>
      <div class="scanner-top">
        <h2>{t('Strichcode scannen')}</h2>
        <button type="button" class="icon-btn" onClick={onClose} aria-label={t('Schließen')}>
          <Icon name="close" />
        </button>
      </div>
      <div class="scanner-stage">
        <video ref={videoRef} playsInline muted autoPlay hidden={!live} />
        {live && (
          <div class={'scanner-frame' + (found ? ' ok' : '')} aria-hidden="true">
            {!found && <span class="scanner-laser" />}
          </div>
        )}
        {phase === 'start' && <p class="scanner-wait">{t('Kamera startet …')}</p>}
        {(phase === 'nocam' || phase === 'unsupported') && (
          <div class="scanner-msg">
            <Noppi pose="think" size={80} />
            <p>
              {phase === 'nocam'
                ? t(
                    'Ich komme nicht an die Kamera. Erlaube den Kamerazugriff für diese Seite (Symbol links neben der Adresse) – oder tippe die Nummer unten ein.',
                  )
                : t(
                    'Dieser Browser kann leider keine Strichcodes lesen – am Android-Handy mit Chrome geht es mit der Kamera. Hier kannst du die Ziffern eintippen.',
                  )}
            </p>
          </div>
        )}
        {found && (
          <div class="scanner-found" role="status">
            <Icon name="check" size={26} /> {found}
          </div>
        )}
      </div>
      <div class="scanner-bottom">
        {phase === 'scan' && !found && (
          <p class="scanner-hint">{t('Halte den Strichcode vom Karton in den Rahmen – ich lese ihn von selbst.')}</p>
        )}
        <form class="scanner-typed" onSubmit={submitTyped}>
          <input
            value={typed}
            inputMode="numeric"
            autoComplete="off"
            maxLength={18}
            aria-label={t('Ziffern unter dem Strichcode')}
            placeholder={t('Ziffern unter dem Strichcode')}
            onInput={(e) => {
              setTyped((e.target as HTMLInputElement).value);
              setTypedErr('');
            }}
          />
          <button type="submit" class="btn btn-secondary" disabled={!typed.trim() || !!found}>
            {t('OK')}
          </button>
        </form>
        {typedErr && <p class="scanner-err">{typedErr}</p>}
        {torch !== null && (
          <button type="button" class="btn btn-secondary scanner-torch" onClick={toggleTorch}>
            <Icon name="bulb" /> {torch ? t('Licht aus') : t('Licht an')}
          </button>
        )}
      </div>
    </div>
  );
}
