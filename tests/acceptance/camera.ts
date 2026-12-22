import { writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const PARITE = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const inverse = (s: string) => s.replace(/[01]/g, (b) => (b === '0' ? '1' : '0'));

function barresEan13(code: string): string {
  const chiffres = [...code].map(Number);
  const gauche = chiffres.slice(1, 7).map((c, i) =>
    PARITE[chiffres[0]!]![i] === 'L' ? L[c]! : [...inverse(L[c]!)].reverse().join(''));
  const droite = chiffres.slice(7).map((c) => inverse(L[c]!));
  return `101${gauche.join('')}01010${droite.join('')}101`;
}

/** Vidéo pour la fausse caméra de Chromium : un code-barres EAN-13 filmé de face. */
export function filmerCodeBarres(code: string): string {
  const [largeur, hauteur, module] = [640, 480, 4];
  const barres = barresEan13(code);
  const debut = Math.floor((largeur - barres.length * module) / 2);
  const image = Buffer.alloc(largeur * hauteur, 235);
  for (let y = 120; y < 360; y++)
    for (let x = 0; x < barres.length * module; x++)
      if (barres[Math.floor(x / module)] === '1') image[y * largeur + debut + x] = 16;
  const couleur = Buffer.alloc((largeur * hauteur) / 2, 128);
  const trame = Buffer.concat([Buffer.from('FRAME\n'), image, couleur]);
  const chemin = join(tmpdir(), `ex-libris-${process.pid}-${code}.y4m`);
  writeFileSync(chemin, Buffer.concat([Buffer.from(`YUV4MPEG2 W${largeur} H${hauteur} F10:1 Ip A1:1 C420jpeg\n`), trame, trame, trame]));
  return chemin;
}
