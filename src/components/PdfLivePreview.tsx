import React, { useEffect, useState } from 'react';
import { Eye, FileCheck2, Lock, Unlock } from 'lucide-react';
import { renderPdfThumbnails } from '../utils/pdfUtils';
import { formatBytes } from '../utils/download';
import { TargetOrientation, TargetPageSize } from '../utils/pdfLayout';

interface PdfLivePreviewProps {
  toolId: string;
  pdfFiles: { id: string; name: string; size: number; bytes: ArrayBuffer; pageCount: number }[];
  imageFiles: { id: string; file: File; previewUrl: string }[];
  thumbs: string[];
  // Options
  wmText: string;
  wmOpacity: number;
  wmSize: number;
  wmRotation: number;
  wmColor: string;
  pageNumPosition: 'bottom-center' | 'bottom-right' | 'bottom-left' | 'top-center' | 'top-right';
  pageNumStart: number;
  pageNumFormat: 'number' | 'page-n' | 'n-of-total';
  pageNumSize: number;
  cropTop: number;
  cropRight: number;
  cropBottom: number;
  cropLeft: number;
  rotateAngle: 90 | 180 | 270;
  sigMode: 'draw' | 'type';
  sigTyped: string;
  sigPos: 'bottom-right' | 'bottom-left' | 'bottom-center';
  sigPageNum: number;
  imgPdfSize: 'a4' | 'letter' | 'fit';
  imgPdfOrient: 'portrait' | 'landscape' | 'auto';
  imgPdfMargin: number;
  targetSize: TargetPageSize;
  targetOrient: TargetOrientation;
  layoutMargin: number;
  layoutBorder: boolean;
  nupCount: 2 | 4;
  nupOrient: 'portrait' | 'landscape';
  compressLevel: 'balanced' | 'lossless' | 'strong';
  splitMode: 'range' | 'every-page' | 'chunk';
  rangeInput: string;
  chunkSize: number;
  pdfPassword: string;
  unlockDpi: number;
  metaTitle?: string;
  metaAuthor?: string;
  metaSubject?: string;
  metaKeywords?: string;
  metaCreator?: string;
  metaProducer?: string;
}

const SHEET_RATIO: Record<TargetPageSize, [number, number]> = {
  a4: [210, 297],
  legal: [216, 356],
  letter: [216, 279],
};

function formatPageLabel(format: 'number' | 'page-n' | 'n-of-total', num: number, total: number) {
  if (format === 'page-n') return `Page ${num}`;
  if (format === 'n-of-total') return `${num} / ${total}`;
  return String(num);
}

