import React, { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import {
  SponsorBannerConfig,
  SponsorPlacement,
  getSponsorBanners,
  isSafeHttpUrl,
} from '../utils/sponsorStorage';
import { useLanguage } from '../contexts/LanguageContext';

interface SponsorBannerProps {
  placement: SponsorPlacement;
}

export const SponsorBanner: React.FC<SponsorBannerProps> = ({ placement }) => {
  const { t } = useLanguage();
  const [banners, setBanners] = useState<SponsorBannerConfig[]>(() =>
    getSponsorBanners()
  );

  useEffect(() => {
    const sync = () => setBanners(getSponsorBanners());
    window.addEventListener('kaajer-sponsors-updated', sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener('kaajer-sponsors-updated', sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const active = banners.filter(
    (b) => b.enabled && b.placement === placement && b.title.trim().length > 0
  );

  if (active.length === 0) return null;

  return (
    <div className="space-y-3">
      {active.map((banner) => {
        const safeUrl = isSafeHttpUrl(banner.targetUrl) ? banner.targetUrl.trim() : '';
        return (
          <aside
            key={banner.id}
            aria-label={banner.title}
            className="rounded-2xl border border-[var(--bd)] bg-[var(--card)] px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-sm"
          >
            <div className="space-y-1 min-w-0">
              <div className="text-[11px] font-semibold text-[var(--mut)] tracking-wide">
                {t.sponsoredLabel}
              </div>
              <div className="text-base font-bold text-[var(--tx)] truncate">
                {banner.title}
              </div>
              {banner.subtitle && (
                <p className="text-xs sm:text-sm text-[var(--mut)] leading-relaxed">
                  {banner.subtitle}
                </p>
              )}
            </div>

            {safeUrl && (
              <a
                href={safeUrl}
                target={safeUrl.startsWith('#') ? undefined : '_blank'}
                rel={safeUrl.startsWith('#') ? undefined : 'noopener noreferrer sponsored'}
                style={{ backgroundColor: banner.accentColor || '#0f2a5c' }}
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl text-white text-xs sm:text-sm font-semibold hover:opacity-90 transition-opacity whitespace-nowrap shrink-0"
              >
                <span>{banner.ctaLabel || 'বিস্তারিত দেখুন'}</span>
                {!safeUrl.startsWith('#') && <ExternalLink className="w-3.5 h-3.5" />}
              </a>
            )}
          </aside>
        );
      })}
    </div>
  );
};
