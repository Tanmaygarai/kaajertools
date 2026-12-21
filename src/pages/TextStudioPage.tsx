import React, { useMemo, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, Trash2 } from 'lucide-react';
import { downloadBlob } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface TextStudioPageProps {
  onBack: () => void;
}

type StudioTab = 'case-counter' | 'bengali-tools';

const BN_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

// Practical Roman/Avro-style syllable transliteration map (longest match first)
const PHONETIC_RULES: [string, string][] = [
  ['ksh', 'ক্ষ'], ['kh', 'খ'], ['gh', 'ঘ'], ['ng', 'ং'],
  ['ch', 'ছ'], ['c', 'চ'], ['jh', 'ঝ'], ['th', 'থ'], ['dh', 'ধ'],
  ['ph', 'ফ'], ['bh', 'ভ'], ['sh', 'শ'], ['Sh', 'ষ'], ['rh', 'ঢ়'],
  ['T', 'ট'], ['D', 'ড'], ['N', 'ণ'], ['R', 'ড়'], ['S', 'ষ'],
  ['k', 'ক'], ['g', 'গ'], ['j', 'জ'], ['t', 'ত'], ['d', 'দ'],
  ['n', 'ন'], ['p', 'প'], ['f', 'ফ'], ['b', 'ব'], ['v', 'ভ'],
  ['m', 'ম'], ['z', 'য'], ['r', 'র'], ['l', 'ল'], ['s', 'স'],
  ['h', 'হ'], ['y', 'য়'], ['w', 'ও'], ['q', 'ক'], ['x', 'ক্স'],
];

const VOWEL_INDEP: Record<string, string> = {
  aa: 'আ', A: 'আ', i: 'ই', ee: 'ঈ', I: 'ঈ', u: 'উ', oo: 'ঊ', U: 'ঊ',
  e: 'এ', oi: 'ঐ', o: 'ও', O: 'ও', ou: 'ঔ', a: 'অ',
};

const VOWEL_KAR: Record<string, string> = {
  aa: 'া', A: 'া', a: 'া', i: 'ি', ee: 'ী', I: 'ী', u: 'ু', oo: 'ূ', U: 'ূ',
  e: 'ে', oi: 'ৈ', o: 'ো', O: 'ো', ou: 'ৌ',
};

function simpleTransliterateToBangla(input: string): string {
  const words = input.split(/(\s+)/);
  return words
    .map((token) => {
      if (/^\s+$/.test(token)) return token;
      let out = '';
      let i = 0;
      let afterConsonant = false;
      while (i < token.length) {
        const rest = token.slice(i);
        // Check digits
        if (rest[0] >= '0' && rest[0] <= '9') {
          out += BN_DIGITS[Number(rest[0])];
          i += 1;
          afterConsonant = false;
          continue;
        }
        // Check 2-char vowel
        const v2 = rest.slice(0, 2);
        if (v2 === 'aa' || v2 === 'ee' || v2 === 'oo' || v2 === 'oi' || v2 === 'ou') {
          out += afterConsonant ? VOWEL_KAR[v2] : VOWEL_INDEP[v2];
          i += 2;
          afterConsonant = false;
          continue;
        }
        // Check consonant
        let matchedC = false;
        for (const [lat, bn] of PHONETIC_RULES) {
          if (rest.startsWith(lat)) {
            out += bn;
            i += lat.length;
            afterConsonant = true;
            matchedC = true;
            break;
          }
        }
        if (matchedC) continue;
        // Check 1-char vowel
        const ch = rest[0];
        if (ch in VOWEL_INDEP) {
          if (afterConsonant) {
            if (ch !== 'o') out += VOWEL_KAR[ch] || '';
          } else {
            out += VOWEL_INDEP[ch];
          }
          i += 1;
          afterConsonant = false;
          continue;
        }
        if (ch === '.') {
          out += '।';
        } else {
          out += ch;
        }
        i += 1;
        afterConsonant = false;
      }
      return out;
    })
    .join('');
}