export const PdfLivePreview: React.FC<PdfLivePreviewProps> = (props) => {
  const { toolId, pdfFiles, imageFiles, thumbs } = props;
  const [localThumbs, setLocalThumbs] = useState<string[]>([]);

  const needsLocalPreview =
    (toolId === 'pdf-page-size' || toolId === 'pdf-nup') && pdfFiles.length > 0;

  useEffect(() => {
    if (!needsLocalPreview) {
      setLocalThumbs([]);
      return;
    }
    let cancelled = false;
    const maxPages = toolId === 'pdf-nup' ? 4 : 1;
    renderPdfThumbnails(pdfFiles[0].bytes, 0.5, maxPages)
      .then((res) => {
        if (!cancelled) setLocalThumbs(res);
      })
      .catch(() => {
        if (!cancelled) setLocalThumbs([]);
      });
    return () => {
      cancelled = true;
    };
  }, [needsLocalPreview, toolId, pdfFiles]);

  // Skip tools that already render their own dedicated preview
  if (toolId === 'xerox-pdf' || toolId === 'organize-pdf' || toolId === 'pdf-to-jpg') {
    return null;
  }

  if (toolId === 'jpg-to-pdf') {
    if (imageFiles.length === 0) return null;
    const first = imageFiles[0];
    const [bw, bh] = props.imgPdfSize === 'letter' ? SHEET_RATIO.letter : SHEET_RATIO.a4;
    const isLand = props.imgPdfOrient === 'landscape';
    const aspect = props.imgPdfSize === 'fit' ? undefined : isLand ? `${bh}/${bw}` : `${bw}/${bh}`;
    const padPx = Math.min(28, Math.round(props.imgPdfMargin * 0.45));

    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            লাইভ প্রিভিউ — Page 1 of {imageFiles.length}
          </span>
          <span className="uppercase">{props.imgPdfSize} • {props.imgPdfOrient}</span>
        </div>
        <div className="flex justify-center">
          <div
            style={{ aspectRatio: aspect, padding: `${padPx}px` }}
            className="w-full max-w-[260px] bg-white border border-slate-300 shadow-sm rounded flex items-center justify-center overflow-hidden"
          >
            <img
              src={first.previewUrl}
              alt="JPG to PDF preview"
              className="max-w-full max-h-full object-contain"
            />
          </div>
        </div>
      </div>
    );
  }

  if (pdfFiles.length === 0) return null;
  const mainPdf = pdfFiles[0];
  const firstThumb = thumbs[0] || localThumbs[0] || null;

  // Watermark live preview
  if (toolId === 'add-watermark' && firstThumb) {
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            লাইভ ওয়াটারমার্ক প্রিভিউ (Page 1)
          </span>
          <span className="tabular-nums">{Math.round(props.wmOpacity * 100)}% • {props.wmRotation}°</span>
        </div>
        <div className="flex justify-center">
          <div className="relative w-full max-w-[290px] bg-white border border-slate-300 shadow-sm rounded overflow-hidden">
            <img src={firstThumb} alt="Page 1" className="w-full block" />
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none overflow-hidden">
              <span
                style={{
                  color: props.wmColor,
                  opacity: props.wmOpacity,
                  transform: `rotate(${props.wmRotation}deg)`,
                  fontSize: `${Math.max(12, Math.round(props.wmSize * 0.42))}px`,
                }}
                className="font-bold text-center whitespace-nowrap select-none px-2"
              >
                {props.wmText || 'WATERMARK'}
              </span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Page numbers live preview
  if (toolId === 'add-page-numbers' && firstThumb) {
    const posCls: Record<typeof props.pageNumPosition, string> = {
      'bottom-center': 'bottom-2 left-1/2 -translate-x-1/2',
      'bottom-right': 'bottom-2 right-3',
      'bottom-left': 'bottom-2 left-3',
      'top-center': 'top-2 left-1/2 -translate-x-1/2',
      'top-right': 'top-2 right-3',
    };
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            লাইভ পেজ নম্বর প্রিভিউ (Page 1)
          </span>
          <span>{props.pageNumPosition}</span>
        </div>
        <div className="flex justify-center">
          <div className="relative w-full max-w-[290px] bg-white border border-slate-300 shadow-sm rounded overflow-hidden">
            <img src={firstThumb} alt="Page 1" className="w-full block" />
            <span
              style={{ fontSize: `${Math.max(9, Math.round(props.pageNumSize * 0.8))}px` }}
              className={`absolute ${posCls[props.pageNumPosition]} font-bold text-[#0f2a5c] bg-white/80 px-1.5 py-0.5 rounded`}
            >
              {formatPageLabel(props.pageNumFormat, props.pageNumStart, mainPdf.pageCount)}
            </span>
          </div>
        </div>
      </div>
    );
  }

  // Crop PDF live preview
  if (toolId === 'crop-pdf' && firstThumb) {
    const tPct = Math.min(35, props.cropTop / 6);
    const rPct = Math.min(35, props.cropRight / 6);
    const bPct = Math.min(35, props.cropBottom / 6);
    const lPct = Math.min(35, props.cropLeft / 6);
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            লাইভ ক্রপ এরিয়া প্রিভিউ (লাল অংশ বাদ যাবে)
          </span>
        </div>
        <div className="flex justify-center">
          <div className="relative w-full max-w-[290px] bg-white border border-slate-300 shadow-sm rounded overflow-hidden">
            <img src={firstThumb} alt="Page 1" className="w-full block" />
            <div
              style={{
                top: `${tPct}%`,
                right: `${rPct}%`,
                bottom: `${bPct}%`,
                left: `${lPct}%`,
                boxShadow: '0 0 0 999px rgba(225, 29, 72, 0.25)',
              }}
              className="absolute border-2 border-dashed border-rose-600 pointer-events-none"
            />
          </div>
        </div>
      </div>
    );
  }

  // Rotate PDF live preview
  if (toolId === 'rotate-pdf' && firstThumb) {
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            লাইভ রোটেশন প্রিভিউ (Page 1 → {props.rotateAngle}°)
          </span>
        </div>
        <div className="flex justify-center py-6">
          <div className="w-44 bg-white border border-slate-300 shadow-sm rounded p-1 transition-transform duration-200" style={{ transform: `rotate(${props.rotateAngle}deg)` }}>
            <img src={firstThumb} alt="Rotated preview" className="w-full block" />
          </div>
        </div>
      </div>
    );
  }

  // Sign PDF live preview
  if (toolId === 'sign-pdf' && firstThumb) {
    const posCls =
      props.sigPos === 'bottom-left'
        ? 'bottom-3 left-3'
        : props.sigPos === 'bottom-center'
          ? 'bottom-3 left-1/2 -translate-x-1/2'
          : 'bottom-3 right-3';
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            সিগনেচার প্লেসমেন্ট প্রিভিউ (Page {props.sigPageNum})
          </span>
        </div>
        <div className="flex justify-center">
          <div className="relative w-full max-w-[290px] bg-white border border-slate-300 shadow-sm rounded overflow-hidden">
            <img src={thumbs[props.sigPageNum - 1] || firstThumb} alt="Sign preview" className="w-full block" />
            <div className={`absolute ${posCls} px-2 py-1 rounded border border-dashed border-[#0f2a5c] bg-white/85 text-[#0f2a5c] text-xs italic font-bold`}>
              {props.sigMode === 'type' ? props.sigTyped || 'Signature' : 'Drawn Signature'}
            </div>
          </div>
        </div>
      </div>
    );
  }

  // PDF Page Size live sheet preview
  if (toolId === 'pdf-page-size') {
    const [bw, bh] = SHEET_RATIO[props.targetSize];
    const isLand = props.targetOrient === 'landscape';
    const aspect = isLand ? `${bh}/${bw}` : `${bw}/${bh}`;
    const pad = Math.round(props.layoutMargin * 0.45);
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            লাইভ পেজ সাইজ প্রিভিউ ({props.targetSize.toUpperCase()} • {props.targetOrient})
          </span>
          <span className="tabular-nums">{mainPdf.pageCount} pages</span>
        </div>
        <div className="flex justify-center">
          <div
            style={{ aspectRatio: aspect, padding: `${pad}px` }}
            className="w-full max-w-[260px] bg-white border border-slate-300 shadow-sm rounded flex items-center justify-center"
          >
            {localThumbs[0] ? (
              <img
                src={localThumbs[0]}
                alt="Scaled page"
                className={`max-w-full max-h-full object-contain ${props.layoutBorder ? 'border border-slate-400' : ''}`}
              />
            ) : (
              <div className="w-full h-full border border-dashed border-slate-300 grid place-items-center text-[11px] text-slate-400">
                Loading preview...
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // PDF 2-in-1 / 4-in-1 live sheet preview
  if (toolId === 'pdf-nup') {
    const [bw, bh] = SHEET_RATIO[props.targetSize];
    const isLand = props.nupOrient === 'landscape';
    const aspect = isLand ? `${bh}/${bw}` : `${bw}/${bh}`;
    const pad = Math.round(props.layoutMargin * 0.4);
    const gridCls =
      props.nupCount === 2
        ? isLand
          ? 'grid-cols-2 grid-rows-1'
          : 'grid-cols-1 grid-rows-2'
        : 'grid-cols-2 grid-rows-2';
    const slots = Array.from({ length: props.nupCount }, (_, i) => i);
    const totalOutSheets = Math.ceil(mainPdf.pageCount / props.nupCount);

    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            লাইভ {props.nupCount}-in-1 শিট প্রিভিউ (Sheet 1 of {totalOutSheets})
          </span>
          <span className="uppercase">{props.targetSize} • {props.nupOrient}</span>
        </div>
        <div className="flex justify-center">
          <div
            style={{ aspectRatio: aspect, padding: `${pad}px` }}
            className={`w-full max-w-[340px] bg-white border border-slate-300 shadow-sm rounded grid ${gridCls} gap-2`}
          >
            {slots.map((s) => (
              <div
                key={s}
                className={`flex items-center justify-center overflow-hidden bg-slate-50 ${
                  props.layoutBorder ? 'border border-slate-400' : ''
                }`}
              >
                {localThumbs[s] ? (
                  <img src={localThumbs[s]} alt={`Slot ${s + 1}`} className="max-w-full max-h-full object-contain" />
                ) : (
                  <span className="text-[10px] text-slate-400 font-semibold">
                    {s < mainPdf.pageCount ? `Page ${s + 1}` : 'Empty'}
                  </span>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Merge PDF visual summary
  if (toolId === 'merge-pdf') {
    const totalPages = pdfFiles.reduce((sum, f) => sum + f.pageCount, 0);
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2">
        <div className="text-xs font-bold text-[var(--mut)] inline-flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
          মার্জ আউটপুট প্রিভিউ ({pdfFiles.length}টি ফাইল → মোট {totalPages} পেজ)
        </div>
        <div className="flex flex-wrap gap-2">
          {pdfFiles.map((f, i) => (
            <div key={f.id} className="px-3 py-1.5 rounded-lg bg-[var(--card)] border border-[var(--bd)] text-xs font-semibold">
              {i + 1}. {f.name.slice(0, 22)} ({f.pageCount}p)
            </div>
          ))}
        </div>
      </div>
    );
  }

  // Output summary previews for split / compress / protect / unlock
  if (toolId === 'protect-pdf') {
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 flex items-center gap-3 text-xs sm:text-sm">
        <Lock className="w-6 h-6 text-[#0f2a5c] dark:text-[#ffb347] shrink-0" />
        <div>
          <div className="font-bold text-[var(--tx)]">
            {mainPdf.name.replace(/\.pdf$/i, '')}-protected.pdf
          </div>
          <div className="text-[var(--mut)] tabular-nums">
            {mainPdf.pageCount} pages • {formatBytes(mainPdf.size)} • 128-bit Password Lock {props.pdfPassword ? '(Ready)' : '(পাসওয়ার্ড দিন)'}
          </div>
        </div>
      </div>
    );
  }

  if (toolId === 'unlock-pdf') {
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 flex items-center gap-3 text-xs sm:text-sm">
        <Unlock className="w-6 h-6 text-emerald-600 shrink-0" />
        <div>
          <div className="font-bold text-[var(--tx)]">
            {mainPdf.name.replace(/\.pdf$/i, '')}-unlocked.pdf
          </div>
          <div className="text-[var(--mut)] tabular-nums">
            Output Quality: {props.unlockDpi} DPI • Print-Ready Unlocked Copy
          </div>
        </div>
      </div>
    );
  }

  if (toolId === 'compress-pdf' || toolId === 'split-pdf') {
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 flex items-center gap-3 text-xs sm:text-sm">
        <FileCheck2 className="w-6 h-6 text-[#f57c00] shrink-0" />
        <div>
          <div className="font-bold text-[var(--tx)]">
            {toolId === 'compress-pdf'
              ? `Compress Mode: ${props.compressLevel.toUpperCase()}`
              : `Split Mode: ${props.splitMode === 'range' ? `Range (${props.rangeInput})` : props.splitMode === 'every-page' ? `${mainPdf.pageCount} Separate PDFs` : `${props.chunkSize} pages each`}`}
          </div>
          <div className="text-[var(--mut)] tabular-nums">
            Original: {mainPdf.pageCount} pages • {formatBytes(mainPdf.size)}
          </div>
        </div>
      </div>
    );
  }

  if (toolId === 'pdf-metadata') {
    const entries: [string, string][] = [
      ['Title', props.metaTitle || ''],
      ['Author', props.metaAuthor || ''],
      ['Subject', props.metaSubject || ''],
      ['Keywords', props.metaKeywords || ''],
      ['Creator', props.metaCreator || ''],
      ['Producer', props.metaProducer || ''],
    ];
    return (
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5">
        <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
          <span className="inline-flex items-center gap-1.5">
            <Eye className="w-3.5 h-3.5 text-[#f57c00]" />
            লাইভ মেটাডেটা প্রিভিউ (Output Properties)
          </span>
          <span className="tabular-nums">{mainPdf.pageCount} pages</span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          {entries.map(([label, val]) => (
            <div
              key={label}
              className="rounded-lg bg-[var(--card)] border border-[var(--bd)] px-3 py-2 flex items-center justify-between gap-2"
            >
              <span className="font-bold text-[var(--mut)] shrink-0">{label}:</span>
              <span className={`truncate font-semibold ${val.trim() ? 'text-[var(--tx)]' : 'text-[var(--mut)] italic'}`}>
                {val.trim() || '(Empty / Cleared)'}
              </span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
};
