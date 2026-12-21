import React, { useState } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { ArrowLeft, CheckCircle2, Upload, XCircle } from 'lucide-react';
import { formatBytes, loadImageFromFile } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

interface ExamValidatorPageProps {
  onBack: () => void;
}

interface PresetRule {
  id: string;
  label: string;
  kind: 'image' | 'pdf';
  formats: string[];
  minKB: number;
  maxKB: number;
  reqW?: number;
  reqH?: number;
  tolRatio?: number;
  maxPages?: number;
  note: string;
}

const PRESETS: PresetRule[] = [
  { id: 'ssc-photo', label: 'SSC Photo (200×230 / 3.5×4.5)', kind: 'image', formats: ['image/jpeg'], minKB: 20, maxKB: 50, reqW: 200, reqH: 230, tolRatio: 0.12, note: 'JPG • 20–50 KB • Portrait (3.5×4.5 cm)' },
  { id: 'ssc-sign', label: 'SSC Signature (140×60)', kind: 'image', formats: ['image/jpeg'], minKB: 10, maxKB: 20, reqW: 140, reqH: 60, tolRatio: 0.25, note: 'JPG • 10–20 KB • Wide landscape' },
  { id: 'wbpsc-photo', label: 'WBPSC Photo', kind: 'image', formats: ['image/jpeg'], minKB: 20, maxKB: 100, reqW: 138, reqH: 177, tolRatio: 0.15, note: 'JPG • 20–100 KB • 3.5×4.5 cm ratio' },
  { id: 'wbpsc-sign', label: 'WBPSC Signature', kind: 'image', formats: ['image/jpeg'], minKB: 10, maxKB: 20, reqW: 140, reqH: 60, tolRatio: 0.3, note: 'JPG • 10–20 KB • White background' },
  { id: 'pan-photo', label: 'PAN Card Photo (213×213)', kind: 'image', formats: ['image/jpeg'], minKB: 10, maxKB: 50, reqW: 213, reqH: 213, tolRatio: 0.08, note: 'JPG • Square 1:1 • ≤ 50 KB' },
  { id: 'pan-sign', label: 'PAN Card Signature', kind: 'image', formats: ['image/jpeg'], minKB: 5, maxKB: 50, reqW: 400, reqH: 200, tolRatio: 0.35, note: 'JPG • Landscape • ≤ 50 KB' },
  { id: 'passport-photo', label: 'Passport Photo (35×45 mm)', kind: 'image', formats: ['image/jpeg', 'image/png'], minKB: 20, maxKB: 300, reqW: 413, reqH: 531, tolRatio: 0.08, note: 'JPG/PNG • 35×45 mm ratio • 300 DPI ideal' },
  { id: 'doc-pdf', label: 'Govt Form Document PDF (≤ 2 MB)', kind: 'pdf', formats: ['application/pdf'], minKB: 5, maxKB: 2048, maxPages: 20, note: 'PDF • ≤ 2 MB • Up to 20 pages' },
  { id: 'doc-pdf-300', label: 'PAN / Portal Upload PDF (≤ 300 KB)', kind: 'pdf', formats: ['application/pdf'], minKB: 5, maxKB: 300, maxPages: 10, note: 'PDF • ≤ 300 KB • Strict portal limit' },
];

interface CheckItem {
  label: string;
  actual: string;
  expected: string;
  pass: boolean;
  tip?: string;
}