const enToBnDigits = (s: string) => s.replace(/[0-9]/g, (d) => BN_DIGITS[Number(d)]);
const bnToEnDigits = (s: string) =>
  s.replace(/[০-৯]/g, (d) => String(BN_DIGITS.indexOf(d)));

// Standard Unicode Bengali -> Bijoy/SutonnyMJ basic mapping for common characters
const UNICODE_TO_BIJOY: [RegExp, string][] = [
  [/অ/g, 'A'], [/আ/g, 'Av'], [/ই/g, 'B'], [/ঈ/g, 'C'], [/উ/g, 'D'],
  [/ঊ/g, 'E'], [/ঋ/g, 'F'], [/এ/g, 'G'], [/ঐ/g, 'H'], [/ও/g, 'I'], [/ঔ/g, 'J'],
  [/ক/g, 'K'], [/খ/g, 'L'], [/গ/g, 'M'], [/ঘ/g, 'N'], [/ঙ/g, 'O'],
  [/চ/g, 'P'], [/ছ/g, 'Q'], [/জ/g, 'R'], [/ঝ/g, 'S'], [/ঞ/g, 'T'],
  [/ট/g, 'U'], [/ঠ/g, 'V'], [/ড/g, 'W'], [/ঢ/g, 'X'], [/ণ/g, 'Y'],
  [/ত/g, 'Z'], [/থ/g, '_'], [/দ/g, '`'], [/ধ/g, 'a'], [/ন/g, 'b'],
  [/প/g, 'c'], [/ফ/g, 'd'], [/ব/g, 'e'], [/ভ/g, 'f'], [/ম/g, 'g'],
  [/য/g, 'h'], [/র/g, 'i'], [/ল/g, 'j'], [/শ/g, 'k'], [/ষ/g, 'l'],
  [/স/g, 'm'], [/হ/g, 'n'], [/ড়/g, 'o'], [/ঢ়/g, 'p'], [/য়/g, 'q'],
  [/ং/g, 's'], [/ঃ/g, 't'], [/ঁ/g, 'u'], [/া/g, 'v'], [/ি/g, 'w'],
  [/ী/g, 'x'], [/ু/g, 'y'], [/ূ/g, '~'], [/ে/g, '‡'], [/ৈ/g, '‰'],
  [/ো/g, '‡v'], [/ৌ/g, '‡Š'], [/্/g, '&'], [/।/g, '|'],
];

function unicodeToBijoyBasic(input: string): string {
  // Reorder pre-base vowels (ি, ে, ৈ, ো, ৌ) before consonant for Bijoy layout
  let s = input.normalize('NFC');
  s = s.replace(/([ক-হড়ঢ়য়](?:্[ক-হড়ঢ়য়])*)([িেৈ])/g, '$2$1');
  s = s.replace(/([ক-হড়ঢ়য়](?:্[ক-হড়ঢ়য়])*)ো/g, 'ে$1া');
  s = s.replace(/([ক-হড়ঢ়য়](?:্[ক-হড়ঢ়য়])*)ৌ/g, 'ে$1ৗ');
  for (const [re, rep] of UNICODE_TO_BIJOY) {
    s = s.replace(re, rep);
  }
  return enToBnDigits(s) !== s ? bnToEnDigits(s) : s;
}

