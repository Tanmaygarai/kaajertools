import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  History,
  Mic,
  MicOff,
  Moon,
  Search,
  Sparkles,
  Sun,
  Sunrise,
  Sunset,
  X,
} from 'lucide-react';
import { ToolItem } from '../types/tools';
import { useAutoAmbientScene } from './GlobalAmbientBackdrop';

interface AnimatedSearchBarProps {
  inputRef: React.RefObject<HTMLInputElement | null>;
  value: string;
  onChange: (value: string) => void;
  defaultPlaceholder: string;
  tools: ToolItem[];
  onSelectTool: (tool: ToolItem) => void;
  language?: string;
  recentSearches: string[];
  onSaveSearch: (query: string) => void;
  onRemoveSearch: (query: string) => void;
  onClearSearches: () => void;
}

interface BurstParticle {
  id: number;
  x: number;
  y: number;
  bx: number;
  by: number;
  br: number;
  kind: 'flower' | 'sparkle' | 'petal';
  color: string;
}

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

type SpeechRecognitionCtor = new () => SpeechRecognitionInstance;

const CYCLING_PLACEHOLDERS = [
  'Try "passport photo" বা "পাসপোর্ট ফটো"...',
  'Try "barcode scanner" বা "কিউআর স্ক্যান"...',
  'Try "pdf redact" বা "পিডিএফ সাইজ কমান"...',
  'Try "cash counter" বা "নোট গোনা"...',
  'Try "certificate maker" বা "ফর্ম টেমপ্লেট"...',
  'Try "aadhaar crop" বা "প্যান কার্ড"...',
  'Try "signature stamp" বা "রাবার স্ট্যাম্প"...',
];

const QUICK_SHORTCUTS: Array<{ toolId: string; labelBn: string; labelEn: string; fallbackQuery: string }> = [
  { toolId: 'passport-photo-maker', labelBn: 'পাসপোর্ট ফটো', labelEn: 'Passport Photo', fallbackQuery: 'passport' },
  { toolId: 'smart-card-crop', labelBn: 'আধার/প্যান ক্রপ', labelEn: 'Card Crop', fallbackQuery: 'aadhaar' },
  { toolId: 'barcode-scanner', labelBn: 'QR / বারকোড স্ক্যান', labelEn: 'QR/Barcode Scan', fallbackQuery: 'scanner' },
  { toolId: 'pdf-tools-hub', labelBn: 'PDF টুলস', labelEn: 'PDF Tools', fallbackQuery: 'pdf' },
  { toolId: 'pdf-redact', labelBn: 'PDF Redact', labelEn: 'PDF Redact', fallbackQuery: 'redact' },
  { toolId: 'cash-counter', labelBn: 'ক্যাশ কাউন্টার', labelEn: 'Cash Counter', fallbackQuery: 'cash' },
  { toolId: 'certificate-maker', labelBn: 'সার্টিফিকেট', labelEn: 'Certificate', fallbackQuery: 'certificate' },
  { toolId: 'stamp-sign', labelBn: 'রাবার স্ট্যাম্প', labelEn: 'Stamp & Sign', fallbackQuery: 'stamp' },
  { toolId: 'form-templates', labelBn: 'ফর্ম টেমপ্লেট', labelEn: 'Forms', fallbackQuery: 'form' },
];

const BURST_COLORS = ['#f472b6', '#38bdf8', '#fbbf24', '#a78bfa', '#fb923c', '#34d399'];

