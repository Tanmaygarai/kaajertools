import React, { useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, RefreshCw, Upload } from 'lucide-react';
import { formatBytes } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface SecurityDpiPageProps {
  onBack: () => void;
}

type UtilTab = 'password' | 'dpi' | 'color';

function generateSecureValue(opts: {
  mode: 'password' | 'pin';
  length: number;
  upper: boolean;
  lower: boolean;
  digits: boolean;
  symbols: boolean;
}): string {
  if (opts.mode === 'pin') {
    const arr = new Uint32Array(opts.length);
    crypto.getRandomValues(arr);
    return Array.from(arr, (n) => n % 10).join('');
  }
  let pool = '';
  if (opts.lower) pool += 'abcdefghijkmnopqrstuvwxyz';
  if (opts.upper) pool += 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  if (opts.digits) pool += '23456789';
  if (opts.symbols) pool += '!@#$%&*?-_+=';
  if (!pool) pool = 'abcdefghijkmnopqrstuvwxyz23456789';

  const arr = new Uint32Array(opts.length);
  crypto.getRandomValues(arr);
  return Array.from(arr, (n) => pool[n % pool.length]).join('');
}

function rgbToHex(r: number, g: number, b: number): string {
  return (
    '#' +
    [r, g, b].map((v) => v.toString(16).padStart(2, '0')).join('').toUpperCase()
  );
}

function hexToLum(hex: string): number {
  const clean = hex.replace('#', '');
  if (clean.length !== 6) return 0;
  const r = parseInt(clean.slice(0, 2), 16) / 255;
  const g = parseInt(clean.slice(2, 4), 16) / 255;
  const b = parseInt(clean.slice(4, 6), 16) / 255;
  const toLin = (c: number) => (c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4));
  return 0.2126 * toLin(r) + 0.7152 * toLin(g) + 0.0722 * toLin(b);
}

