import React from 'react';
import { Moon, Search, Sun } from 'lucide-react';
import { RouteView } from '../types/tools';
import {
  HeaderPWAInstallButton,
  MobilePWAInstallBanner,
  OfflineStatusBanner,
} from './PWAInstallUI';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { AppLanguage, useLanguage } from '../contexts/LanguageContext';
import { GlobalAmbientBackdrop } from './GlobalAmbientBackdrop';

interface LayoutProps {
  currentRoute: RouteView;
  onNavigate: (route: RouteView) => void;
  isDark: boolean;
  onToggleTheme: () => void;
  onOpenQuickDrawer?: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  currentRoute,
  onNavigate,
  isDark,
  onToggleTheme,
  onOpenQuickDrawer,
  children,
}) => {
  const { siteConfig } = useSiteConfig();
  const { lang, setLang, t } = useLanguage();
  const activeTab =
    currentRoute.page === 'pdf' || currentRoute.page === 'pdf-tool'
      ? 'pdf'
      : currentRoute.page === 'card-crop'
        ? 'card-crop'
        : currentRoute.page === 'shop-receive' || currentRoute.page === 'shop-send'
          ? 'shop-receive'
          : currentRoute.page === 'blog' || currentRoute.page === 'blog-post'
            ? 'blog'
            : currentRoute.page === 'contact'
              ? 'contact'
              : 'home';

  const navItems: {
    id: 'home' | 'blog' | 'pdf' | 'card-crop' | 'shop-receive' | 'contact';
    label: string;
    route: RouteView;
  }[] = [
    { id: 'home', label: t.navHome, route: { page: 'home' } },
    { id: 'blog', label: t.navBlog, route: { page: 'blog' } },
    { id: 'pdf', label: t.navPdf, route: { page: 'pdf' } },
    { id: 'card-crop', label: t.navCardCrop, route: { page: 'card-crop' } },
    { id: 'shop-receive', label: t.navShopQr, route: { page: 'shop-receive' } },
    { id: 'contact', label: t.navContact, route: { page: 'contact' } },
  ];

  const langOptions: { id: AppLanguage; label: string; title: string }[] = [
    { id: 'bn', label: 'বাং', title: 'বাংলা' },
    { id: 'en', label: 'EN', title: 'English' },
    { id: 'hi', label: 'हि', title: 'हिन्दी' },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)] text-[var(--tx)] relative">
      {/* Full-Page Auto-Changing Ambient Animation */}
      <GlobalAmbientBackdrop />

      {/* Sticky Navy Header */}
      <header className="sticky top-0 z-30 bg-[#0f2a5c] text-white px-4 sm:px-6 lg:px-8 py-2.5 shadow-sm print:hidden">
        <div className="w-full flex flex-wrap items-center gap-3 md:gap-5">
          <button
            type="button"
            onClick={() => onNavigate({ page: 'home' })}
            className="font-bold text-xl tracking-tight text-white cursor-pointer whitespace-nowrap shrink-0 flex items-center gap-1 focus-visible:outline-2 focus-visible:outline-[#ffb347] rounded"
          >
            <span>KAAJER</span>
            <span className="text-[#ffa733]">TOOLS</span>
          </button>

          <nav
            aria-label="Main Navigation"
            className="flex items-center gap-1 bg-white/10 rounded-[10px] p-1 flex-wrap"
          >
            {navItems.map((item) => {
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onNavigate(item.route)}
                  className={`px-3 py-1.5 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#ff8a00]/55 text-white'
                      : 'text-white/90 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex-1" />

          <div className="flex flex-wrap items-center gap-2 max-w-full">
            <div
              role="group"
              aria-label="Language switcher"
              className="flex items-center bg-white/12 rounded-[10px] p-0.5 shrink-0"
            >
              {langOptions.map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  title={opt.title}
                  onClick={() => setLang(opt.id)}
                  className={`px-2 py-1 rounded-[8px] text-[11px] font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    lang === opt.id
                      ? 'bg-[#ffb347] text-[#3a2a00]'
                      : 'text-white/85 hover:text-white hover:bg-white/10'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            {onOpenQuickDrawer && (
              <button
                type="button"
                onClick={onOpenQuickDrawer}
                aria-label="Quick Search Tools (Ctrl+K)"
                title="Quick Search & Backup (Ctrl+K)"
                className="w-9 h-9 rounded-[10px] bg-white/12 hover:bg-white/20 text-white grid place-items-center transition-colors cursor-pointer"
              >
                <Search className="w-4 h-4" />
              </button>
            )}

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Light Mode' : 'Dark Mode'}
              className="w-9 h-9 rounded-[10px] bg-white/12 hover:bg-white/20 text-white grid place-items-center transition-colors cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4 text-[#ffb347]" /> : <Moon className="w-4 h-4" />}
            </button>

            <HeaderPWAInstallButton />

            <button
              type="button"
              onClick={() => onNavigate({ page: 'blog' })}
              className="rounded-[10px] px-3.5 py-2 text-sm font-semibold bg-[#ffb347] text-[#3a2a00] hover:bg-[#ffa733] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.noticeBoxBtn}
            </button>

            <button
              type="button"
              onClick={() => onNavigate({ page: 'pdf' })}
              className="hidden sm:inline-block rounded-[10px] px-4 py-2 text-sm font-semibold bg-[#f57c00] text-white hover:bg-[#e06d00] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.allPdfToolsBtn}
            </button>
          </div>
        </div>
      </header>

      {/* Scrolling Orange Helpdesk Ticker */}
      <div
        className="ticker-wrap overflow-hidden whitespace-nowrap py-2 text-sm font-semibold text-[#3a2a00] print:hidden"
        style={{ background: 'linear-gradient(90deg, #ffd9a0, #ffa733)' }}
      >
        <div className="ticker-track">{siteConfig.tickerText}</div>
      </div>

      {/* Optional Admin Notice Banner */}
      {siteConfig.noticeEnabled && siteConfig.noticeBanner && (
        <div className="bg-[#0f2a5c]/10 dark:bg-[#ffb347]/15 border-b border-[var(--bd)] px-4 py-2 text-center text-xs sm:text-sm font-semibold text-[#0f2a5c] dark:text-[#ffb347] print:hidden">
          📢 {siteConfig.noticeBanner}
        </div>
      )}

      <OfflineStatusBanner />

      {/* Main Container */}
      <main className="flex-1 w-full px-4 sm:px-6 lg:px-8 pt-5 pb-24 sm:pb-12">
        {children}
      </main>

      {/* Footer */}
      <footer className="border-t border-[var(--bd)] bg-[var(--card)]/60 py-6 px-4 sm:px-6 lg:px-8 text-center text-[13px] text-[var(--mut)] print:hidden">
        <div className="w-full flex flex-col sm:flex-row items-center justify-between gap-3">
          <div>{t.footerRights}</div>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button
              type="button"
              onClick={() => onNavigate({ page: 'home' })}
              className="hover:text-[var(--tx)] cursor-pointer"
            >
              {t.navHome}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'pdf' })}
              className="hover:text-[var(--tx)] cursor-pointer"
            >
              {t.navPdf}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'card-crop' })}
              className="hover:text-[var(--tx)] cursor-pointer"
            >
              {t.navCardCrop}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'shop-receive' })}
              className="hover:text-[var(--tx)] cursor-pointer"
            >
              {t.navShopQr}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'blog' })}
              className="hover:text-[var(--tx)] cursor-pointer"
            >
              {t.navBlog}
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'contact' })}
              className="hover:text-[var(--tx)] cursor-pointer"
            >
              {t.navContact}
            </button>
            {onOpenQuickDrawer && (
              <button
                type="button"
                onClick={onOpenQuickDrawer}
                className="hover:text-[var(--tx)] cursor-pointer"
              >
                Backup
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate({ page: 'admin' })}
              className="hover:text-[#f57c00] font-semibold cursor-pointer"
            >
              Admin
            </button>
          </div>
        </div>
      </footer>

      <MobilePWAInstallBanner />
    </div>
  );
};
