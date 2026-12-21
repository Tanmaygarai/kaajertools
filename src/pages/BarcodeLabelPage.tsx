import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Printer, ScanLine, Tag } from 'lucide-react';
import { drawCode128OnCanvas } from '../utils/code128';
import { downloadBlob, downloadBytes } from '../utils/download';
import { canvasToA4Pdf } from '../utils/pdfUtils';
import { PrivacyNote } from '../components/PrivacyNote';

const BarcodeScannerPanel = React.lazy(() =>
  import('../components/BarcodeScannerPanel').then((m) => ({
    default: m.BarcodeScannerPanel,
  }))
);

interface BarcodeLabelPageProps {
  onBack: () => void;
  initialTab?: 'generate' | 'scan';
}

const SHEET_PRESETS = [
  { id: '12', label: '12 Labels (2 × 6)', cols: 2, rows: 6 },
  { id: '24', label: '24 Labels (3 × 8)', cols: 3, rows: 8 },
  { id: '30', label: '30 Labels (3 × 10)', cols: 3, rows: 10 },
  { id: '40', label: '40 Labels (4 × 10)', cols: 4, rows: 10 },
] as const;

export const BarcodeLabelPage: React.FC<BarcodeLabelPageProps> = ({
  onBack,
  initialTab = 'generate',
}) => {
  const [tab, setTab] = useState<'generate' | 'scan'>(initialTab);

  useEffect(() => {
    setTab(initialTab);
  }, [initialTab]);

  const [productName, setProductName] = useState('A4 Copier Paper (75 GSM)');
  const [codeValue, setCodeValue] = useState('KT-2026-00105');
  const [mrp, setMrp] = useState('₹290');
  const [subNote, setSubNote] = useState('Kaajer Mart • Incl. of all taxes');
  const [presetId, setPresetId] = useState<(typeof SHEET_PRESETS)[number]['id']>('24');
  const [cutBorder, setCutBorder] = useState(true);
  const [pdfBusy, setPdfBusy] = useState(false);

  const singleRef = useRef<HTMLCanvasElement | null>(null);
  const sheetRef = useRef<HTMLCanvasElement | null>(null);

  const preset = SHEET_PRESETS.find((p) => p.id === presetId) || SHEET_PRESETS[1];

  // Draw Single Label Preview
  useEffect(() => {
    const c = singleRef.current;
    if (!c) return;
    const W = 520;
    const H = 260;
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = '#0f2a5c';
    ctx.lineWidth = 3;
    ctx.strokeRect(4, 4, W - 8, H - 8);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#0f2a5c';
    ctx.font = '700 24px "Hind Siliguri", sans-serif';
    ctx.fillText(productName.slice(0, 32), W / 2, 42);

    ctx.fillStyle = '#1e293b';
    ctx.font = '700 22px "Hind Siliguri", sans-serif';
    ctx.fillText(`MRP: ${mrp}`, W / 2, 74);

    drawCode128OnCanvas(ctx, codeValue, 40, 88, W - 80, 108, true, 18);

    if (subNote.trim()) {
      ctx.fillStyle = '#475569';
      ctx.font = '500 15px "Hind Siliguri", sans-serif';
      ctx.fillText(subNote.slice(0, 44), W / 2, H - 16);
    }
  }, [productName, codeValue, mrp, subNote]);

  // Draw Full A4 Sticker Sheet
  useEffect(() => {
    const c = sheetRef.current;
    if (!c) return;
    const W = 1240;
    const H = 1754;
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    const padX = 36;
    const padY = 44;
    const gap = 10;
    const cellW = (W - padX * 2 - gap * (preset.cols - 1)) / preset.cols;
    const cellH = (H - padY * 2 - gap * (preset.rows - 1)) / preset.rows;

    for (let r = 0; r < preset.rows; r++) {
      for (let col = 0; col < preset.cols; col++) {
        const x = padX + col * (cellW + gap);
        const y = padY + r * (cellH + gap);

        if (cutBorder) {
          ctx.strokeStyle = '#94a3b8';
          ctx.lineWidth = 1.2;
          ctx.setLineDash([4, 3]);
          ctx.strokeRect(x, y, cellW, cellH);
          ctx.setLineDash([]);
        }

        const titleSize = Math.max(11, Math.min(18, cellH * 0.12));
        const mrpSize = Math.max(10, Math.min(16, cellH * 0.11));
        const barH = Math.max(30, cellH * 0.42);
        const txtSize = Math.max(9, Math.min(13, cellH * 0.085));

        ctx.textAlign = 'center';
        ctx.fillStyle = '#0f2a5c';
        ctx.font = `700 ${titleSize}px "Hind Siliguri", sans-serif`;
        ctx.fillText(productName.slice(0, 26), x + cellW / 2, y + titleSize + 8);

        ctx.fillStyle = '#0f172a';
        ctx.font = `700 ${mrpSize}px "Hind Siliguri", sans-serif`;
        ctx.fillText(`MRP: ${mrp}`, x + cellW / 2, y + titleSize + mrpSize + 13);

        drawCode128OnCanvas(
          ctx,
          codeValue,
          x + 12,
          y + titleSize + mrpSize + 18,
          cellW - 24,
          barH,
          true,
          txtSize
        );
      }
    }
  }, [productName, codeValue, mrp, subNote, preset, cutBorder]);

  const downloadSinglePng = () => {
    singleRef.current?.toBlob((b) => {
      if (b) downloadBlob(b, `barcode-${codeValue || 'label'}.png`);
    }, 'image/png');
  };

  const downloadSheetPdf = async () => {
    if (!sheetRef.current) return;
    setPdfBusy(true);
    try {
      const pdfBytes = await canvasToA4Pdf(sheetRef.current);
      downloadBytes(pdfBytes, `barcode-labels-${preset.id}up-a4.pdf`);
    } finally {
      setPdfBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] text-sm font-semibold hover:border-[#f57c00] cursor-pointer print:hidden"
      >
        <ArrowLeft className="w-4 h-4" />
        হোম-এ ফিরুন
      </button>

      <section
        className="rounded-[22px] p-6 sm:p-8 text-white print:hidden"
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #334155 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          Barcode Generator ও Live Camera Scanner
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          আসল স্ক্যানযোগ্য Code 128B স্টিকার বানান অথবা মোবাইল ক্যামেরা / ছবি দিয়ে বারকোড ও QR কোড স্ক্যান করুন
        </p>
      </section>

      <div className="flex flex-wrap gap-2 print:hidden">
        <button
          type="button"
          onClick={() => setTab('generate')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'generate'
              ? 'bg-[#0f2a5c] text-white'
              : 'bg-[var(--card)] border border-[var(--bd)] hover:border-[#f57c00]'
          }`}
        >
          <Tag className="w-4 h-4" />
          Barcode &amp; Label Generator
        </button>
        <button
          type="button"
          onClick={() => setTab('scan')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'scan'
              ? 'bg-[#0f2a5c] text-white'
              : 'bg-[var(--card)] border border-[var(--bd)] hover:border-[#f57c00]'
          }`}
        >
          <ScanLine className="w-4 h-4" />
          Barcode &amp; QR Scanner (Camera)
        </button>
      </div>

      {tab === 'scan' ? (
        <React.Suspense
          fallback={
            <div className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-8 text-center text-sm font-semibold text-[var(--mut)]">
              স্ক্যানার লোড হচ্ছে...
            </div>
          }
        >
          <BarcodeScannerPanel
            onUseCodeForLabel={(scanned) => {
              setCodeValue(scanned.slice(0, 48));
              setTab('generate');
            }}
          />
        </React.Suspense>
      ) : (
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-5 rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-4 print:hidden">
          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold mb-1">পণ্যের নাম (Product Name)</label>
              <input
                type="text"
                value={productName}
                onChange={(e) => setProductName(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-bold mb-1">বারকোড নম্বর / SKU</label>
                <input
                  type="text"
                  value={codeValue}
                  onChange={(e) => setCodeValue(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">MRP / মূল্য</label>
                <input
                  type="text"
                  value={mrp}
                  onChange={(e) => setMrp(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">দোকানের নাম / নোট (Single Label)</label>
              <input
                type="text"
                value={subNote}
                onChange={(e) => setSubNote(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">A4 শিটে স্টিকার সংখ্যা</label>
              <select
                value={presetId}
                onChange={(e) => setPresetId(e.target.value as typeof presetId)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              >
                {SHEET_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
              <input
                type="checkbox"
                checked={cutBorder}
                onChange={(e) => setCutBorder(e.target.checked)}
                className="accent-[#f57c00]"
              />
              কাটিং বর্ডার লাইন দেখান
            </label>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-[var(--mut)]">Single Sticker Live Preview</div>
            <canvas
              ref={singleRef}
              className="w-full h-auto rounded-lg border border-slate-300 bg-white"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={downloadSinglePng}
              className="px-3.5 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-xs font-bold hover:border-[#f57c00] cursor-pointer"
            >
              Single PNG
            </button>
            <button
              type="button"
              disabled={pdfBusy}
              onClick={downloadSheetPdf}
              className="flex-1 inline-flex items-center justify-center gap-2 rounded-[10px] py-2 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {pdfBusy ? 'তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-sm font-bold bg-[#0f2a5c] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" /> Print
            </button>
          </div>
        </div>

        <div className="lg:col-span-7 rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-4 flex flex-col items-center gap-2">
          <div className="text-xs font-bold text-[var(--mut)] print:hidden">
            A4 Sticker Sheet Live Preview ({preset.label})
          </div>
          <canvas
            ref={sheetRef}
            className="max-w-full h-auto max-h-[760px] rounded border border-slate-300 bg-white shadow-sm"
          />
        </div>
      </section>
      )}

      <PrivacyNote />
    </div>
  );
};
