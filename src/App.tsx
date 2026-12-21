import { useCallback, useEffect, useState } from 'react';
import { Layout } from './components/Layout';
import { RouteView, ToolItem } from './types/tools';
import { HomePage } from './pages/HomePage';
import { PdfToolsPage } from './pages/PdfToolsPage';
import { PdfToolWorkspace } from './pages/PdfToolWorkspace';
import { ImageToolsPage } from './pages/ImageToolsPage';
import { PhotoSignaturePage } from './pages/PhotoSignaturePage';
import { PassportPhotoPage } from './pages/PassportPhotoPage';
import { DocumentMakerPage } from './pages/DocumentMakerPage';
import { BlogPage } from './pages/BlogPage';
import { BlogPostPage } from './pages/BlogPostPage';
import { ContactPage } from './pages/ContactPage';
import { AdminPanelPage } from './pages/AdminPanelPage';
import { CardCropHubPage } from './pages/CardCropHubPage';
import { CardCropPage } from './pages/CardCropPage';
import { ShopReceivePage } from './pages/ShopReceivePage';
import { ShopSendPage } from './pages/ShopSendPage';
import { AgeCalculatorPage } from './pages/AgeCalculatorPage';
import { QrStudioPage } from './pages/QrStudioPage';
import { TypingTestPage } from './pages/TypingTestPage';
import { CalculatorHubPage } from './pages/CalculatorHubPage';
import { PosterMakerPage } from './pages/PosterMakerPage';
import { ExamToolsPage } from './pages/ExamToolsPage';
import { PrintStudioPage } from './pages/PrintStudioPage';
import { BatchImagePage } from './pages/BatchImagePage';
import { OcrToolPage } from './pages/OcrToolPage';
import { FinanceUnitPage } from './pages/FinanceUnitPage';
import { CashBookPage } from './pages/CashBookPage';
import { ShopKitPage } from './pages/ShopKitPage';
import { TextStudioPage } from './pages/TextStudioPage';
import { ScanToPdfPage } from './pages/ScanToPdfPage';
import { DateToolsPage } from './pages/DateToolsPage';
import { BarcodeLabelPage } from './pages/BarcodeLabelPage';
import { SecurityDpiPage } from './pages/SecurityDpiPage';
import { PdfRedactPage } from './pages/PdfRedactPage';
import { StampSignPage } from './pages/StampSignPage';
import { CashCounterPage } from './pages/CashCounterPage';
import { CertificateMakerPage } from './pages/CertificateMakerPage';
import { FormTemplatesPage } from './pages/FormTemplatesPage';
import { LabelsTokensPage } from './pages/LabelsTokensPage';
import { CollageLongPrintPage } from './pages/CollageLongPrintPage';
import { ExamValidatorPage } from './pages/ExamValidatorPage';
import { QuickToolsDrawer } from './components/QuickToolsDrawer';
import { CARD_TYPES_CONFIG, CardTypeId } from './config/cardTypesConfig';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SiteConfigProvider, useSiteConfig } from './contexts/SiteConfigContext';
import { LanguageProvider } from './contexts/LanguageContext';
import {
  clearFavoriteTools,
  clearRecentTools,
  getFavoriteToolIds,
  getRecentToolIds,
  recordRecentToolId,
  toggleFavoriteToolId,
} from './utils/toolStorage';

