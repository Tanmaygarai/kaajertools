import bannerBusinessInvoice from '../assets/images/banner_business_invoice_1796538948957.jpg';
import bannerExamNotification from '../assets/images/banner_exam_notification_1796538947516.jpg';
import bannerGovtScheme from '../assets/images/banner_govt_scheme_1796538948835.jpg';
import bannerJobUpdates from '../assets/images/banner_job_updates_1796538947538.jpg';
import bannerPassportPhoto from '../assets/images/banner_passport_photo_1796538948232.jpg';
import bannerPdfGuide from '../assets/images/banner_pdf_guide_1796538948016.jpg';
import { BlogPostType } from '../types/tools';

export interface BlogBannerPreset {
  key: string;
  label: string;
  src: string;
}

export const BLOG_BANNER_PRESETS: BlogBannerPreset[] = [
  {
    key: 'preset:job-updates',
    label: 'Job Updates / চাকরি',
    src: bannerJobUpdates,
  },
  {
    key: 'preset:exam-notification',
    label: 'Exam & Notification',
    src: bannerExamNotification,
  },
  {
    key: 'preset:pdf-guide',
    label: 'PDF & Document Guide',
    src: bannerPdfGuide,
  },
  {
    key: 'preset:passport-photo',
    label: 'Photo & Signature',
    src: bannerPassportPhoto,
  },
  {
    key: 'preset:govt-scheme',
    label: 'Govt Scheme & Portal',
    src: bannerGovtScheme,
  },
  {
    key: 'preset:business-invoice',
    label: 'Business & Office',
    src: bannerBusinessInvoice,
  },
];

const PRESET_MAP: Record<string, string> = Object.fromEntries(
  BLOG_BANNER_PRESETS.map((p) => [p.key, p.src])
);

export function getDefaultBannerPresetKey(postType?: BlogPostType): string {
  switch (postType) {
    case 'job-update':
      return 'preset:job-updates';
    case 'notification':
      return 'preset:exam-notification';
    case 'scheme':
      return 'preset:govt-scheme';
    default:
      return 'preset:pdf-guide';
  }
}

export function resolveBlogBannerUrl(
  bannerUrl?: string,
  postType?: BlogPostType
): string {
  const clean = (bannerUrl || '').trim();
  if (clean && PRESET_MAP[clean]) {
    return PRESET_MAP[clean];
  }
  if (
    clean &&
    (clean.startsWith('https://') ||
      clean.startsWith('http://') ||
      clean.startsWith('/assets/') ||
      clean.startsWith('/src/assets/'))
  ) {
    return clean;
  }
  return PRESET_MAP[getDefaultBannerPresetKey(postType)] || bannerPdfGuide;
}

export function isSafeHttpUrl(url?: string): boolean {
  const clean = (url || '').trim();
  return clean.startsWith('https://') || clean.startsWith('http://');
}

export function getPostTypeLabel(postType?: BlogPostType): string | null {
  switch (postType) {
    case 'job-update':
      return 'চাকরির আপডেট · Job';
    case 'notification':
      return 'নোটিফিকেশন · Notice';
    case 'scheme':
      return 'সরকারি প্রকল্প · Scheme';
    default:
      return null;
  }
}
