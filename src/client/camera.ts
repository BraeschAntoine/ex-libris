import wasm from 'zxing-wasm/reader/zxing_reader.wasm?url';
import { normaliserIsbn } from '../commun/isbn';

/** Lit la caméra jusqu'à trouver un ISBN. S'arrête, caméra éteinte, quand `signal` est annulé. */
export async function lireCodeBarres(video: HTMLVideoElement, ignorer: string | null, signal: AbortSignal): Promise<string> {
  const flux = await navigator.mediaDevices.getUserMedia({
    video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
  });
  const eteindre = () => flux.getTracks().forEach((p) => p.stop());
  if (signal.aborted) { eteindre(); throw signal.reason; }
  signal.addEventListener('abort', eteindre, { once: true });
  try {
    video.srcObject = flux;
    await video.play();
    const { prepareZXingModule, readBarcodes } = await import('zxing-wasm/reader');
    prepareZXingModule({ overrides: { locateFile: (f: string, prefixe: string) => (f.endsWith('.wasm') ? wasm : prefixe + f) } });
    const toile = document.createElement('canvas');
    const dessin = toile.getContext('2d', { willReadFrequently: true })!;
    for (;;) {
      signal.throwIfAborted();
      if (video.videoWidth) {
        toile.width = video.videoWidth;
        toile.height = video.videoHeight;
        dessin.drawImage(video, 0, 0);
        const codes = await readBarcodes(dessin.getImageData(0, 0, toile.width, toile.height), { formats: ['EAN13'], maxNumberOfSymbols: 2 });
        for (const { text } of codes) {
          const isbn = normaliserIsbn(text);
          if (isbn && isbn !== ignorer) return isbn;
        }
      }
      await new Promise((r) => setTimeout(r, 150));
    }
  } finally {
    eteindre();
    signal.removeEventListener('abort', eteindre);
  }
}