function routeToHash(route: RouteView): string {
  switch (route.page) {
    case 'home':
      return route.anchor ? `#${route.anchor}` : '#home';
    case 'pdf':
      return '#pdf';
    case 'pdf-tool':
      return `#pdf/${route.toolId}`;
    case 'card-crop': {
      if (!route.cardTypeId) return '#card-crop';
      const found = CARD_TYPES_CONFIG.find((c) => c.id === route.cardTypeId);
      return found ? `#${found.hashSlug}` : '#card-crop';
    }
    case 'image-tools':
      return route.mode ? `#image-tools/${route.mode}` : '#image-tools';
    case 'photo-signature':
      return '#photo-signature';
    case 'passport-photo':
      return '#passport-photo';
    case 'doc-maker':
      return `#doc/${route.docType}`;
    case 'blog':
      return '#blog';
    case 'blog-post':
      return `#blog/${route.postId}`;
    case 'contact':
      return '#contact';
    case 'admin':
      return '#admin';
    case 'shop-receive':
      return '#shop-receive';
    case 'shop-send':
      return `#shop-send/${route.shopId}`;
    case 'age-calculator':
      return '#age-calculator';
    case 'qr-studio':
      return '#qr-studio';
    case 'typing-test':
      return '#typing-test';
    case 'calculators':
      return '#calculators';
    case 'poster-maker':
      return '#poster-maker';
    case 'exam-tools':
      return '#exam-tools';
    case 'print-studio':
      return '#print-studio';
    case 'batch-images':
      return '#batch-images';
    case 'ocr-tool':
      return '#ocr-tool';
    case 'finance-units':
      return '#finance-units';
    case 'cash-book':
      return '#cash-book';
    case 'shop-kit':
      return '#shop-kit';
    case 'text-studio':
      return '#text-studio';
    case 'scan-to-pdf':
      return '#scan-to-pdf';
    case 'date-tools':
      return '#date-tools';
    case 'barcode-labels':
      return '#barcode-labels';
    case 'dev-utils':
      return '#dev-utils';
    case 'pdf-redact':
      return '#pdf-redact';
    case 'stamp-sign':
      return '#stamp-sign';
    case 'cash-counter':
      return '#cash-counter';
    case 'certificate-maker':
      return '#certificate-maker';
    case 'form-templates':
      return '#form-templates';
    case 'labels-tokens':
      return '#labels-tokens';
    case 'collage-longprint':
      return '#collage-longprint';
    case 'exam-validator':
      return '#exam-validator';
    case 'barcode-scanner':
      return '#barcode-scanner';
  }
}

