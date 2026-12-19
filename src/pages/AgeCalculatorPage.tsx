import React, { useMemo, useState } from 'react';
import { ArrowLeft, Calendar, CheckCircle2, Copy, RotateCcw, XCircle } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface AgeCalculatorPageProps {
  onBack: () => void;
}

interface ExamPreset {
  id: string;
  label: string;
  minAge: number;
  maxAge: number;
  defaultCutoff: string;
  note: string;
}

const EXAM_PRESETS: ExamPreset[] = [
  { id: 'ssc-cgl', label: 'SSC CGL', minAge: 18, maxAge: 30, defaultCutoff: '2026-08-01', note: 'সাধারণত ১৮–৩০ বছর (পদভেদে ৩২ বছর)' },
  { id: 'ssc-chsl', label: 'SSC CHSL / MTS', minAge: 18, maxAge: 27, defaultCutoff: '2026-08-01', note: '১৮–২৫ / ১৮–২৭ বছর' },
  { id: 'wbpsc-clerk', label: 'WBPSC Clerkship', minAge: 18, maxAge: 40, defaultCutoff: '2026-01-01', note: '১৮–৪০ বছর' },
  { id: 'wbp-const', label: 'WB Police Constable', minAge: 18, maxAge: 30, defaultCutoff: '2026-01-01', note: '১৮–৩০ বছর' },
  { id: 'rail-ntpc', label: 'Railway NTPC / Gr-D', minAge: 18, maxAge: 33, defaultCutoff: '2026-07-01', note: '১৮–৩৩ / ৩৬ বছর' },
  { id: 'bank-po', label: 'Bank PO / Clerk', minAge: 20, maxAge: 30, defaultCutoff: '2026-08-01', note: '২০–৩০ বছর (Clerk: ২০–২৮)' },
  { id: 'primary-tet', label: 'Primary / School TET', minAge: 18, maxAge: 40, defaultCutoff: '2026-01-01', note: 'সাধারণত ১৮–৪০ বছর' },
];

const CATEGORIES = [
  { id: 'ur', label: 'General / UR', relaxation: 0 },
  { id: 'obc', label: 'OBC (+3 yrs)', relaxation: 3 },
  { id: 'sc-st', label: 'SC / ST (+5 yrs)', relaxation: 5 },
  { id: 'pwbd', label: 'PwBD (+10 yrs)', relaxation: 10 },
  { id: 'pwbd-obc', label: 'PwBD + OBC (+13 yrs)', relaxation: 13 },
  { id: 'pwbd-scst', label: 'PwBD + SC/ST (+15 yrs)', relaxation: 15 },
];

function formatDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseLocalDate(str: string): Date | null {
  const match = str.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match) return null;
  const d = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
  return Number.isNaN(d.getTime()) ? null : d;
}

function calcExactDiff(dob: Date, cutoff: Date) {
  let years = cutoff.getFullYear() - dob.getFullYear();
  let months = cutoff.getMonth() - dob.getMonth();
  let days = cutoff.getDate() - dob.getDate();

  if (days < 0) {
    const prevMonthLastDay = new Date(cutoff.getFullYear(), cutoff.getMonth(), 0).getDate();
    days += prevMonthLastDay;
    months -= 1;
  }
  if (months < 0) {
    months += 12;
    years -= 1;
  }

  const totalMs = cutoff.getTime() - dob.getTime();
  const totalDays = Math.floor(totalMs / 86400000);
  const totalWeeks = Math.floor(totalDays / 7);
  const totalMonths = years * 12 + months;

  // Next birthday countdown relative to cutoff
  let nextBday = new Date(cutoff.getFullYear(), dob.getMonth(), dob.getDate());
  if (nextBday < cutoff) {
    nextBday = new Date(cutoff.getFullYear() + 1, dob.getMonth(), dob.getDate());
  }
  const daysToNextBday = Math.ceil((nextBday.getTime() - cutoff.getTime()) / 86400000);

  const weekday = dob.toLocaleDateString('en-IN', { weekday: 'long' });

  return {
    years,
    months,
    days,
    totalDays,
    totalWeeks,
    totalMonths,
    daysToNextBday,
    weekday,
  };
}

