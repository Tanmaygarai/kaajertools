import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, ImagePlus, Palette, Printer, X } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface PosterMakerPageProps {
  onBack: () => void;
}

type PosterTemplate = 'festival' | 'notice' | 'offer' | 'thumbnail';
type PosterRatio = '1:1' | '3:4' | '16:9';

interface ThemePalette {
  id: string;
  label: string;
  bg1: string;
  bg2: string;
  accent: string;
  text: string;
}

const THEMES: ThemePalette[] = [
  { id: 'royal-navy', label: 'Royal Navy', bg1: '#0f2a5c', bg2: '#1d4ed8', accent: '#ffb347', text: '#ffffff' },
  { id: 'puja-crimson', label: 'Festive Red', bg1: '#7f1d1d', bg2: '#dc2626', accent: '#fde047', text: '#ffffff' },
  { id: 'eid-emerald', label: 'Emerald Gold', bg1: '#064e3b', bg2: '#059669', accent: '#fcd34d', text: '#ffffff' },
  { id: 'warm-saffron', label: 'Saffron Glow', bg1: '#9a3412', bg2: '#ea580c', accent: '#fef08a', text: '#ffffff' },
  { id: 'clean-light', label: 'Clean Notice', bg1: '#ffffff', bg2: '#f1f5f9', accent: '#0f2a5c', text: '#0f2a5c' },
];

const TEMPLATE_DEFAULTS: Record<
  PosterTemplate,
  { badge: string; title: string; subtitle: string; highlight: string; footer: string; ratio: PosterRatio; themeId: string }
> = {
  festival: {
    badge: 'শুভ উৎসব',
    title: 'শারদীয় দুর্গাপূজার আন্তরিক শুভেচ্ছা',
    subtitle: 'আপনার ও আপনার পরিবারের সকলের জীবন আনন্দে ও শান্তিতে ভরে উঠুক।',
    highlight: 'শুভেচ্ছান্তে: সকল সদস্য',
    footer: 'মা ডিজিটাল স্টুডিও & সাইবার ক্যাফে · স্টেশন রোড',
    ratio: '1:1',
    themeId: 'puja-crimson',
  },
  notice: {
    badge: 'জরুরি নোটিশ',
    title: 'আজ আমাদের দোকান বন্ধ থাকবে',
    subtitle: 'বিশেষ কাজের জন্য আজ দোকান বন্ধ। আগামীকাল সকাল ৯টা থেকে আবার যথারীতি খোলা থাকবে।',
    highlight: 'পুনরায় খুলবে: আগামীকাল সকাল ৯:০০',
    footer: 'জরুরি প্রয়োজনে কল করুন: 90000 00000',
    ratio: '3:4',
    themeId: 'clean-light',
  },
  offer: {
    badge: 'স্পেশাল অফার',
    title: 'পাসপোর্ট সাইজ ফটো মাত্র ₹৪০',
    subtitle: 'মাত্র ৫ মিনিটে ঝকঝকে গ্লসি প্রিন্ট! সাথে আধার, প্যান, রেশন কার্ড প্রিন্ট ও ল্যামিনেশন।',
    highlight: '৮ কপি • ₹৪০ মাত্র',
    footer: 'ঠিকানা: মেইন রোড · কল: 90000 00000',
    ratio: '1:1',
    themeId: 'warm-saffron',
  },
  thumbnail: {
    badge: 'নতুন আপডেট',
    title: 'নতুন সরকারি চাকরির বিজ্ঞপ্তি ২০২৬',
    subtitle: 'যোগ্যতা, বয়সসীমা ও অনলাইন আবেদনের সম্পূর্ণ নিয়ম জানুন',
    highlight: 'WATCH NOW',
    footer: 'Kaajer Tools Official Guide',
    ratio: '16:9',
    themeId: 'royal-navy',
  },
};

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines = 4
): number {
  const words = text.trim().split(/\s+/);
  let line = '';
  let currentY = y;
  let count = 0;

  for (let i = 0; i < words.length; i++) {
    const testLine = line ? `${line} ${words[i]}` : words[i];
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line, x, currentY);
      count += 1;
      if (count >= maxLines - 1) {
        line = words.slice(i).join(' ');
        currentY += lineHeight;
        break;
      }
      line = words[i];
      currentY += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line, x, currentY);
    currentY += lineHeight;
  }
  return currentY;
}

