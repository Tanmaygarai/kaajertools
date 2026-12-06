import React, { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  ArrowLeft,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  LogOut,
  Printer,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Store,
  Trash2,
} from 'lucide-react';
import {
  Timestamp,
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { auth, db, isFirebaseConfigured } from '../lib/firebase';
import { RouteView } from '../types/tools';

interface ShopReceivePageProps {
  onBack: () => void;
  onNavigate: (route: RouteView) => void;
}

interface ShopProfileDoc {
  shopId: string;
  ownerUid: string;
  shopName: string;
  areaLabel: string;
  isActive: boolean;
  routingToken: string;
  botUsername: string;
  totalReceived: number;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

interface ShopTransferLogDoc {
  id: string;
  customerName: string;
  note: string;
  fileCount: number;
  fileNames: string[];
  totalSizeKB: number;
  createdAt?: Timestamp;
}

function slugifyShopId(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36);
}

function formatReceiptTime(ts?: Timestamp): string {
  if (!ts || typeof ts.toDate !== 'function') return 'Just now';
  try {
    return ts.toDate().toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return 'Recent';
  }
}

export const ShopReceivePage: React.FC<ShopReceivePageProps> = ({
  onBack,
  onNavigate,
}) => {
  const { user, authReady, signInWithGoogle, signOutUser } = useSiteConfig();

  const [botConfigured, setBotConfigured] = useState<boolean>(false);
  const [botUsername, setBotUsername] = useState<string>('');
  const [botChecked, setBotChecked] = useState<boolean>(false);

  const [loadingShop, setLoadingShop] = useState<boolean>(false);
  const [existingShop, setExistingShop] = useState<ShopProfileDoc | null>(null);
  const [transfers, setTransfers] = useState<ShopTransferLogDoc[]>([]);
  const [loadingTransfers, setLoadingTransfers] = useState<boolean>(false);

  // Form fields
  const [shopIdInput, setShopIdInput] = useState<string>('');
  const [shopIdEditedManually, setShopIdEditedManually] = useState<boolean>(false);
  const [shopName, setShopName] = useState<string>('');
  const [areaLabel, setAreaLabel] = useState<string>('');
  const [isActive, setIsActive] = useState<boolean>(true);
  const [chatIdInput, setChatIdInput] = useState<string>('');
  const [detectedChatName, setDetectedChatName] = useState<string>('');

  // Action states
  const [detecting, setDetecting] = useState<boolean>(false);
  const [testing, setTesting] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);
  const [copiedLink, setCopiedLink] = useState<boolean>(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');

  const isPrivateAiStudioDev =
    typeof window !== 'undefined' &&
    window.location.hostname.startsWith('ais-dev-');

  const sharedPreviewOrigin = useMemo(() => {
    if (typeof window === 'undefined') return '';
    if (window.location.hostname.startsWith('ais-dev-')) {
      return `${window.location.protocol}//${window.location.hostname.replace(/^ais-dev-/, 'ais-pre-')}${window.location.port ? `:${window.location.port}` : ''}`;
    }
    return window.location.origin;
  }, []);

  const [qrBaseUrl, setQrBaseUrl] = useState<string>(() => {
    if (typeof window === 'undefined') return '';
    try {
      const saved = localStorage.getItem('kaajer-shop-qr-base-url')?.trim();
      if (saved && /^https?:\/\//i.test(saved)) return saved.replace(/\/+$/, '');
    } catch {
      // ignore
    }
    return window.location.origin;
  });

  const [statusMsg, setStatusMsg] = useState<{
    type: 'success' | 'error' | 'info';
    text: string;
  } | null>(null);

  const activeShopId = existingShop?.shopId || slugifyShopId(shopIdInput);

  const normalizedQrBaseUrl = useMemo(() => {
    const fallback = typeof window !== 'undefined' ? window.location.origin : '';
    const trimmed = qrBaseUrl.trim().replace(/\/+$/, '');
    if (/^https?:\/\/[^/\s]+/i.test(trimmed)) return trimmed;
    return fallback;
  }, [qrBaseUrl]);

  const customerSendUrl = useMemo(() => {
    if (!existingShop?.shopId || !normalizedQrBaseUrl) return '';
    return `${normalizedQrBaseUrl}/#shop-send/${existingShop.shopId}`;
  }, [existingShop?.shopId, normalizedQrBaseUrl]);

  // Fetch bot info from Express server
  useEffect(() => {
    let active = true;
    const fetchBot = async () => {
      try {
        const res = await fetch('/api/shop/bot-info');
        if (!res.ok) return;
        const data = (await res.json()) as {
          configured?: boolean;
          botUsername?: string;
        };
        if (active) {
          setBotConfigured(Boolean(data.configured));
          setBotUsername(data.botUsername || '');
        }
      } catch {
        // Ignore if server offline
      } finally {
        if (active) setBotChecked(true);
      }
    };
    void fetchBot();
    return () => {
      active = false;
    };
  }, []);

  // Generate QR code Data URL for saved shop
  useEffect(() => {
    if (!customerSendUrl) {
      setQrDataUrl('');
      return;
    }
    let active = true;
    QRCode.toDataURL(customerSendUrl, {
      width: 520,
      margin: 2,
      color: {
        dark: '#0f2a5c',
        light: '#ffffff',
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
  }, [customerSendUrl]);

  const loadTransfers = useCallback(async (shopId: string) => {
    if (!db) return;
    setLoadingTransfers(true);
    try {
      const q = query(
        collection(db, 'shops', shopId, 'transfers'),
        orderBy('createdAt', 'desc'),
        limit(25)
      );
      const snap = await getDocs(q);
      const items: ShopTransferLogDoc[] = [];
      snap.forEach((d) => {
        const data = d.data() as Omit<ShopTransferLogDoc, 'id'>;
        items.push({ id: d.id, ...data });
      });
      setTransfers(items);
    } catch {
      // Keep quiet if rules block or empty
    } finally {
      setLoadingTransfers(false);
    }
  }, []);

  const loadOwnerShop = useCallback(async () => {
    if (!db || !user) return;
    setLoadingShop(true);
    try {
      const q = query(
        collection(db, 'shops'),
        where('ownerUid', '==', user.uid),
        limit(1)
      );
      const snap = await getDocs(q);
      if (!snap.empty) {
        const docSnap = snap.docs[0];
        const data = docSnap.data() as ShopProfileDoc;
        setExistingShop(data);
        setShopIdInput(data.shopId);
        setShopName(data.shopName);
        setAreaLabel(data.areaLabel || '');
        setIsActive(Boolean(data.isActive));
        await loadTransfers(data.shopId);
      } else {
        setExistingShop(null);
        setTransfers([]);
        const fallbackId = `shop-${user.uid.slice(0, 6).toLowerCase()}`;
        setShopIdInput((prev) => prev || fallbackId);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission')) {
        setStatusMsg({
          type: 'error',
          text: 'Firestore Permission আটকে গেছে। Admin Panel (#admin) থেকে নতুন Firestore Rules কপি করে Firebase Console-এ Publish করুন।',
        });
      }
    } finally {
      setLoadingShop(false);
    }
  }, [loadTransfers, user]);

  useEffect(() => {
    if (authReady && user) {
      void loadOwnerShop();
    } else if (authReady && !user) {
      setExistingShop(null);
      setTransfers([]);
    }
  }, [authReady, loadOwnerShop, user]);

  const getIdTokenOrThrow = async (): Promise<string> => {
    const current = auth?.currentUser;
    if (!current) throw new Error('আগে Google দিয়ে সাইন-ইন করুন।');
    return current.getIdToken();
  };

  const handleAutoDetectTelegram = async () => {
    setStatusMsg(null);
    const targetShopId = activeShopId || 'shop-setup';
    if (targetShopId.length < 3) {
      setStatusMsg({
        type: 'error',
        text: 'প্রথমে কমপক্ষে ৩ অক্ষরের একটি Shop ID লিখুন।',
      });
      return;
    }
    setDetecting(true);
    try {
      const token = await getIdTokenOrThrow();
      const res = await fetch('/api/shop/detect-telegram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ shopId: targetShopId }),
      });
      const data = (await res.json()) as {
        found?: boolean;
        chatId?: string;
        displayName?: string;
        message?: string;
      };
      if (!res.ok) {
        setStatusMsg({
          type: 'error',
          text: data.message || 'Telegram Chat ID শনাক্ত করা যায়নি।',
        });
        return;
      }
      if (data.found && data.chatId) {
        setChatIdInput(data.chatId);
        setDetectedChatName(data.displayName || '');
        setStatusMsg({
          type: 'success',
          text: `Telegram শনাক্ত হয়েছে: ${data.displayName || data.chatId}। এখন "Test Message" বা "Save Shop" ক্লিক করুন।`,
        });
      } else {
        setStatusMsg({
          type: 'info',
          text:
            data.message ||
            'বটে Start চাপার পর আবার Auto-Detect ক্লিক করুন।',
        });
      }
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'Auto-Detect ব্যর্থ হয়েছে।',
      });
    } finally {
      setDetecting(false);
    }
  };

  const handleSendTestMessage = async () => {
    setStatusMsg(null);
    const trimmed = chatIdInput.trim();
    if (!/^-?\d{5,20}$/.test(trimmed)) {
      setStatusMsg({
        type: 'error',
        text: 'সঠিক সংখ্যাসূচক Telegram Chat ID দিন অথবা Auto-Detect ব্যবহার করুন।',
      });
      return;
    }
    setTesting(true);
    try {
      const token = await getIdTokenOrThrow();
      const res = await fetch('/api/shop/test-telegram', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          chatId: trimmed,
          shopName: shopName.trim() || activeShopId,
        }),
      });
      const data = (await res.json()) as { ok?: boolean; message?: string };
      if (!res.ok || !data.ok) {
        setStatusMsg({
          type: 'error',
          text: data.message || 'টেস্ট মেসেজ পাঠানো যায়নি।',
        });
        return;
      }
      setStatusMsg({
        type: 'success',
        text: 'আপনার Telegram-এ টেস্ট মেসেজ পাঠানো হয়েছে! ইনবক্স চেক করুন।',
      });
    } catch (err) {
      setStatusMsg({
        type: 'error',
        text: err instanceof Error ? err.message : 'টেস্ট মেসেজ ব্যর্থ হয়েছে।',
      });
    } finally {
      setTesting(false);
    }
  };

  const handleSaveShop = async (e: React.FormEvent) => {
    e.preventDefault();
    setStatusMsg(null);

    if (!db || !user) {
      setStatusMsg({ type: 'error', text: 'আগে Google দিয়ে সাইন-ইন করুন।' });
      return;
    }
    const cleanShopId = existingShop ? existingShop.shopId : slugifyShopId(shopIdInput);
    if (!/^[a-zA-Z0-9_-]{3,40}$/.test(cleanShopId)) {
      setStatusMsg({
        type: 'error',
        text: 'Shop ID কমপক্ষে ৩ অক্ষরের ইংরেজি অক্ষর, সংখ্যা বা হাইফেন হতে হবে।',
      });
      return;
    }
    const cleanName = shopName.trim();
    if (cleanName.length < 2 || cleanName.length > 100) {
      setStatusMsg({
        type: 'error',
        text: 'দোকানের নাম (কমপক্ষে ২ অক্ষর) লিখুন।',
      });
      return;
    }

    const trimmedChatId = chatIdInput.trim();
    const needsNewToken = !existingShop || trimmedChatId.length > 0;

    if (needsNewToken && !/^-?\d{5,20}$/.test(trimmedChatId)) {
      setStatusMsg({
        type: 'error',
        text: 'দোকান সেভ করতে Telegram বট কানেক্ট করে Chat ID দিন বা Auto-Detect করুন।',
      });
      return;
    }

    setSaving(true);
    try {
      let routingToken = existingShop?.routingToken || '';
      let activeBotUsername = existingShop?.botUsername || botUsername;

      if (needsNewToken) {
        const token = await getIdTokenOrThrow();
        const sealRes = await fetch('/api/shop/seal-token', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            shopId: cleanShopId,
            chatId: trimmedChatId,
          }),
        });
        const sealData = (await sealRes.json()) as {
          routingToken?: string;
          botUsername?: string;
          message?: string;
        };
        if (!sealRes.ok || !sealData.routingToken) {
          setStatusMsg({
            type: 'error',
            text: sealData.message || 'Telegram রিসিভার টোকেন তৈরি করা যায়নি।',
          });
          return;
        }
        routingToken = sealData.routingToken;
        if (sealData.botUsername) activeBotUsername = sealData.botUsername;
      }

      const shopRef = doc(db, 'shops', cleanShopId);
      if (existingShop) {
        await updateDoc(shopRef, {
          shopName: cleanName,
          areaLabel: areaLabel.trim().slice(0, 120),
          isActive,
          routingToken,
          botUsername: activeBotUsername,
          updatedAt: serverTimestamp(),
        });
      } else {
        await setDoc(shopRef, {
          shopId: cleanShopId,
          ownerUid: user.uid,
          shopName: cleanName,
          areaLabel: areaLabel.trim().slice(0, 120),
          isActive,
          routingToken,
          botUsername: activeBotUsername,
          totalReceived: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      }

      setChatIdInput('');
      setDetectedChatName('');
      setStatusMsg({
        type: 'success',
        text: 'দোকানের সেটিংস ও QR কোড সফলভাবে সেভ হয়েছে!',
      });
      await loadOwnerShop();
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission')) {
        setStatusMsg({
          type: 'error',
          text: 'Permission Denied — Admin Panel (#admin) থেকে আপডেটেড Firestore Rules কপি করে Publish করুন অথবা অন্য একটি Shop ID চেষ্টা করুন।',
        });
      } else {
        setStatusMsg({
          type: 'error',
          text: 'দোকান সেভ করা যায়নি। আবার চেষ্টা করুন।',
        });
      }
    } finally {
      setSaving(false);
    }
  };

  const handleCopyCustomerLink = async () => {
    if (!customerSendUrl) return;
    try {
      await navigator.clipboard.writeText(customerSendUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2200);
    } catch {
      // ignore
    }
  };

  const handleDownloadPosterPng = () => {
    if (!qrDataUrl || !existingShop) return;
    const canvas = document.createElement('canvas');
    canvas.width = 900;
    canvas.height = 1220;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // White card background
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Top navy banner
    ctx.fillStyle = '#0f2a5c';
    ctx.fillRect(0, 0, canvas.width, 230);

    // Orange accent bar
    ctx.fillStyle = '#f57c00';
    ctx.fillRect(0, 230, canvas.width, 14);

    // Brand tag
    ctx.fillStyle = '#ffb347';
    ctx.font = 'bold 26px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('KAAJER TOOLS • DIRECT FILE RECEIVE', 450, 62);

    // Shop name
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px sans-serif';
    ctx.fillText(existingShop.shopName.slice(0, 32), 450, 132);

    // Area label
    if (existingShop.areaLabel) {
      ctx.fillStyle = '#dbeafe';
      ctx.font = '28px sans-serif';
      ctx.fillText(existingShop.areaLabel.slice(0, 44), 450, 185);
    }

    // Headline
    ctx.fillStyle = '#0f2a5c';
    ctx.font = 'bold 34px sans-serif';
    ctx.fillText('QR কোড স্ক্যান করে ফাইল পাঠান', 450, 318);

    ctx.fillStyle = '#475569';
    ctx.font = '24px sans-serif';
    ctx.fillText('পাসপোর্ট ফটো • PDF • আধার/ডকুমেন্ট (Original Quality)', 450, 362);

    // QR frame
    const img = new Image();
    img.onload = () => {
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 4;
      ctx.strokeRect(180, 400, 540, 540);
      ctx.drawImage(img, 196, 416, 508, 508);

      // Footer instructions
      ctx.fillStyle = '#0f2a5c';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText('কোনো অ্যাপ বা WhatsApp নম্বর সেভ করার দরকার নেই', 450, 1015);

      ctx.fillStyle = '#f57c00';
      ctx.font = 'bold 24px sans-serif';
      ctx.fillText(`Shop ID: ${existingShop.shopId}`, 450, 1072);

      ctx.fillStyle = '#64748b';
      ctx.font = '18px monospace';
      ctx.fillText(customerSendUrl.slice(0, 68), 450, 1135);

      const link = document.createElement('a');
      link.download = `qr-poster-${existingShop.shopId}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
    };
    img.src = qrDataUrl;
  };

  const handleDeleteTransfer = async (transferId: string) => {
    if (!db || !existingShop) return;
    try {
      await deleteDoc(doc(db, 'shops', existingShop.shopId, 'transfers', transferId));
      setTransfers((prev) => prev.filter((t) => t.id !== transferId));
    } catch {
      // ignore
    }
  };

  const botStartLink =
    botUsername && activeShopId
      ? `https://t.me/${botUsername}?start=${activeShopId}`
      : botUsername
        ? `https://t.me/${botUsername}`
        : '';

  return (
    <div className="space-y-6">
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)] text-sm font-semibold text-[var(--tx)] hover:border-[#0f2a5c] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          হোম-এ ফিরুন
        </button>

        <div className="flex items-center gap-2">
          {user && (
            <div className="hidden sm:flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[var(--card)] border border-[var(--bd)] text-xs font-semibold text-[var(--mut)]">
              <span className="w-2 h-2 rounded-full bg-emerald-500" />
              {user.email}
            </div>
          )}
          {user && (
            <button
              type="button"
              onClick={() => void signOutUser()}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#0f2a5c] text-white text-xs font-semibold hover:bg-[#183d82] cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          )}
        </div>
      </div>

      {/* Hero Header */}
      <section className="rounded-2xl bg-gradient-to-br from-[#0f2a5c] via-[#133675] to-[#1e40af] text-white p-6 md:p-8 shadow-md print:hidden">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-bold text-[#ffb347]">
              <QrCode className="w-3.5 h-3.5" />
              দোকানের QR → Telegram ফাইল রিসিভ সিস্টেম
            </div>
            <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight">
              প্রতিটি দোকানের নিজস্ব QR কোড ও সরাসরি Telegram ডেলিভারি
            </h1>
            <p className="text-sm text-blue-100 leading-relaxed">
              সাইবার ক্যাফে, ফটো স্টুডিও বা জেরক্স দোকানের জন্য ফ্রি সলিউশন — কাস্টমার আপনার কাউন্টারের QR স্ক্যান করে পাসপোর্ট ফটো, PDF বা যেকোনো ডকুমেন্ট পাঠালে ১০০% অরিজিনাল কোয়ালিটিতে সরাসরি আপনার Telegram-এ চলে আসবে।
            </p>
          </div>
          <div className="grid grid-cols-2 gap-2.5 shrink-0 text-xs">
            <div className="rounded-xl bg-white/10 p-3 border border-white/15">
              <div className="font-bold text-[#ffb347]">100% Original</div>
              <div className="text-blue-100 mt-0.5">কোনো কোয়ালিটি নষ্ট হয় না</div>
            </div>
            <div className="rounded-xl bg-white/10 p-3 border border-white/15">
              <div className="font-bold text-[#ffb347]">Zero Login</div>
              <div className="text-blue-100 mt-0.5">কাস্টমারের অ্যাপ লাগবে না</div>
            </div>
          </div>
        </div>
      </section>

      {/* Firebase missing guard */}
      {!isFirebaseConfigured && (
        <div className="rounded-2xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-5 text-sm text-amber-900 dark:text-amber-200">
          Firebase কনফিগার করা নেই (`VITE_FIREBASE_API_KEY`)। দোকানের ডেটা সংরক্ষণের জন্য Firebase প্রয়োজন।
        </div>
      )}

      {/* Bot token warning if unconfigured on server */}
      {botChecked && !botConfigured && (
        <div className="rounded-2xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/30 p-4 md:p-5 text-sm text-amber-900 dark:text-amber-100 space-y-1.5 print:hidden">
          <div className="font-bold flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-[#f57c00]" />
            Telegram Bot Token সেট করা বাকি আছে (একবার সেটআপ)
          </div>
          <p className="text-xs leading-relaxed">
            সার্ভারে <code>TELEGRAM_BOT_TOKEN</code> সেট করা থাকলে Auto-Detect এবং ফাইল ডেলিভারি চালু হবে। Telegram-এ <strong>@BotFather</strong> থেকে <code>/newbot</code> দিয়ে টোকেন তৈরি করে AI Studio-র <strong>Settings → Secrets</strong> (অথবা সার্ভার env) -এ <code>TELEGRAM_BOT_TOKEN</code> যোগ করুন এবং সার্ভার রিস্টার্ট করুন।
          </p>
        </div>
      )}

      {/* Status Alert */}
      {statusMsg && (
        <div
          className={`rounded-xl border p-4 text-sm font-medium flex items-start gap-2.5 print:hidden ${
            statusMsg.type === 'success'
              ? 'border-emerald-300 bg-emerald-50 text-emerald-900 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200'
              : statusMsg.type === 'error'
                ? 'border-rose-300 bg-rose-50 text-rose-900 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200'
                : 'border-blue-300 bg-blue-50 text-blue-900 dark:bg-blue-950/40 dark:border-blue-800 dark:text-blue-200'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Auth Gate */}
      {isFirebaseConfigured && !authReady && (
        <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-10 text-center text-sm text-[var(--mut)]">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-[#0f2a5c]" />
          অ্যাকাউন্ট যাচাই হচ্ছে...
        </div>
      )}

      {isFirebaseConfigured && authReady && !user && (
        <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-8 md:p-10 text-center max-w-xl mx-auto shadow-sm space-y-5">
          <div className="w-14 h-14 rounded-2xl bg-[#0f2a5c] text-[#ffb347] grid place-items-center mx-auto">
            <Store className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-[var(--tx)]">
              দোকানদার লগইন (Google Sign-In)
            </h2>
            <p className="text-sm text-[var(--mut)] leading-relaxed">
              প্রতিটি দোকানদার নিজের আলাদা Gmail অ্যাকাউন্ট দিয়ে লগইন করে নিজের দোকানের আলাদা Shop ID, Telegram সংযোগ ও QR কোড তৈরি করতে পারবেন।
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full sm:w-auto px-6 py-3 rounded-xl bg-[#0f2a5c] hover:bg-[#183d82] text-white font-semibold text-sm transition-colors cursor-pointer"
          >
            Sign in with Google / গুগল দিয়ে লগইন করুন
          </button>
        </div>
      )}

      {/* Logged-in Shopkeeper Dashboard */}
      {isFirebaseConfigured && authReady && user && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Shop & Telegram Setup Form */}
          <form
            onSubmit={handleSaveShop}
            className="lg:col-span-7 rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 shadow-sm space-y-5 print:hidden"
          >
            <div className="flex items-center justify-between gap-3 border-b border-[var(--bd)] pb-4">
              <div>
                <h2 className="text-lg font-bold text-[var(--tx)] flex items-center gap-2">
                  <Store className="w-5 h-5 text-[#f57c00]" />
                  {existingShop ? 'আপনার দোকানের সেটিংস' : 'নতুন দোকান তৈরি করুন'}
                </h2>
                <p className="text-xs text-[var(--mut)] mt-0.5">
                  একটি ইউনিক Shop ID দিন এবং আপনার Telegram যুক্ত করুন
                </p>
              </div>
              {loadingShop && <Loader2 className="w-4 h-4 animate-spin text-[var(--mut)]" />}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--tx)]">
                  দোকানের নাম (Shop Name) *
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={shopName}
                  onChange={(e) => {
                    const val = e.target.value;
                    setShopName(val);
                    if (!existingShop && !shopIdEditedManually) {
                      const autoSlug = slugifyShopId(val);
                      if (autoSlug.length >= 3) setShopIdInput(autoSlug);
                    }
                  }}
                  placeholder="যেমন: মা ডিজিটাল স্টুডিও & সাইবার ক্যাফে"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
                />
              </div>

              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--tx)]">
                  এলাকা / কাউন্টার (Optional)
                </label>
                <input
                  type="text"
                  maxLength={120}
                  value={areaLabel}
                  onChange={(e) => setAreaLabel(e.target.value)}
                  placeholder="যেমন: স্টেশন রোড, কাউন্টার ১"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 items-center">
              <div className="space-y-1.5">
                <label className="block text-xs font-bold text-[var(--tx)]">
                  Shop ID (ইংরেজি অক্ষর/সংখ্যা) *
                </label>
                <input
                  type="text"
                  required
                  disabled={Boolean(existingShop)}
                  maxLength={40}
                  value={shopIdInput}
                  onChange={(e) => {
                    setShopIdEditedManually(true);
                    setShopIdInput(slugifyShopId(e.target.value));
                  }}
                  placeholder="maa-studio-01"
                  className="w-full rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2.5 text-sm font-mono text-[var(--tx)] disabled:opacity-65 focus:outline-none focus:border-[#0f2a5c]"
                />
                <p className="text-[11px] text-[var(--mut)]">
                  {existingShop
                    ? 'QR কোড ঠিক রাখতে Shop ID লক করা আছে।'
                    : 'এই আইডি দিয়েই দোকানের আলাদা QR লিংক তৈরি হবে।'}
                </p>
              </div>

              <label className="flex items-center gap-3 p-3.5 rounded-xl border border-[var(--bd)] bg-[var(--bg)] cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="w-4 h-4 accent-[#0f2a5c]"
                />
                <div>
                  <div className="text-sm font-bold text-[var(--tx)]">
                    ফাইল রিসিভ চালু (Active)
                  </div>
                  <div className="text-[11px] text-[var(--mut)]">
                    বন্ধ করলে কাস্টমার আপাতত ফাইল পাঠাতে পারবে না
                  </div>
                </div>
              </label>
            </div>

            {/* Telegram Connect Box */}
            <div className="rounded-xl border border-[#0f2a5c]/20 dark:border-[#ffb347]/25 bg-[#0f2a5c]/[0.03] dark:bg-white/[0.03] p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-[var(--tx)] flex items-center gap-1.5">
                    <Send className="w-4 h-4 text-[#0f2a5c] dark:text-[#ffb347]" />
                    Telegram বট সংযোগ (প্রাইভেট ও নিরাপদ)
                  </h3>
                  <p className="text-xs text-[var(--mut)] mt-0.5">
                    {existingShop
                      ? 'Telegram সংযুক্ত আছে। বদলাতে চাইলে নতুন Chat ID দিয়ে Save করুন।'
                      : 'বট স্টার্ট করে ১ ক্লিকে Chat ID যুক্ত করুন'}
                  </p>
                </div>

                {existingShop && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-200 text-[11px] font-bold">
                    <ShieldCheck className="w-3.5 h-3.5" />
                    Connected
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {botStartLink ? (
                  <a
                    href={botStartLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0088cc] hover:bg-[#0077b5] text-white text-xs font-bold transition-colors"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    ১. Telegram বট খুলুন (@{botUsername})
                  </a>
                ) : (
                  <span className="text-xs text-[var(--mut)] italic">
                    বট ইউজারনেম সার্ভার থেকে পাওয়া গেলে এখানে ডাইরেক্ট লিংক দেখাবে।
                  </span>
                )}

                <button
                  type="button"
                  disabled={!botConfigured || detecting}
                  onClick={() => void handleAutoDetectTelegram()}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0f2a5c] hover:bg-[#183d82] disabled:opacity-50 text-white text-xs font-bold transition-colors cursor-pointer"
                >
                  {detecting ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="w-3.5 h-3.5" />
                  )}
                  ২. Auto-Detect My Telegram
                </button>
              </div>

              <div className="flex flex-col sm:flex-row gap-2.5">
                <input
                  type="text"
                  value={chatIdInput}
                  onChange={(e) => setChatIdInput(e.target.value)}
                  placeholder={
                    existingShop
                      ? 'নতুন Chat ID দিলে আপডেট হবে (খালি রাখলে আগেরটাই থাকবে)'
                      : 'Telegram Chat ID (উদাহরণ: 123456789)'
                  }
                  className="flex-1 rounded-xl border border-[var(--bd)] bg-[var(--bg)] px-3.5 py-2 text-sm font-mono text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
                />
                <button
                  type="button"
                  disabled={!botConfigured || testing || !chatIdInput.trim()}
                  onClick={() => void handleSendTestMessage()}
                  className="px-4 py-2 rounded-xl border border-[var(--bd)] bg-[var(--card)] hover:border-[#0f2a5c] disabled:opacity-50 text-xs font-bold text-[var(--tx)] cursor-pointer shrink-0"
                >
                  {testing ? 'পাঠানো হচ্ছে...' : 'Send Test Message'}
                </button>
              </div>

              {detectedChatName && (
                <p className="text-xs text-emerald-700 dark:text-emerald-300 font-semibold">
                  শনাক্তকৃত অ্যাকাউন্ট: {detectedChatName} (Chat ID সার্ভারে এনক্রিপ্ট হয়ে সেভ হবে — পাবলিক হবে না)
                </p>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <div className="text-[11px] text-[var(--mut)]">
                কাস্টমারের ফাইল সার্ভারে বা Firestore-এ জমা থাকে না — সরাসরি Telegram-এ যায়।
              </div>
              <button
                type="submit"
                disabled={saving}
                className="px-6 py-2.5 rounded-xl bg-[#f57c00] hover:bg-[#e06d00] disabled:opacity-50 text-white font-bold text-sm transition-colors cursor-pointer inline-flex items-center gap-2"
              >
                {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                {existingShop ? 'সেটিংস আপডেট করুন' : 'দোকান সেভ ও QR তৈরি করুন'}
              </button>
            </div>
          </form>

          {/* Right: Printable QR Counter Poster */}
          <div className="lg:col-span-5 space-y-4">
            {existingShop ? (
              <div className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] overflow-hidden shadow-sm">
                {/* Public QR Domain / AI Studio Preview Notice */}
                <div className="p-4 bg-[var(--bg)] border-b border-[var(--bd)] space-y-2.5 print:hidden">
                  {isPrivateAiStudioDev && normalizedQrBaseUrl.includes('ais-dev-') && (
                    <div className="rounded-xl border border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 p-3 text-[11px] text-amber-900 dark:text-amber-100 leading-relaxed space-y-1">
                      <div className="font-bold">
                        ⚠️ মোবাইল স্ক্যানে 403 এরর এড়াতে পাবলিক URL ব্যবহার করুন
                      </div>
                      <p>
                        বর্তমান প্রিভিউ লিংকটি (<code>ais-dev-...</code>) কেবল আপনার AI Studio অ্যাকাউন্টের জন্য প্রাইভেট—অন্য ফোনে স্ক্যান করলে Google 403 দেখাবে। কাস্টমারের ফোনে চালাতে উপরের <strong>Deploy / Share</strong> থেকে অ্যাপটি পাবলিশ করে সেই পাবলিক ডোমেইন নিচে বসান।
                      </p>
                    </div>
                  )}

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="text-[11px] font-bold text-[var(--tx)]">
                        QR কোডের পাবলিক ওয়েবসাইট লিংক (Domain)
                      </label>
                      {isPrivateAiStudioDev && (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setQrBaseUrl(sharedPreviewOrigin);
                              try {
                                localStorage.setItem('kaajer-shop-qr-base-url', sharedPreviewOrigin);
                              } catch {
                                // ignore
                              }
                            }}
                            className="px-2 py-0.5 rounded-md bg-[#0f2a5c] text-white text-[10px] font-bold cursor-pointer"
                          >
                            Shared URL বসান
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const cur = window.location.origin;
                              setQrBaseUrl(cur);
                              try {
                                localStorage.setItem('kaajer-shop-qr-base-url', cur);
                              } catch {
                                // ignore
                              }
                            }}
                            className="px-2 py-0.5 rounded-md border border-[var(--bd)] text-[10px] font-semibold text-[var(--mut)] cursor-pointer"
                          >
                            Current
                          </button>
                        </div>
                      )}
                    </div>
                    <input
                      type="url"
                      value={qrBaseUrl}
                      onChange={(e) => {
                        const val = e.target.value;
                        setQrBaseUrl(val);
                        try {
                          localStorage.setItem('kaajer-shop-qr-base-url', val.trim());
                        } catch {
                          // ignore
                        }
                      }}
                      placeholder="https://your-deployed-app.run.app"
                      className="w-full rounded-lg border border-[var(--bd)] bg-[var(--card)] px-2.5 py-1.5 text-xs font-mono text-[var(--tx)] focus:outline-none focus:border-[#0f2a5c]"
                    />
                  </div>
                </div>

                {/* Printable Poster Area */}
                <div className="bg-white text-slate-900">
                  <div className="bg-[#0f2a5c] text-white px-5 py-4 text-center border-b-4 border-[#f57c00]">
                    <div className="text-[10px] font-bold tracking-widest text-[#ffb347] uppercase">
                      Kaajer Tools • Direct File Receive
                    </div>
                    <div className="text-lg font-extrabold mt-1 truncate">
                      {existingShop.shopName}
                    </div>
                    {existingShop.areaLabel && (
                      <div className="text-xs text-blue-100 mt-0.5 truncate">
                        {existingShop.areaLabel}
                      </div>
                    )}
                  </div>

                  <div className="p-5 text-center space-y-3">
                    <div>
                      <div className="text-sm font-extrabold text-[#0f2a5c]">
                        QR কোড স্ক্যান করে ফাইল পাঠান
                      </div>
                      <div className="text-[11px] text-slate-600 mt-0.5">
                        পাসপোর্ট ফটো • PDF • আধার/ডকুমেন্ট (Original Quality)
                      </div>
                    </div>

                    <div className="inline-block p-2.5 rounded-2xl border-2 border-slate-200 bg-white">
                      {qrDataUrl ? (
                        <img
                          src={qrDataUrl}
                          alt={`QR Code for ${existingShop.shopName}`}
                          className="w-52 h-52 object-contain"
                        />
                      ) : (
                        <div className="w-52 h-52 grid place-items-center text-xs text-slate-400">
                          QR তৈরি হচ্ছে...
                        </div>
                      )}
                    </div>

                    <div className="text-xs font-bold text-[#0f2a5c]">
                      Shop ID: <span className="font-mono text-[#f57c00]">{existingShop.shopId}</span>
                    </div>
                    <div className="text-[11px] text-slate-500 break-all font-mono px-2">
                      {customerSendUrl}
                    </div>
                  </div>
                </div>

                {/* Action Buttons (hidden when printing) */}
                <div className="p-4 bg-[var(--bg)] border-t border-[var(--bd)] grid grid-cols-2 gap-2.5 print:hidden">
                  <button
                    type="button"
                    onClick={handleDownloadPosterPng}
                    disabled={!qrDataUrl}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#0f2a5c] hover:bg-[#183d82] text-white text-xs font-bold cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    Poster PNG
                  </button>
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--card)] hover:border-[#0f2a5c] text-xs font-bold text-[var(--tx)] cursor-pointer"
                  >
                    <Printer className="w-3.5 h-3.5" />
                    Print Poster
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleCopyCustomerLink()}
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl border border-[var(--bd)] bg-[var(--card)] hover:border-[#0f2a5c] text-xs font-bold text-[var(--tx)] cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    {copiedLink ? 'Copied!' : 'Copy Link'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onNavigate({ page: 'shop-send', shopId: existingShop.shopId })
                    }
                    className="inline-flex items-center justify-center gap-1.5 px-3 py-2.5 rounded-xl bg-[#f57c00] hover:bg-[#e06d00] text-white text-xs font-bold cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Test Upload Page
                  </button>
                </div>
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-[var(--bd)] bg-[var(--card)] p-8 text-center space-y-3 print:hidden">
                <div className="w-12 h-12 rounded-2xl bg-[#0f2a5c]/10 text-[#0f2a5c] dark:text-[#ffb347] grid place-items-center mx-auto">
                  <QrCode className="w-6 h-6" />
                </div>
                <div className="text-sm font-bold text-[var(--tx)]">
                  দোকানের QR পোস্টার এখানে তৈরি হবে
                </div>
                <p className="text-xs text-[var(--mut)] leading-relaxed">
                  বামদিকের ফর্মে আপনার দোকানের নাম ও Telegram Chat ID দিয়ে সেভ করলেই প্রিন্ট-রেডি কাউন্টার QR কোড পেয়ে যাবেন।
                </p>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Recent Transfers Receipt Table */}
      {existingShop && (
        <section className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] p-5 md:p-6 shadow-sm space-y-4 print:hidden">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-base font-bold text-[var(--tx)] flex items-center gap-2">
                <FileText className="w-4 h-4 text-[#f57c00]" />
                সাম্প্রতিক ফাইল লগ (Receipt History)
              </h3>
              <p className="text-xs text-[var(--mut)]">
                কে কখন কয়টি ফাইল পাঠিয়েছে তার তালিকা (মূল ফাইল সরাসরি আপনার Telegram-এ থাকে)
              </p>
            </div>
            <button
              type="button"
              onClick={() => void loadTransfers(existingShop.shopId)}
              disabled={loadingTransfers}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold text-[var(--tx)] hover:border-[#0f2a5c] cursor-pointer"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loadingTransfers ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>

          {transfers.length === 0 ? (
            <div className="rounded-xl border border-dashed border-[var(--bd)] p-6 text-center text-xs text-[var(--mut)]">
              এখনো কোনো কাস্টমার ফাইল পাঠায়নি। "Test Upload Page" থেকে একটি টেস্ট ফাইল পাঠিয়ে যাচাই করতে পারেন।
            </div>
          ) : (
            <div className="divide-y divide-[var(--bd)]">
              {transfers.map((item) => (
                <div
                  key={item.id}
                  className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div className="space-y-0.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-sm text-[var(--tx)]">
                        {item.customerName}
                      </span>
                      <span className="px-2 py-0.5 rounded-md bg-[#0f2a5c]/10 dark:bg-[#ffb347]/15 text-[#0f2a5c] dark:text-[#ffb347] text-[11px] font-bold tabular-nums">
                        {item.fileCount} ফাইল • {item.totalSizeKB} KB
                      </span>
                      <span className="text-[11px] text-[var(--mut)] tabular-nums">
                        {formatReceiptTime(item.createdAt)}
                      </span>
                    </div>
                    {item.note && (
                      <div className="text-xs text-[var(--tx)]/80">নোট: {item.note}</div>
                    )}
                    <div className="text-[11px] text-[var(--mut)] truncate font-mono">
                      {item.fileNames?.join(', ')}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleDeleteTransfer(item.id)}
                    aria-label="Delete log"
                    className="self-start sm:self-center p-2 rounded-lg text-[var(--mut)] hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};
