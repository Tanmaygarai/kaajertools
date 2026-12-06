import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  FileText,
  Image as ImageIcon,
  Loader2,
  Send,
  ShieldCheck,
  Store,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import { db, ensureFirebaseInitialized } from '../lib/firebase';

interface ShopSendPageProps {
  shopId: string;
  onBackHome: () => void;
}

interface PublicShopData {
  shopId: string;
  shopName: string;
  areaLabel?: string;
  isActive: boolean;
  routingToken: string;
}

interface SelectedFileItem {
  id: string;
  file: File;
  previewUrl: string | null;
}

const MAX_FILES = 10;
const MAX_SINGLE_BYTES = 20 * 1024 * 1024;
const MAX_TOTAL_BYTES = 45 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${kb.toFixed(1)} KB`;
  return `${(kb / 1024).toFixed(2)} MB`;
}

export const ShopSendPage: React.FC<ShopSendPageProps> = ({
  shopId,
  onBackHome,
}) => {
  const [loadingShop, setLoadingShop] = useState<boolean>(true);
  const [shop, setShop] = useState<PublicShopData | null>(null);
  const [shopError, setShopError] = useState<string>('');

  const [customerName, setCustomerName] = useState<string>('');
  const [note, setNote] = useState<string>('');
  const [files, setFiles] = useState<SelectedFileItem[]>([]);
  const [isDragging, setIsDragging] = useState<boolean>(false);

  const [sending, setSending] = useState<boolean>(false);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const [sentResult, setSentResult] = useState<{
    sentCount: number;
    fileNames: string[];
    totalSizeKB: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Load shop details by shopId
  useEffect(() => {
    let active = true;
    const loadShop = async () => {
      setLoadingShop(true);
      setShopError('');
      setShop(null);

      const ready = await ensureFirebaseInitialized();
      if (!active) return;
      if (!ready || !db) {
        setShopError('Firebase কনফিগার করা নেই।');
        setLoadingShop(false);
        return;
      }

      if (!/^[a-zA-Z0-9_-]{3,40}$/.test(shopId)) {
        if (active) {
          setShopError('দোকানের QR লিংকটি সঠিক নয়।');
          setLoadingShop(false);
        }
        return;
      }

      try {
        const snap = await getDoc(doc(db, 'shops', shopId));
        if (!active) return;
        if (!snap.exists()) {
          setShopError('এই Shop ID-তে কোনো দোকান পাওয়া যায়নি।');
        } else {
          setShop(snap.data() as PublicShopData);
        }
      } catch {
        if (active) {
          setShopError(
            'দোকানের তথ্য লোড করা যায়নি। দয়া করে কিছুক্ষণ পর আবার চেষ্টা করুন।'
          );
        }
      } finally {
        if (active) setLoadingShop(false);
      }
    };

    void loadShop();
    return () => {
      active = false;
    };
  }, [shopId]);

  // Cleanup object URLs on unmount
  useEffect(() => {
    return () => {
      files.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
    };
  }, [files]);

  const addPickedFiles = (incomingList: FileList | null) => {
    if (!incomingList || incomingList.length === 0) return;
    setErrorMsg('');

    const nextItems: SelectedFileItem[] = [...files];
    let currentBytes = nextItems.reduce((sum, f) => sum + f.file.size, 0);

    for (let i = 0; i < incomingList.length; i++) {
      const file = incomingList[i];
      if (nextItems.length >= MAX_FILES) {
        setErrorMsg(`একবারে সর্বোচ্চ ${MAX_FILES}টি ফাইল পাঠানো যাবে।`);
        break;
      }
      if (file.size > MAX_SINGLE_BYTES) {
        setErrorMsg(
          `"${file.name}" ফাইলটি 20 MB-এর বেশি (সর্বোচ্চ 20 MB অনুমোদিত)।`
        );
        continue;
      }
      if (currentBytes + file.size > MAX_TOTAL_BYTES) {
        setErrorMsg('সব ফাইল মিলিয়ে মোট সাইজ 45 MB-এর মধ্যে রাখুন।');
        break;
      }

      const isImage = file.type.startsWith('image/');
      nextItems.push({
        id: `${Date.now()}-${i}-${Math.random().toString(36).slice(2, 7)}`,
        file,
        previewUrl: isImage ? URL.createObjectURL(file) : null,
      });
      currentBytes += file.size;
    }

    setFiles(nextItems);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const removeFile = (id: string) => {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target?.previewUrl) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((f) => f.id !== id);
    });
  };

  const totalSelectedBytes = files.reduce((sum, f) => sum + f.file.size, 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    if (!shop) return;
    const trimmedName = customerName.trim();
    if (trimmedName.length < 1) {
      setErrorMsg('আপনার নাম লিখুন যাতে দোকানদার সহজে চিনতে পারেন।');
      return;
    }
    if (files.length === 0) {
      setErrorMsg('কমপক্ষে ১টি ফটো, PDF বা ডকুমেন্ট বেছে নিন।');
      return;
    }

    setSending(true);
    try {
      const shouldSendOneByOne =
        files.length > 1 && totalSelectedBytes > 4 * 1024 * 1024;
      const batches = shouldSendOneByOne
        ? files.map((f, idx) => ({ items: [f], batchIndex: idx, batchTotal: files.length }))
        : [{ items: files, batchIndex: 0, batchTotal: files.length }];

      const sentNames: string[] = [];
      let sentCount = 0;
      let totalSizeKB = 0;

      for (const batch of batches) {
        const formData = new FormData();
        formData.append('shopId', shop.shopId);
        formData.append('shopName', shop.shopName);
        formData.append('routingToken', shop.routingToken);
        formData.append('customerName', trimmedName);
        formData.append('note', note.trim());
        formData.append('batchIndex', String(batch.batchIndex));
        formData.append('batchTotal', String(batch.batchTotal));

        batch.items.forEach((item) => {
          formData.append('files', item.file, item.file.name);
        });

        const res = await fetch('/api/shop/send', {
          method: 'POST',
          body: formData,
        });

        let data: {
          ok?: boolean;
          sentCount?: number;
          fileNames?: string[];
          totalSizeKB?: number;
          message?: string;
        } = {};
        try {
          data = (await res.json()) as typeof data;
        } catch {
          if (res.status === 413) {
            setErrorMsg(
              'ফাইলটি হোস্টিং সার্ভারের সাইজ সীমার (4.5 MB) চেয়ে বড়। অনুগ্রহ করে ছোট ফাইল বা কমপ্রেসড ছবি/PDF পাঠান।'
            );
            return;
          }
        }

        if (!res.ok || !data.ok) {
          setErrorMsg(
            data.message || 'ফাইল পাঠানো যায়নি। একটু পর আবার চেষ্টা করুন।'
          );
          return;
        }

        sentNames.push(...(data.fileNames || batch.items.map((f) => f.file.name)));
        sentCount += data.sentCount || batch.items.length;
        totalSizeKB +=
          data.totalSizeKB ||
          Math.max(
            1,
            Math.round(batch.items.reduce((s, f) => s + f.file.size, 0) / 1024)
          );
      }

      // Best-effort metadata-only receipt in Firestore (files are never saved in DB)
      if (db) {
        try {
          const transferRef = doc(collection(db, 'shops', shop.shopId, 'transfers'));
          await setDoc(transferRef, {
            customerName: trimmedName.slice(0, 80),
            note: note.trim().slice(0, 300),
            fileCount: sentCount,
            fileNames: sentNames.slice(0, 10).map((n) => n.slice(0, 160)),
            totalSizeKB,
            createdAt: serverTimestamp(),
          });
        } catch {
          // Do not block customer success if receipt logging is skipped
        }
      }

      files.forEach((item) => {
        if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      });
      setFiles([]);
      setSentResult({
        sentCount,
        fileNames: sentNames,
        totalSizeKB,
      });
    } catch {
      setErrorMsg('ইন্টারনেট সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto space-y-5">
      <button
        type="button"
        onClick={onBackHome}
        className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)] text-xs font-semibold text-[var(--tx)] hover:border-[#0f2a5c] cursor-pointer"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        Kaajer Tools Home
      </button>

      {loadingShop && (
        <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-10 text-center text-sm text-[var(--mut)]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#0f2a5c]" />
          দোকানের তথ্য লোড হচ্ছে...
        </div>
      )}

      {!loadingShop && shopError && (
        <div className="rounded-2xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 dark:border-rose-800 p-6 text-center space-y-3">
          <AlertCircle className="w-8 h-8 text-rose-600 mx-auto" />
          <div className="text-base font-bold text-rose-900 dark:text-rose-200">
            {shopError}
          </div>
          <p className="text-xs text-rose-700 dark:text-rose-300">
            দোকানদারকে সঠিক QR কোড দেখাতে অনুরোধ করুন।
          </p>
        </div>
      )}

      {!loadingShop && shop && (
        <>
          {/* Shop Identity Card */}
          <div className="rounded-2xl bg-gradient-to-br from-[#0f2a5c] to-[#1d4ed8] text-white p-5 shadow-md space-y-2">
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-white/15 text-[11px] font-bold text-[#ffb347]">
                <Store className="w-3.5 h-3.5" />
                Verified Shop Receiver
              </span>
              <span className="text-[11px] font-mono text-blue-100">
                ID: {shop.shopId}
              </span>
            </div>
            <h1 className="text-xl font-extrabold">{shop.shopName}</h1>
            {shop.areaLabel && (
              <p className="text-xs text-blue-100">{shop.areaLabel}</p>
            )}
            <div className="pt-1 flex items-center gap-2 text-[11px] text-emerald-200 font-semibold">
              <ShieldCheck className="w-4 h-4 shrink-0" />
              ১০০% অরিজিনাল কোয়ালিটিতে সরাসরি দোকানের Telegram-এ পৌঁছাবে
            </div>
          </div>

          {!shop.isActive ? (
            <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 dark:border-amber-800 p-6 text-center space-y-2">
              <AlertCircle className="w-7 h-7 text-amber-600 mx-auto" />
              <div className="font-bold text-amber-900 dark:text-amber-200">
                দোকানদার সাময়িকভাবে ফাইল রিসিভ বন্ধ রেখেছেন
              </div>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                অনুগ্রহ করে কাউন্টারে থাকা দোকানদারকে জানান।
              </p>
            </div>
          ) : sentResult ? (
            <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 dark:border-emerald-800 p-6 text-center space-y-4">
              <div className="w-14 h-14 rounded-full bg-emerald-600 text-white grid place-items-center mx-auto">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div className="space-y-1">
                <h2 className="text-lg font-extrabold text-emerald-900 dark:text-emerald-100">
                  ফাইল সফলভাবে দোকানে পৌঁছে গেছে!
                </h2>
                <p className="text-xs text-emerald-800 dark:text-emerald-200">
                  {shop.shopName}-এর Telegram-এ {sentResult.sentCount}টি ফাইল ({sentResult.totalSizeKB} KB) অরিজিনাল কোয়ালিটিতে পাঠানো হয়েছে।
                </p>
              </div>
              <div className="rounded-xl bg-white/80 dark:bg-black/20 p-3 text-left text-xs space-y-1 max-h-36 overflow-y-auto">
                {sentResult.fileNames.map((fname, idx) => (
                  <div key={idx} className="truncate font-mono text-slate-700 dark:text-slate-200">
                    ✓ {fname}
                  </div>
                ))}
              </div>
              <button
                type="button"
                onClick={() => setSentResult(null)}
                className="w-full py-3 rounded-xl bg-[#0f2a5c] hover:bg-[#183d82] text-white font-bold text-sm cursor-pointer"
              >
                আরও ফাইল পাঠান
              </button>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 shadow-sm space-y-4"
            >
              {errorMsg && (
                <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/40 p-3 text-xs font-semibold text-rose-800 dark:text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--tx)]">
                  আপনার নাম (Customer Name) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={80}
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="যেমন: রাহুল দাস"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--tx)]">
                  কাজের বিবরণ / প্রিন্ট নোট (Optional)
                </label>
                <input
                  type="text"
                  maxLength={300}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="যেমন: ৮ কপি পাসপোর্ট ফটো, বা ২ কপি কালার প্রিন্ট"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
                />
              </div>

              {/* Drop / Picker Zone */}
              <div
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsDragging(true);
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsDragging(false);
                  addPickedFiles(e.dataTransfer.files);
                }}
                onClick={() => fileInputRef.current?.click()}
                className={`rounded-2xl border-2 border-dashed p-6 text-center cursor-pointer transition-colors ${
                  isDragging
                    ? 'border-[#f57c00] bg-[#f57c00]/10'
                    : 'border-[var(--bd)] bg-[var(--bg)] hover:border-[#0f2a5c]'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="*/*"
                  className="hidden"
                  onChange={(e) => addPickedFiles(e.target.files)}
                />
                <UploadCloud className="w-9 h-9 text-[#f57c00] mx-auto mb-2" />
                <div className="text-sm font-bold text-[var(--tx)]">
                  ফটো, PDF বা যেকোনো ডকুমেন্ট সিলেক্ট করুন
                </div>
                <div className="text-[11px] text-[var(--mut)] mt-1">
                  পাসপোর্ট ফটো, JPG/PNG, PDF, Word, ZIP — সর্বোচ্চ ১০টি ফাইল (প্রতিটি 20 MB পর্যন্ত)
                </div>
              </div>

              {/* Selected Files List */}
              {files.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs font-bold text-[var(--mut)]">
                    <span>নির্বাচিত ফাইল ({files.length}/10)</span>
                    <span className="tabular-nums">
                      মোট: {formatBytes(totalSelectedBytes)}
                    </span>
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {files.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center gap-3 p-2.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)]"
                      >
                        {item.previewUrl ? (
                          <img
                            src={item.previewUrl}
                            alt={item.file.name}
                            className="w-11 h-11 rounded-lg object-cover shrink-0 border border-[var(--bd)]"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-[#0f2a5c]/10 text-[#0f2a5c] dark:text-[#ffb347] grid place-items-center shrink-0">
                            {item.file.type.includes('pdf') ? (
                              <FileText className="w-5 h-5" />
                            ) : (
                              <ImageIcon className="w-5 h-5" />
                            )}
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-bold text-[var(--tx)] truncate">
                            {item.file.name}
                          </div>
                          <div className="text-[11px] text-[var(--mut)] tabular-nums">
                            {formatBytes(item.file.size)}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => removeFile(item.id)}
                          aria-label="Remove file"
                          className="p-1.5 rounded-lg text-[var(--mut)] hover:text-rose-600 cursor-pointer"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={sending || files.length === 0}
                className="w-full py-3.5 rounded-xl bg-[#f57c00] hover:bg-[#e06d00] disabled:opacity-50 text-white font-extrabold text-sm transition-colors cursor-pointer inline-flex items-center justify-center gap-2"
              >
                {sending ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    Telegram-এ পাঠানো হচ্ছে...
                  </>
                ) : (
                  <>
                    <Send className="w-4 h-4" />
                    দোকানে পাঠান ({files.length} ফাইল)
                  </>
                )}
              </button>
            </form>
          )}
        </>
      )}
    </div>
  );
};