export const PosterMakerPage: React.FC<PosterMakerPageProps> = ({ onBack }) => {
  const { t } = useLanguage();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const logoInputRef = useRef<HTMLInputElement | null>(null);

  const [template, setTemplate] = useState<PosterTemplate>('festival');
  const [ratio, setRatio] = useState<PosterRatio>('1:1');
  const [themeId, setThemeId] = useState<string>('puja-crimson');
  const [badge, setBadge] = useState(TEMPLATE_DEFAULTS.festival.badge);
  const [title, setTitle] = useState(TEMPLATE_DEFAULTS.festival.title);
  const [subtitle, setSubtitle] = useState(TEMPLATE_DEFAULTS.festival.subtitle);
  const [highlight, setHighlight] = useState(TEMPLATE_DEFAULTS.festival.highlight);
  const [footer, setFooter] = useState(TEMPLATE_DEFAULTS.festival.footer);
  const [logoDataUrl, setLogoDataUrl] = useState<string | null>(null);
  const [logoImg, setLogoImg] = useState<HTMLImageElement | null>(null);

  const activeTheme = THEMES.find((th) => th.id === themeId) || THEMES[0];

  const applyTemplate = (next: PosterTemplate) => {
    const def = TEMPLATE_DEFAULTS[next];
    setTemplate(next);
    setBadge(def.badge);
    setTitle(def.title);
    setSubtitle(def.subtitle);
    setHighlight(def.highlight);
    setFooter(def.footer);
    setRatio(def.ratio);
    setThemeId(def.themeId);
  };

  useEffect(() => {
    if (!logoDataUrl) {
      setLogoImg(null);
      return;
    }
    const img = new Image();
    img.onload = () => setLogoImg(img);
    img.src = logoDataUrl;
  }, [logoDataUrl]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dims =
      ratio === '1:1'
        ? { w: 1080, h: 1080 }
        : ratio === '3:4'
          ? { w: 960, h: 1280 }
          : { w: 1280, h: 720 };

    canvas.width = dims.w;
    canvas.height = dims.h;

    const grad = ctx.createLinearGradient(0, 0, dims.w, dims.h);
    grad.addColorStop(0, activeTheme.bg1);
    grad.addColorStop(1, activeTheme.bg2);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, dims.w, dims.h);

    // Subtle geometric border frame
    const pad = 44;
    ctx.strokeStyle = activeTheme.accent;
    ctx.lineWidth = 6;
    ctx.globalAlpha = 0.65;
    ctx.strokeRect(pad, pad, dims.w - pad * 2, dims.h - pad * 2);
    ctx.globalAlpha = 1;

    // Corner decorative circles
    ctx.fillStyle = activeTheme.accent;
    ctx.globalAlpha = 0.14;
    ctx.beginPath();
    ctx.arc(dims.w - 40, 40, 210, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(40, dims.h - 40, 170, 0, Math.PI * 2);
    ctx.fill();
    ctx.globalAlpha = 1;

    const centerX = dims.w / 2;
    ctx.textAlign = 'center';

    let y = ratio === '16:9' ? 115 : 155;

    // Optional uploaded logo / photo
    if (logoImg) {
      const size = ratio === '16:9' ? 92 : 128;
      ctx.save();
      ctx.beginPath();
      ctx.arc(centerX, y + size / 2 - 20, size / 2, 0, Math.PI * 2);
      ctx.closePath();
      ctx.clip();
      ctx.drawImage(logoImg, centerX - size / 2, y - 20, size, size);
      ctx.restore();
      ctx.strokeStyle = activeTheme.accent;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(centerX, y + size / 2 - 20, size / 2, 0, Math.PI * 2);
      ctx.stroke();
      y += size + 36;
    }

    // Badge text
    if (badge.trim()) {
      ctx.font = 'bold 34px "Hind Siliguri", sans-serif';
      const bw = Math.min(dims.w - 180, ctx.measureText(badge.trim()).width + 64);
      ctx.fillStyle = activeTheme.accent;
      ctx.fillRect(centerX - bw / 2, y - 34, bw, 56);
      ctx.fillStyle = activeTheme.id === 'clean-light' ? '#ffffff' : '#0f2a5c';
      ctx.fillText(badge.trim(), centerX, y + 7);
      y += 88;
    }

    // Headline
    ctx.fillStyle = activeTheme.text;
    const titleSize = ratio === '16:9' ? 62 : 70;
    ctx.font = `bold ${titleSize}px "Hind Siliguri", sans-serif`;
    y = wrapCanvasText(ctx, title || 'শিরোনাম লিখুন', centerX, y + 18, dims.w - 150, titleSize * 1.24, 3);

    // Subtitle
    if (subtitle.trim()) {
      y += 18;
      ctx.fillStyle = activeTheme.id === 'clean-light' ? '#334155' : 'rgba(255,255,255,0.92)';
      const subSize = ratio === '16:9' ? 32 : 36;
      ctx.font = `600 ${subSize}px "Hind Siliguri", sans-serif`;
      y = wrapCanvasText(ctx, subtitle.trim(), centerX, y, dims.w - 180, subSize * 1.4, 3);
    }

    // Highlight Bar
    if (highlight.trim()) {
      const hy = Math.min(dims.h - 175, Math.max(y + 28, dims.h * 0.68));
      ctx.font = 'bold 40px "Hind Siliguri", sans-serif';
      const hw = Math.min(dims.w - 140, ctx.measureText(highlight.trim()).width + 88);
      ctx.fillStyle = activeTheme.id === 'clean-light' ? '#f57c00' : 'rgba(0,0,0,0.28)';
      ctx.fillRect(centerX - hw / 2, hy - 42, hw, 74);
      ctx.strokeStyle = activeTheme.accent;
      ctx.lineWidth = 3;
      ctx.strokeRect(centerX - hw / 2, hy - 42, hw, 74);
      ctx.fillStyle = activeTheme.id === 'clean-light' ? '#ffffff' : activeTheme.accent;
      ctx.fillText(highlight.trim(), centerX, hy + 10);
    }

    // Footer band
    if (footer.trim()) {
      const fy = dims.h - 90;
      ctx.fillStyle = activeTheme.id === 'clean-light' ? '#0f2a5c' : 'rgba(0,0,0,0.34)';
      ctx.fillRect(pad, fy - 24, dims.w - pad * 2, 70);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 28px "Hind Siliguri", sans-serif';
      ctx.fillText(footer.trim().slice(0, 62), centerX, fy + 21);
    }
  }, [activeTheme, badge, footer, highlight, logoImg, ratio, subtitle, title]);

  const handleDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement('a');
    link.download = `kaajer-poster-${template}-${ratio.replace(':', 'x')}.png`;
    link.href = canvas.toDataURL('image/png');
    link.click();
  };

  const handlePickLogo = (file: File | undefined) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => setLogoDataUrl(String(reader.result));
    reader.readAsDataURL(file);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)] text-sm font-semibold text-[var(--tx)] hover:border-[#0f2a5c] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.backHome}
        </button>
      </div>

      <section className="rounded-2xl bg-gradient-to-br from-[#0f2a5c] to-[#7c2d12] text-white p-6 shadow-sm print:hidden">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-white/15 text-[#ffb347] grid place-items-center shrink-0">
            <Palette className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {t.posterMakerTitle}
            </h1>
            <p className="text-sm text-orange-100">
              উৎসবের শুভেচ্ছা, দোকানের খোলা/বন্ধ নোটিশ, অফার ব্যানার ও 16:9 YouTube/Facebook থাম্বনেইল বানিয়ে PNG ডাউনলোড বা প্রিন্ট করুন।
            </p>
          </div>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-5 rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 space-y-4 shadow-sm print:hidden">
          <div className="space-y-2">
            <div className="text-xs font-bold text-[var(--tx)]">টেমপ্লেট বেছে নিন</div>
            <div className="grid grid-cols-2 gap-2">
              {([
                ['festival', 'উৎসবের শুভেচ্ছা'],
                ['notice', 'খোলা/বন্ধ নোটিশ'],
                ['offer', 'দোকানের অফার'],
                ['thumbnail', '16:9 Thumbnail'],
              ] as [PosterTemplate, string][]).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => applyTemplate(id)}
                  className={`px-3 py-2 rounded-xl text-xs font-bold border cursor-pointer ${
                    template === id
                      ? 'bg-[#0f2a5c] text-white border-[#0f2a5c]'
                      : 'bg-[var(--bg)] text-[var(--tx)] border-[var(--bd)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">সাইজ (Aspect Ratio)</label>
              <select
                value={ratio}
                onChange={(e) => setRatio(e.target.value as PosterRatio)}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-xs font-semibold text-[var(--tx)]"
              >
                <option value="1:1">Square (1:1)</option>
                <option value="3:4">Portrait Notice (3:4)</option>
                <option value="16:9">Banner / Thumbnail (16:9)</option>
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">লোগো / ছবি (Optional)</label>
              <input
                ref={logoInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handlePickLogo(e.target.files?.[0])}
              />
              <div className="flex gap-1.5">
                <button
                  type="button"
                  onClick={() => logoInputRef.current?.click()}
                  className="flex-1 inline-flex items-center justify-center gap-1 rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-2.5 py-2 text-xs font-semibold text-[var(--tx)] cursor-pointer"
                >
                  <ImagePlus className="w-3.5 h-3.5" />
                  {logoDataUrl ? 'বদলান' : 'যোগ করুন'}
                </button>
                {logoDataUrl && (
                  <button
                    type="button"
                    onClick={() => setLogoDataUrl(null)}
                    className="p-2 rounded-xl border border-[var(--bd)] text-rose-600 cursor-pointer"
                    aria-label="Remove logo"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <input
              type="text"
              value={badge}
              onChange={(e) => setBadge(e.target.value)}
              placeholder="উপরের ছোট লেখা (Badge)"
              className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--tx)]"
            />
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="মূল শিরোনাম"
              className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm font-bold text-[var(--tx)]"
            />
            <textarea
              rows={2}
              value={subtitle}
              onChange={(e) => setSubtitle(e.target.value)}
              placeholder="বিস্তারিত বার্তা"
              className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--tx)]"
            />
            <input
              type="text"
              value={highlight}
              onChange={(e) => setHighlight(e.target.value)}
              placeholder="হাইলাইট / দাম / সময়"
              className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--tx)]"
            />
            <input
              type="text"
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              placeholder="দোকানের নাম, ঠিকানা ও ফোন"
              className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--tx)]"
            />
          </div>

          <div className="space-y-2">
            <div className="text-xs font-bold text-[var(--tx)]">কালার থিম</div>
            <div className="flex flex-wrap gap-2">
              {THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setThemeId(th.id)}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    themeId === th.id
                      ? 'border-[#f57c00] bg-[var(--bg)] text-[var(--tx)]'
                      : 'border-[var(--bd)] text-[var(--mut)]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm"
                    style={{ background: `linear-gradient(135deg, ${th.bg1}, ${th.bg2})` }}
                  />
                  {th.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        <section className="lg:col-span-7 space-y-4">
          <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-4 flex items-center justify-center shadow-sm">
            <canvas
              ref={canvasRef}
              className="w-full max-w-[560px] h-auto rounded-xl shadow-md"
            />
          </div>

          <div className="flex flex-wrap gap-3 print:hidden">
            <button
              type="button"
              onClick={handleDownload}
              className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-[#f57c00] hover:bg-[#e06d00] text-white text-sm font-bold cursor-pointer"
            >
              <Download className="w-4 h-4" />
              PNG ডাউনলোড করুন
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl border border-[var(--bd)] bg-[var(--card)] text-[var(--tx)] text-sm font-bold hover:border-[#0f2a5c] cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print Poster
            </button>
          </div>
        </section>
      </div>
    </div>
  );
};
