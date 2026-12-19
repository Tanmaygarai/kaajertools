export type SponsorPlacement = 'home-top' | 'home-bottom' | 'below-tools';

export interface SponsorBannerConfig {
  id: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  ctaLabel: string;
  targetUrl: string;
  placement: SponsorPlacement;
  accentColor: string;
}

const STORAGE_KEY = 'kaajer-sponsor-banners-v1';

export function isSafeHttpUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('#')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function getSponsorBanners(): SponsorBannerConfig[] {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (b): b is SponsorBannerConfig =>
        b &&
        typeof b === 'object' &&
        typeof b.id === 'string' &&
        typeof b.title === 'string'
    );
  } catch {
    return [];
  }
}

export function saveSponsorBanners(banners: SponsorBannerConfig[]): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(banners));
    window.dispatchEvent(new CustomEvent('kaajer-sponsors-updated'));
  } catch {
    // ignore storage quota failures
  }
}
