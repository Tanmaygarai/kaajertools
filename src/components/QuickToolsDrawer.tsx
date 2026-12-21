import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Database, Download, Search, Upload, X } from 'lucide-react';
import { ToolItem } from '../types/tools';
import { downloadBlob } from '../utils/download';
import { exportAllLocalBackup, importLocalBackup } from '../utils/backupStorage';

interface QuickToolsDrawerProps {
  open: boolean;
  onClose: () => void;
  tools: ToolItem[];
  onSelectTool: (tool: ToolItem) => void;
}

export const QuickToolsDrawer: React.FC<QuickToolsDrawerProps> = ({
  open,
  onClose,
  tools,
  onSelectTool,
}) => {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'tools' | 'backup'>('tools');
  const [backupMsg, setBackupMsg] = useState<string | null>(null);
  const [backupErr, setBackupErr] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setQuery('');
      setTab('tools');
      setBackupMsg(null);
      setBackupErr(null);
      window.setTimeout(() => inputRef.current?.focus(), 40);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return tools.slice(0, 12);
    return tools
      .filter((t) => {
        if (t.title.toLowerCase().includes(q)) return true;
        if (t.subtitle.toLowerCase().includes(q)) return true;
        return t.keywords.some((kw) => kw.toLowerCase().includes(q));
      })
      .slice(0, 18);
  }, [query, tools]);

  const handleExport = () => {
    const payload = exportAllLocalBackup();
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const stamp = new Date().toISOString().slice(0, 10);
    downloadBlob(blob, `kaajer-tools-backup-${stamp}.json`);
    setBackupErr(null);
    setBackupMsg(
      `✓ ${Object.keys(payload.entries).length}টি সেটিং ও লোকাল ডেটা ব্যাকআপ ডাউনলোড হয়েছে।`
    );
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const { restoredCount } = importLocalBackup(text);
      setBackupErr(null);
      setBackupMsg(
        `✓ ${restoredCount}টি আইটেম সফলভাবে রিস্টোর হয়েছে! পরিবর্তন দেখতে পেজটি একবার রিলোড করুন।`
      );
    } catch (err) {
      setBackupMsg(null);
      setBackupErr(err instanceof Error ? err.message : 'রিস্টোর ব্যর্থ হয়েছে।');
    } finally {
      e.target.value = '';
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/55 backdrop-blur-[2px] flex items-start justify-center p-4 pt-16 sm:pt-20 print:hidden"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Quick Tool Switcher & Backup"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl rounded-[20px] bg-[var(--card)] border border-[var(--bd)] shadow-2xl overflow-hidden text-[var(--tx)]"
      >
        {/* Top Bar */}
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--bd)] bg-[var(--bg)]">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setTab('tools')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'tools'
                  ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                  : 'text-[var(--mut)] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Search className="w-3.5 h-3.5" />
              দ্রুত টুল খুঁজুন (Ctrl+K)
            </button>
            <button
              type="button"
              onClick={() => setTab('backup')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                tab === 'backup'
                  ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                  : 'text-[var(--mut)] hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Database className="w-3.5 h-3.5" />
              ব্যাকআপ ও রিস্টোর
            </button>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-8 h-8 rounded-lg grid place-items-center text-[var(--mut)] hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {tab === 'tools' ? (
          <div className="p-4 space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 text-[#f57c00] absolute left-3.5 top-3.5 pointer-events-none" />
              <input
                ref={inputRef}
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder='বাংলা বা ইংরেজিতে টুল খুঁজুন (যেমন: "barcode", "ocr", "scan", "password")...'
                className="w-full pl-10 pr-4 py-3 rounded-xl border border-[var(--bd)] bg-[var(--bg)] text-sm focus:outline-none focus:border-[#f57c00]"
              />
            </div>

            <div className="max-h-[360px] overflow-y-auto divide-y divide-[var(--bd)] rounded-xl border border-[var(--bd)] bg-[var(--bg)]/50">
              {matches.length === 0 ? (
                <div className="p-6 text-center text-sm text-[var(--mut)]">
                  কোনো টুল পাওয়া যায়নি।
                </div>
              ) : (
                matches.map((tool) => (
                  <button
                    key={tool.id}
                    type="button"
                    onClick={() => {
                      onSelectTool(tool);
                      onClose();
                    }}
                    className="w-full px-4 py-3 flex items-center gap-3 text-left hover:bg-[#f57c00]/10 transition-colors cursor-pointer"
                  >
                    <span className="text-xl w-9 h-9 rounded-lg bg-[var(--card)] border border-[var(--bd)] grid place-items-center shrink-0">
                      {tool.icon}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-[var(--tx)] truncate">
                        {tool.title}
                      </div>
                      <div className="text-xs text-[var(--mut)] truncate">
                        {tool.subtitle}
                      </div>
                    </div>
                    <span className="text-[11px] font-semibold text-[#f57c00] shrink-0 uppercase">
                      {tool.group}
                    </span>
                  </button>
                ))
              )}
            </div>
          </div>
        ) : (
          <div className="p-5 space-y-4">
            <p className="text-xs sm:text-sm text-[var(--mut)] m-0 leading-relaxed">
              আপনার ব্রাউজারে সেভ থাকা <strong>Cash Book হিসাব</strong>, <strong>Sponsor ব্যানার</strong>,{' '}
              <strong>Deadline রিমাইন্ডার</strong>, <strong>টাইপিং হিস্টোরি</strong>,{' '}
              <strong>প্রিয় টুলস</strong> এবং ভাষা/থিম সেটিংস এক ক্লিকে JSON ফাইলে ব্যাকআপ নিন অথবা অন্য কম্পিউটার/ব্রাউজারে রিস্টোর করুন।
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <button
                type="button"
                onClick={handleExport}
                className="flex items-center justify-center gap-2 rounded-xl py-3.5 px-4 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
              >
                <Download className="w-4 h-4 text-[#ffb347]" />
                ব্যাকআপ ডাউনলোড (JSON)
              </button>

              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex items-center justify-center gap-2 rounded-xl py-3.5 px-4 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
              >
                <Upload className="w-4 h-4" />
                ব্যাকআপ রিস্টোর করুন
              </button>
              <input
                ref={fileRef}
                type="file"
                accept="application/json,.json"
                className="hidden"
                onChange={handleImportFile}
              />
            </div>

            {backupMsg && (
              <div className="rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold bg-emerald-500/15 text-emerald-800 dark:text-emerald-300 border border-emerald-500/30">
                {backupMsg}
              </div>
            )}
            {backupErr && (
              <div className="rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
                {backupErr}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
