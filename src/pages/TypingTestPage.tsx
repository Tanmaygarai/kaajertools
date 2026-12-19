import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Keyboard, RotateCcw, Trophy } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface TypingTestPageProps {
  onBack: () => void;
}

type LangMode = 'en' | 'bn';

interface TypingResultRow {
  id: string;
  date: string;
  lang: LangMode;
  durationSec: number;
  netWpm: number;
  accuracy: number;
  errors: number;
}

const HISTORY_KEY = 'kaajer-typing-history-v1';

const EN_PASSAGES = [
  'Consistent typing practice builds both speed and accuracy for competitive government examinations like SSC CHSL, CGL, and WBPSC Clerkship. Focus first on hitting the right keys without looking down at the keyboard, keep your wrists relaxed, and maintain a steady rhythm throughout the test. Speed naturally improves when error rates remain low and your fingers remember common letter patterns.',
  'Digital utility services help citizens complete online applications quickly and accurately from their local cyber cafe or personal computer. Scanning documents clearly, resizing photographs to the required file size, and checking every spelling detail before final submission prevents rejection and saves valuable time during important recruitment deadlines.',
  'Effective office communication depends on clear written notes, accurate records, and timely responses to customer requests. Whether preparing an invoice, updating a spreadsheet, or drafting an official letter, clean typing habits allow you to stay focused on the meaning of the work instead of correcting repeated mistakes.',
];

const BN_PASSAGES = [
  'সরকারি চাকরি ও ক্লার্কশিপ পরীক্ষার জন্য নিয়মিত বাংলা ও ইংরেজি টাইপিং অনুশীলন করা অত্যন্ত জরুরি। শুরুতে তাড়াহুড়ো না করে নির্ভুলভাবে প্রতিটি শব্দ লেখার অভ্যাস গড়ে তুলুন। ভুলের সংখ্যা কম থাকলে ধীরে ধীরে আপনার টাইপিং গতি স্বাভাবিকভাবেই বেড়ে যাবে এবং পরীক্ষার হলে আত্মবিশ্বাস বজায় থাকবে।',
  'ডিজিটাল পরিষেবা কেন্দ্র ও সাইবার ক্যাফেতে প্রতিদিন অসংখ্য মানুষ অনলাইন ফর্ম ফিলাপ, পাসপোর্ট ফটো প্রিন্ট ও PDF ডকুমেন্ট তৈরির জন্য আসেন। সঠিক সময়ে এবং নির্ভুলভাবে কাজ সম্পন্ন করলে কাস্টমারদের সময় বাঁচে ও কাজের মান আরও উন্নত হয়।',
  'নিজের কম্পিউটার বা মোবাইলে প্রতিদিন অন্তত দশ মিনিট টাইপিং প্র্যাকটিস করুন। কিবোর্ডের দিকে না তাকিয়ে সঠিক আঙুল ব্যবহার করার চেষ্টা করলে অল্প কয়েক সপ্তাহের মধ্যেই আপনার গতি ও নির্ভুলতা উভয়ই উল্লেখযোগ্যভাবে বৃদ্ধি পাবে।',
];

function loadHistory(): TypingResultRow[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.slice(0, 10) : [];
  } catch {
    return [];
  }
}

