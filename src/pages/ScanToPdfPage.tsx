import React, { useEffect, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  ArrowLeft,
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Loader2,
  RotateCw,
  Trash2,
  Upload,
} from 'lucide-react';
import { downloadBytes, formatBytes } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface ScanToPdfPageProps {
  onBack: () => void;
}

type FilterMode = 'magic' | 'bw' | 'gray' | 'original';

interface ScannedPage {
  id: string;
  srcUrl: string;
  enhancedUrl: string;
  rotation: number;
}

async function applyScanFilter(
  srcUrl: string,
  filter: FilterMode,
  contrast: number,
  rotation: number
): Promise<string> {
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const im = new Image();
    im.onload = () => resolve(im);
    im.onerror = reject;
    im.src = srcUrl;
  });

  const maxDim = 1500;
  const scale = Math.max(img.width, img.height) > maxDim ? maxDim / Math.max(img.width, img.height) : 1;
  const w = Math.round(img.width * scale);
  const h = Math.round(img.height * scale);

  const canvas = document.createElement('canvas');
  const rot = ((rotation % 360) + 360) % 360;
  if (rot === 90 || rot === 270) {
    canvas.width = h;
    canvas.height = w;
  } else {
    canvas.width = w;
    canvas.height = h;
  }
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);

  ctx.save();
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate((rot * Math.PI) / 180);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();

  if (filter !== 'original') {
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const d = imageData.data;
    for (let i = 0; i < d.length; i += 4) {
      let r = d[i];
      let g = d[i + 1];
      let b = d[i + 2];
      if (filter === 'magic') {
        r = Math.min(255, Math.max(0, (r - 128) * contrast + 140));
        g = Math.min(255, Math.max(0, (g - 128) * contrast + 140));
        b = Math.min(255, Math.max(0, (b - 128) * contrast + 140));
        // Whiten light paper background
        const avg = (r + g + b) / 3;
        if (avg > 210) {
          r = 255;
          g = 255;
          b = 255;
        }
      } else if (filter === 'gray') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const v = Math.min(255, Math.max(0, (lum - 128) * contrast + 136));
        r = v;
        g = v;
        b = v;
      } else if (filter === 'bw') {
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;
        const boosted = (lum - 128) * contrast + 132;
        const v = boosted > 168 ? 255 : boosted < 120 ? 0 : Math.round(((boosted - 120) / 48) * 255);
        r = v;
        g = v;
        b = v;
      }
      d[i] = r;
      d[i + 1] = g;
      d[i + 2] = b;
    }
    ctx.putImageData(imageData, 0, 0);
  }

  return canvas.toDataURL('image/jpeg', 0.86);
}

