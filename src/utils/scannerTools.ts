import { BrowserMultiFormatReader } from '@zxing/browser';
import { BarcodeFormat, Result } from '@zxing/library';
import { PDFDocument } from 'pdf-lib';
import { downloadBlob } from './download';
import { ParsedQrPayload } from './qrParser';

export type ScanSoundPreset = 'beep' | 'chime' | 'register' | 'off';

export interface ScannerHistoryRecord {
  id: string;
  text: string;
  format: string;
  timestamp: string;
  qty: number;
  note?: string;
  pinned?: boolean;
}

export function playScanSound(preset: ScanSoundPreset) {
  if (preset === 'off') return;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;

    const tone = (freq: number, start: number, dur: number, vol = 0.12, type: OscillatorType = 'sine') => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, now + start);
      gain.gain.setValueAtTime(vol, now + start);
      gain.gain.exponentialRampToValueAtTime(0.001, now + start + dur);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + start);
      osc.stop(now + start + dur);
    };

    if (preset === 'beep') {
      tone(1046, 0, 0.1, 0.12, 'sine');
    } else if (preset === 'chime') {
      tone(784, 0, 0.12, 0.1, 'triangle');
      tone(1175, 0.08, 0.18, 0.1, 'triangle');
    } else {
      tone(1318, 0, 0.09, 0.12, 'sine');
      tone(1976, 0.09, 0.24, 0.14, 'sine');
    }

    window.setTimeout(() => {
      void ctx.close();
    }, 450);
  } catch {
    // ignore audio block errors
  }
}

export function speakScannedText(text: string) {
  try {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text.slice(0, 220));
    const hasBengali = /[\u0980-\u09FF]/.test(text);
    utter.lang = hasBengali ? 'bn-IN' : 'en-IN';
    utter.rate = 1;
    window.speechSynthesis.speak(utter);
  } catch {
    // ignore speech errors
  }
}

/**
 * Downscales high-resolution phone photos to a fast, decoder-friendly size
 * and adds a clean white quiet-zone border around the image.
 */
export function imageToScaledCanvas(
  img: HTMLImageElement,
  maxDim = 1400,
  pad = 28
): HTMLCanvasElement {
  const nw = Math.max(1, img.naturalWidth || img.width);
  const nh = Math.max(1, img.naturalHeight || img.height);
  const longest = Math.max(nw, nh);
  const scale = longest > maxDim ? maxDim / longest : longest < 320 ? 2 : 1;
  const tw = Math.max(1, Math.round(nw * scale));
  const th = Math.max(1, Math.round(nh * scale));

  const out = document.createElement('canvas');
  out.width = tw + pad * 2;
  out.height = th + pad * 2;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (ctx) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, out.width, out.height);
    ctx.drawImage(img, pad, pad, tw, th);
  }
  return out;
}

/**
 * Creates a high-contrast inverted grayscale copy of a canvas so white-on-dark
 * QR codes or low-light barcodes can be decoded reliably.
 */
export function buildInvertedCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = Math.max(0, Math.min(255, Math.round((255 - lum - 128) * 1.45 + 128)));
    d[i] = boosted;
    d[i + 1] = boosted;
    d[i + 2] = boosted;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

export function buildBoostedCanvas(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.width;
  out.height = source.height;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  ctx.drawImage(source, 0, 0);
  const img = ctx.getImageData(0, 0, out.width, out.height);
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
    const boosted = Math.max(0, Math.min(255, Math.round((lum - 128) * 1.65 + 128)));
    d[i] = boosted;
    d[i + 1] = boosted;
    d[i + 2] = boosted;
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

function rotateCanvas90(source: HTMLCanvasElement): HTMLCanvasElement {
  const out = document.createElement('canvas');
  out.width = source.height;
  out.height = source.width;
  const ctx = out.getContext('2d', { willReadFrequently: true });
  if (!ctx) return out;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, out.width, out.height);
  ctx.translate(out.width / 2, out.height / 2);
  ctx.rotate(Math.PI / 2);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return out;
}

export function decodeCanvasSmart(
  reader: BrowserMultiFormatReader,
  canvas: HTMLCanvasElement,
  tryInvertAndBoost: boolean
): Result | null {
  try {
    return reader.decodeFromCanvas(canvas);
  } catch {
    // continue to fallback passes
  }

  // Try 90-degree rotated pass for sideways barcodes
  try {
    const rot = rotateCanvas90(canvas);
    return reader.decodeFromCanvas(rot);
  } catch {
    // continue
  }

  if (!tryInvertAndBoost) return null;

  try {
    const boosted = buildBoostedCanvas(canvas);
    return reader.decodeFromCanvas(boosted);
  } catch {
    // continue
  }

  try {
    const inverted = buildInvertedCanvas(canvas);
    return reader.decodeFromCanvas(inverted);
  } catch {
    return null;
  }
}

export function formatNameFromResult(result: Result): string {
  return BarcodeFormat[result.getBarcodeFormat()] || 'BARCODE';
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2
): string[] {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (!clean) return ['—'];
  const lines: string[] = [];
  let line = '';
  for (const ch of clean) {
    const test = line + ch;
    if (ctx.measureText(test).width > maxWidth && line.length > 0) {
      lines.push(line);
      line = ch;
      if (lines.length === maxLines - 1) break;
    } else {
      line = test;
    }
  }
  if (lines.length < maxLines) {
    const consumed = lines.join('').length;
    const rest = clean.slice(consumed).trim();
    if (rest) {
      let tail = rest;
      while (tail.length > 3 && ctx.measureText(tail).width > maxWidth) {
        tail = tail.slice(0, -4) + '…';
      }
      lines.push(tail);
    }
  }
  return lines;
}

