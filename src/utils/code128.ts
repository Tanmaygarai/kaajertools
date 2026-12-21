/**
 * Pure TypeScript ISO/IEC 15417 Code 128B barcode encoder and Canvas renderer.
 * Zero external dependencies — works 100% offline.
 */

// Exact bar/space module widths (11 modules each; stop pattern 106 has 13 modules)
const CODE128_PATTERNS: string[] = [
  '212222', '222122', '222221', '121223', '121322', '131222', '122213', '122312',
  '132212', '221213', '221312', '231212', '112232', '122132', '122231', '113222',
  '123122', '123221', '223211', '221132', '221231', '213212', '223112', '312131',
  '311222', '321122', '321221', '312212', '322112', '322211', '212123', '212321',
  '232121', '111323', '131123', '131321', '112313', '132113', '132311', '211313',
  '231113', '231311', '112133', '112331', '132131', '113123', '113321', '133121',
  '313121', '211331', '231131', '213113', '213311', '213131', '311123', '311321',
  '331121', '312113', '312311', '332111', '314111', '221411', '431111', '111224',
  '111422', '121124', '121421', '141122', '141221', '112214', '112412', '122114',
  '122411', '142112', '142211', '241211', '221114', '413111', '241112', '134111',
  '111242', '121142', '121241', '114212', '124112', '124211', '411212', '421112',
  '421211', '212141', '214121', '412121', '111143', '111341', '131141', '114113',
  '114311', '411113', '411311', '113141', '114131', '311141', '411131', '211412',
  '211214', '211232', '2331112',
];

const START_B = 104;
const STOP = 106;

export function encodeCode128B(rawText: string): {
  modules: boolean[];
  sanitized: string;
  checksum: number;
} {
  // Keep printable ASCII 32..126 supported by Code 128B
  const sanitized = (rawText || '000000')
    .replace(/[^\x20-\x7E]/g, '')
    .slice(0, 48) || '000000';

  const codes: number[] = [START_B];
  let sum = START_B;

  for (let i = 0; i < sanitized.length; i++) {
    const val = sanitized.charCodeAt(i) - 32;
    codes.push(val);
    sum += val * (i + 1);
  }

  const checksum = sum % 103;
  codes.push(checksum, STOP);

  const modules: boolean[] = [];
  for (const code of codes) {
    const pat = CODE128_PATTERNS[code];
    for (let j = 0; j < pat.length; j++) {
      const width = Number(pat[j]);
      const isBar = j % 2 === 0;
      for (let w = 0; w < width; w++) {
        modules.push(isBar);
      }
    }
  }

  return { modules, sanitized, checksum };
}

export function drawCode128OnCanvas(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  barHeight: number,
  showText = true,
  fontSize = 14
): { sanitized: string } {
  const { modules, sanitized } = encodeCode128B(text);
  const quietModules = 10;
  const totalModules = modules.length + quietModules * 2;
  const moduleWidth = maxWidth / totalModules;

  // Draw white background for crisp scanning
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x, y, maxWidth, barHeight + (showText ? fontSize + 8 : 0));

  ctx.fillStyle = '#000000';
  const startX = x + quietModules * moduleWidth;
  for (let i = 0; i < modules.length; i++) {
    if (modules[i]) {
      ctx.fillRect(
        startX + i * moduleWidth,
        y,
        Math.ceil(moduleWidth * 100) / 100 + 0.05,
        barHeight
      );
    }
  }

  if (showText) {
    ctx.fillStyle = '#0f172a';
    ctx.font = `600 ${fontSize}px ui-monospace, SFMono-Regular, monospace`;
    ctx.textAlign = 'center';
    ctx.fillText(sanitized, x + maxWidth / 2, y + barHeight + fontSize + 2);
  }

  return { sanitized };
}