function hashToRoute(hash: string): RouteView {
  const clean = hash.replace(/^#/, '').trim();
  if (!clean || clean === 'home') return { page: 'home' };
  if (clean === 'premium' || clean === 'free') return { page: 'home', anchor: clean };
  if (clean === 'pdf') return { page: 'pdf' };
  if (clean.startsWith('pdf/')) {
    return { page: 'pdf-tool', toolId: clean.slice(4) || 'split-pdf' };
  }
  if (clean === 'card-crop') return { page: 'card-crop' };
  const matchedCardType = CARD_TYPES_CONFIG.find((c) => c.hashSlug === clean);
  if (matchedCardType) return { page: 'card-crop', cardTypeId: matchedCardType.id };
  if (clean === 'image-tools') return { page: 'image-tools', mode: 'resize' };
  if (clean.startsWith('image-tools/')) {
    return {
      page: 'image-tools',
      mode: (clean.slice('image-tools/'.length) || 'resize') as NonNullable<
        Extract<RouteView, { page: 'image-tools' }>['mode']
      >,
    };
  }
  if (clean === 'photo-signature') return { page: 'photo-signature' };
  if (clean === 'passport-photo') return { page: 'passport-photo' };
  if (clean.startsWith('doc/')) {
    return {
      page: 'doc-maker',
      docType: (clean.slice(4) || 'invoice') as Extract<
        RouteView,
        { page: 'doc-maker' }
      >['docType'],
    };
  }
  if (clean === 'blog') return { page: 'blog' };
  if (clean.startsWith('blog/')) {
    return { page: 'blog-post', postId: clean.slice(5) };
  }
  if (clean === 'contact') return { page: 'contact' };
  if (clean === 'admin') return { page: 'admin' };
  if (clean === 'shop-receive') return { page: 'shop-receive' };
  if (clean.startsWith('shop-send/')) {
    return { page: 'shop-send', shopId: clean.slice('shop-send/'.length).trim() };
  }
  if (clean === 'age-calculator') return { page: 'age-calculator' };
  if (clean === 'qr-studio') return { page: 'qr-studio' };
  if (clean === 'typing-test') return { page: 'typing-test' };
  if (clean === 'calculators') return { page: 'calculators' };
  if (clean === 'poster-maker') return { page: 'poster-maker' };
  if (clean === 'exam-tools') return { page: 'exam-tools' };
  if (clean === 'print-studio') return { page: 'print-studio' };
  if (clean === 'batch-images') return { page: 'batch-images' };
  if (clean === 'ocr-tool') return { page: 'ocr-tool' };
  if (clean === 'finance-units') return { page: 'finance-units' };
  if (clean === 'cash-book') return { page: 'cash-book' };
  if (clean === 'shop-kit') return { page: 'shop-kit' };
  if (clean === 'text-studio') return { page: 'text-studio' };
  if (clean === 'scan-to-pdf') return { page: 'scan-to-pdf' };
  if (clean === 'date-tools') return { page: 'date-tools' };
  if (clean === 'barcode-labels') return { page: 'barcode-labels' };
  if (clean === 'dev-utils') return { page: 'dev-utils' };
  if (clean === 'pdf-redact') return { page: 'pdf-redact' };
  if (clean === 'stamp-sign') return { page: 'stamp-sign' };
  if (clean === 'cash-counter') return { page: 'cash-counter' };
  if (clean === 'certificate-maker') return { page: 'certificate-maker' };
  if (clean === 'form-templates') return { page: 'form-templates' };
  if (clean === 'labels-tokens') return { page: 'labels-tokens' };
  if (clean === 'collage-longprint') return { page: 'collage-longprint' };
  if (clean === 'exam-validator') return { page: 'exam-validator' };
  if (clean === 'barcode-scanner') return { page: 'barcode-scanner' };
  return { page: 'home' };
}

function App() {
  const { tools } = useSiteConfig();
  const [route, setRoute] = useState<RouteView>(() => hashToRoute(window.location.hash));
  const [recentIds, setRecentIds] = useState<string[]>(() => getRecentToolIds());
  const [favoriteIds, setFavoriteIds] = useState<string[]>(() => getFavoriteToolIds());
  const [quickOpen, setQuickOpen] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setQuickOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('kaajer-theme');
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
    } catch {
      // ignore
    }
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem('kaajer-theme', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    const onHashChange = () => {
      const next = hashToRoute(window.location.hash);
      setRoute(next);
      if (next.page === 'home' && next.anchor) {
        setTimeout(() => {
          document.getElementById(next.anchor!)?.scrollIntoView({ behavior: 'smooth' });
        }, 50);
      } else {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  const navigate = useCallback((nextRoute: RouteView) => {
    const nextHash = routeToHash(nextRoute);
    if (window.location.hash !== nextHash) {
      window.location.hash = nextHash;
    } else {
      setRoute(nextRoute);
      window.scrollTo({ top: 0, behavior: 'auto' });
    }
  }, []);

  const handleSelectTool = useCallback(
    (tool: ToolItem) => {
      setRecentIds(recordRecentToolId(tool.id));
      navigate(tool.route);
    },
    [navigate]
  );

  const handleToggleFavorite = useCallback((toolId: string) => {
    setFavoriteIds(toggleFavoriteToolId(toolId));
  }, []);

  return (
    <Layout
      currentRoute={route}
      onNavigate={navigate}
      isDark={isDark}
      onToggleTheme={() => setIsDark((d) => !d)}
      onOpenQuickDrawer={() => setQuickOpen(true)}
    >
      {route.page === 'home' && (
        <HomePage
          onNavigate={navigate}
          onSelectTool={handleSelectTool}
          recentIds={recentIds}
          favoriteIds={favoriteIds}
          onToggleFavorite={handleToggleFavorite}
          onClearRecent={() => setRecentIds(clearRecentTools())}
          onClearFavorites={() => setFavoriteIds(clearFavoriteTools())}
        />
      )}

      {route.page === 'pdf' && (
        <PdfToolsPage
          onSelectTool={handleSelectTool}
          favoriteIds={favoriteIds}
          onToggleFavorite={handleToggleFavorite}
        />
      )}

      {route.page === 'pdf-tool' && (
        <PdfToolWorkspace
          toolId={route.toolId}
          onBack={() => navigate({ page: 'pdf' })}
        />
      )}

      {route.page === 'card-crop' && !route.cardTypeId && (
        <CardCropHubPage
          onSelectCardType={(ct) =>
            navigate({ page: 'card-crop', cardTypeId: ct.id })
          }
        />
      )}

      {route.page === 'card-crop' && route.cardTypeId && (
        <CardCropPage
          cardTypeId={route.cardTypeId as CardTypeId}
          onBackToHub={() => navigate({ page: 'card-crop' })}
          onSelectCardType={(ct) =>
            navigate({ page: 'card-crop', cardTypeId: ct.id })
          }
        />
      )}

      {route.page === 'image-tools' && (
        <ImageToolsPage
          initialMode={route.mode}
          onBack={() => navigate({ page: 'home' })}
        />
      )}

      {route.page === 'photo-signature' && (
        <PhotoSignaturePage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'passport-photo' && (
        <PassportPhotoPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'doc-maker' && (
        <DocumentMakerPage
          docType={route.docType}
          onBack={() => navigate({ page: 'home' })}
          onSwitchDocType={(docType) => navigate({ page: 'doc-maker', docType })}
        />
      )}

      {route.page === 'blog' && (
        <BlogPage onSelectPost={(postId) => navigate({ page: 'blog-post', postId })} />
      )}

      {route.page === 'blog-post' && (
        <BlogPostPage
          postId={route.postId}
          onBack={() => navigate({ page: 'blog' })}
          onSelectPost={(postId) => navigate({ page: 'blog-post', postId })}
        />
      )}

      {route.page === 'contact' && <ContactPage />}

      {route.page === 'admin' && (
        <AdminPanelPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'shop-receive' && (
        <ShopReceivePage
          onBack={() => navigate({ page: 'home' })}
          onNavigate={navigate}
        />
      )}

      {route.page === 'shop-send' && (
        <ShopSendPage
          shopId={route.shopId}
          onBackHome={() => navigate({ page: 'home' })}
        />
      )}

      {route.page === 'age-calculator' && (
        <AgeCalculatorPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'qr-studio' && (
        <QrStudioPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'typing-test' && (
        <TypingTestPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'calculators' && (
        <CalculatorHubPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'poster-maker' && (
        <PosterMakerPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'exam-tools' && (
        <ExamToolsPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'print-studio' && (
        <PrintStudioPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'batch-images' && (
        <BatchImagePage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'ocr-tool' && (
        <OcrToolPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'finance-units' && (
        <FinanceUnitPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'cash-book' && (
        <CashBookPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'shop-kit' && (
        <ShopKitPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'text-studio' && (
        <TextStudioPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'scan-to-pdf' && (
        <ScanToPdfPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'date-tools' && (
        <DateToolsPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'barcode-labels' && (
        <BarcodeLabelPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'dev-utils' && (
        <SecurityDpiPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'pdf-redact' && (
        <PdfRedactPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'stamp-sign' && (
        <StampSignPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'cash-counter' && (
        <CashCounterPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'certificate-maker' && (
        <CertificateMakerPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'form-templates' && (
        <FormTemplatesPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'labels-tokens' && (
        <LabelsTokensPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'collage-longprint' && (
        <CollageLongPrintPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'exam-validator' && (
        <ExamValidatorPage onBack={() => navigate({ page: 'home' })} />
      )}

      {route.page === 'barcode-scanner' && (
        <BarcodeLabelPage initialTab="scan" onBack={() => navigate({ page: 'home' })} />
      )}

      <QuickToolsDrawer
        open={quickOpen}
        onClose={() => setQuickOpen(false)}
        tools={tools}
        onSelectTool={(tool) => {
          setQuickOpen(false);
          handleSelectTool(tool);
        }}
      />
    </Layout>
  );
}

export default function AppWithProviders() {
  return (
    <ErrorBoundary>
      <LanguageProvider>
        <SiteConfigProvider>
          <App />
        </SiteConfigProvider>
      </LanguageProvider>
    </ErrorBoundary>
  );
}
