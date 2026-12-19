import React, { useEffect, useState } from 'react';
import { createWorker } from 'tesseract.js';
import { ArrowLeft, Check, Copy, Download, Loader2, Upload } from 'lucide-react';
import { downloadBlob } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface OcrToolPageProps {
  onBack: () => void;
}

export const OcrToolPage: React.FC<OcrToolPageProps> = ({ onBack }) => {
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [lang, setLang] = useState<'eng' | 'ben' | 'ben+eng' | 'hin'>('ben+eng');
  const [preEnhance, setPreEnhance] = useState(true);
  const [progress, setProgress] = useState(0);
  const [status, setStatus] = useState('');
  const [running, setRunning] = useState(false);
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const items = e.clipboardData?.items;
      if (!items) return;
      for (const item of Array.from(items)) {
        if (item.type.startsWith('image/')) {
          const f = item.getAsFile();
          if (f) {
            if (imageUrl) URL.revokeObjectURL(imageUrl);
            setImageFile(f);
            setImageUrl(URL.createObjectURL(f));
            setError(null);
          }
          break;
        }
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [imageUrl]);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    if (imageUrl) URL.revokeObjectURL(imageUrl);
    setImageFile(f);
    setImageUrl(URL.createObjectURL(f));
    setError(null);
    setText('');
  };

  const preprocessImage = async (url: string): Promise<HTMLCanvasElement> => {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const im = new Image();
      im.onload = () => resolve(im);
      im.onerror = reject;
      im.src = url;
    });
    const canvas = document.createElement('canvas');
    const scale = img.width < 1200 ? 1.5 : 1;
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    const ctx = canvas.getContext('2d')!;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    if (preEnhance) {
      const id = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const d = id.data;
      for (let i = 0; i < d.length; i += 4) {
        const lum = 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];
        const v = Math.min(255, Math.max(0, (lum - 128) * 1.45 + 135));
        d[i] = v;
        d[i + 1] = v;
        d[i + 2] = v;
      }
      ctx.putImageData(id, 0, 0);
    }
    return canvas;
  };

  const runOcr = async () => {
    if (!imageUrl || !imageFile) {
      setError('প্রথমে একটি ছবি আপলোড বা পেস্ট করুন (Ctrl+V)।');
      return;
    }
    setRunning(true);
    setError(null);
    setProgress(0);
    setStatus('OCR ইঞ্জিন লোড হচ্ছে...');
    let worker: Awaited<ReturnType<typeof createWorker>> | null = null;
    try {
      const sourceCanvas = await preprocessImage(imageUrl);
      worker = await createWorker(lang, 1, {
        logger: (m) => {
          if (m.status) setStatus(m.status);
          if (typeof m.progress === 'number') setProgress(Math.round(m.progress * 100));
        },
      });
      const result = await worker.recognize(sourceCanvas);
      setText(result.data.text || '');
      setStatus('সম্পন্ন!');
      setProgress(100);
    } catch (err) {
      setError(
        err instanceof Error
          ? `টেক্সট পড়তে সমস্যা হয়েছে: ${err.message}`
          : 'OCR চলাকালীন সমস্যা হয়েছে। ইন্টারনেট সংযোগ চেক করে আবার চেষ্টা করুন।'
      );
    } finally {
      if (worker) {
        await worker.terminate().catch(() => {});
      }
      setRunning(false);
    }
  };

  const copyText = async () => {
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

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
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #2563eb 60%, #7c3aed)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          Image to Text (OCR) — বাংলা ও English
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          ছবি, স্ক্রিনশট বা স্ক্যান করা কাগজ থেকে লেখা বের করে কপি বা `.txt` হিসেবে সেভ করুন (Ctrl+V পেস্ট সাপোর্টেড)
        </p>
      </section>

      <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">ভাষা নির্বাচন করুন</label>
              <select
                value={lang}
                onChange={(e) => setLang(e.target.value as typeof lang)}
                className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              >
                <option value="ben+eng">বাংলা + English</option>
                <option value="ben">শুধু বাংলা</option>
                <option value="eng">শুধু English</option>
                <option value="hin">हिन्दी (Hindi)</option>
              </select>
            </div>
            <label className="flex items-center gap-2 text-xs font-semibold pt-5 cursor-pointer">
              <input
                type="checkbox"
                checked={preEnhance}
                onChange={(e) => setPreEnhance(e.target.checked)}
                className="accent-[#f57c00]"
              />
              স্পষ্টতার জন্য কনট্রাস্ট বাড়ান
            </label>
          </div>

          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--bd)] hover:border-[#f57c00] bg-[var(--bg)] p-6 text-center cursor-pointer">
            {imageUrl ? (
              <img
                src={imageUrl}
                alt="OCR input"
                className="max-h-60 rounded-lg border border-[var(--bd)] bg-white"
              />
            ) : (
              <>
                <Upload className="w-7 h-7 text-[#f57c00] mb-2" />
                <div className="text-sm font-bold">ছবি আপলোড করুন অথবা Ctrl+V দিয়ে পেস্ট করুন</div>
                <div className="text-xs text-[var(--mut)] mt-1">
                  প্রথমবার ব্যবহারের সময় ভাষার মডেল লোড হতে কয়েক সেকেন্ড লাগতে পারে
                </div>
              </>
            )}
            <input type="file" accept="image/*" className="hidden" onChange={handleSelect} />
          </label>

          <button
            type="button"
            disabled={running || !imageUrl}
            onClick={runOcr}
            className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-50"
          >
            {running ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
            {running ? `${status} (${progress}%)` : 'ছবি থেকে লেখা বের করুন'}
          </button>

          {running && (
            <div className="h-2 rounded-full bg-[var(--bg)] overflow-hidden border border-[var(--bd)]">
              <div
                className="h-full bg-[#f57c00] transition-all duration-200"
                style={{ width: `${progress}%` }}
              />
            </div>
          )}

          {error && (
            <div className="rounded-lg px-3 py-2 text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
              {error}
            </div>
          )}
        </div>

        <div className="lg:col-span-7 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-bold m-0">উদ্ধারকৃত লেখা (Editable)</h2>
            <div className="flex gap-2">
              <button
                type="button"
                disabled={!text}
                onClick={copyText}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-bold hover:border-[#f57c00] cursor-pointer disabled:opacity-50"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'কপি হয়েছে' : 'কপি করুন'}
              </button>
              <button
                type="button"
                disabled={!text}
                onClick={() =>
                  downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'ocr-text.txt')
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2a5c] text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Download className="w-3.5 h-3.5" />
                .TXT
              </button>
            </div>
          </div>

          <textarea
            rows={14}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="ছবি থেকে পড়া লেখা এখানে দেখাবে..."
            className="w-full p-4 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm leading-relaxed"
          />

          <div className="text-[11px] text-[var(--mut)] tabular-nums">
            অক্ষর: {text.length} • শব্দ: {text.trim() ? text.trim().split(/\s+/).length : 0}
          </div>
          <PrivacyNote />
        </div>
      </section>
    </div>
  );
};
