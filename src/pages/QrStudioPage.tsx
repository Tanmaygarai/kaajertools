import React, { useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  Copy,
  Download,
  IndianRupee,
  Link2,
  MessageCircle,
  Printer,
  QrCode,
  UserSquare2,
  Wifi,
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

interface QrStudioPageProps {
  onBack: () => void;
}

type QrMode = 'upi' | 'wifi' | 'whatsapp' | 'vcard' | 'link';

const COLOR_THEMES = [
  { id: 'navy', label: 'Navy', fg: '#0f2a5c', bg: '#ffffff' },
  { id: 'classic', label: 'Classic', fg: '#111827', bg: '#ffffff' },
  { id: 'emerald', label: 'Green', fg: '#166534', bg: '#ffffff' },
  { id: 'saffron', label: 'Orange', fg: '#9a3412', bg: '#ffffff' },
];

export const QrStudioPage: React.FC<QrStudioPageProps> = ({ onBack }) => {
  const { t } = useLanguage();
  const [mode, setMode] = useState<QrMode>('upi');
  const [themeId, setThemeId] = useState<string>('navy');
  const [posterTitle, setPosterTitle] = useState('আমার ডিজিটাল দোকান');
  const [posterSub, setPosterSub] = useState('QR কোড স্ক্যান করুন');

  // UPI
  const [upiId, setUpiId] = useState('');
  const [upiName, setUpiName] = useState('');
  const [upiAmount, setUpiAmount] = useState('');
  const [upiNote, setUpiNote] = useState('');

  // WiFi
  const [wifiSsid, setWifiSsid] = useState('');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiEnc, setWifiEnc] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');

  // WhatsApp
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('নমস্কার, আমার একটি প্রিন্ট/ফর্মের কাজ আছে।');

  // vCard
  const [vcName, setVcName] = useState('');
  const [vcOrg, setVcOrg] = useState('');
  const [vcPhone, setVcPhone] = useState('');
  const [vcEmail, setVcEmail] = useState('');
  const [vcAddr, setVcAddr] = useState('');

  // Link / Text
  const [plainLink, setPlainLink] = useState('https://kaajertools.vercel.app');

  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);

  const activeTheme = COLOR_THEMES.find((c) => c.id === themeId) || COLOR_THEMES[0];

  const payload = useMemo(() => {
    switch (mode) {
      case 'upi': {
        const pa = upiId.trim();
        if (!pa) return '';
        const params = new URLSearchParams();
        params.set('pa', pa);
        if (upiName.trim()) params.set('pn', upiName.trim());
        const num = Number(upiAmount);
        if (upiAmount.trim() && Number.isFinite(num) && num > 0) {
          params.set('am', num.toFixed(2));
        }
        params.set('cu', 'INR');
        if (upiNote.trim()) params.set('tn', upiNote.trim());
        return `upi://pay?${params.toString()}`;
      }
      case 'wifi': {
        const ssid = wifiSsid.trim();
        if (!ssid) return '';
        const esc = (s: string) => s.replace(/([\\;,:"])/g, '\\$1');
        return `WIFI:T:${wifiEnc};S:${esc(ssid)};P:${wifiEnc === 'nopass' ? '' : esc(wifiPass)};;`;
      }
      case 'whatsapp': {
        const digits = waPhone.replace(/[^\d]/g, '');
        if (!digits) return '';
        const normalized = digits.length === 10 ? `91${digits}` : digits;
        const text = waMessage.trim()
          ? `?text=${encodeURIComponent(waMessage.trim())}`
          : '';
        return `https://wa.me/${normalized}${text}`;
      }
      case 'vcard': {
        if (!vcName.trim() && !vcPhone.trim()) return '';
        return [
          'BEGIN:VCARD',
          'VERSION:3.0',
          `FN:${vcName.trim()}`,
          vcOrg.trim() ? `ORG:${vcOrg.trim()}` : '',
          vcPhone.trim() ? `TEL:${vcPhone.trim()}` : '',
          vcEmail.trim() ? `EMAIL:${vcEmail.trim()}` : '',
          vcAddr.trim() ? `ADR:;;${vcAddr.trim()};;;;` : '',
          'END:VCARD',
        ]
          .filter(Boolean)
          .join('\n');
      }
      case 'link':
        return plainLink.trim();
    }
  }, [
    mode,
    plainLink,
    upiAmount,
    upiId,
    upiName,
    upiNote,
    vcAddr,
    vcEmail,
    vcName,
    vcOrg,
    vcPhone,
    waMessage,
    waPhone,
    wifiEnc,
    wifiPass,
    wifiSsid,
  ]);

  useEffect(() => {
    if (!payload) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(payload, {
      width: 600,
      margin: 2,
      color: {
        dark: activeTheme.fg,
        light: activeTheme.bg,
      },
      errorCorrectionLevel: 'M',
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [activeTheme.bg, activeTheme.fg, payload]);

  const defaultHeading =
    mode === 'upi'
      ? 'Scan & Pay via UPI'
      : mode === 'wifi'
        ? `WiFi: ${wifiSsid || 'Free WiFi'}`
        : mode === 'whatsapp'
          ? 'WhatsApp-এ মেসেজ করুন'
          : mode === 'vcard'
            ? vcName || 'Save Contact'
            : 'Scan QR Code';

  const handleDownloadRaw = () => {
    if (!qrDataUrl) return;
    const link = document.createElement('a');
    link.download = `kaajer-qr-${mode}.png`;
    link.href = qrDataUrl;
    link.click();
  };

  const handleDownloadPoster = () => {
    if (!qrDataUrl) return;
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1180;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = activeTheme.fg;
    ctx.fillRect(0, 0, canvas.width, 220);
    ctx.fillStyle = '#f57c00';
    ctx.fillRect(0, 220, canvas.width, 12);

    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(mode.toUpperCase() + ' QR CODE', 450, 68);

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 48px sans-serif';
    ctx.fillText((posterTitle.trim() || defaultHeading).slice(0, 32), 450, 140);

    ctx.fillStyle = '#e2e8f0';
    ctx.font = '26px sans-serif';
    ctx.fillText((posterSub.trim() || defaultHeading).slice(0, 48), 450, 190);

    const img = new Image();
    img.onload = () => {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.strokeRect(185, 310, 530, 530);
      ctx.drawImage(img, 200, 325, 500, 500);

      ctx.fillStyle = activeTheme.fg;
      ctx.font = 'bold 34px sans-serif';
      ctx.fillText(defaultHeading.slice(0, 42), 450, 920);

      if (mode === 'upi' && upiAmount.trim()) {
        ctx.fillStyle = '#f57c00';
        ctx.font = 'bold 40px sans-serif';
        ctx.fillText(`₹ ${upiAmount}`, 450, 985);
      } else if (mode === 'upi' && upiId.trim()) {
        ctx.fillStyle = '#475569';
        ctx.font = '28px monospace';
        ctx.fillText(upiId.trim().slice(0, 44), 450, 985);
      } else if (mode === 'wifi' && wifiEnc !== 'nopass' && wifiPass) {
        ctx.fillStyle = '#334155';
        ctx.font = '26px monospace';
        ctx.fillText(`Password: ${wifiPass}`, 450, 985);
      }

      ctx.fillStyle = '#94a3b8';
      ctx.font = '22px sans-serif';
      ctx.fillText('Created with Kaajer Tools', 450, 1110);

      const link = document.createElement('a');
      link.download = `kaajer-qr-poster-${mode}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = qrDataUrl;
  };

  const handleCopyPayload = async () => {
    if (!payload) return;
    try {
      await navigator.clipboard.writeText(payload);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  const tabs: { id: QrMode; label: string; icon: React.ReactNode }[] = [
    { id: 'upi', label: 'UPI Pay', icon: <IndianRupee className="w-4 h-4" /> },
    { id: 'wifi', label: 'WiFi QR', icon: <Wifi className="w-4 h-4" /> },
    { id: 'whatsapp', label: 'WhatsApp', icon: <MessageCircle className="w-4 h-4" /> },
    { id: 'vcard', label: 'vCard', icon: <UserSquare2 className="w-4 h-4" /> },
    { id: 'link', label: 'Link / Text', icon: <Link2 className="w-4 h-4" /> },
  ];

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

      <section className="rounded-2xl bg-gradient-to-br from-[#0f2a5c] to-[#1d4ed8] text-white p-6 md:p-7 shadow-sm print:hidden">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-white/15 text-[#ffb347] grid place-items-center shrink-0">
            <QrCode className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {t.qrStudioTitle}
            </h1>
            <p className="text-sm text-blue-100 leading-relaxed max-w-2xl">
              দোকানের জন্য UPI পেমেন্ট, কাস্টমার WiFi, WhatsApp চ্যাট, ভিজিটিং কন্টাক্ট (vCard) বা যেকোনো লিংকের প্রিন্ট-রেডি QR পোস্টার তৈরি করুন।
            </p>
          </div>
        </div>
      </section>

      <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--card)] border border-[var(--bd)] overflow-x-auto print:hidden">
        {tabs.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setMode(tab.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
              mode === tab.id
                ? 'bg-[#0f2a5c] text-white'
                : 'text-[var(--tx)] hover:bg-[var(--bg)]'
            }`}
          >
            {tab.icon}
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 space-y-4 shadow-sm print:hidden">
          {mode === 'upi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">UPI ID *</label>
                <input
                  type="text"
                  value={upiId}
                  onChange={(e) => setUpiId(e.target.value)}
                  placeholder="যেমন: 9876543210@ybl বা shop@okaxis"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">দোকান / প্রাপকের নাম</label>
                <input
                  type="text"
                  value={upiName}
                  onChange={(e) => setUpiName(e.target.value)}
                  placeholder="যেমন: Maa Digital Studio"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">নির্দিষ্ট টাকা (₹ Optional)</label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={upiAmount}
                  onChange={(e) => setUpiAmount(e.target.value)}
                  placeholder="যেমন: 50"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm tabular-nums text-[var(--tx)]"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">নোট (Optional)</label>
                <input
                  type="text"
                  value={upiNote}
                  onChange={(e) => setUpiNote(e.target.value)}
                  placeholder="যেমন: Passport Photo Print"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                />
              </div>
            </div>
          )}

          {mode === 'wifi' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">WiFi নাম (SSID) *</label>
                <input
                  type="text"
                  value={wifiSsid}
                  onChange={(e) => setWifiSsid(e.target.value)}
                  placeholder="যেমন: Shop_Guest_WiFi"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">Security Type</label>
                <select
                  value={wifiEnc}
                  onChange={(e) => setWifiEnc(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                >
                  <option value="WPA">WPA / WPA2 / WPA3</option>
                  <option value="WEP">WEP</option>
                  <option value="nopass">No Password (Open)</option>
                </select>
              </div>
              {wifiEnc !== 'nopass' && (
                <div className="sm:col-span-2 space-y-1">
                  <label className="block text-xs font-bold text-[var(--tx)]">WiFi পাসওয়ার্ড</label>
                  <input
                    type="text"
                    value={wifiPass}
                    onChange={(e) => setWifiPass(e.target.value)}
                    placeholder="WiFi Password"
                    className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono text-[var(--tx)]"
                  />
                </div>
              )}
            </div>
          )}

          {mode === 'whatsapp' && (
            <div className="space-y-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">WhatsApp নম্বর *</label>
                <input
                  type="tel"
                  value={waPhone}
                  onChange={(e) => setWaPhone(e.target.value)}
                  placeholder="10 digit (auto +91) বা country code সহ (যেমন 8801...)"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">আগে থেকে লেখা মেসেজ</label>
                <textarea
                  rows={3}
                  value={waMessage}
                  onChange={(e) => setWaMessage(e.target.value)}
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                />
              </div>
            </div>
          )}

          {mode === 'vcard' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">পূর্ণ নাম *</label>
                <input
                  type="text"
                  value={vcName}
                  onChange={(e) => setVcName(e.target.value)}
                  placeholder="নাম"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">দোকান / প্রতিষ্ঠান</label>
                <input
                  type="text"
                  value={vcOrg}
                  onChange={(e) => setVcOrg(e.target.value)}
                  placeholder="Company / Shop"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">মোবাইল নম্বর</label>
                <input
                  type="tel"
                  value={vcPhone}
                  onChange={(e) => setVcPhone(e.target.value)}
                  placeholder="+91 98765 43210"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">ইমেইল</label>
                <input
                  type="email"
                  value={vcEmail}
                  onChange={(e) => setVcEmail(e.target.value)}
                  placeholder="email@example.com"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                />
              </div>
              <div className="sm:col-span-2 space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">ঠিকানা</label>
                <input
                  type="text"
                  value={vcAddr}
                  onChange={(e) => setVcAddr(e.target.value)}
                  placeholder="দোকানের ঠিকানা"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                />
              </div>
            </div>
          )}

          {mode === 'link' && (
            <div className="space-y-2">
              <label className="block text-xs font-bold text-[var(--tx)]">ওয়েবসাইট লিংক / টেক্সট / ম্যাপ লিংক *</label>
              <textarea
                rows={4}
                value={plainLink}
                onChange={(e) => setPlainLink(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono text-[var(--tx)]"
              />
            </div>
          )}

          {/* Poster Styling */}
          <div className="border-t border-[var(--bd)] pt-4 space-y-3">
            <div className="text-xs font-bold text-[var(--tx)]">পোস্টার ডিজাইন (Customize)</div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                value={posterTitle}
                onChange={(e) => setPosterTitle(e.target.value)}
                placeholder="পোস্টার শিরোনাম"
                className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--tx)]"
              />
              <input
                type="text"
                value={posterSub}
                onChange={(e) => setPosterSub(e.target.value)}
                placeholder="সাবটাইটেল"
                className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2 text-sm text-[var(--tx)]"
              />
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {COLOR_THEMES.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setThemeId(c.id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-semibold cursor-pointer ${
                    themeId === c.id
                      ? 'border-[#f57c00] bg-[var(--bg)] text-[var(--tx)]'
                      : 'border-[var(--bd)] text-[var(--mut)]'
                  }`}
                >
                  <span
                    className="w-3 h-3 rounded-sm inline-block"
                    style={{ backgroundColor: c.fg }}
                  />
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Right Live Preview */}
        <section className="lg:col-span-5 space-y-4">
          <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] overflow-hidden shadow-sm">
            <div className="bg-white text-slate-900">
              <div
                className="text-white px-5 py-4 text-center border-b-4 border-[#f57c00]"
                style={{ backgroundColor: activeTheme.fg }}
              >
                <div className="text-[11px] font-bold tracking-wider text-[#ffb347]">
                  {mode.toUpperCase()} QR CODE
                </div>
                <div className="text-lg font-extrabold mt-0.5 truncate">
                  {posterTitle.trim() || defaultHeading}
                </div>
                <div className="text-xs text-slate-100 truncate">
                  {posterSub.trim() || defaultHeading}
                </div>
              </div>

              <div className="p-6 text-center space-y-3">
                {qrDataUrl ? (
                  <div className="inline-block p-2.5 rounded-xl border-2 border-slate-200 bg-white">
                    <img
                      src={qrDataUrl}
                      alt={defaultHeading}
                      className="w-56 h-56 object-contain"
                    />
                  </div>
                ) : (
                  <div className="w-56 h-56 mx-auto rounded-xl border-2 border-dashed border-slate-300 grid place-items-center text-xs text-slate-500 p-4">
                    বামদিকের ঘরে তথ্য লিখুন — QR কোড সাথে সাথে তৈরি হবে।
                  </div>
                )}

                <div className="text-sm font-bold" style={{ color: activeTheme.fg }}>
                  {defaultHeading}
                </div>
                {mode === 'upi' && upiAmount && (
                  <div className="text-lg font-extrabold text-[#f57c00] tabular-nums">
                    ₹ {upiAmount}
                  </div>
                )}
              </div>
            </div>

            <div className="p-4 bg-[var(--bg)] border-t border-[var(--bd)] grid grid-cols-2 gap-2.5 print:hidden">
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handleDownloadPoster}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0f2a5c] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                Poster PNG
              </button>
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={handleDownloadRaw}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--card)] disabled:opacity-50 text-xs font-bold text-[var(--tx)] cursor-pointer"
              >
                <QrCode className="w-3.5 h-3.5" />
                Raw QR PNG
              </button>
              <button
                type="button"
                disabled={!payload}
                onClick={() => void handleCopyPayload()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--card)] disabled:opacity-50 text-xs font-bold text-[var(--tx)] cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? 'Copied!' : 'Copy Data'}
              </button>
              <button
                type="button"
                disabled={!qrDataUrl}
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#f57c00] disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
};