/**
 * Generates a crisp A4 PDF scan report rendered via Canvas -> PNG -> pdf-lib
 * so Bengali, English, and symbols always appear accurately offline.
 */
export async function exportScansPdfReport(
  items: ScannerHistoryRecord[],
  parseFn: (text: string, format: string) => ParsedQrPayload
) {
  if (items.length === 0) return;

  const pageW = 1240;
  const pageH = 1754;
  const margin = 64;
  const rowH = 74;
  const headerTop = 170;
  const rowsPerPage = Math.floor((pageH - headerTop - 90) / rowH);
  const totalPages = Math.ceil(items.length / rowsPerPage);

  const pdfDoc = await PDFDocument.create();

  for (let p = 0; p < totalPages; p++) {
    const canvas = document.createElement('canvas');
    canvas.width = pageW;
    canvas.height = pageH;
    const ctx = canvas.getContext('2d')!;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, pageW, pageH);

    ctx.fillStyle = '#0f2a5c';
    ctx.fillRect(0, 0, pageW, 18);

    ctx.fillStyle = '#0f2a5c';
    ctx.font = 'bold 34px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('Kaajer Tools — QR & Barcode Scan Report', margin, 74);

    ctx.fillStyle = '#475569';
    ctx.font = '18px "Hind Siliguri", system-ui, sans-serif';
    const totalQty = items.reduce((acc, it) => acc + (it.qty || 1), 0);
    ctx.fillText(
      `Generated: ${new Date().toLocaleString('en-IN')}   |   Items: ${items.length}   |   Total Qty: ${totalQty}   |   Page ${p + 1}/${totalPages}`,
      margin,
      108
    );

    const cols = [
      { label: '#', x: margin, w: 50 },
      { label: 'Type / Format', x: margin + 54, w: 195 },
      { label: 'Scanned Value / Summary', x: margin + 258, w: 460 },
      { label: 'Qty', x: margin + 728, w: 62 },
      { label: 'Note', x: margin + 798, w: 170 },
      { label: 'Time', x: margin + 976, w: 140 },
    ];

    ctx.fillStyle = '#f1f5f9';
    ctx.fillRect(margin, headerTop - 40, pageW - margin * 2, 42);
    ctx.strokeStyle = '#cbd5e1';
    ctx.lineWidth = 1.5;
    ctx.strokeRect(margin, headerTop - 40, pageW - margin * 2, 42);

    ctx.fillStyle = '#0f2a5c';
    ctx.font = 'bold 17px "Hind Siliguri", system-ui, sans-serif';
    for (const c of cols) {
      ctx.fillText(c.label, c.x + 8, headerTop - 13);
    }

    const slice = items.slice(p * rowsPerPage, (p + 1) * rowsPerPage);
    slice.forEach((item, idx) => {
      const y = headerTop + idx * rowH;
      if (idx % 2 === 1) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(margin, y, pageW - margin * 2, rowH);
      }
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(margin, y + rowH);
      ctx.lineTo(pageW - margin, y + rowH);
      ctx.stroke();

      const parsed = parseFn(item.text, item.format);
      ctx.fillStyle = '#334155';
      ctx.font = 'bold 16px "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(String(p * rowsPerPage + idx + 1), cols[0].x + 8, y + 32);

      ctx.fillStyle = '#0f2a5c';
      ctx.font = 'bold 15px "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(parsed.badge.slice(0, 22), cols[1].x + 8, y + 28);
      ctx.fillStyle = '#64748b';
      ctx.font = '13px monospace';
      ctx.fillText((item.pinned ? '★ ' : '') + item.format, cols[1].x + 8, y + 50);

      ctx.fillStyle = '#0f172a';
      ctx.font = '15px monospace';
      const valLines = wrapCanvasText(ctx, item.text, cols[2].w - 16, 2);
      valLines.forEach((ln, li) => ctx.fillText(ln, cols[2].x + 8, y + 28 + li * 22));

      ctx.fillStyle = '#ea580c';
      ctx.font = 'bold 18px "Hind Siliguri", system-ui, sans-serif';
      ctx.fillText(String(item.qty || 1), cols[3].x + 12, y + 36);

      ctx.fillStyle = '#475569';
      ctx.font = '14px "Hind Siliguri", system-ui, sans-serif';
      const noteLines = wrapCanvasText(ctx, item.note || '—', cols[4].w - 12, 2);
      noteLines.forEach((ln, li) => ctx.fillText(ln, cols[4].x + 8, y + 28 + li * 20));

      ctx.fillStyle = '#64748b';
      ctx.font = '13px "Hind Siliguri", system-ui, sans-serif';
      const timeLines = wrapCanvasText(ctx, item.timestamp, cols[5].w - 12, 2);
      timeLines.forEach((ln, li) => ctx.fillText(ln, cols[5].x + 8, y + 28 + li * 20));
    });

    ctx.fillStyle = '#94a3b8';
    ctx.font = '14px "Hind Siliguri", system-ui, sans-serif';
    ctx.fillText('Generated offline by Kaajer Tools — Browser-side QR & Barcode Scanner', margin, pageH - 36);

    const pngBytes = await new Promise<ArrayBuffer>((resolve) => {
      canvas.toBlob((blob) => {
        void blob!.arrayBuffer().then(resolve);
      }, 'image/png');
    });
    const img = await pdfDoc.embedPng(pngBytes);
    const page = pdfDoc.addPage([595.28, 841.89]);
    page.drawImage(img, { x: 0, y: 0, width: 595.28, height: 841.89 });
  }

  const outBytes = await pdfDoc.save();
  downloadBlob(new Blob([new Uint8Array(outBytes)], { type: 'application/pdf' }), 'kaajer-scan-report.pdf');
}
