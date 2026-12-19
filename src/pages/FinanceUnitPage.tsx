import React, { useMemo, useState } from 'react';
import { ArrowLeft, ArrowLeftRight } from 'lucide-react';
import { PrivacyNote } from '../components/PrivacyNote';

interface FinanceUnitPageProps {
  onBack: () => void;
}

type PageTab = 'finance' | 'units';
type FinMode = 'fd' | 'rd' | 'sip' | 'simple' | 'compound';

type UnitCat = 'length' | 'weight' | 'temp' | 'data' | 'speed' | 'volume' | 'time';

const UNIT_DEFS: Record<
  Exclude<UnitCat, 'temp'>,
  { label: string; units: { id: string; name: string; toBase: number }[] }
> = {
  length: {
    label: 'দৈর্ঘ্য (Length)',
    units: [
      { id: 'mm', name: 'Millimeter (mm)', toBase: 0.001 },
      { id: 'cm', name: 'Centimeter (cm)', toBase: 0.01 },
      { id: 'in', name: 'Inch (in)', toBase: 0.0254 },
      { id: 'ft', name: 'Foot (ft)', toBase: 0.3048 },
      { id: 'yd', name: 'Yard (yd)', toBase: 0.9144 },
      { id: 'm', name: 'Meter (m)', toBase: 1 },
      { id: 'km', name: 'Kilometer (km)', toBase: 1000 },
      { id: 'mi', name: 'Mile (mi)', toBase: 1609.344 },
    ],
  },
  weight: {
    label: 'ওজন (Weight)',
    units: [
      { id: 'mg', name: 'Milligram (mg)', toBase: 0.000001 },
      { id: 'g', name: 'Gram (g)', toBase: 0.001 },
      { id: 'kg', name: 'Kilogram (kg)', toBase: 1 },
      { id: 'q', name: 'Quintal (q)', toBase: 100 },
      { id: 't', name: 'Metric Ton (t)', toBase: 1000 },
      { id: 'lb', name: 'Pound (lb)', toBase: 0.453592 },
      { id: 'oz', name: 'Ounce (oz)', toBase: 0.0283495 },
    ],
  },
  data: {
    label: 'ডেটা / ফাইল সাইজ (Data)',
    units: [
      { id: 'b', name: 'Byte (B)', toBase: 1 },
      { id: 'kb', name: 'Kilobyte (KB)', toBase: 1024 },
      { id: 'mb', name: 'Megabyte (MB)', toBase: 1024 * 1024 },
      { id: 'gb', name: 'Gigabyte (GB)', toBase: 1024 * 1024 * 1024 },
      { id: 'tb', name: 'Terabyte (TB)', toBase: 1024 * 1024 * 1024 * 1024 },
    ],
  },
  speed: {
    label: 'গতি (Speed)',
    units: [
      { id: 'ms', name: 'm/s', toBase: 1 },
      { id: 'kmh', name: 'km/h', toBase: 1 / 3.6 },
      { id: 'mph', name: 'mph', toBase: 0.44704 },
    ],
  },
  volume: {
    label: 'আয়তন / তরল (Volume)',
    units: [
      { id: 'ml', name: 'Milliliter (ml)', toBase: 0.001 },
      { id: 'l', name: 'Liter (L)', toBase: 1 },
      { id: 'gal', name: 'US Gallon (gal)', toBase: 3.78541 },
      { id: 'cup', name: 'Cup (250ml)', toBase: 0.25 },
    ],
  },
  time: {
    label: 'সময় (Time)',
    units: [
      { id: 's', name: 'Second', toBase: 1 },
      { id: 'min', name: 'Minute', toBase: 60 },
      { id: 'hr', name: 'Hour', toBase: 3600 },
      { id: 'day', name: 'Day', toBase: 86400 },
      { id: 'wk', name: 'Week', toBase: 604800 },
    ],
  },
};

const fmtInr = (n: number) =>
  `₹${Math.round(n).toLocaleString('en-IN')}`;