const MiniButterfly: React.FC<{
  className: string;
  wingTop: string;
  wingBottom: string;
  bodyColor: string;
  slow?: boolean;
}> = ({ className, wingTop, wingBottom, bodyColor, slow }) => (
  <span className={`absolute pointer-events-none ${className} ${slow ? 'kaajer-butterfly-wing-slow' : ''}`}>
    <svg
      viewBox="0 0 28 24"
      className="w-5 h-4 sm:w-[22px] sm:h-[18px] drop-shadow-[0_1px_2px_rgba(15,42,92,0.18)]"
      fill="none"
    >
      <g className="kaajer-butterfly-wing-l">
        <path
          d="M14 11C10.5 4.2 3.2 2.4 2.4 7.6C1.8 11.4 6.8 13.8 13.2 12.6"
          fill={wingTop}
          fillOpacity="0.88"
        />
        <path
          d="M13.5 13C8.5 12.8 4.4 15.6 5.8 19C7 21.8 11.8 20 13.6 14.4"
          fill={wingBottom}
          fillOpacity="0.82"
        />
      </g>
      <g className="kaajer-butterfly-wing-r">
        <path
          d="M14 11C17.5 4.2 24.8 2.4 25.6 7.6C26.2 11.4 21.2 13.8 14.8 12.6"
          fill={wingTop}
          fillOpacity="0.88"
        />
        <path
          d="M14.5 13C19.5 12.8 23.6 15.6 22.2 19C21 21.8 16.2 20 14.4 14.4"
          fill={wingBottom}
          fillOpacity="0.82"
        />
      </g>
      <ellipse cx="14" cy="12.5" rx="1.1" ry="4.2" fill={bodyColor} />
      <path
        d="M13.4 8.5C12.4 6.6 11.2 5.7 10.2 5.4M14.6 8.5C15.6 6.6 16.8 5.7 17.8 5.4"
        stroke={bodyColor}
        strokeWidth="0.9"
        strokeLinecap="round"
      />
    </svg>
  </span>
);

const MiniFlower: React.FC<{
  className: string;
  petalColor: string;
  centerColor: string;
  sizeClass?: string;
}> = ({ className, petalColor, centerColor, sizeClass = 'w-3.5 h-3.5 sm:w-4 sm:h-4' }) => (
  <span className={`absolute pointer-events-none ${className}`}>
    <svg viewBox="0 0 24 24" className={`${sizeClass} drop-shadow-[0_1px_1.5px_rgba(15,42,92,0.1)]`}>
      <ellipse cx="12" cy="6.2" rx="3.2" ry="4.8" fill={petalColor} fillOpacity="0.82" />
      <ellipse cx="17.5" cy="10.2" rx="3.2" ry="4.8" transform="rotate(72 17.5 10.2)" fill={petalColor} fillOpacity="0.8" />
      <ellipse cx="15.4" cy="16.8" rx="3.2" ry="4.8" transform="rotate(144 15.4 16.8)" fill={petalColor} fillOpacity="0.82" />
      <ellipse cx="8.6" cy="16.8" rx="3.2" ry="4.8" transform="rotate(216 8.6 16.8)" fill={petalColor} fillOpacity="0.78" />
      <ellipse cx="6.5" cy="10.2" rx="3.2" ry="4.8" transform="rotate(288 6.5 10.2)" fill={petalColor} fillOpacity="0.8" />
      <circle cx="12" cy="12" r="2.7" fill={centerColor} />
    </svg>
  </span>
);

const RAIN_DROPS = [
  { left: '12%', height: '14px', duration: '1.4s', delay: '0s' },
  { left: '22%', height: '18px', duration: '1.15s', delay: '0.4s' },
  { left: '34%', height: '12px', duration: '1.6s', delay: '0.8s' },
  { left: '46%', height: '17px', duration: '1.25s', delay: '0.2s' },
  { left: '57%', height: '13px', duration: '1.5s', delay: '1.1s' },
  { left: '68%', height: '19px', duration: '1.1s', delay: '0.6s' },
  { left: '79%', height: '14px', duration: '1.45s', delay: '0.3s' },
  { left: '89%', height: '16px', duration: '1.2s', delay: '0.9s' },
];

const STARS_DATA = [
  { left: '16%', top: '20%', size: 12, color: '#f59e0b', dur: '2.4s', delay: '0s' },
  { left: '29%', top: '62%', size: 10, color: '#38bdf8', dur: '3.1s', delay: '0.7s' },
  { left: '45%', top: '18%', size: 13, color: '#a78bfa', dur: '2.7s', delay: '0.3s' },
  { left: '60%', top: '58%', size: 11, color: '#fbbf24', dur: '2.2s', delay: '1.2s' },
  { left: '73%', top: '22%', size: 14, color: '#60a5fa', dur: '2.9s', delay: '0.5s' },
  { left: '84%', top: '60%', size: 11, color: '#f472b6', dur: '2.5s', delay: '0.9s' },
  { left: '91%', top: '25%', size: 9, color: '#fbbf24', dur: '3.3s', delay: '1.5s' },
];

