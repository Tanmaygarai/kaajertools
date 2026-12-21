import React, { useMemo, useState } from 'react';
import { ArrowLeft, Copy, Printer, RotateCcw, Save, Trash2 } from 'lucide-react';
import { amountToBengaliWords, amountToEnglishWords } from '../utils/numberToWords';
import { PrivacyNote } from '../components/PrivacyNote';

interface CashCounterPageProps {
  onBack: () => void;
}

const DENOMINATIONS = [2000, 500, 200, 100, 50, 20, 10, 5, 2, 1] as const;
const STORAGE_KEY = 'kaajer-cash-tally-v1';

interface SavedTally {
  id: string;
  date: string;
  note: string;
  cashTotal: number;
  upiTotal: number;
  expenseTotal: number;
  grandTotal: number;
}

function loadHistory(): SavedTally[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedTally[]) : [];
  } catch {
    return [];
  }
}

export const CashCounterPage: React.FC<CashCounterPageProps> = ({ onBack }) => {
  const [counts, setCounts] = useState<Record<number, string>>({});
  const [openingCash, setOpeningCash] = useState('');
  const [upiTotal, setUpiTotal] = useState('');
  const [expenseTotal, setExpenseTotal] = useState('');
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<SavedTally[]>(() => loadHistory());
  const [copied, setCopied] = useState(false);

  const summary = useMemo(() => {
    let totalNotes = 0;
    let cashTotal = 0;
    const rows = DENOMINATIONS.map((d) => {
      const qty = Math.max(0, Math.floor(Number(counts[d]) || 0));
      const amt = qty * d;
      totalNotes += qty;
      cashTotal += amt;
      return { d, qty, amt };
    });
    const opening = Math.max(0, Number(openingCash) || 0);
    const upi = Math.max(0, Number(upiTotal) || 0);
    const expense = Math.max(0, Number(expenseTotal) || 0);
    const grandTotal = cashTotal + upi;
    const netDayIncome = cashTotal + upi - opening - expense;
    return { rows, totalNotes, cashTotal, opening, upi, expense, grandTotal, netDayIncome };
  }, [counts, openingCash, upiTotal, expenseTotal]);

  const handleSaveSnapshot = () => {
    const entry: SavedTally = {
      id: `ct-${Date.now()}`,
      date: new Date().toLocaleString('en-IN'),
      note: note.trim() || 'Shop Closing',
      cashTotal: summary.cashTotal,
      upiTotal: summary.upi,
      expenseTotal: summary.expense,
      grandTotal: summary.grandTotal,
    };
    const next = [entry, ...history].slice(0, 30);
    setHistory(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  };

  const deleteHistory = (id: string) => {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const copySummary = async () => {
    const lines = [
      `💰 Cash Closing Summary (${new Date().toLocaleDateString('en-IN')})`,
      ...summary.rows.filter((r) => r.qty > 0).map((r) => `₹${r.d} × ${r.qty} = ₹${r.amt}`),
      `Total Cash: ₹${summary.cashTotal.toLocaleString('en-IN')}`,
      summary.upi > 0 ? `UPI/Online: ₹${summary.upi.toLocaleString('en-IN')}` : '',
      summary.opening > 0 ? `Opening Cash: ₹${summary.opening.toLocaleString('en-IN')}` : '',
      summary.expense > 0 ? `Expenses: ₹${summary.expense.toLocaleString('en-IN')}` : '',
      `Grand Total (Cash+UPI): ₹${summary.grandTotal.toLocaleString('en-IN')}`,
      `In Words: ${amountToEnglishWords(summary.cashTotal)}`,
    ].filter(Boolean);
    await navigator.clipboard.writeText(lines.join('\n'));
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const resetAll = () => {
    setCounts({});
    setOpeningCash('');
    setUpiTotal('');
    setExpenseTotal('');
    setNote('');
  };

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
        style={{ background: 'linear-gradient(120deg, #065f46, #0d9488 60%, #2563eb)' }}
      >
        <div className="flex items-center gap-3 mb-2">
          <span className="text-3xl">💵</span>
          <h1 className="text-2xl sm:text-3xl font-bold m-0">
            Cash Counter ও নোট ট্যালি (দোকান ক্লোজিং)
          </h1>
        </div>
        <p className="text-sm sm:text-base text-white/95 m-0">
          ₹2000 থেকে ₹1 পর্যন্ত নোট ও কয়েন গুনুন — সাথে সাথে মোট টাকা, বাংলা/ইংরেজি কথায় এবং দিনের UPI/খরচসহ ক্লোজিং সামারি।
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Denomination Table */}
        <section className="lg:col-span-2 bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold m-0">নোট ও কয়েনের হিসাব</h2>
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-rose-500 cursor-pointer print:hidden"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Reset
            </button>
          </div>
          <div className="space-y-2">
            {summary.rows.map((r) => (
              <div
                key={r.d}
                className="grid grid-cols-12 items-center gap-2 rounded-[12px] bg-[var(--bg)] border border-[var(--bd)] px-3 py-2"
              >
                <div className="col-span-3 sm:col-span-2 font-bold text-sm sm:text-base tabular-nums text-[#0f2a5c] dark:text-[#ffb347]">
                  ₹{r.d}
                </div>
                <div className="col-span-1 text-center text-xs font-bold text-[var(--mut)]">×</div>
                <div className="col-span-4 sm:col-span-5">
                  <input
                    type="number"
                    min={0}
                    inputMode="numeric"
                    value={counts[r.d] || ''}
                    onChange={(e) => setCounts((prev) => ({ ...prev, [r.d]: e.target.value }))}
                    placeholder="0"
                    className="w-full px-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--card)] text-sm font-bold tabular-nums"
                  />
                </div>
                <div className="col-span-4 text-right font-bold text-sm sm:text-base tabular-nums">
                  ₹{r.amt.toLocaleString('en-IN')}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Summary Panel */}
        <section className="space-y-4">
          <div className="bg-[var(--card)] border-2 border-[#f57c00]/50 rounded-[22px] p-5 space-y-3">
            <div className="text-xs font-bold text-[var(--mut)]">মোট ক্যাশ (Cash in Drawer)</div>
            <div className="text-3xl sm:text-4xl font-bold text-[#0f2a5c] dark:text-[#ffb347] tabular-nums">
              ₹{summary.cashTotal.toLocaleString('en-IN')}
            </div>
            <div className="text-xs font-semibold text-[var(--mut)] tabular-nums">
              মোট নোট/কয়েন সংখ্যা: {summary.totalNotes}
            </div>
            <div className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] p-3 text-xs space-y-1">
              <div className="font-bold text-[var(--tx)]">{amountToBengaliWords(summary.cashTotal)}</div>
              <div className="text-[var(--mut)]">{amountToEnglishWords(summary.cashTotal)}</div>
            </div>

            <div className="grid grid-cols-2 gap-2.5 pt-2 print:hidden">
              <div>
                <label className="block text-[11px] font-bold mb-1">Opening Cash (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={openingCash}
                  onChange={(e) => setOpeningCash(e.target.value)}
                  placeholder="0"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">UPI / Online (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={upiTotal}
                  onChange={(e) => setUpiTotal(e.target.value)}
                  placeholder="0"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Expenses (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={expenseTotal}
                  onChange={(e) => setExpenseTotal(e.target.value)}
                  placeholder="0"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-bold mb-1">Note</label>
                <input
                  type="text"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Closing note"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
                />
              </div>
            </div>

            <div className="border-t border-[var(--bd)] pt-3 space-y-1.5 text-sm tabular-nums">
              <div className="flex justify-between font-semibold">
                <span>Grand Total (Cash + UPI):</span>
                <span>₹{summary.grandTotal.toLocaleString('en-IN')}</span>
              </div>
              <div className="flex justify-between font-bold text-emerald-700 dark:text-emerald-400">
                <span>Net Day Balance:</span>
                <span>₹{summary.netDayIncome.toLocaleString('en-IN')}</span>
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 pt-1 print:hidden">
              <button
                type="button"
                onClick={handleSaveSnapshot}
                className="inline-flex items-center justify-center gap-1 rounded-[10px] py-2 text-xs font-bold bg-[#0f2a5c] text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                Save
              </button>
              <button
                type="button"
                onClick={copySummary}
                className="inline-flex items-center justify-center gap-1 rounded-[10px] py-2 text-xs font-bold bg-[#f57c00] text-white cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5" />
                {copied ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1 rounded-[10px] py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" />
                Print
              </button>
            </div>
          </div>

          {history.length > 0 && (
            <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-4 space-y-2.5 print:hidden">
              <h3 className="text-sm font-bold m-0">সেভ করা ক্লোজিং হিস্ট্রি</h3>
              <div className="space-y-2 max-h-[260px] overflow-auto">
                {history.map((h) => (
                  <div
                    key={h.id}
                    className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] px-3 py-2 flex items-center justify-between gap-2 text-xs"
                  >
                    <div>
                      <div className="font-bold">{h.note}</div>
                      <div className="text-[var(--mut)] tabular-nums">
                        {h.date} • Cash ₹{h.cashTotal.toLocaleString('en-IN')} • Total ₹
                        {h.grandTotal.toLocaleString('en-IN')}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => deleteHistory(h.id)}
                      className="text-rose-600 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      </div>
      <PrivacyNote />
    </div>
  );
};