export const AgeCalculatorPage: React.FC<AgeCalculatorPageProps> = ({ onBack }) => {
  const { t } = useLanguage();
  const [dobStr, setDobStr] = useState('2000-05-15');
  const [cutoffStr, setCutoffStr] = useState(() => formatDateInput(new Date()));
  const [selectedPresetId, setSelectedPresetId] = useState<string>('ssc-cgl');
  const [minAge, setMinAge] = useState<number>(18);
  const [maxAge, setMaxAge] = useState<number>(30);
  const [categoryId, setCategoryId] = useState<string>('ur');
  const [copied, setCopied] = useState(false);

  const activeCategory = CATEGORIES.find((c) => c.id === categoryId) || CATEGORIES[0];
  const effectiveMaxAge = maxAge + activeCategory.relaxation;

  const result = useMemo(() => {
    const dob = parseLocalDate(dobStr);
    const cutoff = parseLocalDate(cutoffStr);
    if (!dob || !cutoff) return { error: 'সঠিক জন্মতারিখ ও কাট-অফ তারিখ দিন।' };
    if (dob > cutoff) return { error: 'জন্মতারিখ অবশ্যই কাট-অফ তারিখের আগে হতে হবে।' };

    const diff = calcExactDiff(dob, cutoff);
    const minDateAllowed = new Date(
      cutoff.getFullYear() - minAge,
      cutoff.getMonth(),
      cutoff.getDate()
    );
    const maxDateAllowed = new Date(
      cutoff.getFullYear() - effectiveMaxAge,
      cutoff.getMonth(),
      cutoff.getDate()
    );

    const isTooYoung = dob > minDateAllowed;
    const isTooOld = dob < maxDateAllowed;
    const eligible = !isTooYoung && !isTooOld;

    return {
      diff,
      eligible,
      isTooYoung,
      isTooOld,
      minDateAllowed,
      maxDateAllowed,
    };
  }, [cutoffStr, dobStr, effectiveMaxAge, minAge]);

  const applyPreset = (preset: ExamPreset) => {
    setSelectedPresetId(preset.id);
    setMinAge(preset.minAge);
    setMaxAge(preset.maxAge);
    setCutoffStr(preset.defaultCutoff);
  };

  const handleCopySummary = async () => {
    if (!result.diff) return;
    const text = `DOB: ${dobStr} | Cut-off: ${cutoffStr}\nExact Age: ${result.diff.years} Years, ${result.diff.months} Months, ${result.diff.days} Days\nCategory: ${activeCategory.label} | Limit: ${minAge}-${effectiveMaxAge} yrs\nStatus: ${result.eligible ? 'ELIGIBLE' : 'NOT ELIGIBLE'}`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)] text-sm font-semibold text-[var(--tx)] hover:border-[#0f2a5c] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.backHome}
        </button>

        <button
          type="button"
          onClick={() => {
            setDobStr('2000-05-15');
            setCutoffStr(formatDateInput(new Date()));
            setCategoryId('ur');
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)] text-xs font-semibold text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          Reset
        </button>
      </div>

      <section className="rounded-2xl bg-gradient-to-br from-[#0f2a5c] to-[#1e40af] text-white p-6 md:p-7 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-white/15 text-[#ffb347] grid place-items-center shrink-0">
            <Calendar className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {t.ageCalcTitle}
            </h1>
            <p className="text-sm text-blue-100 leading-relaxed max-w-2xl">
              চাকরির ফর্মের কাট-অফ তারিখ অনুযায়ী ঠিক কত বছর–মাস–দিন বয়স হচ্ছে এবং SC/ST/OBC/PwBD ছাড় সহ আবেদনযোগ্য কি না, তা এক ক্লিকে যাচাই করুন।
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Inputs */}
        <section className="lg:col-span-5 rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 space-y-5 shadow-sm">
          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--tx)]">
              জন্মতারিখ (Date of Birth)
            </label>
            <input
              type="date"
              value={dobStr}
              onChange={(e) => setDobStr(e.target.value)}
              className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-[var(--tx)]">
                কাট-অফ তারিখ (Age As On)
              </label>
              <button
                type="button"
                onClick={() => setCutoffStr(formatDateInput(new Date()))}
                className="text-xs font-semibold text-[#f57c00] hover:underline cursor-pointer"
              >
                আজকের তারিখ
              </button>
            </div>
            <input
              type="date"
              value={cutoffStr}
              onChange={(e) => setCutoffStr(e.target.value)}
              className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
            />
            <div className="flex flex-wrap gap-2 pt-1">
              {['2026-01-01', '2026-07-01', '2026-08-01', '2027-01-01'].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setCutoffStr(d)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    cutoffStr === d
                      ? 'bg-[#0f2a5c] text-white'
                      : 'bg-[var(--bg)] border border-[var(--bd)] text-[var(--tx)] hover:border-[#0f2a5c]'
                  }`}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>

          <div className="border-t border-[var(--bd)] pt-4 space-y-3">
            <div className="text-xs font-bold text-[var(--tx)]">
              পরীক্ষার প্রিসেট (Quick Exam Presets)
            </div>
            <div className="flex flex-wrap gap-2">
              {EXAM_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    selectedPresetId === preset.id
                      ? 'bg-[#f57c00] text-white'
                      : 'bg-[var(--bg)] border border-[var(--bd)] text-[var(--tx)] hover:border-[#f57c00]'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">
                ন্যূনতম বয়স (Min)
              </label>
              <input
                type="number"
                min={14}
                max={60}
                value={minAge}
                onChange={(e) => setMinAge(Math.max(14, Math.min(60, Number(e.target.value) || 18)))}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums text-[var(--tx)]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">
                সর্বোচ্চ বয়স (UR Max)
              </label>
              <input
                type="number"
                min={18}
                max={65}
                value={maxAge}
                onChange={(e) => setMaxAge(Math.max(18, Math.min(65, Number(e.target.value) || 30)))}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm tabular-nums text-[var(--tx)]"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="block text-xs font-bold text-[var(--tx)]">
              ক্যাটাগরি ছাড় (Age Relaxation)
            </label>
            <select
              value={categoryId}
              onChange={(e) => setCategoryId(e.target.value)}
              className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
            >
              {CATEGORIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
        </section>

        {/* Right Result */}
        <section className="lg:col-span-7 space-y-5">
          {'error' in result ? (
            <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-6 text-sm font-semibold text-rose-800 dark:text-rose-200">
              {result.error}
            </div>
          ) : (
            <>
              <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-6 shadow-sm space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs font-semibold text-[var(--mut)]">
                    সঠিক বয়স ({cutoffStr} তারিখে)
                  </div>
                  <button
                    type="button"
                    onClick={() => void handleCopySummary()}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold text-[var(--tx)] hover:border-[#0f2a5c] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copied ? 'কপি হয়েছে' : 'ফলাফল কপি করুন'}
                  </button>
                </div>

                <div className="grid grid-cols-3 gap-3 text-center">
                  <div className="rounded-xl bg-[var(--bg)] p-4">
                    <div className="text-3xl sm:text-4xl font-extrabold text-[#0f2a5c] dark:text-[#ffb347] tabular-nums">
                      {result.diff.years}
                    </div>
                    <div className="text-xs font-semibold text-[var(--mut)] mt-1">বছর (Years)</div>
                  </div>
                  <div className="rounded-xl bg-[var(--bg)] p-4">
                    <div className="text-3xl sm:text-4xl font-extrabold text-[#0f2a5c] dark:text-[#ffb347] tabular-nums">
                      {result.diff.months}
                    </div>
                    <div className="text-xs font-semibold text-[var(--mut)] mt-1">মাস (Months)</div>
                  </div>
                  <div className="rounded-xl bg-[var(--bg)] p-4">
                    <div className="text-3xl sm:text-4xl font-extrabold text-[#0f2a5c] dark:text-[#ffb347] tabular-nums">
                      {result.diff.days}
                    </div>
                    <div className="text-xs font-semibold text-[var(--mut)] mt-1">দিন (Days)</div>
                  </div>
                </div>

                {/* Eligibility Banner */}
                <div
                  className={`rounded-xl border p-4 flex items-start gap-3 ${
                    result.eligible
                      ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/35 dark:border-emerald-800 dark:text-emerald-100'
                      : 'border-rose-300 bg-rose-50 text-rose-900 dark:bg-rose-950/35 dark:border-rose-800 dark:text-rose-100'
                  }`}
                >
                  {result.eligible ? (
                    <CheckCircle2 className="w-6 h-6 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-6 h-6 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-1">
                    <div className="text-base font-bold">
                      {result.eligible
                        ? 'আপনি আবেদন করার জন্য যোগ্য (Eligible)'
                        : result.isTooYoung
                          ? 'বয়স এখনো ন্যূনতম সীমার নিচে (Underage)'
                          : 'বয়সসীমা অতিক্রম হয়ে গেছে (Overage)'}
                    </div>
                    <p className="text-xs leading-relaxed opacity-90 tabular-nums">
                      ক্যাটাগরি: {activeCategory.label} · অনুমোদিত বয়সসীমা: {minAge}–{effectiveMaxAge} বছর · অনুমোদিত জন্মতারিখ: {formatDateInput(result.maxDateAllowed)} থেকে {formatDateInput(result.minDateAllowed)}।
                    </p>
                  </div>
                </div>
              </div>

              {/* Extra Breakdown Table */}
              <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 shadow-sm">
                <h2 className="text-sm font-bold text-[var(--tx)] mb-3">
                  বিস্তারিত হিসাব (Summary)
                </h2>
                <div className="divide-y divide-[var(--bd)] text-sm">
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--mut)]">জন্মবার (Birth Weekday)</span>
                    <span className="font-semibold text-[var(--tx)]">{result.diff.weekday}</span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--mut)]">মোট মাস (Total Months)</span>
                    <span className="font-semibold tabular-nums text-[var(--tx)]">
                      {result.diff.totalMonths.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--mut)]">মোট সপ্তাহ (Total Weeks)</span>
                    <span className="font-semibold tabular-nums text-[var(--tx)]">
                      {result.diff.totalWeeks.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--mut)]">মোট দিন (Total Days)</span>
                    <span className="font-semibold tabular-nums text-[var(--tx)]">
                      {result.diff.totalDays.toLocaleString('en-IN')}
                    </span>
                  </div>
                  <div className="py-2.5 flex items-center justify-between gap-2">
                    <span className="text-[var(--mut)]">পরবর্তী জন্মদিন বাকি</span>
                    <span className="font-semibold tabular-nums text-[var(--tx)]">
                      {result.diff.daysToNextBday === 0
                        ? 'আজই জন্মদিন!'
                        : `${result.diff.daysToNextBday} দিন`}
                    </span>
                  </div>
                </div>
              </div>
            </>
          )}
        </section>
      </div>
    </div>
  );
};