export const ScanToPdfPage: React.FC<ScanToPdfPageProps> = ({ onBack }) => {
  const [pages, setPages] = useState<ScannedPage[]>([]);
  const [filter, setFilter] = useState<FilterMode>('magic');
  const [contrast, setContrast] = useState(1.35);
  const [sheetSize, setSheetSize] = useState<'a4' | 'letter'>('a4');
  const [building, setBuilding] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);

  // Re-apply filter when mode or contrast changes
  useEffect(() => {
    if (pages.length === 0) return;
    let cancelled = false;
    (async () => {
      const updated = await Promise.all(
        pages.map(async (p) => ({
          ...p,
          enhancedUrl: await applyScanFilter(p.srcUrl, filter, contrast, p.rotation),
        }))
      );
      if (!cancelled) setPages(updated);
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, contrast]);

  const addFiles = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    if (incoming.length === 0) return;
    const added: ScannedPage[] = [];
    for (const f of incoming) {
      const srcUrl = URL.createObjectURL(f);
      const enhancedUrl = await applyScanFilter(srcUrl, filter, contrast, 0);
      added.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        srcUrl,
        enhancedUrl,
        rotation: 0,
      });
    }
    setPages((prev) => [...prev, ...added]);
    setStatus(null);
    e.target.value = '';
  };

  const rotatePage = async (id: string) => {
    const target = pages.find((p) => p.id === id);
    if (!target) return;
    const nextRot = (target.rotation + 90) % 360;
    const nextUrl = await applyScanFilter(target.srcUrl, filter, contrast, nextRot);
    setPages((prev) =>
      prev.map((p) => (p.id === id ? { ...p, rotation: nextRot, enhancedUrl: nextUrl } : p))
    );
  };

  const removePage = (id: string) => {
    setPages((prev) => {
      const t = prev.find((p) => p.id === id);
      if (t) URL.revokeObjectURL(t.srcUrl);
      const next = prev.filter((p) => p.id !== id);
      setActiveIdx((i) => Math.max(0, Math.min(i, next.length - 1)));
      return next;
    });
  };

  const movePage = (idx: number, dir: -1 | 1) => {
    const to = idx + dir;
    if (to < 0 || to >= pages.length) return;
    const copy = [...pages];
    const [item] = copy.splice(idx, 1);
    copy.splice(to, 0, item);
    setPages(copy);
    setActiveIdx(to);
  };

  const exportPdf = async () => {
    if (pages.length === 0) return;
    setBuilding(true);
    try {
      const doc = await PDFDocument.create();
      const [pageW, pageH] = sheetSize === 'letter' ? [612, 792] : [595.28, 841.89];
      const margin = 16;

      for (const p of pages) {
        const res = await fetch(p.enhancedUrl);
        const bytes = await res.arrayBuffer();
        const jpg = await doc.embedJpg(bytes);
        const outPage = doc.addPage([pageW, pageH]);
        const maxW = pageW - margin * 2;
        const maxH = pageH - margin * 2;
        const scale = Math.min(maxW / jpg.width, maxH / jpg.height);
        const dw = jpg.width * scale;
        const dh = jpg.height * scale;
        outPage.drawImage(jpg, {
          x: (pageW - dw) / 2,
          y: (pageH - dh) / 2,
          width: dw,
          height: dh,
        });
      }

      const outBytes = await doc.save();
      downloadBytes(outBytes, `kaajer-scan-${pages.length}pages.pdf`);
      setStatus(`✓ ${pages.length}টি পেজের স্ক্যান PDF ডাউনলোড হয়েছে (${formatBytes(outBytes.byteLength)})।`);
    } finally {
      setBuilding(false);
    }
  };

  const activePage = pages[activeIdx] || null;

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] text-sm font-semibold hover:border-[#f57c00] cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        হোম-এ ফিরুন
      </button>

      <section
        className="rounded-[22px] p-6 sm:p-8 text-white"
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #0f766e 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          Camera Scan to PDF (Auto Enhance)
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          মোবাইল ক্যামেরা দিয়ে পরপর পেজ স্ক্যান বা ছবি আপলোড করে ঝকঝকে সাদা-কালো বা Magic Color PDF বানান
        </p>
      </section>

      <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-5">
        <div className="flex flex-wrap gap-3 items-center">
          <label className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer">
            <Camera className="w-4 h-4" />
            ক্যামেরায় স্ক্যান করুন
            <input
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={addFiles}
            />
          </label>
          <label className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer">
            <Upload className="w-4 h-4 text-[#ffb347]" />
            গ্যালারি থেকে একাধিক পেজ
            <input
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={addFiles}
            />
          </label>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-end">
          <div className="flex flex-wrap gap-1.5 sm:col-span-2">
            {(
              [
                { id: 'magic', label: 'Magic Color (Auto)' },
                { id: 'bw', label: 'Crisp B&W (Xerox)' },
                { id: 'gray', label: 'Grayscale' },
                { id: 'original', label: 'Original' },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setFilter(f.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  filter === f.id
                    ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                    : 'bg-[var(--bg)] border border-[var(--bd)]'
                }`}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="flex-1">
              <label className="block text-[11px] font-bold mb-1 tabular-nums">
                Contrast ({contrast.toFixed(2)}×)
              </label>
              <input
                type="range"
                min={0.9}
                max={2.1}
                step={0.05}
                value={contrast}
                onChange={(e) => setContrast(Number(e.target.value))}
                className="w-full accent-[#f57c00]"
              />
            </div>
            <select
              value={sheetSize}
              onChange={(e) => setSheetSize(e.target.value as 'a4' | 'letter')}
              className="px-2.5 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-bold"
            >
              <option value="a4">A4</option>
              <option value="letter">Letter</option>
            </select>
          </div>
        </div>

        {/* Live Active Page Preview */}
        {activePage && (
          <div className="rounded-2xl border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-3">
            <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
              <span>
                লাইভ প্রিভিউ — পেজ {activeIdx + 1} / {pages.length}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => movePage(activeIdx, -1)}
                  className="p-1.5 rounded border border-[var(--bd)] bg-[var(--card)] cursor-pointer"
                  title="Move Left"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => rotatePage(activePage.id)}
                  className="p-1.5 rounded border border-[var(--bd)] bg-[var(--card)] cursor-pointer"
                  title="Rotate 90°"
                >
                  <RotateCw className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => movePage(activeIdx, 1)}
                  className="p-1.5 rounded border border-[var(--bd)] bg-[var(--card)] cursor-pointer"
                  title="Move Right"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removePage(activePage.id)}
                  className="p-1.5 rounded border border-[var(--bd)] bg-[var(--card)] text-rose-600 cursor-pointer"
                  title="Delete"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <div className="flex justify-center">
              <img
                src={activePage.enhancedUrl}
                alt={`Scanned page ${activeIdx + 1}`}
                className="max-h-[420px] rounded-lg border border-slate-300 bg-white shadow-sm"
              />
            </div>

            {pages.length > 1 && (
              <div className="flex gap-2 overflow-x-auto pb-1">
                {pages.map((p, idx) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => setActiveIdx(idx)}
                    className={`shrink-0 rounded-lg p-1 border-2 cursor-pointer bg-white ${
                      idx === activeIdx ? 'border-[#f57c00]' : 'border-[var(--bd)]'
                    }`}
                  >
                    <img
                      src={p.enhancedUrl}
                      alt={`Page ${idx + 1}`}
                      className="w-14 h-20 object-contain"
                    />
                    <div className="text-[10px] font-bold text-slate-700 text-center">
                      P{idx + 1}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            disabled={building || pages.length === 0}
            onClick={exportPdf}
            className="inline-flex items-center gap-2 rounded-[10px] px-5 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-50"
          >
            {building ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {building ? 'PDF তৈরি হচ্ছে...' : `PDF ডাউনলোড (${pages.length} পেজ)`}
          </button>
        </div>

        {status && (
          <div className="rounded-xl px-4 py-3 text-sm font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
            {status}
          </div>
        )}

        <PrivacyNote />
      </section>
    </div>
  );
};