function contrastRatio(c1: string, c2: string): number {
  const l1 = hexToLum(c1);
  const l2 = hexToLum(c2);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export const SecurityDpiPage: React.FC<SecurityDpiPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<UtilTab>('password');

  // --- Password & PIN ---
  const [pwdMode, setPwdMode] = useState<'password' | 'pin'>('password');
  const [pwdLen, setPwdLen] = useState(14);
  const [useUpper, setUseUpper] = useState(true);
  const [useLower, setUseLower] = useState(true);
  const [useDigits, setUseDigits] = useState(true);
  const [useSymbols, setUseSymbols] = useState(true);
  const [pwd, setPwd] = useState(() =>
    generateSecureValue({
      mode: 'password',
      length: 14,
      upper: true,
      lower: true,
      digits: true,
      symbols: true,
    })
  );
  const [copiedPwd, setCopiedPwd] = useState(false);

  // --- DPI Checker ---
  const [dpiImg, setDpiImg] = useState<{
    url: string;
    name: string;
    size: number;
    w: number;
    h: number;
  } | null>(null);

  // --- Color Picker & Contrast ---
  const [fgColor, setFgColor] = useState('#0F2A5C');
  const [bgColor, setBgColor] = useState('#FFFFFF');
  const [pickedHex, setPickedHex] = useState('#0F2A5C');
  const [pickedRgb, setPickedRgb] = useState('rgb(15, 42, 92)');
  const [copiedColor, setCopiedColor] = useState(false);
  const pickerCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [hasPickerImg, setHasPickerImg] = useState(false);

  const regen = (nextMode = pwdMode, nextLen = pwdLen) => {
    setPwd(
      generateSecureValue({
        mode: nextMode,
        length: nextLen,
        upper: useUpper,
        lower: useLower,
        digits: useDigits,
        symbols: useSymbols,
      })
    );
    setCopiedPwd(false);
  };

  const ratio = useMemo(() => contrastRatio(fgColor, bgColor), [fgColor, bgColor]);

  const handleDpiFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      if (dpiImg) URL.revokeObjectURL(dpiImg.url);
      setDpiImg({ url, name: f.name, size: f.size, w: im.width, h: im.height });
    };
    im.src = url;
  };

  const handlePickerImage = (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    const url = URL.createObjectURL(f);
    const im = new Image();
    im.onload = () => {
      const c = pickerCanvasRef.current;
      if (c) {
        const scale = im.width > 640 ? 640 / im.width : 1;
        c.width = Math.round(im.width * scale);
        c.height = Math.round(im.height * scale);
        const ctx = c.getContext('2d')!;
        ctx.drawImage(im, 0, 0, c.width, c.height);
        setHasPickerImg(true);
      }
      URL.revokeObjectURL(url);
    };
    im.src = url;
  };

  const pickPixel = (e: React.MouseEvent<HTMLCanvasElement>) => {
    const c = pickerCanvasRef.current;
    if (!c) return;
    const rect = c.getBoundingClientRect();
    const x = Math.floor(((e.clientX - rect.left) / rect.width) * c.width);
    const y = Math.floor(((e.clientY - rect.top) / rect.height) * c.height);
    const [r, g, b] = c.getContext('2d')!.getImageData(x, y, 1, 1).data;
    const hex = rgbToHex(r, g, b);
    setPickedHex(hex);
    setPickedRgb(`rgb(${r}, ${g}, ${b})`);
    setFgColor(hex);
  };

  const copyText = async (val: string, setter: (v: boolean) => void) => {
    await navigator.clipboard.writeText(val);
    setter(true);
    window.setTimeout(() => setter(false), 1800);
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
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #6d28d9 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          Password Generator, Image DPI ও Color Picker
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          শক্তিশালী পাসওয়ার্ড/PIN, ছবির প্রিন্ট কোয়ালিটি (DPI) যাচাই এবং ছবি থেকে রঙ বাছাই + কনট্রাস্ট চেকার
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        {(
          [
            { id: 'password', label: 'Password & PIN' },
            { id: 'dpi', label: 'Image DPI Checker' },
            { id: 'color', label: 'Color Picker & Contrast' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer ${
              tab === item.id
                ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                : 'bg-[var(--card)] border border-[var(--bd)]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Password & PIN */}
      {tab === 'password' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setPwdMode('password');
                setPwdLen(14);
                regen('password', 14);
              }}
              className={`px-4 py-1.5 rounded-lg text-sm font-bold cursor-pointer ${
                pwdMode === 'password'
                  ? 'bg-[#f57c00] text-white'
                  : 'bg-[var(--bg)] border border-[var(--bd)]'
              }`}
            >
              Password
            </button>
            <button
              type="button"
              onClick={() => {
                setPwdMode('pin');
                setPwdLen(6);
                regen('pin', 6);
              }}
              className={`px-4 py-1.5 rounded-lg text-sm font-bold cursor-pointer ${
                pwdMode === 'pin'
                  ? 'bg-[#f57c00] text-white'
                  : 'bg-[var(--bg)] border border-[var(--bd)]'
              }`}
            >
              Numeric PIN
            </button>
          </div>

          <div className="rounded-xl bg-[#0f2a5c] text-[#ffb347] p-4 flex flex-wrap items-center justify-between gap-3">
            <span className="font-mono text-xl sm:text-2xl font-bold break-all">{pwd}</span>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={() => regen()}
                className="p-2 rounded-lg bg-white/15 hover:bg-white/25 text-white cursor-pointer"
                title="Generate new"
              >
                <RefreshCw className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => copyText(pwd, setCopiedPwd)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#f57c00] text-white text-xs font-bold cursor-pointer"
              >
                {copiedPwd ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedPwd ? 'কপি হয়েছে' : 'কপি'}
              </button>
            </div>
          </div>

          <div className="space-y-3">
            <label className="block text-xs font-bold tabular-nums">
              দৈর্ঘ্য (Length): {pwdLen}
              <input
                type="range"
                min={pwdMode === 'pin' ? 4 : 6}
                max={pwdMode === 'pin' ? 12 : 40}
                value={pwdLen}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  setPwdLen(v);
                  regen(pwdMode, v);
                }}
                className="w-full accent-[#f57c00] mt-1"
              />
            </label>

            {pwdMode === 'password' && (
              <div className="flex flex-wrap gap-4 text-xs font-semibold">
                {[
                  { label: 'বড় হাতের (A-Z)', val: useUpper, set: setUseUpper },
                  { label: 'ছোট হাতের (a-z)', val: useLower, set: setUseLower },
                  { label: 'সংখ্যা (0-9)', val: useDigits, set: setUseDigits },
                  { label: 'চিহ্ন (!@#$%)', val: useSymbols, set: setUseSymbols },
                ].map((opt) => (
                  <label key={opt.label} className="inline-flex items-center gap-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={opt.val}
                      onChange={(e) => opt.set(e.target.checked)}
                      className="accent-[#f57c00]"
                    />
                    {opt.label}
                  </label>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {/* DPI Checker */}
      {tab === 'dpi' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
          <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[var(--bd)] hover:border-[#f57c00] bg-[var(--bg)] p-6 text-center cursor-pointer">
            <Upload className="w-6 h-6 text-[#f57c00] mb-2" />
            <span className="text-sm font-bold">প্রিন্ট কোয়ালিটি চেক করতে একটি ছবি বেছে নিন</span>
            <input type="file" accept="image/*" className="hidden" onChange={handleDpiFile} />
          </label>

          {dpiImg && (
            <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
              <div className="md:col-span-5 flex justify-center rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
                <img
                  src={dpiImg.url}
                  alt={dpiImg.name}
                  className="max-h-64 rounded object-contain bg-white"
                />
              </div>
              <div className="md:col-span-7 space-y-3">
                <div className="text-sm font-bold truncate">{dpiImg.name}</div>
                <div className="grid grid-cols-2 gap-2.5 text-xs tabular-nums">
                  <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
                    <div className="text-[var(--mut)]">Resolution</div>
                    <div className="text-base font-bold">{dpiImg.w} × {dpiImg.h} px</div>
                  </div>
                  <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-3">
                    <div className="text-[var(--mut)]">File Size</div>
                    <div className="text-base font-bold">{formatBytes(dpiImg.size)}</div>
                  </div>
                </div>

                <div className="rounded-xl border border-[var(--bd)] overflow-hidden text-xs sm:text-sm">
                  <table className="w-full">
                    <thead>
                      <tr className="bg-[#0f2a5c] text-white text-left">
                        <th className="p-2.5">প্রিন্ট মান</th>
                        <th className="p-2.5">সর্বোচ্চ পরিষ্কার সাইজ (inch)</th>
                        <th className="p-2.5">A4 প্রিন্ট?</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--bd)] tabular-nums">
                      {[150, 200, 300].map((d) => {
                        const wi = dpiImg.w / d;
                        const hi = dpiImg.h / d;
                        const fitsA4 = Math.min(wi, hi) >= 8.2 && Math.max(wi, hi) >= 11.6;
                        return (
                          <tr key={d}>
                            <td className="p-2.5 font-bold">{d} DPI</td>
                            <td className="p-2.5">{wi.toFixed(1)}" × {hi.toFixed(1)}"</td>
                            <td className={`p-2.5 font-bold ${fitsA4 ? 'text-emerald-600' : 'text-amber-600'}`}>
                              {fitsA4 ? '✓ ঝকঝকে হবে' : 'ছোট প্রিন্টে ভালো'}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Color Picker & Contrast */}
      {tab === 'color' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 space-y-3">
            <label className="inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs sm:text-sm font-bold bg-[#0f2a5c] text-white cursor-pointer">
              <Upload className="w-4 h-4 text-[#ffb347]" />
              ছবি আপলোড করে যেকোনো জায়গায় ক্লিক করুন
              <input type="file" accept="image/*" className="hidden" onChange={handlePickerImage} />
            </label>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-2 flex justify-center overflow-auto">
              <canvas
                ref={pickerCanvasRef}
                onClick={pickPixel}
                className={`max-w-full rounded cursor-crosshair ${hasPickerImg ? '' : 'hidden'}`}
              />
              {!hasPickerImg && (
                <div className="py-16 text-xs text-[var(--mut)] text-center">
                  কোনো ছবি আপলোড করে রঙ বাছাই করুন অথবা ডানপাশে সরাসরি রঙ বেছে নিন
                </div>
              )}
            </div>
            <div className="flex items-center gap-3 p-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)]">
              <span
                className="w-10 h-10 rounded-lg border border-black/20 shrink-0"
                style={{ backgroundColor: pickedHex }}
              />
              <div className="text-xs font-mono">
                <div className="font-bold text-sm">{pickedHex}</div>
                <div className="text-[var(--mut)]">{pickedRgb}</div>
              </div>
              <button
                type="button"
                onClick={() => copyText(pickedHex, setCopiedColor)}
                className="ml-auto px-3 py-1.5 rounded-lg bg-[#f57c00] text-white text-xs font-bold cursor-pointer"
              >
                {copiedColor ? 'কপি হয়েছে' : 'HEX কপি'}
              </button>
            </div>
          </div>

          <div className="lg:col-span-5 space-y-4">
            <h2 className="text-base font-bold m-0">Contrast Ratio Checker</h2>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">Text Color</label>
                <input
                  type="color"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value.toUpperCase())}
                  className="w-full h-10 rounded-lg border border-[var(--bd)] cursor-pointer"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">Background</label>
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value.toUpperCase())}
                  className="w-full h-10 rounded-lg border border-[var(--bd)] cursor-pointer"
                />
              </div>
            </div>

            <div
              style={{ color: fgColor, backgroundColor: bgColor }}
              className="rounded-xl border border-[var(--bd)] p-5 text-center space-y-1"
            >
              <div className="text-xl font-bold">নমুনা শিরোনাম / Sample</div>
              <div className="text-xs">এই রঙে লেখা পরিষ্কার পড়া যাবে কিনা দেখে নিন।</div>
            </div>

            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-4 flex items-center justify-between tabular-nums">
              <span className="text-xs font-bold text-[var(--mut)]">Contrast Ratio</span>
              <span className="text-xl font-bold">
                {ratio.toFixed(2)}:1{' '}
                <span className={`text-xs ml-1 ${ratio >= 4.5 ? 'text-emerald-600' : 'text-rose-600'}`}>
                  {ratio >= 7 ? '(AAA ✓)' : ratio >= 4.5 ? '(AA ✓)' : '(Low)'}
                </span>
              </span>
            </div>
          </div>
        </section>
      )}

      <PrivacyNote />
    </div>
  );
};
