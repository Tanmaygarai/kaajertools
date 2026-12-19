import React, { useEffect, useRef, useState } from 'react';
import { ArrowLeft, Check, Copy, Download, ExternalLink, Plus, Printer, Trash2 } from 'lucide-react';
import { downloadBlob } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface ShopKitPageProps {
  onBack: () => void;
}

type KitTab = 'whatsapp' | 'rate-card';

interface RateRow {
  id: string;
  service: string;
  price: string;
}

const WA_TEMPLATES = [
  {
    id: 'pan-docs',
    title: 'নতুন PAN Card-এর দরকারি কাগজপত্র',
    body: `নমস্কার! নতুন PAN Card আবেদনের জন্য নিচের কাগজপত্রগুলো নিয়ে আসবেন:\n\n1. আধার কার্ড (মোবাইল নম্বর লিংক থাকলে ভালো)\n2. ২ কপি পাসপোর্ট সাইজ ফটো\n3. পিতার নাম ও জন্মতারিখ ঠিক আছে কিনা দেখে নেবেন\n\nসময়: সকাল ৯টা – রাত ৮টা।`,
  },
  {
    id: 'job-form',
    title: 'সরকারি চাকরির ফর্ম ফিলাপের ডকুমেন্ট',
    body: `নমস্কার! অনলাইন ফর্ম ফিলাপের জন্য সাথে নিয়ে আসবেন:\n\n1. রঙিন পাসপোর্ট ফটো ও সিগনেচার\n2. মাধ্যমিক, উচ্চমাধ্যমিক ও গ্র্যাজুয়েশন মার্কশিট\n3. আধার কার্ড ও কাস্ট সার্টিফিকেট (যদি থাকে)\n4. চালু মোবাইল নম্বর ও ইমেইল আইডি`,
  },
  {
    id: 'order-ready',
    title: 'কাজ হয়ে গেছে (Order Ready)',
    body: `নমস্কার! আপনার প্রিন্ট / ফর্ম / কার্ডের কাজ সম্পন্ন হয়েছে। সুবিধামতো এসে দোকান থেকে সংগ্রহ করে নিতে পারেন। ধন্যবাদ!`,
  },
  {
    id: 'aadhaar-update',
    title: 'আধার আপডেটের ডকুমেন্ট লিস্ট',
    body: `নমস্কার! আধার কার্ডে ঠিকানা/নাম/জন্মতারিখ সংশোধনের জন্য:\n\n1. আসল আধার কার্ড\n2. বৈধ সাপোর্টিং ডকুমেন্ট (ভোটার/পাসপোর্ট/মাধ্যমিক অ্যাডমিট/রেশন কার্ড)\n3. মোবাইল ফোন (OTP-র জন্য)`,
  },
];

const THEMES = [
  { id: 'navy', label: 'Navy & Saffron', bg: '#0f2a5c', accent: '#f57c00', bar: '#ffb347' },
  { id: 'emerald', label: 'Emerald & Gold', bg: '#064e3b', accent: '#d97706', bar: '#fde68a' },
  { id: 'crimson', label: 'Crimson & White', bg: '#7f1d1d', accent: '#ea580c', bar: '#fed7aa' },
] as const;

