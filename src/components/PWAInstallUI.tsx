import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const OfflineStatusBanner: React.FC = () => {
  const [isOffline, setIsOffline] = useState<boolean>(
    typeof navigator !== 'undefined' ? !navigator.onLine : false
  );

  useEffect(() => {
    const onOffline = () => setIsOffline(true);
    const onOnline = () => setIsOffline(false);
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, []);

  if (!isOffline) return null;

  return (
    <div
      role="status"
      className="bg-amber-500/15 border-b border-amber-500/35 px-4 py-2 text-center text-xs sm:text-sm font-semibold text-amber-900 dark:text-amber-200 flex items-center justify-center gap-2 print:hidden"
    >
      <WifiOff className="w-4 h-4 shrink-0" />
      <span>
        আপনি এখন অফলাইনে আছেন — PDF, ফটো, ক্যালকুলেটর ও ক্যাশ বুক টুলগুলো ইন্টারনেট ছাড়াই কাজ করবে।
      </span>
    </div>
  );
};

interface InstallGuideModalProps {
  isIOSSafari: boolean;
  onClose: () => void;
}

const InstallGuideModal: React.FC<InstallGuideModalProps> = ({ isIOSSafari, onClose }) => {
  const isInIframe = typeof window !== 'undefined' && window.self !== window.top;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Install Kaajer Tools App"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-[22px] bg-[var(--card)] border border-[var(--bd)] p-5 shadow-2xl text-[var(--tx)] space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-10 h-10 rounded-xl bg-[#0f2a5c] text-[#ffb347] grid place-items-center shrink-0">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold m-0">Kaajer Tools App ইনস্টল করুন</h3>
              <p className="text-xs text-[var(--mut)] m-0">
                অফলাইনেও চলবে • হোম স্ক্রিন থেকে এক ক্লিকে খুলুন
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {isInIframe && (
          <div className="rounded-xl bg-amber-500/15 border border-amber-500/35 p-3 space-y-2 text-xs text-amber-900 dark:text-amber-200">
            <div className="font-bold">প্রিভিউ ফ্রেম থেকে সরাসরি ইনস্টল হয় না</div>
            <p className="m-0 leading-relaxed">
              নিচের বাটনে ট্যাপ করে মূল ব্রাউজার ট্যাবে ওয়েবসাইটটি খুলুন, তারপর সেখান থেকে ইনস্টল করুন।
            </p>
            <a
              href={window.location.href}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#f57c00] hover:bg-[#e06d00] text-white px-3 py-1.5 font-bold"
            >
              <ExternalLink className="w-3.5 h-3.5" />
              নতুন ট্যাবে খুলুন
            </a>
          </div>
        )}

        <div className="space-y-2.5 text-xs sm:text-sm">
          {isIOSSafari ? (
            <div className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] p-3.5 space-y-1.5">
              <div className="font-bold text-[#0f2a5c] dark:text-[#ffb347] flex items-center gap-1.5">
                <Share className="w-4 h-4" /> iPhone / iPad (Safari)
              </div>
              <ol className="m-0 pl-5 space-y-1 text-[var(--mut)] leading-relaxed">
                <li>নিচের Safari টুলবারে <strong>Share</strong> আইকনে ট্যাপ করুন।</li>
                <li>নিচে স্ক্রল করে <strong>Add to Home Screen</strong> সিলেক্ট করুন।</li>
                <li>উপরের ডানদিকে <strong>Add</strong> চাপুন।</li>
              </ol>
            </div>
          ) : (
            <>
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] p-3.5 space-y-1.5">
                <div className="font-bold text-[#0f2a5c] dark:text-[#ffb347]">
                  Android (Chrome / Edge)
                </div>
                <ol className="m-0 pl-5 space-y-1 text-[var(--mut)] leading-relaxed">
                  <li>উপরের ডানদিকে <strong>⋮ (Menu)</strong> বাটনে ট্যাপ করুন।</li>
                  <li><strong>Install app</strong> অথবা <strong>Add to Home screen</strong> চাপুন।</li>
                  <li><strong>Install</strong> কনফার্ম করলেই অ্যাপ সেভ হয়ে যাবে।</li>
                </ol>
              </div>
              <div className="rounded-xl bg-[var(--bg)] border border-[var(--bd)] p-3.5 space-y-1.5">
                <div className="font-bold text-[#0f2a5c] dark:text-[#ffb347]">
                  Computer (Chrome / Edge)
                </div>
                <p className="m-0 text-[var(--mut)] leading-relaxed">
                  অ্যাড্রেস বারের ডানদিকে <strong>Install (⊕ / ↓)</strong> আইকনে ক্লিক করুন।
                </p>
              </div>
            </>
          )}
        </div>

        <button
          type="button"
          onClick={onClose}
          className="w-full rounded-[10px] bg-[#0f2a5c] hover:bg-[#193d7f] text-white py-2.5 text-sm font-bold cursor-pointer"
        >
          ঠিক আছে (OK)
        </button>
      </div>
    </div>
  );
};

export const HeaderPWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOSSafari, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        title="ফোনে বা কম্পিউটারে অ্যাপ হিসেবে ইনস্টল করুন (Offline-ready)"
        aria-label="Install App"
        className="inline-flex items-center gap-1.5 rounded-[10px] px-2.5 sm:px-3 py-2 text-xs sm:text-sm font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 text-white border border-emerald-300/40 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        {isIOSSafari ? (
          <Share className="w-3.5 h-3.5 text-[#ffb347]" />
        ) : (
          <Download className="w-3.5 h-3.5 text-[#ffb347]" />
        )}
        <span className="sm:hidden">Install</span>
        <span className="hidden sm:inline">Install App</span>
      </button>

      {showGuide && (
        <InstallGuideModal isIOSSafari={isIOSSafari} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
};

export const MobilePWAInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOSSafari, bannerDismissed, dismissBanner, install } =
    usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled || bannerDismissed) return null;

  const handleInstallClick = () => {
    if (isInstallable) {
      void install();
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div className="sm:hidden fixed bottom-3 left-3 right-3 z-40 rounded-[16px] bg-[#0f2a5c] text-white border border-[#f57c00] p-3.5 shadow-xl flex items-center justify-between gap-3 print:hidden">
        <div className="min-w-0">
          <div className="text-xs font-bold text-[#ffb347] flex items-center gap-1.5">
            <Download className="w-3.5 h-3.5 shrink-0" />
            <span>Install Kaajer Tools App</span>
          </div>
          <div className="text-[11px] text-white/90 truncate">
            {isInstallable
              ? 'অফলাইনেও চলবে ও হোম স্ক্রিন থেকে দ্রুত খুলবে'
              : isIOSSafari
                ? 'Safari Share → Add to Home Screen'
                : 'অ্যাপ হিসেবে সেভ করুন (Offline-ready)'}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleInstallClick}
            className="rounded-[9px] bg-[#f57c00] hover:bg-[#e06d00] text-white px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
          >
            Install
          </button>
          <button
            type="button"
            aria-label="Dismiss install banner"
            onClick={dismissBanner}
            className="w-7 h-7 rounded-lg bg-white/15 grid place-items-center text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {showGuide && (
        <InstallGuideModal isIOSSafari={isIOSSafari} onClose={() => setShowGuide(false)} />
      )}
    </>
  );
};
