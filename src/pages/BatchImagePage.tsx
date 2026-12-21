import React, { useEffect, useState } from 'react';
import JSZip from 'jszip';
import { ArrowLeft, Download, Eye, Loader2, Trash2, Upload } from 'lucide-react';
import { downloadBlob, formatBytes } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface BatchImagePageProps {
  onBack: () => void;
}

interface BatchItem {
  id: string;
  file: File;
  origUrl: string;
  outBlob?: Blob;
  outName?: string;
}

export const BatchImagePage: React.FC<BatchImagePageProps> = ({ onBack }) => {
  const [items, setItems] = useState<BatchItem[]>([]);
  const [maxWidth, setMaxWidth] = useState(1200);
  const [format, setFormat] = useState<'image/jpeg' | 'image/webp' | 'image/png'>('image/jpeg');
  const [quality, setQuality] = useState(82);
  const [prefix, setPrefix] = useState('photo');
  const [renameAll, setRenameAll] = useState(true);
  const [busy, setBusy] = useState(false);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);
  const [samplePreview, setSamplePreview] = useState<{
    beforeUrl: string;
    afterUrl: string;
    origSize: number;
    newSize: number;
    newDims: string;
  } | null>(null);

  useEffect(() => {
    const first = items[0];
    if (!first) {
      setSamplePreview(null);
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = first.origUrl;
        });
        if (cancelled) return;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const cw = Math.max(1, Math.round(img.width * scale));
        const ch = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d')!;
        if (format === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, cw, ch);
        }
        ctx.drawImage(img, 0, 0, cw, ch);
        const blob = await new Promise<Blob | null>((resolve) =>
          canvas.toBlob(resolve, format, quality / 100)
        );
        if (!cancelled && blob) {
          setSamplePreview({
            beforeUrl: first.origUrl,
            afterUrl: canvas.toDataURL(format, quality / 100),
            origSize: first.file.size,
            newSize: blob.size,
            newDims: `${cw}×${ch} px`,
          });
        }
      } catch {
        if (!cancelled) setSamplePreview(null);
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [items, maxWidth, format, quality]);

  const extFor = (mime: string) =>
    mime === 'image/png' ? 'png' : mime === 'image/webp' ? 'webp' : 'jpg';

  const handleFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const incoming = Array.from(e.target.files || []).filter((f) => f.type.startsWith('image/'));
    const next = incoming.map((f, i) => ({
      id: `${Date.now()}-${i}-${Math.random()}`,
      file: f,
      origUrl: URL.createObjectURL(f),
    }));
    setItems((prev) => [...prev, ...next].slice(0, 50));
    setDoneMsg(null);
    e.target.value = '';
  };

  const clearAll = () => {
    items.forEach((it) => URL.revokeObjectURL(it.origUrl));
    setItems([]);
    setDoneMsg(null);
  };

  const removeOne = (id: string) => {
    setItems((prev) => {
      const target = prev.find((x) => x.id === id);
      if (target) URL.revokeObjectURL(target.origUrl);
      return prev.filter((x) => x.id !== id);
    });
  };

  const processBatch = async () => {
    if (items.length === 0) return;
    setBusy(true);
    setDoneMsg(null);
    try {
      const ext = extFor(format);
      const updated: BatchItem[] = [];
      let origTotal = 0;
      let outTotal = 0;

      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        origTotal += it.file.size;
        const img = await new Promise<HTMLImageElement>((resolve, reject) => {
          const im = new Image();
          im.onload = () => resolve(im);
          im.onerror = reject;
          im.src = it.origUrl;
        });

        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const cw = Math.max(1, Math.round(img.width * scale));
        const ch = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = cw;
        canvas.height = ch;
        const ctx = canvas.getContext('2d')!;
        if (format === 'image/jpeg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, cw, ch);
        }
        ctx.drawImage(img, 0, 0, cw, ch);

        const blob = await new Promise<Blob>((resolve, reject) =>
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(new Error('Image encode failed'))),
            format,
            quality / 100
          )
        );
        outTotal += blob.size;

        const cleanBase = it.file.name
          .replace(/\.[^.]+$/, '')
          .replace(/\s+/g, '-')
          .replace(/[^a-zA-Z0-9_-]/g, '');
        const safePrefix = (prefix.trim() || 'image').replace(/[^a-zA-Z0-9_-]/g, '');
        const outName = renameAll
          ? `${safePrefix}-${String(i + 1).padStart(2, '0')}.${ext}`
          : `${cleanBase || `img-${i + 1}`}.${ext}`;

        updated.push({ ...it, outBlob: blob, outName });
      }

      setItems(updated);
      const savedPct = origTotal > 0 ? Math.max(0, Math.round(((origTotal - outTotal) / origTotal) * 100)) : 0;
      setDoneMsg(
        `${updated.length}টি ছবি প্রসেস হয়েছে: ${formatBytes(origTotal)} → ${formatBytes(outTotal)} (${savedPct}% সাশ্রয়)`
      );
    } finally {
      setBusy(false);
    }
  };

  const downloadZip = async () => {
    const ready = items.filter((it) => it.outBlob && it.outName);
    if (ready.length === 0) return;
    const zip = new JSZip();
    ready.forEach((it) => {
      zip.file(it.outName!, it.outBlob!);
    });
    const zipBlob = await zip.generateAsync({ type: 'blob' });
    downloadBlob(zipBlob, `${prefix.trim() || 'kaajer'}-batch-images.zip`);
  };

  const hasProcessed = items.some((it) => Boolean(it.outBlob));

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
        style={{ background: 'linear-gradient(120deg, #4338ca, #0f2a5c 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          Batch Image Resize, Compress &amp; Rename
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          একসাথে সর্বোচ্চ ৫০টি ছবি রিসাইজ, কমপ্রেস, ফরম্যাট পরিবর্তন ও সিরিয়াল নাম দিয়ে ZIP ডাউনলোড করুন
        </p>
      </section>

      <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
          <div>
            <label className="block text-xs font-bold mb-1">Max Width (px)</label>
            <input
              type="number"
              min={100}
              max={4000}
              value={maxWidth}
              onChange={(e) => setMaxWidth(Math.max(100, Number(e.target.value)))}
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Output Format</label>
            <select
              value={format}
              onChange={(e) => setFormat(e.target.value as typeof format)}
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
            >
              <option value="image/jpeg">JPG (Smallest / Standard)</option>
              <option value="image/webp">WebP (Ultra Light)</option>
              <option value="image/png">PNG (Lossless)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1 tabular-nums">
              Quality ({quality}%)
            </label>
            <input
              type="range"
              min={25}
              max={100}
              value={quality}
              onChange={(e) => setQuality(Number(e.target.value))}
              className="w-full accent-[#f57c00] mt-2"
            />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">Filename Prefix</label>
            <input
              type="text"
              value={prefix}
              onChange={(e) => setPrefix(e.target.value)}
              placeholder="photo"
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
          </div>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
          <input
            type="checkbox"
            checked={renameAll}
            onChange={(e) => setRenameAll(e.target.checked)}
            className="accent-[#f57c00]"
          />
          সব ছবির নাম সিরিয়াল করুন (যেমন: {prefix || 'photo'}-01.{extFor(format)}, {prefix || 'photo'}-02.{extFor(format)})
        </label>

        <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--bd)] hover:border-[#f57c00] bg-[var(--bg)] p-8 text-center cursor-pointer transition-colors">
          <Upload className="w-7 h-7 text-[#f57c00] mb-2" />
          <div className="text-sm font-bold">এখানে ক্লিক করে একাধিক ছবি বেছে নিন (সর্বোচ্চ ৫০টি)</div>
          <div className="text-xs text-[var(--mut)] mt-1">JPG, PNG, WebP • ১০০% ব্রাউজারে প্রসেস হবে</div>
          <input
            type="file"
            accept="image/*"
            multiple
            className="hidden"
            onChange={handleFiles}
          />
        </label>

        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={busy || items.length === 0}
            onClick={processBatch}
            className="inline-flex items-center gap-2 rounded-[10px] px-5 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-50"
          >
            {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {busy ? 'প্রসেস হচ্ছে...' : `সব ছবি প্রসেস করুন (${items.length})`}
          </button>

          {hasProcessed && (
            <button
              type="button"
              onClick={downloadZip}
              className="inline-flex items-center gap-2 rounded-[10px] px-5 py-2.5 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
              সব একসাথে ZIP ডাউনলোড
            </button>
          )}

          {items.length > 0 && (
            <button
              type="button"
              onClick={clearAll}
              className="rounded-[10px] px-4 py-2.5 text-sm font-semibold border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
            >
              Clear All
            </button>
          )}
        </div>

        {doneMsg && (
          <div className="rounded-xl px-4 py-3 text-sm font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
            ✓ {doneMsg}
          </div>
        )}

        {samplePreview && (
          <div className="rounded-2xl border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold text-[var(--mut)]">
              <span className="inline-flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
                লাইভ প্রিভিউ (১ম ছবি — Before vs After)
              </span>
              <span className="tabular-nums">
                {formatBytes(samplePreview.origSize)} → {formatBytes(samplePreview.newSize)} • {samplePreview.newDims}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] p-2 text-center space-y-1">
                <div className="text-[11px] font-semibold text-[var(--mut)]">Before (Original)</div>
                <img src={samplePreview.beforeUrl} alt="Original sample" className="max-h-56 mx-auto rounded object-contain bg-white" />
              </div>
              <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] p-2 text-center space-y-1">
                <div className="text-[11px] font-semibold text-[#f57c00]">After (Estimated Output)</div>
                <img src={samplePreview.afterUrl} alt="Processed sample" className="max-h-56 mx-auto rounded object-contain bg-white" />
              </div>
            </div>
          </div>
        )}

        {items.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {items.map((it) => (
              <div
                key={it.id}
                className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3 flex items-center gap-3"
              >
                <img
                  src={it.origUrl}
                  alt={it.file.name}
                  className="w-14 h-14 object-cover rounded-lg border border-[var(--bd)] shrink-0 bg-white"
                />
                <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                  <div className="font-bold truncate">{it.outName || it.file.name}</div>
                  <div className="text-[var(--mut)] tabular-nums">
                    {formatBytes(it.file.size)}
                    {it.outBlob ? ` → ${formatBytes(it.outBlob.size)}` : ''}
                  </div>
                  {it.outBlob && it.outName && (
                    <button
                      type="button"
                      onClick={() => downloadBlob(it.outBlob!, it.outName!)}
                      className="text-[#f57c00] font-bold hover:underline cursor-pointer"
                    >
                      Download
                    </button>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => removeOne(it.id)}
                  className="text-rose-600 p-1 cursor-pointer"
                  title="Remove"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        <PrivacyNote />
      </section>
    </div>
  );
};