export const ExamValidatorPage: React.FC<ExamValidatorPageProps> = ({ onBack }) => {
  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [fileName, setFileName] = useState('');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [checks, setChecks] = useState<CheckItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const preset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];

  const handleValidate = async (file: File | null) => {
    if (!file) return;
    setError(null);
    setFileName(file.name);
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setPreviewUrl(null);

    const kb = file.size / 1024;
    const list: CheckItem[] = [];

    // 1. Format check
    const fmtOk =
      preset.formats.includes(file.type) ||
      (preset.kind === 'pdf' && file.name.toLowerCase().endsWith('.pdf'));
    list.push({
      label: 'File Format',
      actual: file.type || file.name.split('.').pop() || 'Unknown',
      expected: preset.formats.map((f) => f.split('/')[1].toUpperCase()).join(' / '),
      pass: fmtOk,
      tip: fmtOk ? undefined : 'Image Tools থেকে সঠিক JPG/PDF ফরম্যাটে কনভার্ট করুন।',
    });

    // 2. File size check
    const sizeOk = kb >= preset.minKB && kb <= preset.maxKB;
    list.push({
      label: 'File Size',
      actual: `${kb.toFixed(1)} KB (${formatBytes(file.size)})`,
      expected: `${preset.minKB}–${preset.maxKB} KB`,
      pass: sizeOk,
      tip: sizeOk
        ? undefined
        : kb > preset.maxKB
          ? 'ফাইল বড়! Compress PDF বা Photo+Sign Size টুল দিয়ে KB কমান।'
          : 'ফাইল খুব ছোট! সামান্য বেশি কোয়ালিটিতে সেভ করুন।',
    });

    try {
      if (file.type.startsWith('image/')) {
        const url = URL.createObjectURL(file);
        setPreviewUrl(url);
        const img = await loadImageFromFile(file);
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (preset.reqW && preset.reqH) {
          const actualRatio = w / h;
          const targetRatio = preset.reqW / preset.reqH;
          const diff = Math.abs(actualRatio - targetRatio) / targetRatio;
          const ratioOk = diff <= (preset.tolRatio ?? 0.15);
          list.push({
            label: 'Dimensions & Aspect Ratio',
            actual: `${w} × ${h} px (ratio ${actualRatio.toFixed(2)})`,
            expected: `~${preset.reqW} × ${preset.reqH} px (ratio ${targetRatio.toFixed(2)})`,
            pass: ratioOk,
            tip: ratioOk ? undefined : 'Photo+Signature Size টুলে গিয়ে সঠিক অনুপাতে ক্রপ করুন।',
          });
        }
      } else if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
        const bytes = await file.arrayBuffer();
        const loadingTask = pdfjsLib.getDocument({ data: new Uint8Array(bytes.slice(0)) });
        const doc = await loadingTask.promise;
        const pages = doc.numPages;
        const maxP = preset.maxPages ?? 50;
        list.push({
          label: 'PDF Page Count',
          actual: `${pages} page(s)`,
          expected: `≤ ${maxP} pages`,
          pass: pages <= maxP,
          tip: pages <= maxP ? undefined : 'Delete Pages / Split PDF দিয়ে পেজ সংখ্যা কমান।',
        });
        await loadingTask.destroy();
      }
      setChecks(list);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'ফাইলটি যাচাই করা যায়নি।');
    }
  };

  const allPassed = checks.length > 0 && checks.every((c) => c.pass);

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
        style={{ background: 'linear-gradient(120deg, #065f46, #0f2a5c 60%, #4f46e5)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl">✅</span>
          <h1 className="text-2xl sm:text-3xl font-bold m-0">
            Exam Photo / PDF Auto-Validator
          </h1>
        </div>
        <p className="text-sm sm:text-base text-white/95 m-0">
          ফর্ম ফিলাপে আপলোডের আগেই দেখে নিন আপনার ফটো, সিগনেচার বা PDF-টি SSC, WBPSC, PAN বা সরকারি পোর্টালের নিয়ম মেনে তৈরি হয়েছে কি না।
        </p>
      </section>

      <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 space-y-5">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-end">
          <div>
            <label className="block text-xs font-bold mb-1.5">পরীক্ষা / পোর্টালের নিয়ম বেছে নিন</label>
            <select
              value={presetId}
              onChange={(e) => {
                setPresetId(e.target.value);
                setChecks([]);
              }}
              className="w-full px-3 py-2.5 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold"
            >
              {PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
            <div className="text-xs text-[var(--mut)] mt-1.5">প্রয়োজনীয় নিয়ম: {preset.note}</div>
          </div>

          <label className="border-2 border-dashed border-slate-400/70 hover:border-[#f57c00] rounded-[14px] py-4 px-4 text-center cursor-pointer block">
            <Upload className="w-6 h-6 mx-auto mb-1 text-[#f57c00]" />
            <span className="text-sm font-bold">
              {preset.kind === 'pdf' ? 'PDF ফাইল আপলোড করে যাচাই করুন' : 'ফটো বা সিগনেচার আপলোড করুন'}
            </span>
            <input
              type="file"
              hidden
              accept={preset.kind === 'pdf' ? 'application/pdf,.pdf' : 'image/*'}
              onChange={(e) => void handleValidate(e.target.files?.[0] || null)}
            />
          </label>
        </div>

        {error && (
          <div className="rounded-[10px] px-4 py-3 text-sm font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            {error}
          </div>
        )}

        {checks.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-start">
            <div className="lg:col-span-2 space-y-3">
              <div
                className={`rounded-[14px] px-4 py-3 text-sm font-bold border ${
                  allPassed
                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border-emerald-500/35'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/35'
                }`}
              >
                {allPassed
                  ? `✅ দারুণ! "${fileName}" আপলোডের জন্য সম্পূর্ণ উপযুক্ত।`
                  : `❌ "${fileName}"-এ কিছু সমস্যা পাওয়া গেছে — নিচের টিপস দেখে ঠিক করে নিন।`}
              </div>

              {checks.map((c, i) => (
                <div
                  key={i}
                  className="rounded-[12px] bg-[var(--bg)] border border-[var(--bd)] p-3.5 flex items-start gap-3"
                >
                  {c.pass ? (
                    <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
                  )}
                  <div className="text-xs sm:text-sm space-y-0.5">
                    <div className="font-bold">{c.label}</div>
                    <div className="text-[var(--mut)] tabular-nums">
                      পাওয়া গেছে: <strong className="text-[var(--tx)]">{c.actual}</strong> • প্রয়োজন:{' '}
                      {c.expected}
                    </div>
                    {c.tip && <div className="text-amber-700 dark:text-amber-300 font-semibold">💡 {c.tip}</div>}
                  </div>
                </div>
              ))}
            </div>

            {previewUrl && (
              <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-3 space-y-2 text-center">
                <div className="text-xs font-bold text-[var(--mut)]">File Preview</div>
                <img
                  src={previewUrl}
                  alt="Validated upload"
                  className="max-w-full max-h-[260px] mx-auto rounded border border-slate-300 bg-white object-contain"
                />
              </div>
            )}
          </div>
        )}

        <PrivacyNote />
      </section>
    </div>
  );
};