export const TypingTestPage: React.FC<TypingTestPageProps> = ({ onBack }) => {
  const { t } = useLanguage();
  const [langMode, setLangMode] = useState<LangMode>('en');
  const [durationSec, setDurationSec] = useState<number>(60);
  const [passageIdx, setPassageIdx] = useState<number>(0);

  const [typed, setTyped] = useState<string>('');
  const [startedAt, setStartedAt] = useState<number | null>(null);
  const [timeLeft, setTimeLeft] = useState<number>(60);
  const [finished, setFinished] = useState<boolean>(false);
  const [history, setHistory] = useState<TypingResultRow[]>(() => loadHistory());

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const savedRef = useRef<boolean>(false);

  const passageList = langMode === 'en' ? EN_PASSAGES : BN_PASSAGES;
  const targetText = passageList[passageIdx % passageList.length];

  const stats = useMemo(() => {
    let correctChars = 0;
    let errorChars = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === targetText[i]) correctChars += 1;
      else errorChars += 1;
    }
    const elapsedSec = startedAt
      ? Math.max(1, finished ? durationSec - timeLeft : durationSec - timeLeft)
      : 0;
    const elapsedMin = elapsedSec > 0 ? elapsedSec / 60 : 1 / 60;
    const grossWpm = typed.length > 0 ? Math.round(typed.length / 5 / elapsedMin) : 0;
    const netWpm = Math.max(0, Math.round(correctChars / 5 / elapsedMin));
    const cpm = typed.length > 0 ? Math.round(correctChars / elapsedMin) : 0;
    const accuracy =
      typed.length > 0 ? Math.round((correctChars / typed.length) * 100) : 100;

    return { correctChars, errorChars, grossWpm, netWpm, cpm, accuracy, elapsedSec };
  }, [durationSec, finished, startedAt, targetText, timeLeft, typed]);

  const finishTest = () => {
    setFinished(true);
    if (savedRef.current || typed.length < 3) return;
    savedRef.current = true;

    let correctChars = 0;
    let errorChars = 0;
    for (let i = 0; i < typed.length; i++) {
      if (typed[i] === targetText[i]) correctChars += 1;
      else errorChars += 1;
    }
    const usedSec = Math.max(1, durationSec - timeLeft);
    const min = usedSec / 60;
    const row: TypingResultRow = {
      id: `${Date.now()}`,
      date: new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' }),
      lang: langMode,
      durationSec: usedSec,
      netWpm: Math.max(0, Math.round(correctChars / 5 / min)),
      accuracy: typed.length > 0 ? Math.round((correctChars / typed.length) * 100) : 100,
      errors: errorChars,
    };
    setHistory((prev) => {
      const next = [row, ...prev].slice(0, 10);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    if (!startedAt || finished) return;
    const timer = window.setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [finished, startedAt]);

  useEffect(() => {
    if (startedAt && !finished && timeLeft === 0) {
      finishTest();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timeLeft, startedAt, finished]);

  const resetTest = (nextDuration = durationSec, nextLang = langMode, nextIdx = passageIdx) => {
    setDurationSec(nextDuration);
    setLangMode(nextLang);
    setPassageIdx(nextIdx);
    setTyped('');
    setStartedAt(null);
    setTimeLeft(nextDuration);
    setFinished(false);
    savedRef.current = false;
    setTimeout(() => inputRef.current?.focus(), 40);
  };

  const handleChange = (val: string) => {
    if (finished) return;
    if (!startedAt && val.length > 0) {
      setStartedAt(Date.now());
    }
    setTyped(val);
    if (val.length >= targetText.length) {
      finishTest();
    }
  };

  const formatTimer = (sec: number) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center p-1 rounded-xl bg-[var(--card)] border border-[var(--bd)]">
            {(['en', 'bn'] as LangMode[]).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => resetTest(durationSec, m, 0)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  langMode === m ? 'bg-[#0f2a5c] text-white' : 'text-[var(--tx)]'
                }`}
              >
                {m === 'en' ? 'English' : 'বাংলা'}
              </button>
            ))}
          </div>

          <div className="flex items-center p-1 rounded-xl bg-[var(--card)] border border-[var(--bd)]">
            {[60, 180, 300].map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => resetTest(sec, langMode, passageIdx)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold tabular-nums cursor-pointer ${
                  durationSec === sec ? 'bg-[#f57c00] text-white' : 'text-[var(--tx)]'
                }`}
              >
                {sec / 60}m
              </button>
            ))}
          </div>
        </div>
      </div>

      <section className="rounded-2xl bg-gradient-to-br from-[#0f2a5c] to-[#1e3a8a] text-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-white/15 text-[#ffb347] grid place-items-center shrink-0">
            <Keyboard className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {t.typingTestTitle}
            </h1>
            <p className="text-sm text-blue-100">
              SSC CHSL/CGL, WBPSC ক্লার্কশিপ ও ডেটা এন্ট্রি পরীক্ষার জন্য লাইভ WPM ও Accuracy প্র্যাকটিস।
            </p>
          </div>
        </div>
      </section>

      {/* Live Metrics Bar */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
        <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] p-4 text-center">
          <div className="text-xs font-semibold text-[var(--mut)]">সময় (Timer)</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#f57c00] mt-1">
            {formatTimer(timeLeft)}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] p-4 text-center">
          <div className="text-xs font-semibold text-[var(--mut)]">Net WPM</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-[#0f2a5c] dark:text-[#ffb347] mt-1">
            {stats.netWpm}
          </div>
        </div>
        <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] p-4 text-center">
          <div className="text-xs font-semibold text-[var(--mut)]">Accuracy</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.accuracy}%
          </div>
        </div>
        <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] p-4 text-center">
          <div className="text-xs font-semibold text-[var(--mut)]">Errors</div>
          <div className="text-2xl font-extrabold font-mono tabular-nums text-rose-600 dark:text-rose-400 mt-1">
            {stats.errorChars}
          </div>
        </div>
      </div>

      {/* Practice Workspace */}
      <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 space-y-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--mut)]">
          <span>প্যাসেজ #{(passageIdx % passageList.length) + 1} · {langMode === 'en' ? 'English' : 'বাংলা'}</span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => resetTest(durationSec, langMode, passageIdx + 1)}
              className="px-3 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] font-semibold hover:border-[#0f2a5c] cursor-pointer"
            >
              অন্য প্যাসেজ
            </button>
            <button
              type="button"
              onClick={() => resetTest()}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] font-semibold hover:border-[#0f2a5c] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Restart
            </button>
          </div>
        </div>

        {/* Highlighted Target Passage */}
        <div
          className="rounded-xl bg-[var(--bg)] p-4 md:p-5 text-base sm:text-lg leading-loose tracking-wide select-none border border-[var(--bd)]"
          onClick={() => inputRef.current?.focus()}
        >
          {targetText.split('').map((ch, idx) => {
            let cls = 'text-[var(--mut)]';
            if (idx < typed.length) {
              cls =
                typed[idx] === ch
                  ? 'text-emerald-700 dark:text-emerald-400'
                  : 'bg-rose-200 dark:bg-rose-900/70 text-rose-900 dark:text-rose-100 rounded-sm';
            } else if (idx === typed.length && !finished) {
              cls = 'bg-[#ffb347]/60 text-[#0f2a5c] dark:text-white rounded-sm underline';
            }
            return (
              <span key={idx} className={cls}>
                {ch}
              </span>
            );
          })}
        </div>

        <textarea
          ref={inputRef}
          rows={4}
          disabled={finished}
          value={typed}
          onChange={(e) => handleChange(e.target.value)}
          spellCheck={false}
          autoComplete="off"
          placeholder={
            langMode === 'en'
              ? 'Start typing here to begin the timer...'
              : 'টাইমার শুরু করতে এখানে উপরের লেখাটি টাইপ করুন...'
          }
          className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-4 py-3 text-base text-[var(--tx)] focus:outline-none focus:border-[#f57c00] disabled:opacity-60"
        />

        {finished && (
          <div className="rounded-xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/35 dark:border-emerald-800 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3">
              <Trophy className="w-6 h-6 text-[#f57c00] shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <div className="font-bold text-emerald-900 dark:text-emerald-100">
                  টেস্ট সম্পন্ন হয়েছে! Net Speed: {stats.netWpm} WPM ({stats.accuracy}% Accuracy)
                </div>
                <div className="text-xs text-emerald-800 dark:text-emerald-200 tabular-nums">
                  Gross WPM: {stats.grossWpm} · CPM: {stats.cpm} · Errors: {stats.errorChars} · SSC Target: 35 WPM (English)
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => resetTest()}
              className="px-4 py-2 rounded-xl bg-[#0f2a5c] text-white text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              আবার টেস্ট করুন
            </button>
          </div>
        )}
      </section>

      {/* Local History */}
      {history.length > 0 && (
        <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 shadow-sm space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-[var(--tx)]">সাম্প্রতিক ফলাফল (Saved Locally)</h2>
            <button
              type="button"
              onClick={() => {
                setHistory([]);
                try {
                  localStorage.removeItem(HISTORY_KEY);
                } catch {
                  // ignore
                }
              }}
              className="text-xs text-[var(--mut)] hover:text-rose-600 cursor-pointer"
            >
              Clear
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm">
              <thead className="text-left text-[var(--mut)] border-b border-[var(--bd)]">
                <tr>
                  <th className="py-2 pr-3 font-semibold">তারিখ</th>
                  <th className="py-2 pr-3 font-semibold">ভাষা</th>
                  <th className="py-2 pr-3 font-semibold text-right">Net WPM</th>
                  <th className="py-2 pr-3 font-semibold text-right">Accuracy</th>
                  <th className="py-2 font-semibold text-right">Errors</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bd)] tabular-nums">
                {history.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 text-[var(--mut)]">{r.date}</td>
                    <td className="py-2 pr-3 font-semibold">{r.lang === 'en' ? 'English' : 'বাংলা'}</td>
                    <td className="py-2 pr-3 text-right font-bold text-[#0f2a5c] dark:text-[#ffb347]">{r.netWpm}</td>
                    <td className="py-2 pr-3 text-right text-emerald-700 dark:text-emerald-400">{r.accuracy}%</td>
                    <td className="py-2 text-right text-rose-600 dark:text-rose-400">{r.errors}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
};
