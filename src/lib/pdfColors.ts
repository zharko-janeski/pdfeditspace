import { rgb } from 'pdf-lib';

export function hexToRgb(hex: string) {
  if (!hex || typeof hex !== 'string') return rgb(0, 0, 0);
  if (hex === 'transparent') return rgb(0, 0, 0);

  const cleanHex = hex.startsWith('#') ? hex.slice(1) : hex;
  let fullHex = cleanHex;
  if (cleanHex.length === 3) {
    fullHex = cleanHex.split('').map(c => c + c).join('');
  }
  if (fullHex.length !== 6) return rgb(0, 0, 0);

  const r = parseInt(fullHex.slice(0, 2), 16) / 255;
  const g = parseInt(fullHex.slice(2, 4), 16) / 255;
  const b = parseInt(fullHex.slice(4, 6), 16) / 255;

  return rgb(isNaN(r) ? 0 : r, isNaN(g) ? 0 : g, isNaN(b) ? 0 : b);
}

