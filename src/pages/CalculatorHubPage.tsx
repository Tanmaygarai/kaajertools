import React, { useMemo, useState } from 'react';
import { ArrowLeft, Calculator, Copy, LandPlot, Percent, Type } from 'lucide-react';
import { amountToBengaliWords, amountToEnglishWords } from '../utils/numberToWords';
import { useLanguage } from '../contexts/LanguageContext';

interface CalculatorHubPageProps {
  onBack: () => void;
  initialTab?: CalcTab;
}

export type CalcTab = 'land' | 'words' | 'emi' | 'gst';

type LandRegion = 'wb-bd' | 'bihar-jh' | 'assam';

const REGION_KATHA_SQFT: Record<LandRegion, { label: string; kathaSqFt: number; note: string }> = {
  'wb-bd': {
    label: 'West Bengal / Bangladesh (1 কাঠা = 720 sq ft)',
    kathaSqFt: 720,
    note: '১ বিঘা = ২০ কাঠা = ১৪,৪০০ বর্গফুট ≈ ৩৩ শতক',
  },
  'bihar-jh': {
    label: 'Bihar / Jharkhand (1 কাঠা = 1361.25 sq ft)',
    kathaSqFt: 1361.25,
    note: '১ বিঘা = ২০ কাঠা = ২৭,২২৫ বর্গফুট',
  },
  assam: {
    label: 'Assam (1 কাঠা = 2880 sq ft)',
    kathaSqFt: 2880,
    note: '১ বিঘা = ৫ কাঠা = ১৪,৪০০ বর্গফুট',
  },
};

type LandUnitId =
  | 'sqft'
  | 'sqm'
  | 'decimal'
  | 'katha'
  | 'bigha'
  | 'acre'
  | 'hectare'
  | 'chatak';

