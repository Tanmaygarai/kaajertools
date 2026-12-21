import React, { useEffect, useRef, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Download,
  Eraser,
  Loader2,
  ShieldAlert,
  Trash2,
  Undo2,
  Upload,
} from 'lucide-react';
import { downloadBytes, formatBytes } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface PdfRedactPageProps {
  onBack: () => void;
}

interface RedactBox {
  id: string;
  x: number; // normalized 0..1
  y: number; // normalized 0..1
  w: number; // normalized 0..1
  h: number; // normalized 0..1
  color: '#000000' | '#ffffff';
}

export const PdfRedactPage: React.FC<PdfRedactPageProps> = ({ onBack }) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [pdfBytes, setPdfBytes] = useState<ArrayBuffer | null>(null);
  const [fileName, setFileName] = useState('');
  const [pageCount, setPageCount] = useState(0);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageImage, setPageImage] = useState<HTMLImageElement | null>(null);
  const [boxesByPage, setBoxesByPage] = useState<Record<number, RedactBox[]>>({});
  const [maskColor, setMaskColor] = useState<'#000000' | '#ffffff'>('#000000');
  const [dpi, setDpi] = useState(170);
  const [loadingPage, setLoadingPage] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<string | null>(null);

  const dragStartRef = useRef<{ x: number; y: number } | null>(null);
  const [draftBox, setDraftBox] = useState<{ x: number; y: number; w: number; h: number } | null>(
    null
  );

  const totalBoxes = Object.values(boxesByPage).reduce((sum, arr) => sum + arr.length, 0);

  const handleLoadPdf = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setStatus(null);
    try {
      const bytes = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes.slice(0)) });
      const doc = await loadingTask.promise;
      setPdfBytes(bytes);
      setFileName(file.name);
      setPageCount(doc.numPages);
      setCurrentPage(1);
      setBoxesByPage({});
      await loadingTask.destroy();
    } catch (err) {
      setError(
        err instanceof Error
          ? `PDF লোড করা যায়নি: ${err.message}`
          : 'PDF ফাইল লোড করা যায়নি। পাসওয়ার্ড লক করা থাকলে আগে Unlock করুন।'
      );
    }
  };

  useEffect(() => {
    if (!pdfBytes || pageCount === 0) {
      setPageImage(null);
      return;
    }
    let cancelled = false;
    setLoadingPage(true);
    (async () => {
      try {
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(pdfBytes.slice(0)) });
        const doc = await loadingTask.promise;
        const page = await doc.getPage(currentPage);
        const vp = page.getViewport({ scale: 1.6 });
        const off = document.createElement('canvas');
        off.width = Math.round(vp.width);
        off.height = Math.round(vp.height);
        const ctx = off.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, off.width, off.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas: off }).promise;
        const url = off.toDataURL('image/png');
        await loadingTask.destroy();
        if (cancelled) return;
        const img = new Image();
        img.onload = () => {
          if (!cancelled) setPageImage(img);
        };
        img.src = url;
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'পেজ রেন্ডার করতে সমস্যা হয়েছে।');
        }
      } finally {
        if (!cancelled) setLoadingPage(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [pdfBytes, pageCount, currentPage]);

  useEffect(() => {
    const c = canvasRef.current;
    if (!c || !pageImage) return;
    c.width = pageImage.naturalWidth;
    c.height = pageImage.naturalHeight;
    const ctx = c.getContext('2d')!;
    ctx.clearRect(0, 0, c.width, c.height);
    ctx.drawImage(pageImage, 0, 0);

    const boxes = boxesByPage[currentPage] || [];
    for (const b of boxes) {
      ctx.fillStyle = b.color;
      ctx.fillRect(b.x * c.width, b.y * c.height, b.w * c.width, b.h * c.height);
      if (b.color === '#ffffff') {
        ctx.strokeStyle = '#94a3b8';
        ctx.lineWidth = 2;
        ctx.strokeRect(b.x * c.width, b.y * c.height, b.w * c.width, b.h * c.height);
      }
    }

    if (draftBox) {
      ctx.fillStyle = maskColor === '#000000' ? 'rgba(0,0,0,0.65)' : 'rgba(255,255,255,0.8)';
      ctx.fillRect(
        draftBox.x * c.width,
        draftBox.y * c.height,
        draftBox.w * c.width,
        draftBox.h * c.height
      );
      ctx.strokeStyle = '#f57c00';
      ctx.lineWidth = 3;
      ctx.setLineDash([8, 6]);
      ctx.strokeRect(
        draftBox.x * c.width,
        draftBox.y * c.height,
        draftBox.w * c.width,
        draftBox.h * c.height
      );
      ctx.setLineDash([]);
    }
  }, [pageImage, boxesByPage, currentPage, draftBox, maskColor]);

  const getNormPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const rect = canvasRef.current!.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width)),
      y: Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height)),
    };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canvasRef.current || !pageImage) return;
    canvasRef.current.setPointerCapture(e.pointerId);
    const pt = getNormPoint(e);
    dragStartRef.current = pt;
    setDraftBox({ x: pt.x, y: pt.y, w: 0, h: 0 });
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!dragStartRef.current) return;
    const pt = getNormPoint(e);
    const sx = dragStartRef.current.x;
    const sy = dragStartRef.current.y;
    setDraftBox({
      x: Math.min(sx, pt.x),
      y: Math.min(sy, pt.y),
      w: Math.abs(pt.x - sx),
      h: Math.abs(pt.y - sy),
    });
  };

  const onPointerUp = () => {
    if (!dragStartRef.current) return;
    dragStartRef.current = null;
    if (draftBox && draftBox.w > 0.01 && draftBox.h > 0.008) {
      const box: RedactBox = {
        id: `rx-${Date.now()}-${Math.random()}`,
        ...draftBox,
        color: maskColor,
      };
      setBoxesByPage((prev) => ({
        ...prev,
        [currentPage]: [...(prev[currentPage] || []), box],
      }));
    }
    setDraftBox(null);
  };

  const undoLastBox = () => {
    setBoxesByPage((prev) => {
      const list = prev[currentPage] || [];
      if (list.length === 0) return prev;
      return { ...prev, [currentPage]: list.slice(0, -1) };
    });
  };

  const clearPageBoxes = () => {
    setBoxesByPage((prev) => ({ ...prev, [currentPage]: [] }));
  };

  const handleExport = async () => {
    if (!pdfBytes) return;
    setExporting(true);
    setError(null);
    setStatus(null);
    try {
      const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(pdfBytes.slice(0)) });
      const srcDoc = await loadingTask.promise;
      const outPdf = await PDFDocument.create();
      const scale = dpi / 72;

      for (let p = 1; p <= srcDoc.numPages; p++) {
        const page = await srcDoc.getPage(p);
        const origVp = page.getViewport({ scale: 1 });
        const vp = page.getViewport({ scale });
        const off = document.createElement('canvas');
        off.width = Math.round(vp.width);
        off.height = Math.round(vp.height);
        const ctx = off.getContext('2d')!;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, off.width, off.height);
        await page.render({ canvasContext: ctx, viewport: vp, canvas: off }).promise;

        // Permanently burn redaction rectangles into the rasterized image so underlying text cannot be extracted
        const boxes = boxesByPage[p] || [];
        for (const b of boxes) {
          ctx.fillStyle = b.color;
          ctx.fillRect(b.x * off.width, b.y * off.height, b.w * off.width, b.h * off.height);
        }

        const jpgDataUrl = off.toDataURL('image/jpeg', 0.9);
        const jpgBytes = await fetch(jpgDataUrl).then((r) => r.arrayBuffer());
        const embedded = await outPdf.embedJpg(jpgBytes);
        const newPage = outPdf.addPage([origVp.width, origVp.height]);
        newPage.drawImage(embedded, {
          x: 0,
          y: 0,
          width: origVp.width,
          height: origVp.height,
        });
      }

      await loadingTask.destroy();
      const outBytes = await outPdf.save();
      const base = fileName.replace(/\.pdf$/i, '') || 'document';
      downloadBytes(outBytes, `${base}-redacted.pdf`);
      setStatus(
        `নিরাপদভাবে ${totalBoxes}টি অংশ স্থায়ীভাবে ঢেকে PDF ডাউনলোড হয়েছে (${formatBytes(outBytes.byteLength)})।`
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Export করতে সমস্যা হয়েছে।');
    } finally {
      setExporting(false);
    }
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
        style={{ background: 'linear-gradient(120deg, #0f172a, #334155 55%, #dc2626)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl">🛡️</span>
          <h1 className="text-2xl sm:text-3xl font-bold m-0">
            PDF Redact / গোপন তথ্য লুকানোর টুল
          </h1>
        </div>
        <p className="text-sm sm:text-base text-white/90 m-0">
          Aadhaar, PAN বা ব্যাংক স্টেটমেন্ট শেয়ার করার আগে প্রথম ৮ ডিজিট, মোবাইল নম্বর বা ঠিকানা স্থায়ীভাবে কালো/সাদা বক্স দিয়ে ঢেকে নিরাপদ PDF বানান।
        </p>
      </section>

      <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 space-y-5">
        {!pdfBytes ? (
          <div
            onClick={() => fileInputRef.current?.click()}
            className="border-2 border-dashed border-slate-400/70 hover:border-[#f57c00] hover:bg-[#ff8a00]/5 rounded-[18px] py-12 px-4 text-center cursor-pointer transition-colors"
          >
            <Upload className="w-10 h-10 mx-auto mb-2 text-[#f57c00]" />
            <div className="font-bold text-base">Select PDF to Redact (PDF ফাইল বেছে নিন)</div>
            <div className="text-xs text-[var(--mut)] mt-1">
              ফাইলটি সম্পূর্ণ আপনার ব্রাউজারেই প্রসেস হবে — সার্ভারে আপলোড হবে না
            </div>
            <input
              ref={fileInputRef}
              type="file"
              hidden
              accept="application/pdf,.pdf"
              onChange={(e) => void handleLoadPdf(e.target.files?.[0] || null)}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-[14px] bg-[var(--bg)] border border-[var(--bd)] p-3">
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={currentPage <= 1}
                  onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  className="p-2 rounded-lg border border-[var(--bd)] bg-[var(--card)] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="text-xs sm:text-sm font-bold tabular-nums px-2">
                  Page {currentPage} / {pageCount}
                </span>
                <button
                  type="button"
                  disabled={currentPage >= pageCount}
                  onClick={() => setCurrentPage((p) => Math.min(pageCount, p + 1))}
                  className="p-2 rounded-lg border border-[var(--bd)] bg-[var(--card)] disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>

                <div className="h-5 w-px bg-[var(--bd)] mx-1 hidden sm:block" />

                <button
                  type="button"
                  onClick={() => setMaskColor('#000000')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                    maskColor === '#000000'
                      ? 'bg-black text-white border-black'
                      : 'bg-[var(--card)] border-[var(--bd)]'
                  }`}
                >
                  কালো বক্স
                </button>
                <button
                  type="button"
                  onClick={() => setMaskColor('#ffffff')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                    maskColor === '#ffffff'
                      ? 'bg-white text-slate-900 border-[#f57c00]'
                      : 'bg-[var(--card)] border-[var(--bd)]'
                  }`}
                >
                  সাদা বক্স
                </button>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={dpi}
                  onChange={(e) => setDpi(Number(e.target.value))}
                  className="px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--card)] text-xs font-bold"
                >
                  <option value={140}>140 DPI (Small)</option>
                  <option value={170}>170 DPI (Balanced)</option>
                  <option value={220}>220 DPI (Crisp)</option>
                </select>
                <button
                  type="button"
                  onClick={undoLastBox}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border border-[var(--bd)] bg-[var(--card)] hover:border-[#f57c00] cursor-pointer"
                >
                  <Undo2 className="w-3.5 h-3.5" />
                  Undo
                </button>
                <button
                  type="button"
                  onClick={clearPageBoxes}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border border-[var(--bd)] bg-[var(--card)] hover:border-rose-500 text-rose-600 cursor-pointer"
                >
                  <Eraser className="w-3.5 h-3.5" />
                  Clear Page
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPdfBytes(null);
                    setPageImage(null);
                    setBoxesByPage({});
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border border-[var(--bd)] bg-[var(--card)] text-[var(--mut)] hover:text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  New File
                </button>
              </div>
            </div>

            <div className="rounded-[12px] bg-amber-500/12 border border-amber-500/30 px-4 py-2.5 text-xs font-semibold text-amber-800 dark:text-amber-300 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0" />
              মাউস বা আঙুল টেনে যেকোনো লেখা/নম্বরের উপর বক্স আঁকুন। এক্সপোর্ট করার পর পেজগুলো ছবিতে ফ্ল্যাটেন হয়, তাই ঢাকার নিচের লেখা আর কপি বা সার্চ করা যাবে না।
            </div>

            <div className="rounded-[16px] bg-slate-200/70 dark:bg-slate-900/70 border border-[var(--bd)] p-3 sm:p-5 flex justify-center overflow-auto">
              {loadingPage ? (
                <div className="py-20 flex items-center gap-2 text-sm font-semibold text-[var(--mut)]">
                  <Loader2 className="w-5 h-5 animate-spin text-[#f57c00]" />
                  Loading page {currentPage}...
                </div>
              ) : (
                <canvas
                  ref={canvasRef}
                  onPointerDown={onPointerDown}
                  onPointerMove={onPointerMove}
                  onPointerUp={onPointerUp}
                  onPointerCancel={onPointerUp}
                  className="max-w-full h-auto shadow-lg rounded bg-white cursor-crosshair touch-none"
                  style={{ maxHeight: '72vh' }}
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="text-xs sm:text-sm font-semibold text-[var(--mut)] tabular-nums">
                এই পেজে: {(boxesByPage[currentPage] || []).length}টি বক্স • মোট: {totalBoxes}টি বক্স
              </div>
              <button
                type="button"
                disabled={exporting}
                onClick={handleExport}
                className="inline-flex items-center gap-2 rounded-[10px] px-5 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] disabled:opacity-60 text-white cursor-pointer"
              >
                {exporting ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Flattening &amp; Saving...
                  </>
                ) : (
                  <>
                    <Download className="w-4 h-4" />
                    Download Redacted PDF
                  </>
                )}
              </button>
            </div>
          </div>
        )}

        {error && (
          <div className="rounded-[10px] px-4 py-3 text-sm font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            {error}
          </div>
        )}
        {status && (
          <div className="rounded-[10px] px-4 py-3 text-sm font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
            ✓ {status}
          </div>
        )}

        <PrivacyNote />
      </section>
    </div>
  );
};
