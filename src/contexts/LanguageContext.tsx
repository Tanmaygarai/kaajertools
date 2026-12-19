import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';

export type AppLanguage = 'bn' | 'en' | 'hi';

export interface UiStrings {
  navHome: string;
  navBlog: string;
  navPdf: string;
  navCardCrop: string;
  navShopQr: string;
  navContact: string;
  noticeBoxBtn: string;
  allPdfToolsBtn: string;
  searchPlaceholder: string;
  premiumSection: string;
  freeSection: string;
  backHome: string;
  openTool: string;
  footerRights: string;
  sponsoredLabel: string;
  ageCalcTitle: string;
  qrStudioTitle: string;
  typingTestTitle: string;
  calcHubTitle: string;
  posterMakerTitle: string;
}

const STRINGS: Record<AppLanguage, UiStrings> = {
  bn: {
    navHome: 'Home',
    navBlog: 'Blog',
    navPdf: 'PDF Tools',
    navCardCrop: 'Card Crop',
    navShopQr: 'Shop QR',
    navContact: 'Contact',
    noticeBoxBtn: 'নোটিস বক্স',
    allPdfToolsBtn: 'All PDF Tools',
    searchPlaceholder: 'Search tools in বাংলা বা English (e.g. "pan", "ফটো", "pdf", "age", "qr")...',
    premiumSection: 'প্রিমিয়াম ও জনপ্রিয় টুলস',
    freeSection: 'ফ্রি ইউটিলিটি টুলস',
    backHome: 'হোম-এ ফিরুন',
    openTool: 'টুল খুলুন',
    footerRights: '© 2026 Kaajer Tools — সব অধিকার সংরক্ষিত • Browser-side Utility Hub',
    sponsoredLabel: 'Sponsored',
    ageCalcTitle: 'বয়স ও চাকরির যোগ্যতা ক্যালকুলেটর',
    qrStudioTitle: 'All-in-One QR কোড স্টুডিও',
    typingTestTitle: 'টাইপিং স্পিড টেস্ট (বাংলা ও English)',
    calcHubTitle: 'জমির হিসাব ও দৈনন্দিন ক্যালকুলেটর',
    posterMakerTitle: 'দোকানের পোস্টার ও ব্যানার মেকার',
  },
  en: {
    navHome: 'Home',
    navBlog: 'Blog',
    navPdf: 'PDF Tools',
    navCardCrop: 'Card Crop',
    navShopQr: 'Shop QR',
    navContact: 'Contact',
    noticeBoxBtn: 'Notices',
    allPdfToolsBtn: 'All PDF Tools',
    searchPlaceholder: 'Search tools (e.g. "passport", "pdf", "age", "upi qr", "land", "typing")...',
    premiumSection: 'Popular & Pro Tools',
    freeSection: 'Free Utility Tools',
    backHome: 'Back to Home',
    openTool: 'Open Tool',
    footerRights: '© 2026 Kaajer Tools — All rights reserved • Browser-side Utility Hub',
    sponsoredLabel: 'Sponsored',
    ageCalcTitle: 'Age & Job Eligibility Calculator',
    qrStudioTitle: 'All-in-One QR Code Studio',
    typingTestTitle: 'Typing Speed Test (Bangla & English)',
    calcHubTitle: 'Land & Daily Utility Calculators',
    posterMakerTitle: 'Shop Poster & Banner Maker',
  },
  hi: {
    navHome: 'होम',
    navBlog: 'ब्लॉग',
    navPdf: 'PDF टूल्स',
    navCardCrop: 'कार्ड क्रॉप',
    navShopQr: 'शॉप QR',
    navContact: 'संपर्क',
    noticeBoxBtn: 'नोटिस बॉक्स',
    allPdfToolsBtn: 'सभी PDF टूल्स',
    searchPlaceholder: 'टूल खोजें (जैसे "pan", "photo", "pdf", "age", "qr", "gst")...',
    premiumSection: 'लोकप्रिय टूल्स',
    freeSection: 'फ्री यूटिलिटी टूल्स',
    backHome: 'होम पर लौटें',
    openTool: 'टूल खोलें',
    footerRights: '© 2026 Kaajer Tools — सर्वाधिकार सुरक्षित • ब्राउज़र-साइड यूटिलिटी हब',
    sponsoredLabel: 'प्रायोजित',
    ageCalcTitle: 'आयु और नौकरी पात्रता कैलकुलेटर',
    qrStudioTitle: 'ऑल-इन-वन QR कोड स्टूडियो',
    typingTestTitle: 'टाइपिंग स्पीड टेस्ट (बांग्ला और English)',
    calcHubTitle: 'ज़मीन माप और दैनिक कैलकुलेटर',
    posterMakerTitle: 'शॉप पोस्टर और बैनर मेकर',
  },
};

interface LanguageContextValue {
  lang: AppLanguage;
  setLang: (next: AppLanguage) => void;
  t: UiStrings;
}

const LanguageContext = createContext<LanguageContextValue | null>(null);

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [lang, setLangState] = useState<AppLanguage>(() => {
    try {
      const saved = localStorage.getItem('kaajer-lang');
      if (saved === 'bn' || saved === 'en' || saved === 'hi') return saved;
    } catch {
      // ignore
    }
    return 'bn';
  });

  const setLang = (next: AppLanguage) => {
    setLangState(next);
    try {
      localStorage.setItem('kaajer-lang', next);
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const value = useMemo<LanguageContextValue>(
    () => ({ lang, setLang, t: STRINGS[lang] }),
    [lang]
  );

  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
};

export function useLanguage(): LanguageContextValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) {
    throw new Error('useLanguage must be used within LanguageProvider');
  }
  return ctx;
}
