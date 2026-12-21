import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Download, Stamp, Upload } from 'lucide-react';
import { downloadBlob, loadImageFromFile } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface StampSignPageProps {
  onBack: () => void;
}

const CHECKER_BG =
  'repeating-conic-gradient(#e2e8f0 0% 25%, #ffffff 0% 50%) 50% / 16px 16px';

export const StampSignPage: React.FC<StampSignPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<'signature' | 'stamp'>('signature');

  // Signature Extractor state
  const sigFileRef = useRef<HTMLInputElement | null>(null);
  const sigOutRef = useRef<HTMLCanvasElement | null>(null);
  const [sigImg, setSigImg] = useState<HTMLImageElement | null>(null);
  const [sigThreshold, setSigThreshold] = useState(185);
  const [sigInk, setSigInk] = useState<'#0f2a5c' | '#111827' | '#1d4ed8' | '#b91c1c' | 'original'>(
    '#0f2a5c'
  );
  const [sigAutoTrim, setSigAutoTrim] = useState(true);

  // Digital Stamp Maker state
  const stampCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [stampShape, setStampShape] = useState<'round' | 'rect'>('round');
  const [stampTop, setStampTop] = useState('KAAJER TOOLS DIGITAL CENTER');
  const [stampBottom, setStampBottom] = useState('KOLKATA • WEST BENGAL');
  const [stampCenter, setStampCenter] = useState('VERIFIED');
  const [stampSub, setStampSub] = useState('PROP. AUTHORIZED SIGN');
  const [stampColor, setStampColor] = useState('#1d4ed8');
  const [stampOpacity, setStampOpacity] = useState(0.92);
  const [stampDate, setStampDate] = useState('');

  // Render Transparent Signature
  useEffect(() => {
    const c = sigOutRef.current;
    if (!c || !sigImg) return;

    const maxW = 1100;
    const scale = sigImg.naturalWidth > maxW ? maxW / sigImg.naturalWidth : 1;
    const w = Math.max(1, Math.round(sigImg.naturalWidth * scale));
    const h = Math.max(1, Math.round(sigImg.naturalHeight * scale));

    const temp = document.createElement('canvas');
    temp.width = w;
    temp.height = h;
    const tctx = temp.getContext('2d')!;
    tctx.drawImage(sigImg, 0, 0, w, h);

    const imgData = tctx.getImageData(0, 0, w, h);
    const d = imgData.data;

    let tintR = 15,
      tintG = 42,
      tintB = 92;
    if (sigInk !== 'original') {
      tintR = parseInt(sigInk.slice(1, 3), 16);
      tintG = parseInt(sigInk.slice(3, 5), 16);
      tintB = parseInt(sigInk.slice(5, 7), 16);
    }

    let minX = w,
      minY = h,
      maxX = 0,
      maxY = 0;

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = (y * w + x) * 4;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (lum >= sigThreshold) {
          d[idx + 3] = 0;
        } else {
          // Smooth anti-aliased edge alpha
          const strength = Math.min(1, (sigThreshold - lum) / 48);
          d[idx + 3] = Math.round(strength * 255);
          if (sigInk !== 'original') {
            d[idx] = tintR;
            d[idx + 1] = tintG;
            d[idx + 2] = tintB;
          }
          if (d[idx + 3] > 25) {
            if (x < minX) minX = x;
            if (y < minY) minY = y;
            if (x > maxX) maxX = x;
            if (y > maxY) maxY = y;
          }
        }
      }
    }
    tctx.putImageData(imgData, 0, 0);

    if (sigAutoTrim && maxX > minX && maxY > minY) {
      const pad = 16;
      const sx = Math.max(0, minX - pad);
      const sy = Math.max(0, minY - pad);
      const sw = Math.min(w - sx, maxX - minX + pad * 2);
      const sh = Math.min(h - sy, maxY - minY + pad * 2);
      c.width = sw;
      c.height = sh;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, sw, sh);
      ctx.drawImage(temp, sx, sy, sw, sh, 0, 0, sw, sh);
    } else {
      c.width = w;
      c.height = h;
      const ctx = c.getContext('2d')!;
      ctx.clearRect(0, 0, w, h);
      ctx.drawImage(temp, 0, 0);
    }
  }, [sigImg, sigThreshold, sigInk, sigAutoTrim]);

  // Render Digital Rubber Stamp
  useEffect(() => {
    const c = stampCanvasRef.current;
    if (!c) return;
    const ctx = c.getContext('2d')!;

    if (stampShape === 'round') {
      c.width = 520;
      c.height = 520;
      ctx.clearRect(0, 0, 520, 520);
      ctx.save();
      ctx.globalAlpha = stampOpacity;
      ctx.strokeStyle = stampColor;
      ctx.fillStyle = stampColor;

      const cx = 260,
        cy = 260;

      // Outer & Inner rings
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.arc(cx, cy, 232, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(cx, cy, 218, 0, Math.PI * 2);
      ctx.stroke();

      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(cx, cy, 148, 0, Math.PI * 2);
      ctx.stroke();

      // Helper for curved arc text
      const drawArcText = (text: string, radius: number, startAngle: number, flip: boolean) => {
        if (!text.trim()) return;
        ctx.save();
        ctx.font = 'bold 26px "Hind Siliguri", Arial, sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const chars = text.split('');
        const step = Math.min(0.14, 2.2 / Math.max(chars.length, 1));
        const total = (chars.length - 1) * step;
        for (let i = 0; i < chars.length; i++) {
          const angle = flip ? startAngle + total / 2 - i * step : startAngle - total / 2 + i * step;
          ctx.save();
          ctx.translate(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius);
          ctx.rotate(flip ? angle - Math.PI / 2 : angle + Math.PI / 2);
          ctx.fillText(chars[i], 0, 0);
          ctx.restore();
        }
        ctx.restore();
      };

      drawArcText(stampTop.toUpperCase(), 184, -Math.PI / 2, false);
      drawArcText(stampBottom.toUpperCase(), 184, Math.PI / 2, true);

      // Stars left/right
      ctx.font = 'bold 26px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('★', cx - 184, cy);
      ctx.fillText('★', cx + 184, cy);

      // Center box text
      ctx.font = '900 34px "Hind Siliguri", Arial, sans-serif';
      ctx.fillText(stampCenter.toUpperCase(), cx, stampDate ? cy - 20 : cy - 10);

      if (stampSub.trim()) {
        ctx.font = 'bold 17px "Hind Siliguri", Arial, sans-serif';
        ctx.fillText(stampSub, cx, stampDate ? cy + 16 : cy + 28);
      }

      if (stampDate.trim()) {
        ctx.font = 'bold 18px monospace';
        ctx.fillText(stampDate, cx, cy + 48);
      }

      ctx.restore();
    } else {
      c.width = 620;
      c.height = 280;
      ctx.clearRect(0, 0, 620, 280);
      ctx.save();
      ctx.globalAlpha = stampOpacity;
      ctx.strokeStyle = stampColor;
      ctx.fillStyle = stampColor;

      ctx.lineWidth = 9;
      ctx.strokeRect(18, 18, 584, 244);
      ctx.lineWidth = 3;
      ctx.strokeRect(32, 32, 556, 216);

      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 22px "Hind Siliguri", Arial, sans-serif';
      ctx.fillText(stampTop, 310, 72);

      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(56, 98);
      ctx.lineTo(564, 98);
      ctx.stroke();

      ctx.font = '900 44px "Hind Siliguri", Arial, sans-serif';
      ctx.fillText(stampCenter, 310, 146);

      ctx.font = 'bold 20px "Hind Siliguri", Arial, sans-serif';
      ctx.fillText(stampSub, 310, 194);

      const bottomLine = [stampBottom, stampDate].filter(Boolean).join('  •  ');
      if (bottomLine) {
        ctx.font = 'bold 17px "Hind Siliguri", Arial, sans-serif';
        ctx.fillText(bottomLine, 310, 226);
      }
      ctx.restore();
    }
  }, [stampShape, stampTop, stampBottom, stampCenter, stampSub, stampColor, stampOpacity, stampDate]);

  const downloadCanvasPng = (canvas: HTMLCanvasElement | null, filename: string) => {
    if (!canvas) return;
    canvas.toBlob((blob) => {
      if (blob) downloadBlob(blob, filename);
    }, 'image/png');
  };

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
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #1d4ed8 55%, #0891b2)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl">🖋️</span>
          <h1 className="text-2xl sm:text-3xl font-bold m-0">
            Digital Stamp ও Transparent Signature Maker
          </h1>
        </div>
        <p className="text-sm sm:text-base text-white/95 m-0">
          সাদা কাগজে করা সই থেকে ব্যাকগ্রাউন্ড সরিয়ে Transparent PNG বানান এবং দোকান/অফিসের গোল বা চারকোণা রাবার স্ট্যাম্প তৈরি করুন।
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('signature')}
          className={`px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'signature'
              ? 'bg-[#0f2a5c] text-white'
              : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          ✍️ Transparent Signature Extractor
        </button>
        <button
          type="button"
          onClick={() => setTab('stamp')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'stamp'
              ? 'bg-[#0f2a5c] text-white'
              : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          <Stamp className="w-4 h-4" />
          Digital Rubber Stamp Maker
        </button>
      </div>

      {tab === 'signature' ? (
        <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 space-y-5">
          <div
            onClick={() => sigFileRef.current?.click()}
            className="border-2 border-dashed border-slate-400/70 hover:border-[#f57c00] rounded-[16px] py-8 px-4 text-center cursor-pointer"
          >
            <Upload className="w-8 h-8 mx-auto mb-2 text-[#f57c00]" />
            <div className="font-bold text-sm sm:text-base">
              সাদা কাগজে করা সিগনেচারের ছবি আপলোড করুন
            </div>
            <div className="text-xs text-[var(--mut)] mt-1">
              JPG / PNG / WebP — ব্যাকগ্রাউন্ড স্বয়ংক্রিয়ভাবে ট্রান্সপারেন্ট হয়ে যাবে
            </div>
            <input
              ref={sigFileRef}
              type="file"
              hidden
              accept="image/*"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                const img = await loadImageFromFile(f);
                setSigImg(img);
              }}
            />
          </div>

          {sigImg && (
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="space-y-4">
                <div>
                  <label className="block text-xs font-bold mb-1 tabular-nums">
                    Background Removal Threshold ({sigThreshold})
                  </label>
                  <input
                    type="range"
                    min={90}
                    max={240}
                    value={sigThreshold}
                    onChange={(e) => setSigThreshold(Number(e.target.value))}
                    className="w-full accent-[#f57c00]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1.5">Ink Color (কালির রঙ)</label>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { id: '#0f2a5c', label: 'Navy' },
                        { id: '#1d4ed8', label: 'Blue' },
                        { id: '#111827', label: 'Black' },
                        { id: '#b91c1c', label: 'Red' },
                        { id: 'original', label: 'Original' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setSigInk(opt.id)}
                        className={`px-3 py-1.5 rounded-lg text-xs font-bold border cursor-pointer ${
                          sigInk === opt.id
                            ? 'bg-[#f57c00] text-white border-[#f57c00]'
                            : 'bg-[var(--bg)] border-[var(--bd)]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={sigAutoTrim}
                    onChange={(e) => setSigAutoTrim(e.target.checked)}
                    className="accent-[#f57c00]"
                  />
                  ফাঁকা চারপাশ অটো ক্রপ করুন (Auto Trim)
                </label>
                <button
                  type="button"
                  onClick={() => downloadCanvasPng(sigOutRef.current, 'transparent-signature.png')}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 px-4 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
                >
                  <Download className="w-4 h-4" />
                  Download Transparent PNG
                </button>
              </div>

              <div className="lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-3 space-y-2">
                  <div className="text-xs font-bold text-[var(--mut)]">Original Photo</div>
                  <div className="bg-white rounded-lg p-2 flex items-center justify-center min-h-[180px]">
                    <img
                      src={sigImg.src}
                      alt="Original signature"
                      className="max-w-full max-h-[220px] object-contain"
                    />
                  </div>
                </div>
                <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-3 space-y-2">
                  <div className="text-xs font-bold text-[var(--mut)]">
                    Transparent PNG Preview
                  </div>
                  <div
                    className="rounded-lg p-2 flex items-center justify-center min-h-[180px] overflow-hidden"
                    style={{ background: CHECKER_BG }}
                  >
                    <canvas
                      ref={sigOutRef}
                      className="max-w-full max-h-[220px] object-contain"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
          <PrivacyNote />
        </section>
      ) : (
        <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
          <div className="space-y-3.5">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStampShape('round')}
                className={`px-4 py-2 rounded-[10px] text-xs sm:text-sm font-bold cursor-pointer ${
                  stampShape === 'round'
                    ? 'bg-[#0f2a5c] text-white'
                    : 'bg-[var(--bg)] border border-[var(--bd)]'
                }`}
              >
                গোল স্ট্যাম্প (Round)
              </button>
              <button
                type="button"
                onClick={() => setStampShape('rect')}
                className={`px-4 py-2 rounded-[10px] text-xs sm:text-sm font-bold cursor-pointer ${
                  stampShape === 'rect'
                    ? 'bg-[#0f2a5c] text-white'
                    : 'bg-[var(--bg)] border border-[var(--bd)]'
                }`}
              >
                চারকোণা সিল (Rectangular)
              </button>
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">উপরের লেখা / দোকানের নাম</label>
              <input
                type="text"
                value={stampTop}
                onChange={(e) => setStampTop(e.target.value)}
                className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">মাঝের বড় লেখা</label>
                <input
                  type="text"
                  value={stampCenter}
                  onChange={(e) => setStampCenter(e.target.value)}
                  placeholder="PAID / VERIFIED"
                  className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ছোট সাব-টেক্সট</label>
                <input
                  type="text"
                  value={stampSub}
                  onChange={(e) => setStampSub(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold mb-1">নিচের লেখা / ঠিকানা</label>
                <input
                  type="text"
                  value={stampBottom}
                  onChange={(e) => setStampBottom(e.target.value)}
                  className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">তারিখ (ঐচ্ছিক)</label>
                <input
                  type="text"
                  value={stampDate}
                  onChange={(e) => setStampDate(e.target.value)}
                  placeholder="21/12/2026"
                  className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3 items-center">
              <div>
                <label className="block text-xs font-bold mb-1">স্ট্যাম্পের রঙ</label>
                <div className="flex gap-2">
                  {['#1d4ed8', '#dc2626', '#111827', '#6d28d9', '#15803d'].map((clr) => (
                    <button
                      key={clr}
                      type="button"
                      onClick={() => setStampColor(clr)}
                      style={{ backgroundColor: clr }}
                      className={`w-7 h-7 rounded-full cursor-pointer border-2 ${
                        stampColor === clr ? 'border-[#f57c00] scale-110' : 'border-white'
                      }`}
                    />
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1 tabular-nums">
                  Ink Opacity ({Math.round(stampOpacity * 100)}%)
                </label>
                <input
                  type="range"
                  min={0.45}
                  max={1}
                  step={0.05}
                  value={stampOpacity}
                  onChange={(e) => setStampOpacity(Number(e.target.value))}
                  className="w-full accent-[#f57c00]"
                />
              </div>
            </div>
            <button
              type="button"
              onClick={() => downloadCanvasPng(stampCanvasRef.current, `digital-stamp-${stampShape}.png`)}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 px-4 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
            >
              <Download className="w-4 h-4" />
              Download Transparent Stamp PNG
            </button>
          </div>

          <div className="rounded-[16px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2">
            <div className="text-xs font-bold text-[var(--mut)]">Live Transparent Preview</div>
            <div
              className="rounded-xl p-6 flex items-center justify-center min-h-[300px]"
              style={{ background: CHECKER_BG }}
            >
              <canvas ref={stampCanvasRef} className="max-w-full max-h-[320px] object-contain" />
            </div>
          </div>
        </section>
      )}
    </div>
  );
};