export const ShopKitPage: React.FC<ShopKitPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<KitTab>('rate-card');

  // --- WhatsApp Templates ---
  const [phone, setPhone] = useState('');
  const [waText, setWaText] = useState(WA_TEMPLATES[0].body);
  const [copied, setCopied] = useState(false);

  const cleanPhone = phone.replace(/\D/g, '');
  const waHref = `https://wa.me/${cleanPhone.length === 10 ? `91${cleanPhone}` : cleanPhone}?text=${encodeURIComponent(waText)}`;

  const handleCopy = async () => {
    await navigator.clipboard.writeText(waText);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  // --- Rate Card Poster Maker ---
  const [shopName, setShopName] = useState('KAAJER CYBER CAFE & XEROX');
  const [shopSub, setShopSub] = useState('অনলাইন ফর্ম ফিলাপ • জেরক্স • প্রিন্ট • পাসপোর্ট ফটো');
  const [shopFooter, setShopFooter] = useState('ঠিকানা: মেইন রোড • মোবাইল: 90000 00000 • সকাল ৯টা – রাত ৮টা');
  const [themeId, setThemeId] = useState<(typeof THEMES)[number]['id']>('navy');
  const [rates, setRates] = useState<RateRow[]>([
    { id: '1', service: 'B&W Xerox (A4 Single Side)', price: '₹2 / page' },
    { id: '2', service: 'B&W Xerox (Both Side)', price: '₹3 / page' },
    { id: '3', service: 'Color Print (A4)', price: '₹10 / page' },
    { id: '4', service: 'A4 Lamination', price: '₹25' },
    { id: '5', service: 'ID Card Lamination / Print', price: '₹20' },
    { id: '6', service: 'Passport Photo (6 Copies)', price: '₹40' },
    { id: '7', service: 'Document Scanning (PDF)', price: '₹10 / page' },
    { id: '8', service: 'Online Job Form Fillup', price: '₹50 onwards' },
  ]);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (tab !== 'rate-card') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const W = 1080;
    const H = 1520;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const theme = THEMES.find((t) => t.id === themeId) || THEMES[0];

    // Background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, W, H);

    // Outer border
    ctx.strokeStyle = theme.bg;
    ctx.lineWidth = 14;
    ctx.strokeRect(24, 24, W - 48, H - 48);

    // Header banner
    ctx.fillStyle = theme.bg;
    ctx.fillRect(24, 24, W - 48, 250);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(24, 274, W - 48, 16);

    ctx.textAlign = 'center';
    ctx.fillStyle = theme.bar;
    ctx.font = '700 28px "Hind Siliguri", sans-serif';
    ctx.fillText('RATE CARD / মূল্য তালিকা', W / 2, 92);

    ctx.fillStyle = '#ffffff';
    ctx.font = '700 50px "Hind Siliguri", sans-serif';
    ctx.fillText(shopName.slice(0, 34), W / 2, 168);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '500 26px "Hind Siliguri", sans-serif';
    ctx.fillText(shopSub.slice(0, 56), W / 2, 228);

    // Table rows
    const startY = 340;
    const availH = H - startY - 190;
    const rowH = Math.min(108, Math.max(66, Math.floor(availH / Math.max(1, rates.length))));

    // Table header
    ctx.fillStyle = theme.bg;
    ctx.fillRect(72, startY, W - 144, 62);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffffff';
    ctx.font = '700 28px "Hind Siliguri", sans-serif';
    ctx.fillText('সার্ভিস / কাজের বিবরণ', 102, startY + 41);
    ctx.textAlign = 'right';
    ctx.fillText('চার্জ / মূল্য', W - 102, startY + 41);

    let y = startY + 62;
    rates.forEach((r, idx) => {
      ctx.fillStyle = idx % 2 === 0 ? '#f8fafc' : '#ffffff';
      ctx.fillRect(72, y, W - 144, rowH);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(72, y, W - 144, rowH);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 29px "Hind Siliguri", sans-serif';
      ctx.fillText(`${idx + 1}. ${r.service.slice(0, 34)}`, 102, y + rowH / 2 + 10);

      ctx.textAlign = 'right';
      ctx.fillStyle = theme.accent;
      ctx.font = '700 30px "Hind Siliguri", sans-serif';
      ctx.fillText(r.price.slice(0, 18), W - 102, y + rowH / 2 + 10);
      y += rowH;
    });

    // Footer bar
    ctx.fillStyle = theme.bg;
    ctx.fillRect(24, H - 134, W - 48, 110);
    ctx.textAlign = 'center';
    ctx.fillStyle = theme.bar;
    ctx.font = '700 26px "Hind Siliguri", sans-serif';
    ctx.fillText(shopFooter.slice(0, 62), W / 2, H - 70);
  }, [tab, shopName, shopSub, shopFooter, themeId, rates]);

  const downloadRateCard = () => {
    canvasRef.current?.toBlob((b) => {
      if (b) downloadBlob(b, 'shop-rate-card.png');
    }, 'image/png');
  };

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] text-sm font-semibold hover:border-[#f57c00] cursor-pointer print:hidden"
      >
        <ArrowLeft className="w-4 h-4" />
        হোম-এ ফিরুন
      </button>

      <section
        className="rounded-[22px] p-6 sm:p-8 text-white print:hidden"
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #2563eb 55%, #16a34a)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          দোকানদার কিট: Rate Card ও WhatsApp টেমপ্লেট
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          দোকানে টাঙানোর প্রিন্ট-রেডি মূল্য তালিকা পোস্টার ও এক ক্লিকে কাস্টমারকে WhatsApp মেসেজ পাঠান
        </p>
      </section>

      <div className="flex flex-wrap gap-2 print:hidden">
        <button
          type="button"
          onClick={() => setTab('rate-card')}
          className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer ${
            tab === 'rate-card'
              ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
              : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          Rate Card Poster Maker
        </button>
        <button
          type="button"
          onClick={() => setTab('whatsapp')}
          className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer ${
            tab === 'whatsapp'
              ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
              : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          WhatsApp Share Templates
        </button>
      </div>

      {tab === 'rate-card' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-3.5 print:hidden">
            <h2 className="text-base font-bold m-0">মূল্য তালিকার তথ্য</h2>
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              value={shopName}
              onChange={(e) => setShopName(e.target.value)}
              placeholder="দোকানের নাম"
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              value={shopSub}
              onChange={(e) => setShopSub(e.target.value)}
              placeholder="সার্ভিস ট্যাগলাইন"
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              value={shopFooter}
              onChange={(e) => setShopFooter(e.target.value)}
              placeholder="ঠিকানা, ফোন ও সময়"
            />

            <div className="flex flex-wrap gap-2">
              {THEMES.map((th) => (
                <button
                  key={th.id}
                  type="button"
                  onClick={() => setThemeId(th.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer border ${
                    themeId === th.id
                      ? 'border-[#f57c00] bg-[#f57c00]/15 text-[var(--tx)]'
                      : 'border-[var(--bd)] bg-[var(--bg)]'
                  }`}
                >
                  {th.label}
                </button>
              ))}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>সার্ভিস ও মূল্য</span>
                <button
                  type="button"
                  onClick={() =>
                    setRates((p) => [
                      ...p,
                      { id: `${Date.now()}`, service: 'নতুন সার্ভিস', price: '₹0' },
                    ])
                  }
                  className="text-[#f57c00] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add Row
                </button>
              </div>
              {rates.map((r, i) => (
                <div key={r.id} className="grid grid-cols-12 gap-2 items-center">
                  <input
                    className="col-span-7 px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs"
                    value={r.service}
                    onChange={(e) => {
                      const next = [...rates];
                      next[i] = { ...r, service: e.target.value };
                      setRates(next);
                    }}
                  />
                  <input
                    className="col-span-4 px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold"
                    value={r.price}
                    onChange={(e) => {
                      const next = [...rates];
                      next[i] = { ...r, price: e.target.value };
                      setRates(next);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setRates((p) => p.filter((x) => x.id !== r.id))}
                    className="col-span-1 text-rose-600 cursor-pointer flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={downloadRateCard}
                className="flex-1 inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
              >
                <Download className="w-4 h-4" /> PNG ডাউনলোড
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#0f2a5c] text-white cursor-pointer"
              >
                <Printer className="w-4 h-4" /> প্রিন্ট
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 flex justify-center rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-4">
            <canvas
              ref={canvasRef}
              className="max-w-full h-auto max-h-[680px] rounded shadow border border-slate-200"
            />
          </div>
        </section>
      )}

      {tab === 'whatsapp' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
            {WA_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => setWaText(tpl.body)}
                className="p-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] text-left text-xs font-bold cursor-pointer"
              >
                {tpl.title}
              </button>
            ))}
          </div>

          <div className="max-w-xs">
            <label className="block text-xs font-bold mb-1">
              কাস্টমারের WhatsApp নম্বর (ঐচ্ছিক)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="যেমন: 9830000000"
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
            />
          </div>

          <textarea
            rows={7}
            value={waText}
            onChange={(e) => setWaText(e.target.value)}
            className="w-full p-4 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm leading-relaxed"
          />

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
              {copied ? 'কপি হয়েছে' : 'মেসেজ কপি করুন'}
            </button>
            <a
              href={waHref}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 rounded-[10px] px-5 py-2.5 text-sm font-bold bg-[#16a34a] hover:bg-[#15803d] text-white"
            >
              WhatsApp-এ পাঠান
              <ExternalLink className="w-4 h-4" />
            </a>
          </div>
        </section>
      )}

      <PrivacyNote />
    </div>
  );
};