export const TextStudioPage: React.FC<TextStudioPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<StudioTab>('case-counter');
  const [text, setText] = useState('');
  const [copied, setCopied] = useState(false);

  const [bnInput, setBnInput] = useState('amar sonar bangla 2026');
  const [bnMode, setBnMode] = useState<'phonetic' | 'en2bn' | 'bn2en' | 'bijoy' | 'clean'>('phonetic');
  const [bnCopied, setBnCopied] = useState(false);

  const stats = useMemo(() => {
    const chars = text.length;
    const charsNoSpace = text.replace(/\s+/g, '').length;
    const words = text.trim() ? text.trim().split(/\s+/).length : 0;
    const lines = text ? text.split('\n').length : 0;
    const sentences = text.trim()
      ? text.split(/[.!?।]+/).filter((s) => s.trim().length > 0).length
      : 0;
    const paragraphs = text.trim()
      ? text.split(/\n\s*\n/).filter((p) => p.trim().length > 0).length
      : 0;
    const readMin = words > 0 ? Math.max(1, Math.ceil(words / 200)) : 0;
    return { chars, charsNoSpace, words, lines, sentences, paragraphs, readMin };
  }, [text]);

  const bnOutput = useMemo(() => {
    if (!bnInput) return '';
    switch (bnMode) {
      case 'phonetic':
        return simpleTransliterateToBangla(bnInput);
      case 'en2bn':
        return enToBnDigits(bnInput);
      case 'bn2en':
        return bnToEnDigits(bnInput);
      case 'bijoy':
        return unicodeToBijoyBasic(bnInput);
      case 'clean':
        return bnInput
          .normalize('NFC')
          .replace(/[\u200B-\u200D\uFEFF]/g, '')
          .replace(/[ \t]+/g, ' ')
          .replace(/ *\n */g, '\n')
          .trim();
    }
  }, [bnInput, bnMode]);

  const transform = (fn: (s: string) => string) => setText((prev) => fn(prev));

  const copyStr = async (val: string, setFlag: (b: boolean) => void) => {
    if (!val) return;
    await navigator.clipboard.writeText(val);
    setFlag(true);
    window.setTimeout(() => setFlag(false), 1800);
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
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #4338ca 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          Text Case, Word Counter ও বাংলা কনভার্টার
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          লেখার অক্ষর/শব্দ গণনা, কেস পরিবর্তন, ডুপ্লিকেট লাইন বাদ, ফোনোটিক বাংলা টাইপিং, সংখ্যা রূপান্তর ও Bijoy আউটপুট
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('case-counter')}
          className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer ${
            tab === 'case-counter'
              ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
              : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          Text Case &amp; Word Counter
        </button>
        <button
          type="button"
          onClick={() => setTab('bengali-tools')}
          className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer ${
            tab === 'bengali-tools'
              ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
              : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          বাংলা Unicode / Bijoy ও সংখ্যা
        </button>
      </div>

      {tab === 'case-counter' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
            {[
              { label: 'শব্দ (Words)', value: stats.words },
              { label: 'অক্ষর (Chars)', value: stats.chars },
              { label: 'স্পেস ছাড়া', value: stats.charsNoSpace },
              { label: 'লাইন', value: stats.lines },
              { label: 'বাক্য', value: stats.sentences },
              { label: 'পড়ার সময়', value: `${stats.readMin} min` },
            ].map((m) => (
              <div
                key={m.label}
                className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3 text-center"
              >
                <div className="text-xl font-bold text-[#0f2a5c] dark:text-[#ffb347] tabular-nums">
                  {m.value}
                </div>
                <div className="text-[11px] font-semibold text-[var(--mut)]">{m.label}</div>
              </div>
            ))}
          </div>

          <textarea
            rows={10}
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="এখানে আপনার বাংলা বা ইংরেজি লেখা পেস্ট করুন..."
            className="w-full p-4 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm sm:text-base leading-relaxed focus:outline-none focus:border-[#f57c00]"
          />

          <div className="flex flex-wrap gap-2">
            {[
              { label: 'UPPERCASE', fn: (s: string) => s.toUpperCase() },
              { label: 'lowercase', fn: (s: string) => s.toLowerCase() },
              {
                label: 'Title Case',
                fn: (s: string) =>
                  s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()),
              },
              {
                label: 'Sentence case',
                fn: (s: string) =>
                  s
                    .toLowerCase()
                    .replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase()),
              },
              {
                label: 'বাড়তি স্পেস সরান',
                fn: (s: string) => s.replace(/[ \t]+/g, ' ').replace(/^ | $/gm, ''),
              },
              {
                label: 'ফাঁকা লাইন বাদ',
                fn: (s: string) =>
                  s
                    .split('\n')
                    .filter((l) => l.trim().length > 0)
                    .join('\n'),
              },
              {
                label: 'ডুপ্লিকেট লাইন বাদ',
                fn: (s: string) => Array.from(new Set(s.split('\n'))).join('\n'),
              },
              {
                label: 'Sort A → Z',
                fn: (s: string) =>
                  s
                    .split('\n')
                    .sort((a, b) => a.localeCompare(b))
                    .join('\n'),
              },
              {
                label: 'উল্টে দিন (Reverse)',
                fn: (s: string) => s.split('\n').reverse().join('\n'),
              },
            ].map((btn) => (
              <button
                key={btn.label}
                type="button"
                onClick={() => transform(btn.fn)}
                className="px-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] text-xs font-bold cursor-pointer"
              >
                {btn.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2.5 pt-1">
            <button
              type="button"
              disabled={!text}
              onClick={() => copyStr(text, setCopied)}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-sm font-bold bg-[#f57c00] text-white cursor-pointer disabled:opacity-50"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'কপি হয়েছে' : 'কপি করুন'}
            </button>
            <button
              type="button"
              disabled={!text}
              onClick={() =>
                downloadBlob(new Blob([text], { type: 'text/plain;charset=utf-8' }), 'kaajer-text.txt')
              }
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-sm font-bold bg-[#0f2a5c] text-white cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" /> .TXT ডাউনলোড
            </button>
            <button
              type="button"
              onClick={() => setText('')}
              className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-sm font-semibold border border-[var(--bd)] bg-[var(--bg)] text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-4 h-4" /> Clear
            </button>
          </div>
        </section>
      )}

      {tab === 'bengali-tools' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'phonetic', label: 'English → বাংলা (Phonetic)' },
                { id: 'en2bn', label: '123 → ১২৩' },
                { id: 'bn2en', label: '১২৩ → 123' },
                { id: 'bijoy', label: 'Unicode → Bijoy (Basic)' },
                { id: 'clean', label: 'Unicode ক্লিন ও ফিক্স' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => setBnMode(m.id)}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                  bnMode === m.id
                    ? 'bg-[#f57c00] text-white'
                    : 'bg-[var(--bg)] border border-[var(--bd)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="block text-xs font-bold text-[var(--mut)]">ইনপুট লেখা</label>
              <textarea
                rows={8}
                value={bnInput}
                onChange={(e) => setBnInput(e.target.value)}
                placeholder="এখানে লিখুন বা পেস্ট করুন..."
                className="w-full p-3.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm sm:text-base leading-relaxed"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-[#f57c00]">
                  লাইভ আউটপুট প্রিভিউ
                </label>
                <button
                  type="button"
                  disabled={!bnOutput}
                  onClick={() => copyStr(bnOutput, setBnCopied)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#0f2a5c] dark:text-[#ffb347] cursor-pointer disabled:opacity-50"
                >
                  {bnCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                  {bnCopied ? 'কপি হয়েছে' : 'কপি'}
                </button>
              </div>
              <textarea
                rows={8}
                readOnly
                value={bnOutput}
                className="w-full p-3.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm sm:text-base leading-relaxed font-medium"
              />
            </div>
          </div>

          {bnMode === 'bijoy' && (
            <div className="text-xs text-[var(--mut)]">
              নোট: এটি সাধারণ Unicode → Bijoy (SutonnyMJ) ম্যাপিং; যুক্তাক্ষরযুক্ত জটিল শব্দের ক্ষেত্রে পেস্ট করার পর একবার মিলিয়ে নিন।
            </div>
          )}
        </section>
      )}

      <PrivacyNote />
    </div>
  );
};