const SNOW_DATA = [
  { left: '14%', size: 10, dur: '4.6s', delay: '0s' },
  { left: '26%', size: 8, dur: '5.4s', delay: '1.2s' },
  { left: '40%', size: 11, dur: '4.9s', delay: '0.6s' },
  { left: '54%', size: 9, dur: '5.8s', delay: '2.1s' },
  { left: '66%', size: 10, dur: '4.5s', delay: '1.5s' },
  { left: '78%', size: 12, dur: '5.2s', delay: '0.4s' },
  { left: '88%', size: 8, dur: '6.1s', delay: '2.8s' },
];

function getTimeOfDayMeta(isEn: boolean) {
  const hour = new Date().getHours();
  if (hour >= 5 && hour < 12) {
    return {
      key: 'morning',
      todClass: 'kaajer-tod-morning',
      greeting: isEn ? 'Good Morning! Find any tool fast' : 'শুভ সকাল! কী টুল খুঁজছেন?',
      Icon: Sunrise,
      iconClass: 'text-amber-500',
    };
  }
  if (hour >= 12 && hour < 17) {
    return {
      key: 'afternoon',
      todClass: 'kaajer-tod-afternoon',
      greeting: isEn ? 'Good Afternoon! Ready to work' : 'শুভ দুপুর! কোন কাজটি করবেন?',
      Icon: Sun,
      iconClass: 'text-sky-500',
    };
  }
  if (hour >= 17 && hour < 20) {
    return {
      key: 'evening',
      todClass: 'kaajer-tod-evening',
      greeting: isEn ? 'Good Evening! Quick tools here' : 'শুভ সন্ধ্যা! দরকারি টুল বেছে নিন',
      Icon: Sunset,
      iconClass: 'text-orange-500',
    };
  }
  return {
    key: 'night',
    todClass: 'kaajer-tod-night',
    greeting: isEn ? 'Good Night! Calm workspace' : 'শুভ রাত্রি! যেকোনো টুল খুঁজুন',
    Icon: Moon,
    iconClass: 'text-indigo-400',
  };
}

