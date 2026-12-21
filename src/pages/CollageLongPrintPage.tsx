import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import { ArrowLeft, Download, Grid, Scissors, Trash2, Upload } from 'lucide-react';
import { downloadBlob, downloadBytes, loadImageFromFile } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface CollageLongPrintPageProps {
  onBack: () => void;
}

type CollageLayout = '2x1' | '1x2' | '2x2' | '3x2' | '3x3';

export const CollageLongPrintPage: React.FC<CollageLongPrintPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<'collage' | 'longprint'>('collage');

  // Collage state
  const collageInputRef = useRef<HTMLInputElement | null>(null);
  const collageCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [collageImgs, setCollageImgs] = useState<{ id: string; img: HTMLImageElement; name: string }[]>([]);
  const [layout, setLayout] = useState<CollageLayout>('2x2');
  const [ratio, setRatio] = useState<'1:1' | '4:5' | 'a4'>('1:1');
  const [gap, setGap] = useState(14);
  const [bgColor, setBgColor] = useState('#ffffff');

  // Long Screenshot Splitter state
  const longInputRef = useRef<HTMLInputElement | null>(null);
  const [longImg, setLongImg] = useState<HTMLImageElement | null>(null);
  const [overlapPx, setOverlapPx] = useState(40);
  const [marginPt, setMarginPt] = useState(18);
  const [slices, setSlices] = useState<string[]>([]);

  // Draw Collage Canvas
  useEffect(() => {
    const c = collageCanvasRef.current;
    if (!c || tab !== 'collage') return;
    const W = 1200;
    const H = ratio === '1:1' ? 1200 : ratio === '4:5' ? 1500 : 1697;
    c.width = W;
    c.height = H;
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = bgColor;
    ctx.fillRect(0, 0, W, H);

    const [cols, rows] =
      layout === '2x1'
        ? [2, 1]
        : layout === '1x2'
          ? [1, 2]
          : layout === '2x2'
            ? [2, 2]
            : layout === '3x2'
              ? [3, 2]
              : [3, 3];

    const cellW = (W - gap * (cols + 1)) / cols;
    const cellH = (H - gap * (rows + 1)) / rows;

    let idx = 0;
    for (let r = 0; r < rows; r++) {
      for (let col = 0; col < cols; col++) {
        const x = gap + col * (cellW + gap);
        const y = gap + r * (cellH + gap);
        const item = collageImgs[idx++];
        if (item) {
          // Cover fit
          const im = item.img;
          const imgRatio = im.naturalWidth / im.naturalHeight;
          const cellRatio = cellW / cellH;
          let sx = 0,
            sy = 0,
            sw = im.naturalWidth,
            sh = im.naturalHeight;
          if (imgRatio > cellRatio) {
            sw = im.naturalHeight * cellRatio;
            sx = (im.naturalWidth - sw) / 2;
          } else {
            sh = im.naturalWidth / cellRatio;
            sy = (im.naturalHeight - sh) / 2;
          }
          ctx.drawImage(im, sx, sy, sw, sh, x, y, cellW, cellH);
        } else {
          ctx.fillStyle = 'rgba(148,163,184,0.22)';
          ctx.fillRect(x, y, cellW, cellH);
          ctx.fillStyle = '#64748b';
          ctx.font = 'bold 28px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`Photo ${idx}`, x + cellW / 2, y + cellH / 2);
        }
      }
    }
  }, [tab, collageImgs, layout, ratio, gap, bgColor]);

  // Slice Long Screenshot into A4 preview pages
  useEffect(() => {
    if (!longImg || tab !== 'longprint') {
      setSlices([]);
      return;
    }
    const iw = longImg.naturalWidth;
    const ih = longImg.naturalHeight;
    // A4 printable ratio (595 - 2*m) x (842 - 2*m)
    const pw = 595.28 - marginPt * 2;
    const ph = 841.89 - marginPt * 2;
    const sliceH = Math.max(120, Math.round(iw * (ph / pw)));
    const step = Math.max(60, sliceH - overlapPx);

    const out: string[] = [];
    for (let y = 0; y < ih && out.length < 40; y += step) {
      const h = Math.min(sliceH, ih - y);
      const off = document.createElement('canvas');
      off.width = iw;
      off.height = sliceH;
      const ctx = off.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, iw, sliceH);
      ctx.drawImage(longImg, 0, y, iw, h, 0, 0, iw, h);
      out.push(off.toDataURL('image/jpeg', 0.9));
      if (y + sliceH >= ih) break;
    }
    setSlices(out);
  }, [longImg, overlapPx, marginPt, tab]);

  const handleDownloadLongPdf = async () => {
    if (slices.length === 0) return;
    const pdf = await PDFDocument.create();
    const a4w = 595.28;
    const a4h = 841.89;
    const pw = a4w - marginPt * 2;
    const ph = a4h - marginPt * 2;
    for (const dataUrl of slices) {
      const bytes = await fetch(dataUrl).then((r) => r.arrayBuffer());
      const img = await pdf.embedJpg(bytes);
      const page = pdf.addPage([a4w, a4h]);
      page.drawImage(img, { x: marginPt, y: marginPt, width: pw, height: ph });
    }
    const out = await pdf.save();
    downloadBytes(out, `long-screenshot-${slices.length}pages.pdf`);
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] text-sm font-semibold hover:border-[#f57c00] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      <section
        className="rounded-[22px] p-6 sm:p-8 text-white"
        style={{ background: 'linear-gradient(120deg, #9d174d, #4f46e5 55%, #0284c7)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl">🖼️</span>
          <h1 className="text-2xl sm:text-3xl font-bold m-0">
            Image Collage ও Long Screenshot to A4
          </h1>
        </div>
        <p className="text-sm sm:text-base text-white/95 m-0">
          একাধিক ছবি এক ফ্রেমে সুন্দর Collage বানান অথবা লম্বা WhatsApp চ্যাট/স্ক্রিনশটকে কাটাকাটি ছাড়াই একাধিক A4 PDF পেজে ভাগ করে প্রিন্ট করুন।
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('collage')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'collage' ? 'bg-[#0f2a5c] text-white' : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          <Grid className="w-4 h-4" />
          Image Collage Maker
        </button>
        <button
          type="button"
          onClick={() => setTab('longprint')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'longprint' ? 'bg-[#0f2a5c] text-white' : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          <Scissors className="w-4 h-4" />
          Long Screenshot → A4 PDF
        </button>
      </div>

      {tab === 'collage' ? (
        <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 grid grid-cols-1 xl:grid-cols-5 gap-6">
          <div className="xl:col-span-2 space-y-4">
            <button
              type="button"
              onClick={() => collageInputRef.current?.click()}
              className="w-full border-2 border-dashed border-slate-400/70 hover:border-[#f57c00] rounded-[14px] py-5 px-4 text-center cursor-pointer"
            >
              <Upload className="w-7 h-7 mx-auto mb-1 text-[#f57c00]" />
              <div className="text-sm font-bold">ছবি যোগ করুন (সর্বোচ্চ ৯টি)</div>
              <input
                ref={collageInputRef}
                type="file"
                hidden
                multiple
                accept="image/*"
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []).slice(0, 9);
                  const loaded: { id: string; img: HTMLImageElement; name: string }[] = [];
                  for (const f of files) {
                    const img = await loadImageFromFile(f);
                    loaded.push({ id: `${Date.now()}-${Math.random()}`, img, name: f.name });
                  }
                  setCollageImgs((prev) => [...prev, ...loaded].slice(0, 9));
                }}
              />
            </button>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Grid Layout</label>
                <select
                  value={layout}
                  onChange={(e) => setLayout(e.target.value as CollageLayout)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold"
                >
                  <option value="2x1">2 × 1 (Side by side)</option>
                  <option value="1x2">1 × 2 (Top &amp; Bottom)</option>
                  <option value="2x2">2 × 2 (4 Photos)</option>
                  <option value="3x2">3 × 2 (6 Photos)</option>
                  <option value="3x3">3 × 3 (9 Photos)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Canvas Ratio</label>
                <select
                  value={ratio}
                  onChange={(e) => setRatio(e.target.value as '1:1' | '4:5' | 'a4')}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold"
                >
                  <option value="1:1">Square (1:1)</option>
                  <option value="4:5">Portrait (4:5)</option>
                  <option value="a4">A4 Print</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-bold mb-1 tabular-nums">Gap ({gap} px)</label>
                <input type="range" min={0} max={48} value={gap} onChange={(e) => setGap(Number(e.target.value))} className="w-full accent-[#f57c00]" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Background</label>
                <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-16 h-9 p-0.5 rounded border border-[var(--bd)] bg-[var(--bg)] cursor-pointer" />
              </div>
            </div>

            {collageImgs.length > 0 && (
              <div className="flex flex-wrap gap-1.5">
                {collageImgs.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => setCollageImgs((prev) => prev.filter((x) => x.id !== it.id))}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-[var(--bg)] border border-[var(--bd)] text-[11px] hover:border-rose-500 cursor-pointer"
                  >
                    <span className="truncate max-w-[90px]">{it.name}</span>
                    <Trash2 className="w-3 h-3 text-rose-600" />
                  </button>
                ))}
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                collageCanvasRef.current?.toBlob((b) => {
                  if (b) downloadBlob(b, `collage-${layout}.png`);
                }, 'image/png')
              }
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download Collage PNG
            </button>
          </div>

          <div className="xl:col-span-3 rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-4 flex items-center justify-center">
            <canvas ref={collageCanvasRef} className="max-w-full max-h-[540px] w-auto h-auto rounded shadow-md" />
          </div>
        </section>
      ) : (
        <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={() => longInputRef.current?.click()}
              className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#0f2a5c] text-white cursor-pointer"
            >
              <Upload className="w-4 h-4" />
              লম্বা স্ক্রিনশট আপলোড করুন
            </button>
            <input
              ref={longInputRef}
              type="file"
              hidden
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                setLongImg(await loadImageFromFile(f));
              }}
            />

            {longImg && (
              <>
                <div className="text-xs font-bold tabular-nums">
                  Overlap: {overlapPx}px
                  <input
                    type="range"
                    min={0}
                    max={140}
                    value={overlapPx}
                    onChange={(e) => setOverlapPx(Number(e.target.value))}
                    className="ml-2 align-middle accent-[#f57c00]"
                  />
                </div>
                <div className="text-xs font-bold tabular-nums">
                  Margin: {marginPt}pt
                  <input
                    type="range"
                    min={0}
                    max={40}
                    value={marginPt}
                    onChange={(e) => setMarginPt(Number(e.target.value))}
                    className="ml-2 align-middle accent-[#f57c00]"
                  />
                </div>
                <button
                  type="button"
                  onClick={handleDownloadLongPdf}
                  className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#f57c00] text-white cursor-pointer ml-auto"
                >
                  <Download className="w-4 h-4" />
                  Download {slices.length}-Page A4 PDF
                </button>
              </>
            )}
          </div>

          {slices.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3">
              {slices.map((src, i) => (
                <div key={i} className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-2 space-y-1">
                  <img src={src} alt={`Slice ${i + 1}`} className="w-full h-auto rounded border border-slate-300 bg-white" />
                  <div className="text-[11px] font-bold text-center text-[var(--mut)] tabular-nums">
                    A4 Page {i + 1} / {slices.length}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
      <PrivacyNote />
    </div>
  );
};
