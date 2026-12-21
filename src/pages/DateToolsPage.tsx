import React, { useMemo, useState } from 'react';
import { ArrowLeft, CalendarClock, Plus, Trash2 } from 'lucide-react';
import { PrivacyNote } from '../components/PrivacyNote';

interface DateToolsPageProps {
  onBack: () => void;
}

interface DeadlineItem {
  id: string;
  title: string;
  date: string;
  note: string;
}

const STORAGE_KEY = 'kaajer-deadlines-v1';

function loadDeadlines(): DeadlineItem[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveDeadlines(list: DeadlineItem[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list));
  } catch {
    // ignore
  }
}

const todayIso = () => new Date().toISOString().slice(0, 10);

function calcExactDiff(startStr: string, endStr: string) {
  let d1 = new Date(`${startStr}T00:00:00`);
  let d2 = new Date(`${endStr}T00:00:00`);
  const reversed = d1 > d2;
  if (reversed) [d1, d2] = [d2, d1];

  const totalDays = Math.round((d2.getTime() - d1.getTime()) / 86_400_000);
  let years = d2.getFullYear() - d1.getFullYear();
  let months = d2.getMonth() - d1.getMonth();
  let days = d2.getDate() - d1.getDate();

  if (days < 0) {
    months -= 1;
    const prevMonthLast = new Date(d2.getFullYear(), d2.getMonth(), 0).getDate();
    days += prevMonthLast;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  let workingDaysSun = 0;
  let workingDaysSatSun = 0;
  const cur = new Date(d1);
  while (cur < d2) {
    const dow = cur.getDay();
    if (dow !== 0) workingDaysSun++;
    if (dow !== 0 && dow !== 6) workingDaysSatSun++;
    cur.setDate(cur.getDate() + 1);
  }

  return { years, months, days, totalDays, workingDaysSun, workingDaysSatSun, reversed };
}

export const DateToolsPage: React.FC<DateToolsPageProps> = ({ onBack }) => {
  const [startDate, setStartDate] = useState(todayIso);
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 30);
    return d.toISOString().slice(0, 10);
  });

  // Add/Subtract
  const [baseDate, setBaseDate] = useState(todayIso);
  const [op, setOp] = useState<'add' | 'sub'>('add');
  const [offsetVal, setOffsetVal] = useState(90);
  const [offsetUnit, setOffsetUnit] = useState<'days' | 'weeks' | 'months' | 'years'>('days');

  // Deadline reminders
  const [deadlines, setDeadlines] = useState<DeadlineItem[]>(() => loadDeadlines());
  const [dlTitle, setDlTitle] = useState('');
  const [dlDate, setDlDate] = useState(endDate);
  const [dlNote, setDlNote] = useState('');

  const diff = useMemo(() => calcExactDiff(startDate, endDate), [startDate, endDate]);

  const resultDateStr = useMemo(() => {
    const d = new Date(`${baseDate}T00:00:00`);
    const sign = op === 'add' ? 1 : -1;
    if (offsetUnit === 'days') d.setDate(d.getDate() + sign * offsetVal);
    if (offsetUnit === 'weeks') d.setDate(d.getDate() + sign * offsetVal * 7);
    if (offsetUnit === 'months') d.setMonth(d.getMonth() + sign * offsetVal);
    if (offsetUnit === 'years') d.setFullYear(d.getFullYear() + sign * offsetVal);
    return d.toLocaleDateString('en-IN', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }, [baseDate, op, offsetVal, offsetUnit]);

  const addDeadline = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dlTitle.trim() || !dlDate) return;
    const item: DeadlineItem = {
      id: `dl-${Date.now()}`,
      title: dlTitle.trim(),
      date: dlDate,
      note: dlNote.trim(),
    };
    const next = [...deadlines, item].sort((a, b) => a.date.localeCompare(b.date));
    setDeadlines(next);
    saveDeadlines(next);
    setDlTitle('');
    setDlNote('');
  };

  const removeDeadline = (id: string) => {
    const next = deadlines.filter((d) => d.id !== id);
    setDeadlines(next);
    saveDeadlines(next);
  };

  const daysRemaining = (iso: string) => {
    const now = new Date(`${todayIso()}T00:00:00`).getTime();
    const target = new Date(`${iso}T00:00:00`).getTime();
    return Math.round((target - now) / 86_400_000);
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
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #2563eb 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          তারিখ পার্থক্য ও ডেডলাইন রিমাইন্ডার
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          ২ তারিখের সঠিক পার্থক্য, ওয়ার্কিং ডে হিসাব, দিন যোগ-বিয়োগ ও পরীক্ষার/ফর্মের শেষ তারিখ ট্র্যাকার
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Difference Calculator */}
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-4">
          <h2 className="text-lg font-bold m-0">দুটি তারিখের পার্থক্য</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">শুরুর তারিখ</label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">শেষ তারিখ</label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
          </div>

          <div className="rounded-xl bg-[#0f2a5c] text-white p-4 text-center">
            <div className="text-xs text-white/80 font-semibold">সঠিক পার্থক্য</div>
            <div className="text-2xl font-bold text-[#ffb347] mt-1 tabular-nums">
              {diff.years} বছর • {diff.months} মাস • {diff.days} দিন
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5 text-center">
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
              <div className="text-xl font-bold tabular-nums">{diff.totalDays}</div>
              <div className="text-[11px] text-[var(--mut)]">মোট দিন (Total Days)</div>
            </div>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
              <div className="text-xl font-bold tabular-nums">{(diff.totalDays / 7).toFixed(1)}</div>
              <div className="text-[11px] text-[var(--mut)]">সপ্তাহ (Weeks)</div>
            </div>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
              <div className="text-xl font-bold tabular-nums">{diff.workingDaysSun}</div>
              <div className="text-[11px] text-[var(--mut)]">কর্মদিবস (রবি বাদে)</div>
            </div>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
              <div className="text-xl font-bold tabular-nums">{diff.workingDaysSatSun}</div>
              <div className="text-[11px] text-[var(--mut)]">অফিস দিন (শনি-রবি বাদে)</div>
            </div>
          </div>
        </section>

        {/* Add / Subtract Date */}
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-4">
          <h2 className="text-lg font-bold m-0">তারিখের সাথে দিন/মাস যোগ বা বিয়োগ</h2>
          <div className="grid grid-cols-2 gap-3">
            <div className="col-span-2">
              <label className="block text-xs font-bold mb-1">মূল তারিখ</label>
              <input
                type="date"
                value={baseDate}
                onChange={(e) => setBaseDate(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
            <select
              value={op}
              onChange={(e) => setOp(e.target.value as 'add' | 'sub')}
              className="px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold"
            >
              <option value="add">+ যোগ করুন (After)</option>
              <option value="sub">− বিয়োগ করুন (Before)</option>
            </select>
            <div className="flex gap-2">
              <input
                type="number"
                min={0}
                value={offsetVal}
                onChange={(e) => setOffsetVal(Math.max(0, Number(e.target.value)))}
                className="w-20 px-2.5 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
              />
              <select
                value={offsetUnit}
                onChange={(e) => setOffsetUnit(e.target.value as typeof offsetUnit)}
                className="flex-1 px-2.5 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              >
                <option value="days">দিন</option>
                <option value="weeks">সপ্তাহ</option>
                <option value="months">মাস</option>
                <option value="years">বছর</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl bg-emerald-500/12 border border-emerald-500/35 p-5 text-center space-y-1">
            <div className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
              ফলাফল তারিখ
            </div>
            <div className="text-xl font-bold text-[var(--tx)]">{resultDateStr}</div>
          </div>
        </section>
      </div>

      {/* Local Deadline Reminders */}
      <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="w-5 h-5 text-[#f57c00]" />
          <h2 className="text-lg font-bold m-0">পরীক্ষা ও ফর্ম ফিলাপের ডেডলাইন রিমাইন্ডার</h2>
        </div>

        <form onSubmit={addDeadline} className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
          <input
            type="text"
            required
            placeholder="শিরোনাম (যেমন: WBPSC Clerkship Last Date)"
            value={dlTitle}
            onChange={(e) => setDlTitle(e.target.value)}
            className="sm:col-span-2 px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
          />
          <input
            type="date"
            required
            value={dlDate}
            onChange={(e) => setDlDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#f57c00] hover:bg-[#e06d00] text-white font-bold text-sm py-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> সেভ করুন
          </button>
          <input
            type="text"
            placeholder="ছোট নোট (ঐচ্ছিক, যেমন: ফি ₹110)"
            value={dlNote}
            onChange={(e) => setDlNote(e.target.value)}
            className="sm:col-span-4 px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs"
          />
        </form>

        {deadlines.length === 0 ? (
          <div className="text-center text-sm text-[var(--mut)] py-5">
            এখনো কোনো ডেডলাইন সেভ করা নেই। উপরের ফর্ম থেকে যোগ করুন (ব্রাউজারেই লোকালি সেভ থাকবে)।
          </div>
        ) : (
          <div className="divide-y divide-[var(--bd)] rounded-xl border border-[var(--bd)] overflow-hidden">
            {deadlines.map((dl) => {
              const rem = daysRemaining(dl.date);
              const badgeCls =
                rem < 0
                  ? 'text-slate-500'
                  : rem === 0
                    ? 'text-rose-600 font-bold'
                    : rem <= 5
                      ? 'text-amber-600 font-bold'
                      : 'text-emerald-600 dark:text-emerald-400 font-bold';
              return (
                <div
                  key={dl.id}
                  className="p-3.5 bg-[var(--bg)]/60 flex flex-wrap items-center justify-between gap-3"
                >
                  <div>
                    <div className="text-sm font-bold text-[var(--tx)]">{dl.title}</div>
                    <div className="text-xs text-[var(--mut)] tabular-nums">
                      শেষ তারিখ: {dl.date} {dl.note ? `• ${dl.note}` : ''}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className={`text-xs sm:text-sm tabular-nums ${badgeCls}`}>
                      {rem < 0 ? 'সময় শেষ' : rem === 0 ? 'আজই শেষ দিন!' : `${rem} দিন বাকি`}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeDeadline(dl.id)}
                      className="text-rose-600 p-1 cursor-pointer"
                      title="Remove"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <PrivacyNote />
    </div>
  );
};
