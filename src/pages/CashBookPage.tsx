import React, { useMemo, useState } from 'react';
import { ArrowLeft, Download, Plus, Printer, Search, Trash2 } from 'lucide-react';
import { downloadBlob } from '../utils/download';
import { PrivacyNote } from '../components/PrivacyNote';

interface CashBookPageProps {
  onBack: () => void;
}

interface CashEntry {
  id: string;
  date: string;
  type: 'in' | 'out';
  category: string;
  note: string;
  mode: 'Cash' | 'UPI';
  amount: number;
}

const STORAGE_KEY = 'kaajer-cashbook-v1';

const INCOME_CATS = ['Xerox', 'Print', 'Online Form', 'Passport Photo', 'Lamination', 'PAN/Card', 'Other'];
const EXPENSE_CATS = ['Paper/Ink', 'Electricity', 'Rent', 'Internet', 'Maintenance', 'Staff', 'Other'];

function loadEntries(): CashEntry[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveEntries(entries: CashEntry[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
  } catch {
    // ignore storage quota
  }
}

const todayIso = () => new Date().toISOString().slice(0, 10);

export const CashBookPage: React.FC<CashBookPageProps> = ({ onBack }) => {
  const [entries, setEntries] = useState<CashEntry[]>(() => loadEntries());
  const [type, setType] = useState<'in' | 'out'>('in');
  const [date, setDate] = useState(todayIso);
  const [category, setCategory] = useState('Xerox');
  const [mode, setMode] = useState<'Cash' | 'UPI'>('Cash');
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  const [filterRange, setFilterRange] = useState<'today' | 'month' | 'all'>('today');
  const [search, setSearch] = useState('');

  const addEntry = (e: React.FormEvent) => {
    e.preventDefault();
    const num = parseFloat(amount);
    if (!num || num <= 0) return;
    const item: CashEntry = {
      id: `cb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      date,
      type,
      category,
      note: note.trim(),
      mode,
      amount: num,
    };
    const next = [item, ...entries];
    setEntries(next);
    saveEntries(next);
    setAmount('');
    setNote('');
  };

  const removeEntry = (id: string) => {
    const next = entries.filter((x) => x.id !== id);
    setEntries(next);
    saveEntries(next);
  };

  const filtered = useMemo(() => {
    const today = todayIso();
    const month = today.slice(0, 7);
    const q = search.trim().toLowerCase();
    return entries.filter((en) => {
      if (filterRange === 'today' && en.date !== today) return false;
      if (filterRange === 'month' && !en.date.startsWith(month)) return false;
      if (q && !`${en.category} ${en.note} ${en.mode}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [entries, filterRange, search]);

  const totals = useMemo(() => {
    let income = 0;
    let expense = 0;
    let cashBal = 0;
    let upiBal = 0;
    for (const en of filtered) {
      if (en.type === 'in') {
        income += en.amount;
        if (en.mode === 'Cash') cashBal += en.amount;
        else upiBal += en.amount;
      } else {
        expense += en.amount;
        if (en.mode === 'Cash') cashBal -= en.amount;
        else upiBal -= en.amount;
      }
    }
    return { income, expense, net: income - expense, cashBal, upiBal };
  }, [filtered]);

  const exportCsv = () => {
    const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const rows = [
      ['Date', 'Type', 'Category', 'Mode', 'Amount', 'Note'].join(','),
      ...filtered.map((en) =>
        [
          en.date,
          en.type === 'in' ? 'Income' : 'Expense',
          esc(en.category),
          en.mode,
          en.amount.toFixed(2),
          esc(en.note),
        ].join(',')
      ),
    ];
    downloadBlob(
      new Blob([rows.join('\n')], { type: 'text/csv;charset=utf-8' }),
      `kaajer-cashbook-${filterRange}-${todayIso()}.csv`
    );
  };

  const catOptions = type === 'in' ? INCOME_CATS : EXPENSE_CATS;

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
        style={{ background: 'linear-gradient(120deg, #0f2a5c, #047857 60%, #f57c00)' }}
      >
        <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-1">
          দোকানের দৈনিক হিসাব / Cash Book
        </h1>
        <p className="text-sm sm:text-base text-white/90 m-0">
          জেরক্স, প্রিন্ট, ফর্ম ফিলাপ ও খরচের প্রতিদিনের আয়-ব্যয় (Cash + UPI) — CSV এক্সপোর্ট ও প্রিন্টসহ
        </p>
      </section>

      {/* Summary Metrics */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-4">
          <div className="text-xs font-semibold text-[var(--mut)]">মোট আয় (Cash In)</div>
          <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 mt-1 tabular-nums">
            ₹{totals.income.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-4">
          <div className="text-xs font-semibold text-[var(--mut)]">মোট খরচ (Cash Out)</div>
          <div className="text-2xl font-bold text-rose-600 dark:text-rose-400 mt-1 tabular-nums">
            ₹{totals.expense.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-2xl bg-[#0f2a5c] text-white p-4">
          <div className="text-xs font-semibold text-white/80">নিট ব্যালেন্স (Net)</div>
          <div className="text-2xl font-bold text-[#ffb347] mt-1 tabular-nums">
            ₹{totals.net.toLocaleString('en-IN')}
          </div>
        </div>
        <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-4">
          <div className="text-xs font-semibold text-[var(--mut)]">Cash / UPI বিভাজন</div>
          <div className="text-xs font-bold mt-2 space-y-0.5 tabular-nums">
            <div>Cash: ₹{totals.cashBal.toLocaleString('en-IN')}</div>
            <div>UPI: ₹{totals.upiBal.toLocaleString('en-IN')}</div>
          </div>
        </div>
      </section>

      {/* Add Entry Form */}
      <form
        onSubmit={addEntry}
        className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] p-5 space-y-3.5 print:hidden"
      >
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setType('in');
              setCategory(INCOME_CATS[0]);
            }}
            className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
              type === 'in'
                ? 'bg-emerald-600 text-white'
                : 'bg-[var(--bg)] border border-[var(--bd)]'
            }`}
          >
            + আয় (Cash In)
          </button>
          <button
            type="button"
            onClick={() => {
              setType('out');
              setCategory(EXPENSE_CATS[0]);
            }}
            className={`px-4 py-1.5 rounded-lg text-xs sm:text-sm font-bold cursor-pointer ${
              type === 'out'
                ? 'bg-rose-600 text-white'
                : 'bg-[var(--bg)] border border-[var(--bd)]'
            }`}
          >
            − খরচ (Cash Out)
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5">
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
          >
            {catOptions.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as 'Cash' | 'UPI')}
            className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
          >
            <option value="Cash">Cash</option>
            <option value="UPI">UPI</option>
          </select>
          <input
            type="number"
            min="0.01"
            step="0.01"
            required
            placeholder="টাকা (₹)"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            className="px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
          />
          <input
            type="text"
            placeholder="বিবরণ (ঐচ্ছিক)"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="col-span-2 sm:col-span-1 px-3 py-2 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-sm"
          />
          <button
            type="submit"
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#f57c00] hover:bg-[#e06d00] text-white font-bold text-sm py-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> যোগ করুন
          </button>
        </div>
      </form>

      {/* Filter & Export + Ledger Table */}
      <section className="rounded-[20px] border border-[var(--bd)] bg-[var(--card)] overflow-hidden">
        <div className="p-4 border-b border-[var(--bd)] flex flex-wrap items-center justify-between gap-3 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            {(
              [
                { id: 'today', label: 'আজ' },
                { id: 'month', label: 'এই মাস' },
                { id: 'all', label: 'সবগুলো' },
              ] as const
            ).map((r) => (
              <button
                key={r.id}
                type="button"
                onClick={() => setFilterRange(r.id)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  filterRange === r.id
                    ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                    : 'bg-[var(--bg)] border border-[var(--bd)]'
                }`}
              >
                {r.label}
              </button>
            ))}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-2.5 top-2.5 text-[var(--mut)]" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="খুঁজুন..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs w-40"
              />
            </div>
          </div>

          <div className="flex gap-2">
            <button
              type="button"
              onClick={exportCsv}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-bold hover:border-[#f57c00] cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> CSV
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0f2a5c] text-white text-xs font-bold cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" /> Print
            </button>
          </div>
        </div>

        {filtered.length === 0 ? (
          <div className="p-8 text-center text-sm text-[var(--mut)]">
            এই সময়ের কোনো হিসাব নেই। উপরের ফর্ম থেকে আয় বা খরচ যোগ করুন।
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-[var(--bg)] text-[var(--mut)] text-left border-b border-[var(--bd)]">
                  <th className="p-3">তারিখ</th>
                  <th className="p-3">বিভাগ</th>
                  <th className="p-3">মাধ্যম</th>
                  <th className="p-3">বিবরণ</th>
                  <th className="p-3 text-right">টাকা (₹)</th>
                  <th className="p-3 w-12 print:hidden" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--bd)]">
                {filtered.map((en) => (
                  <tr key={en.id}>
                    <td className="p-3 tabular-nums whitespace-nowrap">{en.date}</td>
                    <td className="p-3 font-semibold">{en.category}</td>
                    <td className="p-3">{en.mode}</td>
                    <td className="p-3 text-[var(--mut)]">{en.note || '—'}</td>
                    <td
                      className={`p-3 text-right font-bold tabular-nums whitespace-nowrap ${
                        en.type === 'in'
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-rose-600 dark:text-rose-400'
                      }`}
                    >
                      {en.type === 'in' ? '+' : '−'}₹{en.amount.toLocaleString('en-IN')}
                    </td>
                    <td className="p-3 text-center print:hidden">
                      <button
                        type="button"
                        onClick={() => removeEntry(en.id)}
                        className="text-rose-600 cursor-pointer"
                        title="মুছুন"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <div className="text-xs text-[var(--mut)]">
        সব হিসাব সম্পূর্ণ আপনার এই ব্রাউজারে (localStorage) সংরক্ষিত থাকে। নিয়মিত CSV এক্সপোর্ট করে ব্যাকআপ রাখুন।
      </div>
      <PrivacyNote />
    </div>
  );
};
