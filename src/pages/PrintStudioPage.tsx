import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { ArrowLeft, Download, Plus, Printer, Trash2, Upload } from 'lucide-react';
import { amountToBengaliWords, amountToEnglishWords } from '../utils/numberToWords';
import { downloadBytes } from '../utils/download';
import { canvasToA4Pdf } from '../utils/pdfUtils';
import { PrivacyNote } from '../components/PrivacyNote';

interface PrintStudioPageProps {
  onBack: () => void;
}

type StudioTab = 'multi-id' | 'rent-receipt' | 'challan' | 'thermal';

interface SlipItem {
  id: string;
  name: string;
  qty: number;
  unit: string;
  rate: number;
}

export const PrintStudioPage: React.FC<PrintStudioPageProps> = ({ onBack }) => {
  const [tab, setTab] = useState<StudioTab>('multi-id');

  // --- Multiple ID Cards on A4 ---
  const [cardUrls, setCardUrls] = useState<{ id: string; url: string; name: string }[]>([]);
  const [cutMarks, setCutMarks] = useState(true);
  const [mirrorDuplex, setMirrorDuplex] = useState(false);
  const [cardGap, setCardGap] = useState(28);
  const [idPdfBusy, setIdPdfBusy] = useState(false);
  const idCanvasRef = useRef<HTMLCanvasElement | null>(null);

  // --- Rent Receipt ---
  const [rcNo, setRcNo] = useState('RR-2026-01');
  const [rcDate, setRcDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [tenantName, setTenantName] = useState('রাহুল ঘোষ / Rahul Ghosh');
  const [landlordName, setLandlordName] = useState('শ্রীমতি অঞ্জলি ব্যানার্জী');
  const [landlordPan, setLandlordPan] = useState('');
  const [propertyAddr, setPropertyAddr] = useState('14/B, Rabindra Sarani, Kolkata - 700001');
  const [rentPeriod, setRentPeriod] = useState('December 2026');
  const [rentAmount, setRentAmount] = useState(8500);
  const [rentMode, setRentMode] = useState<'Cash' | 'UPI / Online' | 'Bank Transfer' | 'Cheque'>('UPI / Online');
  const [revenueStamp, setRevenueStamp] = useState(true);

  // --- Challan / Delivery Slip ---
  const [chShop, setChShop] = useState('Kaajer Digital & Suppliers');
  const [chAddr, setChAddr] = useState('College Street, Kolkata - 700073');
  const [chPhone, setChPhone] = useState('90000 00000');
  const [chNo, setChNo] = useState('CH-1042');
  const [chDate, setChDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [chParty, setChParty] = useState('Bengal Stationery Mart');
  const [chVehicle, setChVehicle] = useState('');
  const [chItems, setChItems] = useState<SlipItem[]>([
    { id: '1', name: 'A4 Copier Paper Ream (75 GSM)', qty: 10, unit: 'Ream', rate: 260 },
    { id: '2', name: 'Lamination Pouch (A4)', qty: 3, unit: 'Box', rate: 420 },
  ]);

  // --- Thermal Receipt (58mm / 80mm) ---
  const [thWidth, setThWidth] = useState<'58mm' | '80mm'>('58mm');
  const [thShop, setThShop] = useState('KAAJER XEROX & CYBER CAFE');
  const [thAddr, setThAddr] = useState('Main Road, Near Bus Stand • Ph: 90000 00000');
  const [thBillNo, setThBillNo] = useState('POS-408');
  const [thDiscount, setThDiscount] = useState(0);
  const [thUpi, setThUpi] = useState('');
  const [thQrUrl, setThQrUrl] = useState<string>('');
  const [thItems, setThItems] = useState<SlipItem[]>([
    { id: 't1', name: 'B&W Xerox', qty: 12, unit: 'pg', rate: 2 },
    { id: 't2', name: 'Color Print', qty: 2, unit: 'pg', rate: 10 },
    { id: 't3', name: 'A4 Lamination', qty: 1, unit: 'pc', rate: 25 },
  ]);

  const thSubtotal = thItems.reduce((s, it) => s + it.qty * it.rate, 0);
  const thTotal = Math.max(0, thSubtotal - thDiscount);

  useEffect(() => {
    let active = true;
    if (!thUpi.trim()) {
      setThQrUrl('');
      return;
    }
    const url = `upi://pay?pa=${encodeURIComponent(thUpi.trim())}&pn=${encodeURIComponent(thShop || 'Shop')}${thTotal > 0 ? `&am=${thTotal.toFixed(2)}` : ''}&cu=INR`;
    QRCode.toDataURL(url, { width: 150, margin: 1 })
      .then((d) => {
        if (active) setThQrUrl(d);
      })
      .catch(() => {
        if (active) setThQrUrl('');
      });
    return () => {
      active = false;
    };
  }, [thUpi, thShop, thTotal]);

  // Draw Multiple ID Cards on A4 Canvas (1240 x 1754 -> 150 DPI approx A4)
  useEffect(() => {
    if (tab !== 'multi-id') return;
    const canvas = idCanvasRef.current;
    if (!canvas) return;
    const W = 1240;
    const H = 1754;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // CR80 ID card in px at 1240x1754 (210mm x 297mm -> 5.9048 px/mm)
    const pxPerMm = W / 210;
    const cardW = Math.round(85.6 * pxPerMm); // ~505 px
    const cardH = Math.round(54.0 * pxPerMm); // ~319 px
    const cols = 2;
    const rows = 4;
    const totalGridW = cols * cardW + cardGap;
    const totalGridH = rows * cardH + (rows - 1) * cardGap;
    const startX = (W - totalGridW) / 2;
    const startY = (H - totalGridH) / 2;

    let cancelled = false;
    const loadImg = (url: string) =>
      new Promise<HTMLImageElement>((resolve, reject) => {
        const im = new Image();
        im.onload = () => resolve(im);
        im.onerror = reject;
        im.src = url;
      });

    (async () => {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, W, H);

      for (let slot = 0; slot < 8; slot++) {
        const row = Math.floor(slot / cols);
        const colRaw = slot % cols;
        const col = mirrorDuplex ? 1 - colRaw : colRaw;
        const x = startX + col * (cardW + cardGap);
        const y = startY + row * (cardH + cardGap);

        const entry = cardUrls[slot];
        if (entry) {
          try {
            const im = await loadImg(entry.url);
            if (cancelled) return;
            const ratio = Math.min(cardW / im.width, cardH / im.height);
            const dw = im.width * ratio;
            const dh = im.height * ratio;
            ctx.drawImage(im, x + (cardW - dw) / 2, y + (cardH - dh) / 2, dw, dh);
          } catch {
            // ignore
          }
        } else {
          ctx.fillStyle = '#f8fafc';
          ctx.fillRect(x, y, cardW, cardH);
          ctx.fillStyle = '#94a3b8';
          ctx.font = '600 16px "Hind Siliguri", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(`Slot ${slot + 1} (CR80 85.6×54mm)`, x + cardW / 2, y + cardH / 2 + 5);
        }

        if (cutMarks) {
          ctx.strokeStyle = '#64748b';
          ctx.lineWidth = 1;
          ctx.setLineDash([6, 5]);
          ctx.strokeRect(x, y, cardW, cardH);
          ctx.setLineDash([]);
        }
      }

      ctx.fillStyle = '#64748b';
      ctx.font = '500 13px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(
        `A4 Sheet • 85.6×54mm Standard CR80 • ${mirrorDuplex ? 'Duplex Mirror ON (Back Side)' : 'Normal Layout (Front Side)'}`,
        W / 2,
        H - 36
      );
    })();

    return () => {
      cancelled = true;
    };
  }, [tab, cardUrls, cutMarks, mirrorDuplex, cardGap]);

  const handleAddCardImages = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []).slice(0, Math.max(0, 8 - cardUrls.length));
    const added = files.map((f, i) => ({
      id: `${Date.now()}-${i}-${Math.random()}`,
      url: URL.createObjectURL(f),
      name: f.name,
    }));
    setCardUrls((prev) => [...prev, ...added].slice(0, 8));
    e.target.value = '';
  };

  const removeCard = (id: string) => {
    setCardUrls((prev) => {
      const target = prev.find((c) => c.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((c) => c.id !== id);
    });
  };

  const downloadIdPdf = async () => {
    if (!idCanvasRef.current) return;
    setIdPdfBusy(true);
    try {
      const bytes = await canvasToA4Pdf(idCanvasRef.current);
      downloadBytes(bytes, 'multiple-id-cards-a4.pdf');
    } finally {
      setIdPdfBusy(false);
    }
  };

  const challanTotalQty = chItems.reduce((s, it) => s + it.qty, 0);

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
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #0f766e 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          দোকান ও অফিস প্রিন্টিং স্টুডিও
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          এক A4-এ ৮টি ID কার্ড, বাড়ি/দোকান ভাড়ার রসিদ (HRA), ডেলিভারি চালান ও 58mm/80mm থার্মাল বিল
        </p>
      </section>

      <div className="flex flex-wrap gap-2 print:hidden">
        {(
          [
            { id: 'multi-id', label: 'A4 Multi ID Card Sheet' },
            { id: 'rent-receipt', label: 'Rent Receipt (HRA)' },
            { id: 'challan', label: 'Challan / Delivery Slip' },
            { id: 'thermal', label: 'Thermal Receipt (58/80mm)' },
          ] as const
        ).map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer transition-colors ${
              tab === item.id
                ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                : 'bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] hover:border-[#f57c00]'
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* TAB 1: Multiple ID Cards on A4 */}
      {tab === 'multi-id' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <label className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer">
              <Upload className="w-4 h-4 text-[#ffb347]" />
              কার্ডের ছবি যোগ করুন ({cardUrls.length}/8)
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={handleAddCardImages}
              />
            </label>

            <div className="flex flex-wrap items-center gap-4 text-xs font-semibold">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={cutMarks}
                  onChange={(e) => setCutMarks(e.target.checked)}
                  className="accent-[#f57c00]"
                />
                কাট লাইন
              </label>
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={mirrorDuplex}
                  onChange={(e) => setMirrorDuplex(e.target.checked)}
                  className="accent-[#f57c00]"
                />
                Duplex Mirror (পিছনের পিঠ)
              </label>
              <label className="inline-flex items-center gap-2">
                গ্যাপ:
                <input
                  type="range"
                  min={10}
                  max={60}
                  value={cardGap}
                  onChange={(e) => setCardGap(Number(e.target.value))}
                  className="w-24 accent-[#f57c00]"
                />
              </label>
            </div>
          </div>

          {cardUrls.length > 0 && (
            <div className="flex flex-wrap gap-2 print:hidden">
              {cardUrls.map((c, idx) => (
                <div
                  key={c.id}
                  className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs"
                >
                  <span className="font-bold">#{idx + 1}</span>
                  <span className="max-w-[120px] truncate">{c.name}</span>
                  <button
                    type="button"
                    onClick={() => removeCard(c.id)}
                    className="text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap gap-2.5 print:hidden">
            <button
              type="button"
              disabled={idPdfBusy || cardUrls.length === 0}
              onClick={downloadIdPdf}
              className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-50"
            >
              <Download className="w-4 h-4" />
              {idPdfBusy ? 'তৈরি হচ্ছে...' : 'A4 PDF ডাউনলোড'}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#0f2a5c] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              প্রিন্ট করুন
            </button>
          </div>

          <div className="rounded-xl border border-[var(--bd)] bg-white p-2 flex justify-center overflow-auto">
            <canvas
              ref={idCanvasRef}
              className="max-w-full h-auto max-h-[760px] border border-slate-200 shadow-sm"
            />
          </div>
        </section>
      )}

      {/* TAB 2: Rent Receipt (HRA) */}
      {tab === 'rent-receipt' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-3 print:hidden">
            <h2 className="text-base font-bold m-0">ভাড়ার রসিদের তথ্য</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                placeholder="Receipt No"
                value={rcNo}
                onChange={(e) => setRcNo(e.target.value)}
              />
              <input
                type="date"
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                value={rcDate}
                onChange={(e) => setRcDate(e.target.value)}
              />
            </div>
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              placeholder="ভাড়াটিয়ার নাম (Tenant)"
              value={tenantName}
              onChange={(e) => setTenantName(e.target.value)}
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              placeholder="মালিকের নাম (Landlord)"
              value={landlordName}
              onChange={(e) => setLandlordName(e.target.value)}
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              placeholder="Landlord PAN (বার্ষিক ₹১ লক্ষের বেশি হলে)"
              value={landlordPan}
              onChange={(e) => setLandlordPan(e.target.value)}
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              placeholder="ভাড়া দেওয়া বাড়ি/দোকানের ঠিকানা"
              value={propertyAddr}
              onChange={(e) => setPropertyAddr(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2.5">
              <input
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                placeholder="মাস / সময়কাল"
                value={rentPeriod}
                onChange={(e) => setRentPeriod(e.target.value)}
              />
              <input
                type="number"
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                placeholder="টাকার পরিমাণ"
                value={rentAmount}
                onChange={(e) => setRentAmount(Math.max(0, Number(e.target.value)))}
              />
            </div>
            <div className="flex items-center justify-between gap-2">
              <select
                value={rentMode}
                onChange={(e) => setRentMode(e.target.value as typeof rentMode)}
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              >
                <option value="UPI / Online">UPI / Online</option>
                <option value="Cash">Cash</option>
                <option value="Bank Transfer">Bank Transfer</option>
                <option value="Cheque">Cheque</option>
              </select>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={revenueStamp}
                  onChange={(e) => setRevenueStamp(e.target.checked)}
                  className="accent-[#f57c00]"
                />
                Revenue Stamp বক্স
              </label>
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              রসিদ প্রিন্ট / Save PDF
            </button>
          </div>

          <div className="lg:col-span-7 bg-white text-slate-900 rounded-[16px] border-2 border-[#0f2a5c] p-6 sm:p-8 shadow-sm space-y-5">
            <div className="flex items-start justify-between border-b-2 border-[#0f2a5c] pb-3">
              <div>
                <h3 className="text-xl font-bold text-[#0f2a5c] m-0">RENT RECEIPT / ভাড়ার রসিদ</h3>
                <div className="text-xs text-slate-600 mt-0.5">For HRA Tax &amp; Shop Rent Record</div>
              </div>
              <div className="text-right text-xs font-semibold tabular-nums">
                <div>Receipt No: {rcNo}</div>
                <div>Date: {rcDate}</div>
              </div>
            </div>

            <p className="text-sm sm:text-base leading-8 m-0">
              Received with thanks a sum of{' '}
              <strong className="text-[#0f2a5c] tabular-nums">
                ₹{rentAmount.toLocaleString('en-IN')}/-
              </strong>{' '}
              (<em>{amountToEnglishWords(rentAmount, 'INR')}</em>) from{' '}
              <strong>{tenantName}</strong> towards rent of the property situated at{' '}
              <strong>{propertyAddr}</strong> for the period <strong>{rentPeriod}</strong> via{' '}
              <strong>{rentMode}</strong>.
            </p>

            <div className="rounded-lg bg-slate-50 border border-slate-200 px-4 py-2.5 text-xs text-slate-700">
              <strong>কথায় (বাংলা):</strong> {amountToBengaliWords(rentAmount, 'INR')}
            </div>

            <div className="pt-8 flex items-end justify-between gap-4">
              <div className="text-xs space-y-1">
                <div className="font-bold text-[#0f2a5c]">Landlord: {landlordName}</div>
                {landlordPan.trim() && <div className="font-mono">PAN: {landlordPan.trim()}</div>}
              </div>

              <div className="flex items-end gap-4">
                {revenueStamp && (
                  <div className="w-20 h-20 border-2 border-dashed border-slate-400 rounded grid place-items-center text-[10px] text-center text-slate-500 p-1">
                    Affix ₹1 Revenue Stamp
                  </div>
                )}
                <div className="text-center">
                  <div className="w-40 border-t border-slate-600 pt-1 text-xs font-semibold">
                    Landlord Signature
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 3: Challan / Delivery Slip */}
      {tab === 'challan' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-5 rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-3 print:hidden">
            <h2 className="text-base font-bold m-0">চালান / ডেলিভারি স্লিপ</h2>
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              placeholder="দোকান / প্রতিষ্ঠানের নাম"
              value={chShop}
              onChange={(e) => setChShop(e.target.value)}
            />
            <div className="grid grid-cols-2 gap-2">
              <input
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                placeholder="ঠিকানা"
                value={chAddr}
                onChange={(e) => setChAddr(e.target.value)}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                placeholder="ফোন"
                value={chPhone}
                onChange={(e) => setChPhone(e.target.value)}
              />
              <input
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                placeholder="Challan No"
                value={chNo}
                onChange={(e) => setChNo(e.target.value)}
              />
              <input
                type="date"
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                value={chDate}
                onChange={(e) => setChDate(e.target.value)}
              />
            </div>
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              placeholder="গ্রাহকের / পার্টির নাম"
              value={chParty}
              onChange={(e) => setChParty(e.target.value)}
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              placeholder="গাড়ি নম্বর / ট্রান্সপোর্ট (ঐচ্ছিক)"
              value={chVehicle}
              onChange={(e) => setChVehicle(e.target.value)}
            />
            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>পণ্য তালিকা</span>
                <button
                  type="button"
                  onClick={() =>
                    setChItems((p) => [
                      ...p,
                      { id: `${Date.now()}`, name: 'Item', qty: 1, unit: 'pcs', rate: 0 },
                    ])
                  }
                  className="text-[#f57c00] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {chItems.map((it, i) => (
                <div key={it.id} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    className="col-span-6 px-2 py-1.5 rounded border border-[var(--bd)] bg-[var(--bg)] text-xs"
                    value={it.name}
                    onChange={(e) => {
                      const n = [...chItems];
                      n[i] = { ...it, name: e.target.value };
                      setChItems(n);
                    }}
                  />
                  <input
                    type="number"
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--bd)] bg-[var(--bg)] text-xs"
                    value={it.qty}
                    onChange={(e) => {
                      const n = [...chItems];
                      n[i] = { ...it, qty: Math.max(0, Number(e.target.value)) };
                      setChItems(n);
                    }}
                  />
                  <input
                    className="col-span-3 px-2 py-1.5 rounded border border-[var(--bd)] bg-[var(--bg)] text-xs"
                    value={it.unit}
                    onChange={(e) => {
                      const n = [...chItems];
                      n[i] = { ...it, unit: e.target.value };
                      setChItems(n);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setChItems((p) => p.filter((x) => x.id !== it.id))}
                    className="col-span-1 text-rose-600 cursor-pointer flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
            <button
              type="button"
              onClick={() => window.print()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              চালান প্রিন্ট / Save PDF
            </button>
          </div>

          <div className="lg:col-span-7 bg-white text-slate-900 rounded-[16px] border-2 border-[#0f2a5c] p-6 sm:p-8 shadow-sm space-y-4">
            <div className="flex justify-between items-start border-b-2 border-[#0f2a5c] pb-3">
              <div>
                <h3 className="text-xl font-bold text-[#0f2a5c] m-0">{chShop}</h3>
                <div className="text-xs text-slate-600">
                  {chAddr} • Ph: {chPhone}
                </div>
              </div>
              <div className="text-right">
                <div className="text-sm font-bold text-[#f57c00]">DELIVERY CHALLAN</div>
                <div className="text-xs font-semibold tabular-nums">No: {chNo}</div>
                <div className="text-xs tabular-nums">Date: {chDate}</div>
              </div>
            </div>
            <div className="flex flex-wrap justify-between text-xs gap-2">
              <div>
                <strong>To / Party:</strong> {chParty}
              </div>
              {chVehicle.trim() && (
                <div>
                  <strong>Vehicle / Transport:</strong> {chVehicle}
                </div>
              )}
            </div>
            <table className="w-full border-collapse text-xs">
              <thead>
                <tr className="bg-[#0f2a5c] text-white">
                  <th className="p-2 text-left w-10">#</th>
                  <th className="p-2 text-left">Description</th>
                  <th className="p-2 text-right w-24">Qty</th>
                  <th className="p-2 text-left w-24">Unit</th>
                </tr>
              </thead>
              <tbody>
                {chItems.map((it, i) => (
                  <tr key={it.id} className="border-b border-slate-200">
                    <td className="p-2 tabular-nums">{i + 1}</td>
                    <td className="p-2">{it.name}</td>
                    <td className="p-2 text-right tabular-nums font-semibold">{it.qty}</td>
                    <td className="p-2">{it.unit}</td>
                  </tr>
                ))}
                <tr className="bg-slate-100 font-bold">
                  <td className="p-2" colSpan={2}>
                    Total Quantity
                  </td>
                  <td className="p-2 text-right tabular-nums">{challanTotalQty}</td>
                  <td className="p-2">Units</td>
                </tr>
              </tbody>
            </table>
            <div className="pt-12 flex justify-between text-xs font-semibold">
              <div className="w-40 border-t border-slate-500 pt-1 text-center">Received By</div>
              <div className="w-40 border-t border-slate-500 pt-1 text-center">Authorized Sign</div>
            </div>
          </div>
        </section>
      )}

      {/* TAB 4: Thermal Receipt (58mm / 80mm) */}
      {tab === 'thermal' && (
        <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-6 rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-3 print:hidden">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-bold m-0">থার্মাল প্রিন্টার রসিদ</h2>
              <div className="flex gap-1.5">
                {(['58mm', '80mm'] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setThWidth(w)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      thWidth === w
                        ? 'bg-[#0f2a5c] text-white'
                        : 'bg-[var(--bg)] border border-[var(--bd)]'
                    }`}
                  >
                    {w}
                  </button>
                ))}
              </div>
            </div>

            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              value={thShop}
              onChange={(e) => setThShop(e.target.value)}
              placeholder="Shop Name"
            />
            <input
              className="w-full px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              value={thAddr}
              onChange={(e) => setThAddr(e.target.value)}
              placeholder="Address & Phone"
            />
            <div className="grid grid-cols-3 gap-2">
              <input
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                value={thBillNo}
                onChange={(e) => setThBillNo(e.target.value)}
                placeholder="Bill #"
              />
              <input
                type="number"
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                value={thDiscount}
                onChange={(e) => setThDiscount(Math.max(0, Number(e.target.value)))}
                placeholder="Discount"
              />
              <input
                className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                value={thUpi}
                onChange={(e) => setThUpi(e.target.value)}
                placeholder="UPI ID (QR)"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>আইটেম তালিকা</span>
                <button
                  type="button"
                  onClick={() =>
                    setThItems((p) => [
                      ...p,
                      { id: `${Date.now()}`, name: 'Service', qty: 1, unit: 'pc', rate: 10 },
                    ])
                  }
                  className="text-[#f57c00] inline-flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" /> Add
                </button>
              </div>
              {thItems.map((it, i) => (
                <div key={it.id} className="grid grid-cols-12 gap-1.5 items-center">
                  <input
                    className="col-span-6 px-2 py-1.5 rounded border border-[var(--bd)] bg-[var(--bg)] text-xs"
                    value={it.name}
                    onChange={(e) => {
                      const n = [...thItems];
                      n[i] = { ...it, name: e.target.value };
                      setThItems(n);
                    }}
                  />
                  <input
                    type="number"
                    className="col-span-2 px-2 py-1.5 rounded border border-[var(--bd)] bg-[var(--bg)] text-xs"
                    value={it.qty}
                    onChange={(e) => {
                      const n = [...thItems];
                      n[i] = { ...it, qty: Math.max(0, Number(e.target.value)) };
                      setThItems(n);
                    }}
                  />
                  <input
                    type="number"
                    className="col-span-3 px-2 py-1.5 rounded border border-[var(--bd)] bg-[var(--bg)] text-xs"
                    value={it.rate}
                    onChange={(e) => {
                      const n = [...thItems];
                      n[i] = { ...it, rate: Math.max(0, Number(e.target.value)) };
                      setThItems(n);
                    }}
                  />
                  <button
                    type="button"
                    onClick={() => setThItems((p) => p.filter((x) => x.id !== it.id))}
                    className="col-span-1 text-rose-600 cursor-pointer flex justify-center"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => window.print()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
            >
              <Printer className="w-4 h-4" />
              থার্মাল বিল প্রিন্ট ({thWidth})
            </button>
          </div>

          <div className="lg:col-span-6 flex justify-center">
            <div
              className={`bg-white text-black font-mono text-[11px] p-4 border border-dashed border-slate-400 shadow-md ${
                thWidth === '58mm' ? 'w-[228px]' : 'w-[310px]'
              }`}
            >
              <div className="text-center border-b border-dashed border-black pb-2 mb-2">
                <div className="font-bold text-xs">{thShop}</div>
                <div className="text-[10px]">{thAddr}</div>
                <div className="text-[10px] mt-1">
                  Bill: {thBillNo} | {new Date().toLocaleDateString()}
                </div>
              </div>
              <div className="border-b border-dashed border-black pb-1.5 mb-1.5 flex font-bold justify-between">
                <span>Item</span>
                <span>Qty×Rate = Amt</span>
              </div>
              <div className="space-y-1 border-b border-dashed border-black pb-2 mb-2">
                {thItems.map((it) => (
                  <div key={it.id} className="flex justify-between gap-2">
                    <span className="truncate">{it.name}</span>
                    <span className="whitespace-nowrap tabular-nums">
                      {it.qty}×{it.rate}={(it.qty * it.rate).toFixed(0)}
                    </span>
                  </div>
                ))}
              </div>
              <div className="space-y-0.5 text-right tabular-nums">
                <div>Subtotal: ₹{thSubtotal.toFixed(2)}</div>
                {thDiscount > 0 && <div>Discount: -₹{thDiscount.toFixed(2)}</div>}
                <div className="font-bold text-sm pt-1 border-t border-black">
                  TOTAL: ₹{thTotal.toFixed(2)}
                </div>
              </div>
              {thQrUrl && (
                <div className="flex flex-col items-center mt-2 pt-2 border-t border-dashed border-black">
                  <img src={thQrUrl} alt="UPI QR" className="w-24 h-24" />
                  <div className="text-[9px]">Scan &amp; Pay (UPI)</div>
                </div>
              )}
              <div className="text-center text-[10px] mt-3">ধন্যবাদ! আবার আসবেন।</div>
            </div>
          </div>
        </section>
      )}

      <PrivacyNote />
    </div>
  );
};
