import React, { useEffect, useRef, useState } from 'react';
import { BrowserMultiFormatReader } from '@zxing/browser';
import { Crop, ScanLine, X } from 'lucide-react';
import { decodeCanvasSmart, formatNameFromResult } from '../utils/scannerTools';

interface CropScanModalProps {
  imageUrl: string;
  reader: BrowserMultiFormatReader;
  tryInvert: boolean;
  onDecoded: (text: string, format: string) => void;
  onClose: () => void;
}

interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export const CropScanModal: React.FC<CropScanModalProps> = ({
  imageUrl,
  reader,
  tryInvert,
  onDecoded,
  onClose,
}) => {
  const imgRef = useRef<HTMLImageElement | null>(null);
  const startRef = useRef<{ x: number; y: number } | null>(null);
  const [box, setBox] = useState<Box | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const toRel = (e: React.PointerEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(rect.width, e.clientX - rect.left)),
      y: Math.max(0, Math.min(rect.height, e.clientY - rect.top)),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    const p = toRel(e);
    startRef.current = p;
    setBox({ x: p.x, y: p.y, w: 0, h: 0 });
    setMsg(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!startRef.current) return;
    const p = toRel(e);
    const sx = startRef.current.x;
    const sy = startRef.current.y;
    setBox({
      x: Math.min(sx, p.x),
      y: Math.min(sy, p.y),
      w: Math.abs(p.x - sx),
      h: Math.abs(p.y - sy),
    });
  };

  const handlePointerUp = () => {
    startRef.current = null;
  };

  const scanCroppedArea = () => {
    const img = imgRef.current;
    if (!img || !box || box.w < 12 || box.h < 12) {
      setMsg('ছবির ওপর আঙুল বা মাউস টেনে QR/বারকোডের চারপাশে একটি বক্স সিলেক্ট করুন।');
      return;
    }
    setBusy(true);
    setMsg(null);
    try {
      const dispRect = img.getBoundingClientRect();
      const scaleX = img.naturalWidth / dispRect.width;
      const scaleY = img.naturalHeight / dispRect.height;

      const sx = Math.max(0, Math.floor(box.x * scaleX));
      const sy = Math.max(0, Math.floor(box.y * scaleY));
      const sw = Math.min(img.naturalWidth - sx, Math.ceil(box.w * scaleX));
      const sh = Math.min(img.naturalHeight - sy, Math.ceil(box.h * scaleY));

      // Upscale small crops slightly with white quiet zone for sharper decoding
      const targetScale = sw < 280 ? 2.4 : sw < 520 ? 1.5 : 1;
      const pad = 28;
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(sw * targetScale) + pad * 2;
      canvas.height = Math.round(sh * targetScale) + pad * 2;
      const ctx = canvas.getContext('2d')!;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(img, sx, sy, sw, sh, pad, pad, Math.round(sw * targetScale), Math.round(sh * targetScale));

      const result = decodeCanvasSmart(reader, canvas, tryInvert);
      if (result) {
        onDecoded(result.getText(), formatNameFromResult(result));
        onClose();
      } else {
        setMsg('সিলেক্ট করা অংশে কোনো স্পষ্ট QR/বারকোড পাওয়া যায়নি। একটু বেশি জায়গা (সাদা বর্ডারসহ) নিয়ে আবার চেষ্টা করুন।');
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Crop to scan QR or barcode"
      className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-xs flex items-center justify-center p-3 sm:p-6"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-4 sm:p-5 space-y-3 shadow-2xl max-h-[92vh] overflow-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-bold text-sm sm:text-base">
            <Crop className="w-4 h-4 text-[#f57c00]" />
            Crop-to-Scan (ছোট বা কোণের QR সিলেক্ট করুন)
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="text-xs text-[var(--mut)]">
          ছবির ওপর টেনে QR কোড বা বারকোড (পাশের সাদা বর্ডারসহ) ঘিরে নিন, তারপর <strong>Scan Selected Area</strong> ক্লিক করুন।
        </div>

        <div className="flex justify-center bg-slate-900 rounded-xl p-2 overflow-hidden">
          <div
            className="relative inline-block select-none touch-none cursor-crosshair max-w-full"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
          >
            <img
              ref={imgRef}
              src={imageUrl}
              alt="Crop preview"
              draggable={false}
              className="block max-h-[55vh] max-w-full w-auto rounded"
            />
            {box && box.w > 4 && box.h > 4 && (
              <div
                style={{
                  left: `${box.x}px`,
                  top: `${box.y}px`,
                  width: `${box.w}px`,
                  height: `${box.h}px`,
                }}
                className="absolute border-2 border-[#ffb347] bg-[#f57c00]/15 shadow-[0_0_0_9999px_rgba(2,6,23,0.45)] pointer-events-none"
              />
            )}
          </div>
        </div>

        {msg && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 px-3 py-2 text-xs font-semibold text-amber-800 dark:text-amber-300">
            {msg}
          </div>
        )}

        <div className="flex flex-wrap justify-end gap-2">
          <button
            type="button"
            onClick={() => {
              setBox(null);
              setMsg(null);
            }}
            className="px-3.5 py-2 rounded-[10px] text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
          >
            Reset Box
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={scanCroppedArea}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-[10px] text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-60"
          >
            <ScanLine className="w-4 h-4" />
            {busy ? 'স্ক্যান হচ্ছে...' : 'Scan Selected Area'}
          </button>
        </div>
      </div>
    </div>
  );
};
