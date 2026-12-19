import { PDFDocument, rgb } from 'pdf-lib';

export type TargetPageSize = 'a4' | 'legal' | 'letter';
export type TargetOrientation = 'portrait' | 'landscape' | 'auto';

const PAGE_DIMS: Record<TargetPageSize, [number, number]> = {
  a4: [595.28, 841.89],
  legal: [612, 1008],
  letter: [612, 792],
};

function resolveDims(
  size: TargetPageSize,
  orientation: TargetOrientation,
  srcW: number,
  srcH: number
): [number, number] {
  const [w, h] = PAGE_DIMS[size];
  if (orientation === 'landscape') return [h, w];
  if (orientation === 'portrait') return [w, h];
  return srcW > srcH ? [h, w] : [w, h];
}

/**
 * Converts every page of an uploaded PDF to a standard printable size (A4 / Legal / Letter),
 * scaling and centering content with optional margin while preserving vector sharpness.
 */
export async function convertPdfPageSize(
  bytes: ArrayBuffer,
  options: {
    size: TargetPageSize;
    orientation: TargetOrientation;
    marginPt?: number;
    drawBorder?: boolean;
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const margin = Math.max(0, Math.min(80, options.marginPt ?? 12));

  const srcPages = src.getPages();
  const embeddedPages = await out.embedPages(srcPages);

  embeddedPages.forEach((ep, idx) => {
    const { width: srcW, height: srcH } = srcPages[idx].getSize();
    const [targetW, targetH] = resolveDims(options.size, options.orientation, srcW, srcH);
    const page = out.addPage([targetW, targetH]);

    const availW = Math.max(20, targetW - margin * 2);
    const availH = Math.max(20, targetH - margin * 2);
    const scale = Math.min(availW / ep.width, availH / ep.height);
    const drawW = ep.width * scale;
    const drawH = ep.height * scale;
    const x = (targetW - drawW) / 2;
    const y = (targetH - drawH) / 2;

    page.drawPage(ep, { x, y, width: drawW, height: drawH });

    if (options.drawBorder) {
      page.drawRectangle({
        x,
        y,
        width: drawW,
        height: drawH,
        borderColor: rgb(0.75, 0.78, 0.82),
        borderWidth: 0.6,
      });
    }
  });

  return out.save();
}

/**
 * Arranges 2 or 4 source pages onto each A4/Legal/Letter sheet (N-up printing)
 * to save paper in Xerox shops and offices.
 */
export async function createNupPdf(
  bytes: ArrayBuffer,
  options: {
    perSheet: 2 | 4;
    size: TargetPageSize;
    orientation?: 'portrait' | 'landscape';
    marginPt?: number;
    gapPt?: number;
    drawBorder?: boolean;
  }
): Promise<Uint8Array> {
  const src = await PDFDocument.load(bytes, { ignoreEncryption: true });
  const out = await PDFDocument.create();
  const margin = Math.max(8, Math.min(60, options.marginPt ?? 18));
  const gap = Math.max(4, Math.min(36, options.gapPt ?? 12));

  const [baseW, baseH] = PAGE_DIMS[options.size];
  const orientation =
    options.orientation ?? (options.perSheet === 2 ? 'landscape' : 'portrait');
  const sheetW = orientation === 'landscape' ? baseH : baseW;
  const sheetH = orientation === 'landscape' ? baseW : baseH;

  const cols = options.perSheet === 2 ? (orientation === 'landscape' ? 2 : 1) : 2;
  const rows = options.perSheet === 2 ? (orientation === 'landscape' ? 1 : 2) : 2;

  const cellW = (sheetW - margin * 2 - gap * (cols - 1)) / cols;
  const cellH = (sheetH - margin * 2 - gap * (rows - 1)) / rows;

  const srcPages = src.getPages();
  const embedded = await out.embedPages(srcPages);

  for (let i = 0; i < embedded.length; i += options.perSheet) {
    const sheet = out.addPage([sheetW, sheetH]);
    for (let slot = 0; slot < options.perSheet; slot++) {
      const idx = i + slot;
      if (idx >= embedded.length) break;
      const ep = embedded[idx];

      const col = slot % cols;
      const row = Math.floor(slot / cols);
      const cellX = margin + col * (cellW + gap);
      const cellY = sheetH - margin - (row + 1) * cellH - row * gap;

      const scale = Math.min(cellW / ep.width, cellH / ep.height);
      const drawW = ep.width * scale;
      const drawH = ep.height * scale;
      const x = cellX + (cellW - drawW) / 2;
      const y = cellY + (cellH - drawH) / 2;

      sheet.drawPage(ep, { x, y, width: drawW, height: drawH });

      if (options.drawBorder) {
        sheet.drawRectangle({
          x: cellX,
          y: cellY,
          width: cellW,
          height: cellH,
          borderColor: rgb(0.7, 0.74, 0.8),
          borderWidth: 0.75,
        });
      }
    }
  }

  return out.save();
}
