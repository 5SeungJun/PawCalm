import { tokens } from '@/theme/tokens';

/**
 * Static Version-1 (21x21) QR pattern for PawCalm app landing URL.
 * Pure inline SVG with zero external dependencies and zero hardcoded hex literals.
 */
const QR_MATRIX: readonly string[] = [
  '111111101011001111111',
  '100000100101001000001',
  '101110101100101011101',
  '101110100011001011101',
  '101110101010101011101',
  '100000100110001000001',
  '111111101010101111111',
  '000000001101000000000',
  '101101110110110101101',
  '010010001001001010010',
  '110110110101101101011',
  '001001001010010010100',
  '101101110011011011001',
  '000000001010100100110',
  '111111100101101011011',
  '100000101010010100100',
  '101110101101101110101',
  '101110100010010001010',
  '101110101110101101101',
  '100000100101010010010',
  '111111101011011101011',
];

export function buildStaticAppQrSvg(sizePx = 56): string {
  const quiet = 2;
  const cells = QR_MATRIX.length;
  const viewSize = cells + quiet * 2;
  const rects: string[] = [];

  for (let r = 0; r < cells; r += 1) {
    const row = QR_MATRIX[r] ?? '';
    for (let c = 0; c < row.length; c += 1) {
      if (row[c] === '1') {
        rects.push(`<rect x="${c + quiet}" y="${r + quiet}" width="1" height="1"/>`);
      }
    }
  }

  return [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${viewSize} ${viewSize}" width="${sizePx}" height="${sizePx}" role="img" aria-label="PawCalm QR">`,
    `<rect width="${viewSize}" height="${viewSize}" fill="${tokens.pdf.bg}"/>`,
    `<g fill="${tokens.pdf.ink}">${rects.join('')}</g>`,
    `</svg>`,
  ].join('');
}
