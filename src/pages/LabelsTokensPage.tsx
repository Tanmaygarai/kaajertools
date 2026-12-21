import React, { useMemo, useState } from 'react';
import { ArrowLeft, Package, Printer, Ticket } from 'lucide-react';
import { PrivacyNote } from '../components/PrivacyNote';

interface LabelsTokensPageProps {
  onBack: () => void;
}

export const LabelsTokensPage: React.FC<LabelsTokensPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<'shipping' | 'tokens'>('shipping');

  // Shipping label state
  const [fromName, setFromName] = useState('Kaajer Digital Store');
  const [fromAddr, setFromAddr] = useState('12 Station Road, Kolkata - 700001\nMob: 90000 00000');
  const [toName, setToName] = useState('Arjun Das');
  const [toAddr, setToAddr] = useState('House 45, College Para, Siliguri, WB\nMob: 98000 00000');
  const [toPin, setToPin] = useState('734001');
  const [payMode, setPayMode] = useState<'PREPAID' | 'COD'>('PREPAID');
  const [refId, setRefId] = useState('ORD-2026-108');
  const [labelsPerSheet, setLabelsPerSheet] = useState<2 | 4 | 6 | 8>(4);

  // Queue Token state
  const [shopName, setShopName] = useState('KAAJER CYBER CAFE');
  const [prefix, setPrefix] = useState('#');
  const [startNum, setStartNum] = useState(1);
  const [endNum, setEndNum] = useState(24);
  const [tokenNote, setTokenNote] = useState('দয়া করে আপনার নম্বরের জন্য অপেক্ষা করুন');
  const [tokensPerRow, setTokensPerRow] = useState<3 | 4>(4);

  const tokens = useMemo(() => {
    const s = Math.max(1, Math.min(999, Math.floor(startNum || 1)));
    const e = Math.max(s, Math.min(s + 99, Math.floor(endNum || s)));
    return Array.from({ length: e - s + 1 }, (_, i) => {
      const n = s + i;
      return `${prefix}${String(n).padStart(2, '0')}`;
    });
  }, [prefix, startNum, endNum]);

  const labelSlots = Array.from({ length: labelsPerSheet }, (_, i) => i);
  const labelGridCls =
    labelsPerSheet === 2
      ? 'grid-cols-1'
      : 'grid-cols-2';

  return (
    <div className="space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 px-4 py-2 rounded-[10px] bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] text-sm font-semibold hover:border-[#f57c00] cursor-pointer print:hidden"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Home
      </button>

      <section
        className="rounded-[22px] p-6 sm:p-8 text-white print:hidden"
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #0284c7 60%, #16a34a)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl">📦</span>
          <h1 className="text-2xl sm:text-3xl font-bold m-0">
            Shipping Label ও Queue Token Maker
          </h1>
        </div>
        <p className="text-sm sm:text-base text-white/95 m-0">
          পার্সেল/খামের জন্য From–To লেবেল (A4-এ ২/৪/৬/৮টি) এবং দোকান/ক্লিনিকের কাস্টমার টোকেন (#01, #02…) এক ক্লিকে A4 প্রিন্ট করুন।
        </p>
      </section>

      <div className="flex flex-wrap gap-2 print:hidden">
        <button
          type="button"
          onClick={() => setTab('shipping')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'shipping' ? 'bg-[#0f2a5c] text-white' : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          <Package className="w-4 h-4" />
          Envelope / Parcel Shipping Label
        </button>
        <button
          type="button"
          onClick={() => setTab('tokens')}
          className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-[12px] text-sm font-bold cursor-pointer ${
            tab === 'tokens' ? 'bg-[#0f2a5c] text-white' : 'bg-[var(--card)] border border-[var(--bd)]'
          }`}
        >
          <Ticket className="w-4 h-4" />
          Shop Queue Token Maker
        </button>
      </div>

      {tab === 'shipping' ? (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
          <section className="xl:col-span-2 bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 space-y-3 print:hidden">
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-1">A4-এ কয়টি লেবেল</label>
                <select
                  value={labelsPerSheet}
                  onChange={(e) => setLabelsPerSheet(Number(e.target.value) as 2 | 4 | 6 | 8)}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold"
                >
                  <option value={2}>2 Labels / A4</option>
                  <option value={4}>4 Labels / A4</option>
                  <option value={6}>6 Labels / A4</option>
                  <option value={8}>8 Labels / A4</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Mode</label>
                <select
                  value={payMode}
                  onChange={(e) => setPayMode(e.target.value as 'PREPAID' | 'COD')}
                  className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold"
                >
                  <option value="PREPAID">PREPAID</option>
                  <option value="COD">COD (Cash on Delivery)</option>
                </select>
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">TO (প্রাপক নাম)</label>
              <input type="text" value={toName} onChange={(e) => setToName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold" />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">TO Address &amp; Mobile</label>
              <textarea rows={2} value={toAddr} onChange={(e) => setToAddr(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
            </div>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-bold mb-1">PIN Code</label>
                <input type="text" value={toPin} onChange={(e) => setToPin(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-mono font-bold" />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Ref / Order No</label>
                <input type="text" value={refId} onChange={(e) => setRefId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-mono" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">FROM (প্রেরক নাম)</label>
              <input type="text" value={fromName} onChange={(e) => setFromName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">FROM Address &amp; Mobile</label>
              <textarea rows={2} value={fromAddr} onChange={(e) => setFromAddr(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print A4 Shipping Sheet
            </button>
          </section>

          <section className="xl:col-span-3">
            <div className={`bg-white text-slate-900 rounded-[14px] border border-slate-300 p-4 grid ${labelGridCls} gap-3 print:border-0 print:p-0`}>
              {labelSlots.map((idx) => (
                <div
                  key={idx}
                  className="border-2 border-dashed border-slate-700 rounded-lg p-3.5 space-y-2 break-inside-avoid"
                >
                  <div className="flex items-center justify-between border-b-2 border-slate-900 pb-1.5">
                    <span className="text-[11px] font-mono font-bold">REF: {refId}</span>
                    <span
                      className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                        payMode === 'COD' ? 'bg-slate-900 text-white' : 'border border-slate-900 text-slate-900'
                      }`}
                    >
                      {payMode}
                    </span>
                  </div>
                  <div>
                    <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
                      Deliver To:
                    </div>
                    <div className="text-base font-bold leading-snug">{toName}</div>
                    <div className="text-xs whitespace-pre-line leading-relaxed">{toAddr}</div>
                    <div className="text-sm font-mono font-extrabold mt-1">PIN: {toPin}</div>
                  </div>
                  <div className="border-t border-slate-400 pt-1.5">
                    <div className="text-[10px] font-bold uppercase text-slate-500">From:</div>
                    <div className="text-xs font-bold">{fromName}</div>
                    <div className="text-[11px] whitespace-pre-line text-slate-700">{fromAddr}</div>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-5 gap-5">
          <section className="xl:col-span-2 bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 space-y-3 print:hidden">
            <div>
              <label className="block text-[11px] font-bold mb-1">দোকান / প্রতিষ্ঠানের নাম</label>
              <input type="text" value={shopName} onChange={(e) => setShopName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-bold" />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-bold mb-1">Prefix</label>
                <input type="text" value={prefix} onChange={(e) => setPrefix(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm font-mono" />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Start</label>
                <input type="number" min={1} max={999} value={startNum} onChange={(e) => setStartNum(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums" />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">End</label>
                <input type="number" min={1} max={999} value={endNum} onChange={(e) => setEndNum(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums" />
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">প্রতি লাইনে কয়টি টোকেন</label>
              <div className="flex gap-2">
                {([3, 4] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => setTokensPerRow(cnt)}
                    className={`px-4 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                      tokensPerRow === cnt ? 'bg-[#0f2a5c] text-white' : 'bg-[var(--bg)] border border-[var(--bd)]'
                    }`}
                  >
                    {cnt} per row
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-[11px] font-bold mb-1">ফুটার মেসেজ</label>
              <input type="text" value={tokenNote} onChange={(e) => setTokenNote(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm" />
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              Print {tokens.length} Queue Tokens (A4)
            </button>
          </section>

          <section className="xl:col-span-3">
            <div
              className={`bg-white text-slate-900 rounded-[14px] border border-slate-300 p-4 grid gap-2.5 print:border-0 print:p-0 ${
                tokensPerRow === 3 ? 'grid-cols-3' : 'grid-cols-2 sm:grid-cols-4'
              }`}
            >
              {tokens.map((code) => (
                <div
                  key={code}
                  className="border-2 border-dashed border-slate-700 rounded-lg p-3 text-center space-y-1 break-inside-avoid"
                >
                  <div className="text-[10px] font-bold uppercase tracking-wide text-slate-600 truncate">
                    {shopName}
                  </div>
                  <div className="text-3xl font-extrabold font-mono text-[#0f2a5c] py-1">
                    {code}
                  </div>
                  <div className="text-[9px] text-slate-600 leading-tight">{tokenNote}</div>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}
      <div className="print:hidden">
        <PrivacyNote />
      </div>
    </div>
  );
};