export const FinanceUnitPage: React.FC<FinanceUnitPageProps> = ({ onBack }) => {
  const [pageTab, setPageTab] = useState<PageTab>('finance');

  // --- Finance Calculator ---
  const [mode, setMode] = useState<FinMode>('fd');
  const [amount, setAmount] = useState(100000);
  const [rate, setRate] = useState(7.1);
  const [years, setYears] = useState(5);
  const [compFreq, setCompFreq] = useState<1 | 2 | 4 | 12>(4);

  const finResult = useMemo(() => {
    const P = Math.max(0, amount);
    const r = Math.max(0, rate) / 100;
    const t = Math.max(0.25, years);

    if (mode === 'simple') {
      const interest = P * r * t;
      return { invested: P, interest, maturity: P + interest };
    }
    if (mode === 'fd' || mode === 'compound') {
      const n = compFreq;
      const maturity = P * Math.pow(1 + r / n, n * t);
      return { invested: P, interest: maturity - P, maturity };
    }
    if (mode === 'sip') {
      const months = Math.max(1, Math.round(t * 12));
      const i = r / 12;
      const invested = P * months;
      const maturity =
        i === 0 ? invested : P * ((Math.pow(1 + i, months) - 1) / i) * (1 + i);
      return { invested, interest: maturity - invested, maturity };
    }
    // RD (quarterly compounding standard for Indian Post Office / Banks)
    const months = Math.max(1, Math.round(t * 12));
    const invested = P * months;
    let maturity = 0;
    for (let m = 0; m < months; m++) {
      const remYears = (months - m) / 12;
      maturity += P * Math.pow(1 + r / 4, 4 * remYears);
    }
    return { invested, interest: maturity - invested, maturity };
  }, [mode, amount, rate, years, compFreq]);

  const investedPct =
    finResult.maturity > 0 ? Math.min(100, (finResult.invested / finResult.maturity) * 100) : 0;

  // --- Unit Converter ---
  const [unitCat, setUnitCat] = useState<UnitCat>('length');
  const [unitVal, setUnitVal] = useState('1');
  const [fromUnit, setFromUnit] = useState('ft');
  const [toUnit, setToUnit] = useState('cm');

  const switchCategory = (cat: UnitCat) => {
    setUnitCat(cat);
    if (cat === 'temp') {
      setFromUnit('c');
      setToUnit('f');
    } else {
      const list = UNIT_DEFS[cat].units;
      setFromUnit(list[0].id);
      setToUnit(list[Math.min(2, list.length - 1)].id);
    }
  };

  const tempUnits = [
    { id: 'c', name: 'Celsius (°C)' },
    { id: 'f', name: 'Fahrenheit (°F)' },
    { id: 'k', name: 'Kelvin (K)' },
  ];

  const activeUnits = unitCat === 'temp' ? tempUnits : UNIT_DEFS[unitCat].units;

  const convertedValue = useMemo(() => {
    const v = parseFloat(unitVal);
    if (Number.isNaN(v)) return 0;
    if (unitCat === 'temp') {
      let c = v;
      if (fromUnit === 'f') c = ((v - 32) * 5) / 9;
      if (fromUnit === 'k') c = v - 273.15;
      if (toUnit === 'c') return c;
      if (toUnit === 'f') return (c * 9) / 5 + 32;
      return c + 273.15;
    }
    const defs = UNIT_DEFS[unitCat].units;
    const f = defs.find((u) => u.id === fromUnit) || defs[0];
    const t = defs.find((u) => u.id === toUnit) || defs[0];
    return (v * f.toBase) / t.toBase;
  }, [unitCat, unitVal, fromUnit, toUnit]);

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
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #0d9488 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          FD / RD / SIP সুদ হিসাব ও ইউনিট কনভার্টার
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          ব্যাংক/পোস্ট অফিস FD, RD, SIP, সরল ও চক্রবৃদ্ধি সুদ এবং দৈনন্দিন একক রূপান্তর
        </p>
      </section>

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setPageTab('finance')}
          className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer ${
            pageTab === 'finance'
              ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
              : 'bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)]'
          }`}
        >
          FD / RD / SIP ও সুদ
        </button>
        <button
          type="button"
          onClick={() => setPageTab('units')}
          className={`px-4 py-2 rounded-[10px] text-sm font-bold cursor-pointer ${
            pageTab === 'units'
              ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
              : 'bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)]'
          }`}
        >
          Unit Converter
        </button>
      </div>

      {pageTab === 'finance' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap gap-2">
            {(
              [
                { id: 'fd', label: 'FD (Fixed Deposit)' },
                { id: 'rd', label: 'RD (Recurring)' },
                { id: 'sip', label: 'SIP (Monthly)' },
                { id: 'simple', label: 'সরল সুদ (SI)' },
                { id: 'compound', label: 'চক্রবৃদ্ধি সুদ (CI)' },
              ] as const
            ).map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => {
                  setMode(m.id);
                  if ((m.id === 'rd' || m.id === 'sip') && amount > 50000) setAmount(2000);
                  if ((m.id === 'fd' || m.id === 'simple' || m.id === 'compound') && amount < 10000) {
                    setAmount(100000);
                  }
                }}
                className={`px-3.5 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
                  mode === m.id
                    ? 'bg-[#f57c00] text-white'
                    : 'bg-[var(--bg)] border border-[var(--bd)] text-[var(--tx)]'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
            <div>
              <label className="block text-xs font-bold mb-1">
                {mode === 'sip' || mode === 'rd' ? 'মাসিক জমা (₹)' : 'আসল / জমা টাকা (₹)'}
              </label>
              <input
                type="number"
                min={0}
                value={amount}
                onChange={(e) => setAmount(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">বার্ষিক সুদের হার (%)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                value={rate}
                onChange={(e) => setRate(Math.max(0, Number(e.target.value)))}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">সময়কাল (বছর)</label>
              <input
                type="number"
                step="0.5"
                min={0.5}
                max={40}
                value={years}
                onChange={(e) => setYears(Math.max(0.5, Number(e.target.value)))}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
              />
            </div>
            {(mode === 'fd' || mode === 'compound') && (
              <div>
                <label className="block text-xs font-bold mb-1">Compounding</label>
                <select
                  value={compFreq}
                  onChange={(e) => setCompFreq(Number(e.target.value) as 1 | 2 | 4 | 12)}
                  className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                >
                  <option value={4}>ত্রৈমাসিক (Quarterly - Bank Std)</option>
                  <option value={12}>মাসিক (Monthly)</option>
                  <option value={2}>অর্ধবার্ষিক (Half-Yearly)</option>
                  <option value={1}>বার্ষিক (Yearly)</option>
                </select>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-4">
              <div className="text-xs font-semibold text-[var(--mut)]">মোট বিনিয়োগ (Invested)</div>
              <div className="text-2xl font-bold text-[var(--tx)] mt-1 tabular-nums">
                {fmtInr(finResult.invested)}
              </div>
            </div>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-4">
              <div className="text-xs font-semibold text-[var(--mut)]">আনুমানিক সুদ / লাভ</div>
              <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
                +{fmtInr(finResult.interest)}
              </div>
            </div>
            <div className="rounded-xl bg-[#0f2a5c] text-white p-4">
              <div className="text-xs font-semibold text-white/80">মেয়াদ শেষে মোট (Maturity)</div>
              <div className="text-2xl font-bold text-[#ffb347] mt-1 tabular-nums">
                {fmtInr(finResult.maturity)}
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs font-semibold text-[var(--mut)] tabular-nums">
              <span>বিনিয়োগ: {investedPct.toFixed(1)}%</span>
              <span>লাভ/সুদ: {(100 - investedPct).toFixed(1)}%</span>
            </div>
            <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-emerald-500">
              <div
                className="h-full bg-[#0f2a5c] transition-all duration-300"
                style={{ width: `${investedPct}%` }}
              />
            </div>
          </div>
        </section>
      )}

      {pageTab === 'units' && (
        <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap gap-2">
            {(Object.keys(UNIT_DEFS) as Exclude<UnitCat, 'temp'>[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => switchCategory(k)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  unitCat === k
                    ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                    : 'bg-[var(--bg)] border border-[var(--bd)]'
                }`}
              >
                {UNIT_DEFS[k].label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => switchCategory('temp')}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                unitCat === 'temp'
                  ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                  : 'bg-[var(--bg)] border border-[var(--bd)]'
              }`}
            >
              তাপমাত্রা (Temp)
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-[1fr_auto_1fr] gap-3 items-end">
            <div className="space-y-2">
              <label className="block text-xs font-bold">থেকে (From)</label>
              <select
                value={fromUnit}
                onChange={(e) => setFromUnit(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              >
                {activeUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <input
                type="number"
                value={unitVal}
                onChange={(e) => setUnitVal(e.target.value)}
                className="w-full px-3 py-3 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-lg font-bold tabular-nums"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setFromUnit(toUnit);
                setToUnit(fromUnit);
              }}
              title="Swap units"
              className="mx-auto mb-1 w-10 h-10 rounded-full border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] grid place-items-center cursor-pointer"
            >
              <ArrowLeftRight className="w-4 h-4 text-[#f57c00]" />
            </button>

            <div className="space-y-2">
              <label className="block text-xs font-bold">রূপান্তরিত (To)</label>
              <select
                value={toUnit}
                onChange={(e) => setToUnit(e.target.value)}
                className="w-full px-3 py-2.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
              >
                {activeUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.name}
                  </option>
                ))}
              </select>
              <div className="w-full px-3 py-3 rounded-lg bg-[#0f2a5c] text-[#ffb347] text-lg font-bold tabular-nums overflow-x-auto">
                {Number.isFinite(convertedValue)
                  ? Number(convertedValue.toFixed(6)).toString()
                  : '0'}
              </div>
            </div>
          </div>
        </section>
      )}

      <PrivacyNote />
    </div>
  );
};