export const AnimatedSearchBar: React.FC<AnimatedSearchBarProps> = ({
  inputRef,
  value,
  onChange,
  defaultPlaceholder,
  tools,
  onSelectTool,
  language = 'bn',
  recentSearches,
  onSaveSearch,
  onRemoveSearch,
  onClearSearches,
}) => {
  const wrapperRef = useRef<HTMLElement | null>(null);
  const surfaceRef = useRef<HTMLDivElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const burstIdRef = useRef(0);

  const isEn = language === 'en';
  const [hintIndex, setHintIndex] = useState(0);
  const [isFocused, setIsFocused] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [bursts, setBursts] = useState<BurstParticle[]>([]);
  const scene = useAutoAmbientScene();

  const tod = useMemo(() => getTimeOfDayMeta(isEn), [isEn]);
  const TodIcon = tod.Icon;

  const hints = useMemo(() => [defaultPlaceholder, ...CYCLING_PLACEHOLDERS], [defaultPlaceholder]);
  const isSearching = value.trim().length > 0;

  useEffect(() => {
    if (isSearching || isFocused) return;
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const timer = window.setInterval(() => {
      setHintIndex((prev) => (prev + 1) % hints.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [isSearching, isFocused, hints.length]);

  // Close recent searches dropdown on outside click
  useEffect(() => {
    const handlePointerDown = (e: MouseEvent) => {
      if (!wrapperRef.current?.contains(e.target as Node)) {
        setShowHistory(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, []);

  // Stop speech recognition on unmount
  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        // Ignore cleanup errors
      }
    };
  }, []);

  // Clear transient voice notice after 3.5s
  useEffect(() => {
    if (!voiceNote) return;
    const t = window.setTimeout(() => setVoiceNote(null), 3500);
    return () => window.clearTimeout(t);
  }, [voiceNote]);

  const spawnBurstAt = useCallback((clientX: number, clientY: number) => {
    if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) {
      return;
    }
    const rect = surfaceRef.current?.getBoundingClientRect();
    if (!rect) return;
    const x = Math.min(Math.max(clientX - rect.left, 16), rect.width - 16);
    const y = Math.min(Math.max(clientY - rect.top, 12), rect.height - 12);

    const created: BurstParticle[] = Array.from({ length: 8 }).map((_, i) => {
      const angle = (Math.PI * 2 * i) / 8 + (Math.random() - 0.5) * 0.4;
      const dist = 28 + Math.random() * 26;
      const id = ++burstIdRef.current;
      return {
        id,
        x,
        y,
        bx: Math.round(Math.cos(angle) * dist),
        by: Math.round(Math.sin(angle) * dist - 10),
        br: Math.round((Math.random() - 0.5) * 240),
        kind: i % 3 === 0 ? 'flower' : i % 3 === 1 ? 'sparkle' : 'petal',
        color: BURST_COLORS[(id + i) % BURST_COLORS.length],
      };
    });

    setBursts((prev) => [...prev.slice(-16), ...created]);
    const createdIds = new Set(created.map((p) => p.id));
    window.setTimeout(() => {
      setBursts((prev) => prev.filter((p) => !createdIds.has(p.id)));
    }, 980);
  }, []);

  const toggleVoiceSearch = () => {
    const win = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const SpeechCtor = win.SpeechRecognition || win.webkitSpeechRecognition;

    if (!SpeechCtor) {
      setVoiceNote(
        isEn
          ? 'Voice search is not supported in this browser. Try Chrome or Edge.'
          : 'এই ব্রাউজারে ভয়েস সার্চ সাপোর্ট নেই। Chrome বা Edge ব্যবহার করুন।'
      );
      return;
    }

    if (isListening) {
      recognitionRef.current?.stop();
      setIsListening(false);
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = isEn ? 'en-IN' : 'bn-IN';
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;

      recognition.onresult = (event) => {
        const transcript = event.results?.[0]?.[0]?.transcript?.trim();
        if (transcript) {
          onChange(transcript);
          onSaveSearch(transcript);
          setShowHistory(false);
          setVoiceNote(isEn ? `Heard: "${transcript}"` : `শোনা গেছে: "${transcript}"`);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setVoiceNote(
            isEn
              ? 'Microphone permission denied. Please allow mic access.'
              : 'মাইক্রোফোন পারমিশন দেওয়া হয়নি। ব্রাউজারে মাইক Allow করুন।'
          );
        } else if (event.error !== 'aborted') {
          setVoiceNote(
            isEn ? 'Could not hear clearly. Try again.' : 'স্পষ্ট শোনা যায়নি, আবার চেষ্টা করুন।'
          );
        }
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      setIsListening(true);
      setVoiceNote(isEn ? 'Listening... Speak a tool name' : 'শুনছি... যেকোনো টুলের নাম বলুন');
      recognition.start();
    } catch {
      setIsListening(false);
      setVoiceNote(isEn ? 'Unable to start microphone.' : 'মাইক্রোফোন চালু করা যায়নি।');
    }
  };

  const handleShortcutClick = (item: (typeof QUICK_SHORTCUTS)[number]) => {
    const matched = tools.find((tool) => tool.id === item.toolId);
    if (matched) {
      onSelectTool(matched);
    } else {
      onChange(item.fallbackQuery);
      onSaveSearch(item.fallbackQuery);
    }
  };

  const activeHint = hints[hintIndex] ?? defaultPlaceholder;
  const hasHistoryDropdown = showHistory && !isSearching && recentSearches.length > 0;

  return (
    <section
      ref={wrapperRef}
      aria-label="Tool Search"
      className="space-y-2.5"
    >
      {/* Compact Time-of-Day Greeting (scene rotates automatically across the whole site) */}
      <div className="flex items-center px-1">
        <div className="inline-flex items-center gap-1.5 text-xs sm:text-[13px] font-semibold text-[var(--mut)]">
          <TodIcon className={`w-4 h-4 shrink-0 ${tod.iconClass}`} />
          <span>{tod.greeting}</span>
        </div>
      </div>

      {/* Animated Glowing Search Bar */}
      <div className={`kaajer-search-wrapper ${tod.todClass}`}>
        <div className="kaajer-search-aura" aria-hidden="true" />

        <div className="kaajer-search-border">
          <div
            ref={surfaceRef}
            onClick={(e) => {
              // Avoid double-burst when clicking icon buttons directly
              if ((e.target as HTMLElement).closest('button')) return;
              spawnBurstAt(e.clientX, e.clientY);
            }}
            className="kaajer-search-surface flex items-center px-2 sm:px-3 py-1.5 sm:py-2"
          >
            {/* Drifting light sheen wave */}
            <div className="kaajer-search-sheen" aria-hidden="true" />

            {/* Active Seasonal Scene Layer */}
            <div
              aria-hidden="true"
              className={`absolute inset-0 overflow-hidden pointer-events-none transition-opacity duration-300 ${
                isSearching || isFocused ? 'opacity-25' : 'opacity-95'
              }`}
            >
              {scene === 'spring' && (
                <>
                  <MiniFlower
                    className="kaajer-flower-1 left-[18%] bottom-[4%]"
                    petalColor="#f9a8d4"
                    centerColor="#fbbf24"
                  />
                  <MiniFlower
                    className="kaajer-flower-2 right-[20%] bottom-[8%]"
                    petalColor="#bae6fd"
                    centerColor="#f59e0b"
                    sizeClass="w-3 h-3 sm:w-3.5 sm:h-3.5"
                  />
                  <MiniFlower
                    className="kaajer-flower-3 left-[46%] bottom-[6%] hidden sm:block"
                    petalColor="#fde68a"
                    centerColor="#f97316"
                    sizeClass="w-3.5 h-3.5"
                  />
                  <MiniFlower
                    className="kaajer-flower-4 right-[34%] bottom-[6%] hidden sm:block"
                    petalColor="#ddd6fe"
                    centerColor="#facc15"
                    sizeClass="w-3 h-3"
                  />
                  <MiniFlower
                    className="kaajer-flower-5 right-[10%] top-[20%]"
                    petalColor="#fbcfe8"
                    centerColor="#f59e0b"
                    sizeClass="w-3 h-3 sm:w-3.5 sm:h-3.5"
                  />
                  <MiniFlower
                    className="kaajer-flower-6 left-[34%] top-[16%] hidden md:block"
                    petalColor="#a5f3fc"
                    centerColor="#fb923c"
                    sizeClass="w-3 h-3"
                  />
                  <MiniButterfly
                    className="kaajer-butterfly-path-1 left-[10%] top-[36%]"
                    wingTop="#60a5fa"
                    wingBottom="#a78bfa"
                    bodyColor="#1e3a8a"
                  />
                  <MiniButterfly
                    className="kaajer-butterfly-path-2 right-[8%] top-[34%]"
                    wingTop="#fb923c"
                    wingBottom="#fbbf24"
                    bodyColor="#7c2d12"
                    slow
                  />
                  <MiniButterfly
                    className="kaajer-butterfly-path-3 right-[22%] top-[24%] hidden sm:block"
                    wingTop="#f472b6"
                    wingBottom="#c084fc"
                    bodyColor="#581c87"
                  />
                </>
              )}

              {scene === 'rain' && (
                <>
                  {RAIN_DROPS.map((drop, i) => (
                    <span
                      key={i}
                      className="kaajer-raindrop"
                      style={{
                        left: drop.left,
                        height: drop.height,
                        animationDuration: drop.duration,
                        animationDelay: drop.delay,
                      }}
                    />
                  ))}
                  <span className="kaajer-rain-ripple left-[24%] bottom-[8%]" style={{ animationDelay: '0.2s' }} />
                  <span className="kaajer-rain-ripple left-[58%] bottom-[10%]" style={{ animationDelay: '1.1s' }} />
                  <span className="kaajer-rain-ripple left-[78%] bottom-[8%]" style={{ animationDelay: '1.8s' }} />
                </>
              )}

              {scene === 'stars' && (
                <>
                  {STARS_DATA.map((st, i) => (
                    <span
                      key={i}
                      className="kaajer-star"
                      style={{
                        left: st.left,
                        top: st.top,
                        animationDuration: st.dur,
                        animationDelay: st.delay,
                      }}
                    >
                      <svg width={st.size} height={st.size} viewBox="0 0 24 24" fill={st.color}>
                        <path d="M12 2L14.4 9.6L22 12L14.4 14.4L12 22L9.6 14.4L2 12L9.6 9.6L12 2Z" />
                      </svg>
                    </span>
                  ))}
                </>
              )}

              {scene === 'snow' && (
                <>
                  {SNOW_DATA.map((sn, i) => (
                    <span
                      key={i}
                      className="kaajer-snowflake text-sky-400/80 dark:text-sky-100/85"
                      style={{
                        left: sn.left,
                        fontSize: sn.size,
                        animationDuration: sn.dur,
                        animationDelay: sn.delay,
                      }}
                    >
                      ❄
                    </span>
                  ))}
                </>
              )}
            </div>

            {/* Click Burst Petals & Sparkles */}
            {bursts.map((p) => (
              <span
                key={p.id}
                aria-hidden="true"
                className="kaajer-burst-particle"
                style={
                  {
                    left: `${p.x}px`,
                    top: `${p.y}px`,
                    '--bx': `${p.bx}px`,
                    '--by': `${p.by}px`,
                    '--br': `${p.br}deg`,
                  } as React.CSSProperties
                }
              >
                {p.kind === 'flower' ? (
                  <svg width="13" height="13" viewBox="0 0 24 24">
                    <ellipse cx="12" cy="6.2" rx="3.2" ry="4.8" fill={p.color} />
                    <ellipse cx="17.5" cy="10.2" rx="3.2" ry="4.8" transform="rotate(72 17.5 10.2)" fill={p.color} />
                    <ellipse cx="15.4" cy="16.8" rx="3.2" ry="4.8" transform="rotate(144 15.4 16.8)" fill={p.color} />
                    <ellipse cx="8.6" cy="16.8" rx="3.2" ry="4.8" transform="rotate(216 8.6 16.8)" fill={p.color} />
                    <ellipse cx="6.5" cy="10.2" rx="3.2" ry="4.8" transform="rotate(288 6.5 10.2)" fill={p.color} />
                    <circle cx="12" cy="12" r="2.6" fill="#fef08a" />
                  </svg>
                ) : p.kind === 'sparkle' ? (
                  <svg width="11" height="11" viewBox="0 0 24 24" fill={p.color}>
                    <path d="M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5L12 2Z" />
                  </svg>
                ) : (
                  <span
                    className="block w-2.5 h-1.5 rounded-full"
                    style={{ backgroundColor: p.color }}
                  />
                )}
              </span>
            ))}

            {/* Left Search + subtle sparkle badge */}
            <div className="relative z-10 flex items-center justify-center w-10 h-10 rounded-full shrink-0 bg-white/80 dark:bg-sky-400/15 border border-sky-200/80 dark:border-sky-300/20 shadow-xs">
              <Search
                className={`w-[18px] h-[18px] transition-colors duration-200 ${
                  isFocused || isSearching
                    ? 'text-[#f57c00]'
                    : 'text-sky-600 dark:text-sky-300'
                }`}
              />
              <Sparkles
                aria-hidden="true"
                className="kaajer-sparkle-icon w-2.5 h-2.5 text-[#f57c00] dark:text-amber-300 absolute -top-0.5 -right-0.5"
              />
            </div>

            {/* Input with smooth cycling placeholder overlay */}
            <div className="relative z-10 flex-1 min-w-0">
              {!value && (
                <span
                  key={isFocused ? 'focused' : hintIndex}
                  aria-hidden="true"
                  className="kaajer-placeholder-anim absolute inset-y-0 left-3 right-2 flex items-center text-sm sm:text-base text-slate-600/85 dark:text-slate-300/75 truncate pointer-events-none select-none"
                >
                  {isListening
                    ? isEn
                      ? 'Listening... speak now'
                      : 'শুনছি... এখন বলুন'
                    : isFocused
                      ? defaultPlaceholder
                      : activeHint}
                </span>
              )}
              <input
                ref={inputRef}
                type="search"
                value={value}
                onChange={(e) => {
                  onChange(e.target.value);
                  if (e.target.value.trim().length > 0) setShowHistory(false);
                }}
                onFocus={() => {
                  setIsFocused(true);
                  if (!value.trim() && recentSearches.length > 0) setShowHistory(true);
                }}
                onBlur={() => setIsFocused(false)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && value.trim()) {
                    onSaveSearch(value.trim());
                    setShowHistory(false);
                  } else if (e.key === 'Escape') {
                    setShowHistory(false);
                  }
                }}
                placeholder=""
                aria-label="Search all tools"
                className="kaajer-search-input relative w-full pl-3 pr-2 py-2.5 bg-transparent text-[#0f2442] dark:text-[#eef4ff] text-sm sm:text-base font-medium focus:outline-none"
              />
            </div>

            {/* Right Controls: Voice Mic + Clear / Shortcut */}
            <div className="relative z-10 flex items-center gap-1.5 shrink-0 pr-0.5">
              <button
                type="button"
                onClick={toggleVoiceSearch}
                title={isEn ? 'Voice search' : 'ভয়েস সার্চ (বলে খুঁজুন)'}
                aria-label={isEn ? 'Voice search' : 'ভয়েস সার্চ'}
                aria-pressed={isListening}
                className={`inline-flex items-center justify-center w-9 h-9 rounded-full border shadow-xs cursor-pointer transition-colors ${
                  isListening
                    ? 'kaajer-mic-active bg-red-500 border-red-500 text-white'
                    : 'bg-white/80 dark:bg-slate-800/80 hover:bg-white dark:hover:bg-slate-700 text-sky-600 dark:text-sky-300 border-sky-200/80 dark:border-sky-300/20'
                }`}
              >
                {isListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
              </button>

              {isSearching ? (
                <button
                  type="button"
                  onClick={() => {
                    onChange('');
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear search"
                  className="inline-flex items-center gap-1 px-2.5 sm:px-3 py-1.5 rounded-full text-xs font-bold bg-white/85 dark:bg-slate-800/85 hover:bg-white dark:hover:bg-slate-700 text-[#0f2442] dark:text-white border border-sky-200/80 dark:border-sky-300/20 shadow-xs cursor-pointer transition-colors"
                >
                  <X className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Clear</span>
                </button>
              ) : (
                <kbd
                  title="Press / to search"
                  className="hidden sm:inline-flex items-center justify-center min-w-[28px] h-7 px-2 text-xs font-bold text-slate-600 dark:text-sky-200 bg-white/75 dark:bg-slate-800/75 border border-sky-200/80 dark:border-sky-300/20 rounded-full pointer-events-none shadow-xs"
                >
                  /
                </kbd>
              )}
            </div>
          </div>
        </div>

        {/* Recent Search History Dropdown */}
        {hasHistoryDropdown && (
          <div className="mt-2 rounded-[18px] border border-[var(--bd)] bg-[var(--card)]/95 backdrop-blur-md shadow-lg p-3 space-y-2 relative z-20">
            <div className="flex items-center justify-between px-1">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--mut)]">
                <History className="w-3.5 h-3.5 text-sky-500" />
                <span>{isEn ? 'Recent Searches' : 'সাম্প্রতিক সার্চ'}</span>
              </div>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={onClearSearches}
                className="text-[11px] font-bold text-rose-500 hover:underline cursor-pointer"
              >
                {isEn ? 'Clear all' : 'সব মুছুন'}
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {recentSearches.map((term) => (
                <span
                  key={term}
                  className="inline-flex items-center gap-1 pl-2.5 pr-1 py-1 rounded-full text-xs font-medium bg-[var(--bg)] border border-[var(--bd)] text-[var(--tx)]"
                >
                  <button
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => {
                      onChange(term);
                      setShowHistory(false);
                    }}
                    className="hover:text-[#f57c00] cursor-pointer"
                  >
                    {term}
                  </button>
                  <button
                    type="button"
                    aria-label={`Remove ${term}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => onRemoveSearch(term)}
                    className="p-0.5 rounded-full hover:bg-slate-500/15 text-[var(--mut)] cursor-pointer"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Transient Voice Status Notice */}
      {voiceNote && (
        <div className="px-2 text-xs font-semibold text-sky-700 dark:text-sky-300 flex items-center gap-1.5">
          <Mic className="w-3.5 h-3.5 shrink-0" />
          <span>{voiceNote}</span>
        </div>
      )}

      {/* Quick Popular Tool Shortcut Chips */}
      <div className="flex items-center gap-1.5 overflow-x-auto kaajer-no-scrollbar pb-0.5 px-0.5">
        <span className="text-[11px] font-bold text-[var(--mut)] shrink-0 mr-0.5">
          {isEn ? 'Quick:' : 'দ্রুত:'}
        </span>
        {QUICK_SHORTCUTS.map((item) => (
          <button
            key={item.toolId}
            type="button"
            onClick={() => handleShortcutClick(item)}
            className="shrink-0 inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-[var(--card)] hover:bg-sky-50 dark:hover:bg-sky-900/35 border border-[var(--bd)] hover:border-sky-300 dark:hover:border-sky-500/50 text-[var(--tx)] shadow-xs transition-colors cursor-pointer"
          >
            {isEn ? item.labelEn : item.labelBn}
          </button>
        ))}
      </div>
    </section>
  );
};