export const CalculatorHubPage: React.FC<CalculatorHubPageProps> = ({
  onBack,
  initialTab = 'land',
}) => {
  const { t } = useLanguage();
  const [tab, setTab] = useState<CalcTab>(initialTab);

  // Land Converter
  const [landRegion, setLandRegion] = useState<LandRegion>('wb-bd');
  const [landUnit, setLandUnit] = useState<LandUnitId>('katha');
  const [landValue, setLandValue] = useState<string>('1');

  // Number to Words
  const [amountInput, setAmountInput] = useState<string>('12500.50');
  const [currency, setCurrency] = useState<'INR' | 'BDT'>('INR');
  const [copiedWordKey, setCopiedWordKey] = useState<string>('');

  // EMI Calculator
  const [loanPrincipal, setLoanPrincipal] = useState<number>(500000);
  const [annualRate, setAnnualRate] = useState<number>(9.5);
  const [tenureVal, setTenureVal] = useState<number>(5);
  const [tenureType, setTenureType] = useState<'years' | 'months'>('years');

  // GST & Percentage
  const [gstAmount, setGstAmount] = useState<number>(1000);
  const [gstRate, setGstRate] = useState<number>(18);
  const [gstMode, setGstMode] = useState<'add' | 'remove'>('add');
  const [pctOf, setPctOf] = useState<number>(2000);
  const [pctVal, setPctVal] = useState<number>(15);

  const landResults = useMemo(() => {
    const val = Number(landValue);
    if (!Number.isFinite(val) || val < 0) return null;
    const region = REGION_KATHA_SQFT[landRegion];
    const kathaSqFt = region.kathaSqFt;
    const bighaFactor = landRegion === 'assam' ? 5 : 20;

    const factorsSqFt: Record<LandUnitId, number> = {
      sqft: 1,
      sqm: 10.7639104,
      decimal: 435.6, // 1 Decimal / Shatak = 435.6 sq ft
      katha: kathaSqFt,
      bigha: kathaSqFt * bighaFactor,
      acre: 43560,
      hectare: 107639.104,
      chatak: kathaSqFt / 16,
    };

    const sqFt = val * factorsSqFt[landUnit];
    return {
      sqft: sqFt,
      sqm: sqFt / factorsSqFt.sqm,
      decimal: sqFt / factorsSqFt.decimal,
      katha: sqFt / factorsSqFt.katha,
      bigha: sqFt / factorsSqFt.bigha,
      acre: sqFt / factorsSqFt.acre,
      hectare: sqFt / factorsSqFt.hectare,
      chatak: sqFt / factorsSqFt.chatak,
    };
  }, [landRegion, landUnit, landValue]);

  const numericAmount = Number(amountInput);
  const enWords = Number.isFinite(numericAmount) && amountInput.trim() !== ''
    ? amountToEnglishWords(numericAmount, currency)
    : '';
  const bnWords = Number.isFinite(numericAmount) && amountInput.trim() !== ''
    ? amountToBengaliWords(numericAmount, currency)
    : '';

  const emiStats = useMemo(() => {
    const P = Math.max(0, loanPrincipal);
    const months = tenureType === 'years' ? Math.max(1, tenureVal * 12) : Math.max(1, tenureVal);
    const r = annualRate / 12 / 100;
    if (P === 0) return { emi: 0, totalPay: 0, totalInterest: 0, months, interestShare: 0 };

    const emi =
      r === 0
        ? P / months
        : (P * r * Math.pow(1 + r, months)) / (Math.pow(1 + r, months) - 1);
    const totalPay = emi * months;
    const totalInterest = totalPay - P;
    const interestShare = totalPay > 0 ? Math.round((totalInterest / totalPay) * 100) : 0;

    return { emi, totalPay, totalInterest, months, interestShare };
  }, [annualRate, loanPrincipal, tenureType, tenureVal]);

  const gstStats = useMemo(() => {
    const base = Math.max(0, gstAmount);
    const rate = Math.max(0, gstRate);
    if (gstMode === 'add') {
      const gst = (base * rate) / 100;
      const total = base + gst;
      return { net: base, gst, halfGst: gst / 2, total };
    }
    const net = base / (1 + rate / 100);
    const gst = base - net;
    return { net, gst, halfGst: gst / 2, total: base };
  }, [gstAmount, gstMode, gstRate]);

  const copyText = async (key: string, text: string) => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopiedWordKey(key);
      setTimeout(() => setCopiedWordKey(''), 1800);
    } catch {
      // ignore
    }
  };

  const landUnits: { id: LandUnitId; label: string }[] = [
    { id: 'sqft', label: 'বর্গফুট (Sq Ft)' },
    { id: 'decimal', label: 'শতক / ডেসিমেল (Decimal)' },
    { id: 'katha', label: 'কাঠা (Katha)' },
    { id: 'bigha', label: 'বিঘা (Bigha)' },
    { id: 'chatak', label: 'ছটাক (Chatak)' },
    { id: 'acre', label: 'একর (Acre)' },
    { id: 'sqm', label: 'বর্গমিটার (Sq Meter)' },
    { id: 'hectare', label: 'হেক্টর (Hectare)' },
  ];

  const tabs: { id: CalcTab; label: string; icon: React.ReactNode }[] = [
    { id: 'land', label: 'জমির হিসাব', icon: <LandPlot className="w-4 h-4" /> },
    { id: 'words', label: 'টাকা কথায় লেখা', icon: <Type className="w-4 h-4" /> },
    { id: 'emi', label: 'EMI ক্যালকুলেটর', icon: <Calculator className="w-4 h-4" /> },
    { id: 'gst', label: 'GST ও % হিসাব', icon: <Percent className="w-4 h-4" /> },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)] text-sm font-semibold text-[var(--tx)] hover:border-[#0f2a5c] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          {t.backHome}
        </button>
      </div>

      <section className="rounded-2xl bg-gradient-to-br from-[#0f2a5c] to-[#1d4ed8] text-white p-6 shadow-sm">
        <div className="flex items-start gap-4">
          <div className="w-12 h-12 rounded-xl bg-white/15 text-[#ffb347] grid place-items-center shrink-0">
            <Calculator className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              {t.calcHubTitle}
            </h1>
            <p className="text-sm text-blue-100">
              বিঘা–কাঠা–শতক–একর জমির রূপান্তর, চেক ও বিলের জন্য কথায় টাকা লেখা, Loan EMI ও GST ক্যালকুলেটর।
            </p>
          </div>
        </div>
      </section>

      <div className="flex items-center gap-1.5 p-1 rounded-xl bg-[var(--card)] border border-[var(--bd)] overflow-x-auto">
        {tabs.map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer ${
              tab === item.id ? 'bg-[#0f2a5c] text-white' : 'text-[var(--tx)] hover:bg-[var(--bg)]'
            }`}
          >
            {item.icon}
            {item.label}
          </button>
        ))}
      </div>

      {/* Land Area Converter */}
      {tab === 'land' && (
        <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 space-y-5 shadow-sm">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">অঞ্চল (Standard)</label>
              <select
                value={landRegion}
                onChange={(e) => setLandRegion(e.target.value as LandRegion)}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--tx)]"
              >
                {Object.entries(REGION_KATHA_SQFT).map(([id, info]) => (
                  <option key={id} value={id}>
                    {info.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">একক (From Unit)</label>
              <select
                value={landUnit}
                onChange={(e) => setLandUnit(e.target.value as LandUnitId)}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3 py-2.5 text-sm text-[var(--tx)]"
              >
                {landUnits.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.label}
                  </option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">পরিমাণ (Value)</label>
              <input
                type="number"
                min={0}
                step="any"
                value={landValue}
                onChange={(e) => setLandValue(e.target.value)}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm tabular-nums text-[var(--tx)]"
              />
            </div>
          </div>

          <div className="text-xs text-[var(--mut)]">{REGION_KATHA_SQFT[landRegion].note}</div>

          {landResults && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              {landUnits.map((u) => (
                <div
                  key={u.id}
                  className={`rounded-xl p-4 border ${
                    landUnit === u.id
                      ? 'border-[#f57c00] bg-[#f57c00]/5'
                      : 'border-[var(--bd)] bg-[var(--bg)]'
                  }`}
                >
                  <div className="text-xs text-[var(--mut)]">{u.label}</div>
                  <div className="text-xl font-extrabold tabular-nums text-[#0f2a5c] dark:text-[#ffb347] mt-1">
                    {landResults[u.id].toLocaleString('en-IN', {
                      maximumFractionDigits: landResults[u.id] < 1 ? 4 : 2,
                    })}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Number to Words */}
      {tab === 'words' && (
        <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 space-y-5 shadow-sm">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2 space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">
                টাকার পরিমাণ লিখুন (Amount)
              </label>
              <input
                type="number"
                min={0}
                step="0.01"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="যেমন: 45250.75"
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-4 py-3 text-lg font-bold tabular-nums text-[var(--tx)]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">মুদ্রা (Currency)</label>
              <div className="grid grid-cols-2 gap-2">
                {(['INR', 'BDT'] as const).map((cur) => (
                  <button
                    key={cur}
                    type="button"
                    onClick={() => setCurrency(cur)}
                    className={`py-3 rounded-xl text-sm font-bold border cursor-pointer ${
                      currency === cur
                        ? 'bg-[#0f2a5c] text-white border-[#0f2a5c]'
                        : 'bg-[var(--bg)] text-[var(--tx)] border-[var(--bd)]'
                    }`}
                  >
                    {cur === 'INR' ? '₹ INR' : '৳ BDT'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[var(--mut)]">English Words (চেক ও ইনভয়েস)</div>
                <div className="text-base font-bold text-[var(--tx)]">
                  {enWords || 'সঠিক সংখ্যা লিখুন'}
                </div>
              </div>
              <button
                type="button"
                disabled={!enWords}
                onClick={() => void copyText('en', enWords)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f2a5c] text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedWordKey === 'en' ? 'Copied!' : 'Copy'}
              </button>
            </div>

            <div className="rounded-xl border border-[var(--bd)] bg-[var(--bg)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="space-y-1">
                <div className="text-xs font-semibold text-[var(--mut)]">বাংলা কথায় (দলিলে ও রসিদে)</div>
                <div className="text-base font-bold text-[var(--tx)]">
                  {bnWords || 'সঠিক সংখ্যা লিখুন'}
                </div>
              </div>
              <button
                type="button"
                disabled={!bnWords}
                onClick={() => void copyText('bn', bnWords)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#f57c00] text-white text-xs font-bold shrink-0 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copiedWordKey === 'bn' ? 'Copied!' : 'Copy'}
              </button>
            </div>
          </div>
        </section>
      )}

      {/* Loan EMI Calculator */}
      {tab === 'emi' && (
        <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 shadow-sm">
          <div className="lg:col-span-6 space-y-4">
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">লোনের পরিমাণ (Loan Amount ₹)</label>
              <input
                type="number"
                min={0}
                value={loanPrincipal}
                onChange={(e) => setLoanPrincipal(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--tx)]"
              />
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">বার্ষিক সুদের হার (Interest % p.a.)</label>
              <input
                type="number"
                min={0}
                step="0.1"
                value={annualRate}
                onChange={(e) => setAnnualRate(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--tx)]"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">মেয়াদ (Tenure)</label>
                <input
                  type="number"
                  min={1}
                  value={tenureVal}
                  onChange={(e) => setTenureVal(Math.max(1, Number(e.target.value) || 1))}
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">একক</label>
                <select
                  value={tenureType}
                  onChange={(e) => setTenureType(e.target.value as 'years' | 'months')}
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)]"
                >
                  <option value="years">বছর (Years)</option>
                  <option value="months">মাস (Months)</option>
                </select>
              </div>
            </div>
          </div>

          <div className="lg:col-span-6 space-y-4">
            <div className="rounded-xl bg-[#0f2a5c] text-white p-5 text-center">
              <div className="text-xs text-blue-200">মাসিক কিস্তি (Monthly EMI)</div>
              <div className="text-3xl font-extrabold tabular-nums text-[#ffb347] mt-1">
                ₹ {Math.round(emiStats.emi).toLocaleString('en-IN')}
              </div>
              <div className="text-xs text-blue-100 mt-1 tabular-nums">মোট {emiStats.months} মাস</div>
            </div>

            <div className="space-y-2">
              <div className="h-3 rounded-full overflow-hidden flex bg-[var(--bg)]">
                <div
                  className="bg-[#0f2a5c]"
                  style={{ width: `${Math.max(0, 100 - emiStats.interestShare)}%` }}
                />
                <div
                  className="bg-[#f57c00]"
                  style={{ width: `${emiStats.interestShare}%` }}
                />
              </div>
              <div className="flex justify-between text-xs text-[var(--mut)] tabular-nums">
                <span>আসল ({100 - emiStats.interestShare}%)</span>
                <span>সুদ ({emiStats.interestShare}%)</span>
              </div>
            </div>

            <div className="divide-y divide-[var(--bd)] text-sm tabular-nums">
              <div className="py-2 flex justify-between">
                <span className="text-[var(--mut)]">মূল টাকা (Principal)</span>
                <span className="font-bold">₹ {Math.round(loanPrincipal).toLocaleString('en-IN')}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--mut)]">মোট সুদ (Total Interest)</span>
                <span className="font-bold text-[#f57c00]">
                  ₹ {Math.round(emiStats.totalInterest).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--mut)]">সর্বমোট পরিশোধ (Total Payment)</span>
                <span className="font-extrabold">
                  ₹ {Math.round(emiStats.totalPay).toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        </section>
      )}

      {/* GST & Percentage Calculator */}
      {tab === 'gst' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 space-y-4 shadow-sm">
            <h2 className="text-base font-bold text-[var(--tx)]">GST ক্যালকুলেটর</h2>
            <div className="grid grid-cols-2 gap-2">
              {(['add', 'remove'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setGstMode(m)}
                  className={`py-2 rounded-lg text-xs font-bold border cursor-pointer ${
                    gstMode === m
                      ? 'bg-[#0f2a5c] text-white border-[#0f2a5c]'
                      : 'bg-[var(--bg)] text-[var(--tx)] border-[var(--bd)]'
                  }`}
                >
                  {m === 'add' ? 'GST যোগ করুন (+)' : 'GST বাদ দিন (−)'}
                </button>
              ))}
            </div>
            <div className="space-y-1">
              <label className="block text-xs font-bold text-[var(--tx)]">টাকার পরিমাণ (₹)</label>
              <input
                type="number"
                min={0}
                value={gstAmount}
                onChange={(e) => setGstAmount(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--tx)]"
              />
            </div>
            <div className="flex flex-wrap gap-2">
              {[5, 12, 18, 28].map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setGstRate(r)}
                  className={`px-3.5 py-1.5 rounded-lg text-xs font-bold tabular-nums cursor-pointer ${
                    gstRate === r
                      ? 'bg-[#f57c00] text-white'
                      : 'bg-[var(--bg)] border border-[var(--bd)] text-[var(--tx)]'
                  }`}
                >
                  {r}%
                </button>
              ))}
              <input
                type="number"
                min={0}
                max={100}
                value={gstRate}
                onChange={(e) => setGstRate(Number(e.target.value) || 0)}
                className="w-20 rounded-lg border border-[var(--bd)] bg-[var(--bg)] px-2.5 py-1.5 text-xs tabular-nums text-[var(--tx)]"
              />
            </div>

            <div className="divide-y divide-[var(--bd)] text-sm tabular-nums pt-2">
              <div className="py-2 flex justify-between">
                <span className="text-[var(--mut)]">মূল মূল্য (Net Amount)</span>
                <span className="font-bold">₹ {gstStats.net.toFixed(2)}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--mut)]">CGST ({(gstRate / 2).toFixed(1)}%) / SGST ({(gstRate / 2).toFixed(1)}%)</span>
                <span className="font-semibold">
                  ₹ {gstStats.halfGst.toFixed(2)} + ₹ {gstStats.halfGst.toFixed(2)}
                </span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="text-[var(--mut)]">মোট GST ({gstRate}%)</span>
                <span className="font-bold text-[#f57c00]">₹ {gstStats.gst.toFixed(2)}</span>
              </div>
              <div className="py-2 flex justify-between">
                <span className="font-bold text-[var(--tx)]">সর্বমোট (Gross Total)</span>
                <span className="font-extrabold text-[#0f2a5c] dark:text-[#ffb347]">
                  ₹ {gstStats.total.toFixed(2)}
                </span>
              </div>
            </div>
          </section>

          <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 space-y-4 shadow-sm">
            <h2 className="text-base font-bold text-[var(--tx)]">শতকরা ও ডিসকাউন্ট হিসাব</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">মোট সংখ্যা</label>
                <input
                  type="number"
                  value={pctOf}
                  onChange={(e) => setPctOf(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--tx)]"
                />
              </div>
              <div className="space-y-1">
                <label className="block text-xs font-bold text-[var(--tx)]">শতকরা (%)</label>
                <input
                  type="number"
                  value={pctVal}
                  onChange={(e) => setPctVal(Number(e.target.value) || 0)}
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-bold tabular-nums text-[var(--tx)]"
                />
              </div>
            </div>
            <div className="divide-y divide-[var(--bd)] text-sm tabular-nums pt-2">
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--mut)]">{pctOf}-এর {pctVal}%</span>
                <span className="font-extrabold text-[#0f2a5c] dark:text-[#ffb347]">
                  {((pctOf * pctVal) / 100).toFixed(2)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--mut)]">{pctVal}% ছাড়ের পর (Discount)</span>
                <span className="font-bold text-emerald-700 dark:text-emerald-400">
                  {(pctOf - (pctOf * pctVal) / 100).toFixed(2)}
                </span>
              </div>
              <div className="py-2.5 flex justify-between">
                <span className="text-[var(--mut)]">{pctVal}% যোগ করলে</span>
                <span className="font-bold text-[#f57c00]">
                  {(pctOf + (pctOf * pctVal) / 100).toFixed(2)}
                </span>
              </div>
            </div>
          </section>
        </div>
      )}
    </div>
  );
};
