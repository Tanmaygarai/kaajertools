import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Clock, MessageSquarePlus, Sparkles, Star, Trash2 } from 'lucide-react';
import { BlogPostType, RouteView, ToolItem } from '../types/tools';
import { GradientToolCard, PdfToolCard } from '../components/ToolCard';
import { BlogCard } from '../components/BlogCard';
import { SponsorBanner } from '../components/SponsorBanner';
import { AnimatedSearchBar } from '../components/AnimatedSearchBar';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { useLanguage } from '../contexts/LanguageContext';

interface HomePageProps {
  onNavigate: (route: RouteView) => void;
  onSelectTool: (tool: ToolItem) => void;
  recentIds: string[];
  favoriteIds: string[];
  onToggleFavorite: (toolId: string) => void;
  onClearRecent: () => void;
  onClearFavorites: () => void;
}

export const HomePage: React.FC<HomePageProps> = ({
  onNavigate,
  onSelectTool,
  recentIds,
  favoriteIds,
  onToggleFavorite,
  onClearRecent,
  onClearFavorites,
}) => {
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [showSuggestForm, setShowSuggestForm] = useState(false);
  const [suggestName, setSuggestName] = useState('');
  const [suggestMessage, setSuggestMessage] = useState('');
  const [suggestSubmitted, setSuggestSubmitted] = useState(false);

  const { siteConfig, tools, blogPosts, submitFeedbackOrContact } = useSiteConfig();
  const { t, lang } = useLanguage();
  const [suggestSubmitting, setSuggestSubmitting] = useState(false);
  const [suggestSavedCloud, setSuggestSavedCloud] = useState(false);

  const [blogFilter, setBlogFilter] = useState<'all' | BlogPostType>('all');
  const [recentSearches, setRecentSearches] = useState<string[]>(() => {
    try {
      const raw = window.localStorage.getItem('kaajer-recent-searches-v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.filter((s): s is string => typeof s === 'string').slice(0, 6);
      }
    } catch {
      // Ignore storage errors
    }
    return [];
  });

  const saveRecentSearch = (query: string) => {
    const clean = query.trim();
    if (!clean) return;
    setRecentSearches((prev) => {
      const next = [clean, ...prev.filter((item) => item.toLowerCase() !== clean.toLowerCase())].slice(0, 6);
      try {
        window.localStorage.setItem('kaajer-recent-searches-v1', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const removeRecentSearch = (query: string) => {
    setRecentSearches((prev) => {
      const next = prev.filter((item) => item !== query);
      try {
        window.localStorage.setItem('kaajer-recent-searches-v1', JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const clearRecentSearches = () => {
    setRecentSearches([]);
    try {
      window.localStorage.removeItem('kaajer-recent-searches-v1');
    } catch {
      // Ignore storage errors
    }
  };

  const NEW_BATCH_IDS = [
    'barcode-scanner',
    'pdf-redact',
    'stamp-sign',
    'cash-counter',
    'certificate-maker',
    'form-templates',
    'labels-tokens',
    'collage-longprint',
    'exam-validator',
  ];

  const newlyAddedTools = useMemo(
    () =>
      NEW_BATCH_IDS.map((id) => tools.find((t) => t.id === id)).filter(
        (t): t is ToolItem => Boolean(t)
      ),
    [tools]
  );

  const premiumTools = useMemo(() => tools.filter((t) => t.group === 'premium'), [tools]);
  const freeTools = useMemo(() => tools.filter((t) => t.group === 'free'), [tools]);
  const latestPosts = useMemo(() => {
    const matching =
      blogFilter === 'all'
        ? blogPosts
        : blogPosts.filter((p) => (p.postType || 'guide') === blogFilter);
    return matching.slice(0, 6);
  }, [blogPosts, blogFilter]);

  // Keyboard shortcut "/" focuses the search bar cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName?.toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable) {
        return;
      }
      e.preventDefault();
      searchInputRef.current?.focus();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return tools.filter((t) => {
      if (t.title.toLowerCase().includes(q)) return true;
      if (t.subtitle.toLowerCase().includes(q)) return true;
      return t.keywords.some((kw) => kw.toLowerCase().includes(q));
    });
  }, [searchQuery, tools]);

  const recentTools = useMemo(
    () =>
      recentIds
        .map((id) => tools.find((t) => t.id === id))
        .filter((t): t is ToolItem => Boolean(t)),
    [recentIds, tools]
  );

  const favoriteTools = useMemo(
    () =>
      favoriteIds
        .map((id) => tools.find((t) => t.id === id))
        .filter((t): t is ToolItem => Boolean(t)),
    [favoriteIds, tools]
  );

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  const handleSuggestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!suggestMessage.trim() || suggestSubmitting) return;
    setSuggestSubmitting(true);
    try {
      const res = await submitFeedbackOrContact({
        type: 'tool-suggestion',
        name: suggestName,
        email: '',
        message: suggestMessage,
        searchQuery,
      });
      setSuggestSavedCloud(res.savedToCloud);
      setSuggestSubmitted(true);
      setSuggestName('');
      setSuggestMessage('');
    } finally {
      setSuggestSubmitting(false);
    }
  };

  const renderAnyToolCard = (tool: ToolItem, index: number, fromSearch = false) => {
    const isFav = favoriteIds.includes(tool.id);
    const handleOpen = (selected: ToolItem) => {
      if (fromSearch && searchQuery.trim()) {
        saveRecentSearch(searchQuery.trim());
      }
      onSelectTool(selected);
    };
    if (tool.group === 'pdf') {
      return (
        <PdfToolCard
          key={tool.id}
          tool={tool}
          onSelect={handleOpen}
          isFavorite={isFav}
          onToggleFavorite={onToggleFavorite}
        />
      );
    }
    return (
      <GradientToolCard
        key={tool.id}
        tool={tool}
        index={index}
        onSelect={handleOpen}
        isFavorite={isFav}
        onToggleFavorite={onToggleFavorite}
      />
    );
  };

  const isSearching = searchQuery.trim().length > 0;

  return (
    <div className="space-y-6">
      {/* Global Animated Instant Search Bar at Top of Home */}
      <AnimatedSearchBar
        inputRef={searchInputRef}
        value={searchQuery}
        onChange={(nextValue) => {
          setSearchQuery(nextValue);
          setSuggestSubmitted(false);
        }}
        defaultPlaceholder={t.searchPlaceholder}
        tools={tools}
        onSelectTool={onSelectTool}
        language={lang}
        recentSearches={recentSearches}
        onSaveSearch={saveRecentSearch}
        onRemoveSearch={removeRecentSearch}
        onClearSearches={clearRecentSearches}
      />

      {/* Live Search Results or Empty State */}
      {isSearching && (
        <section className="border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 bg-[var(--card)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-lg sm:text-xl font-bold m-0">
              Search Results ({searchResults.length})
            </h2>
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="text-xs font-bold text-[#f57c00] hover:underline cursor-pointer"
            >
              Clear Search
            </button>
          </div>

          {searchResults.length > 0 ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
              {searchResults.map((tool, index) => renderAnyToolCard(tool, index, true))}
            </div>
          ) : (
            <div className="rounded-[18px] border border-[var(--bd)] bg-[var(--bg)] p-6 text-center space-y-3">
              <div className="text-2xl">🔍</div>
              <h3 className="text-base font-bold m-0">
                No tool found matching &ldquo;{searchQuery}&rdquo;
              </h3>
              <p className="text-xs text-[var(--mut)] m-0">
                বাংলা বা ইংরেজিতে অন্য কোনো শব্দ দিয়ে খুঁজুন, অথবা নতুন টুলের জন্য আমাদের জানান।
              </p>

              {!showSuggestForm && !suggestSubmitted && (
                <button
                  type="button"
                  onClick={() => setShowSuggestForm(true)}
                  className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
                >
                  <MessageSquarePlus className="w-4 h-4 text-[#ffb347]" />
                  Tell us which tool you need
                </button>
              )}

              {showSuggestForm && !suggestSubmitted && (
                <form
                  onSubmit={handleSuggestSubmit}
                  className="max-w-md mx-auto text-left bg-[var(--card)] border border-[var(--bd)] rounded-[16px] p-4 space-y-3 mt-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="text-sm font-bold">Suggest a New Tool (নতুন টুলের পরামর্শ)</div>
                    <button
                      type="button"
                      onClick={() => setShowSuggestForm(false)}
                      className="text-xs text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                    >
                      Close
                    </button>
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Your Name (Optional)
                    </label>
                    <input
                      type="text"
                      value={suggestName}
                      onChange={(e) => setSuggestName(e.target.value)}
                      placeholder="আপনার নাম (ঐচ্ছিক)"
                      className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">
                      Which tool do you need? *
                    </label>
                    <textarea
                      required
                      rows={3}
                      value={suggestMessage}
                      onChange={(e) => setSuggestMessage(e.target.value)}
                      placeholder="কোন টুলটি থাকলে আপনার সুবিধা হয় তা লিখুন..."
                      className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={suggestSubmitting}
                    className="w-full rounded-[10px] py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-60"
                  >
                    {suggestSubmitting ? 'Sending...' : 'Submit Feedback'}
                  </button>
                </form>
              )}

              {suggestSubmitted && (
                <div className="max-w-md mx-auto rounded-[12px] p-3 text-xs font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/35">
                  {suggestSavedCloud
                    ? '✓ ধন্যবাদ! আপনার নতুন টুলের পরামর্শ অ্যাডমিন ইনবক্সে পাঠানো হয়েছে।'
                    : '✓ Thank you! Your tool suggestion was noted locally.'}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* Hero Section */}
      <section
        className="rounded-[24px] p-6 sm:p-10 text-white"
        style={{
          background: 'linear-gradient(120deg, #0f2a5c, #1e4fa3 60%, #d9730d)',
        }}
      >
        <div className="max-w-4xl">
          <h1 className="text-[32px] sm:text-[44px] font-bold leading-[1.15] m-0 mb-3">
            {siteConfig.heroTitle}
            <span className="block text-[#ffb347]">{siteConfig.heroHighlight}</span>
          </h1>
          <p className="text-[16px] sm:text-[17px] text-white/95 m-0 mb-5 leading-relaxed">
            {siteConfig.heroSubtitle}
          </p>

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => scrollToSection('premium')}
              className="rounded-[10px] px-4 py-2.5 text-sm font-semibold bg-[#f57c00] hover:bg-[#e06e00] text-white transition-colors cursor-pointer"
            >
              🧰 Explore Tools →
            </button>
            <button
              type="button"
              onClick={() => onNavigate({ page: 'pdf' })}
              className="rounded-[10px] px-4 py-2.5 text-sm font-semibold bg-[#ffb347] hover:bg-[#ffa733] text-[#3a2a00] transition-colors cursor-pointer"
            >
              📑 Open PDF Tools
            </button>
          </div>

          <div className="flex flex-wrap gap-2 mt-5">
            <span className="bg-white/12 border border-white/20 rounded-full px-3.5 py-1.5 text-[13px] font-semibold">
              📖 Trusted Information
            </span>
            <span className="bg-white/12 border border-white/20 rounded-full px-3.5 py-1.5 text-[13px] font-semibold">
              ⚡ Easy Guides
            </span>
            <span className="bg-white/12 border border-white/20 rounded-full px-3.5 py-1.5 text-[13px] font-semibold">
              🛡 100% Safe
            </span>
            <span className="bg-white/12 border border-white/20 rounded-full px-3.5 py-1.5 text-[13px] font-semibold">
              💬 Always With You
            </span>
          </div>
        </div>
      </section>

      <SponsorBanner placement="home-top" />

      {/* Favourites Row (Saved in localStorage) */}
      {favoriteTools.length > 0 && (
        <section className="border border-[var(--bd)] rounded-[22px] p-5 bg-[var(--card)] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold m-0 flex items-center gap-2">
              <Star className="w-5 h-5 text-[#f57c00] fill-[#f57c00]" />
              Favourites / প্রিয় টুলস ({favoriteTools.length})
            </h2>
            <button
              type="button"
              onClick={onClearFavorites}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-rose-500 text-[var(--mut)] hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5">
            {favoriteTools.map((tool, index) => renderAnyToolCard(tool, index))}
          </div>
        </section>
      )}

      {/* Recently Used Row (Last 6 tools in localStorage) */}
      {recentTools.length > 0 && (
        <section className="border border-[var(--bd)] rounded-[22px] p-5 bg-[var(--card)] space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold m-0 flex items-center gap-2">
              <Clock className="w-5 h-5 text-[#0f2a5c] dark:text-[#ffb347]" />
              Recently Used / সাম্প্রতিক ব্যবহৃত
            </h2>
            <button
              type="button"
              onClick={onClearRecent}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-rose-500 text-[var(--mut)] hover:text-rose-600 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Clear
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-3.5">
            {recentTools.map((tool, index) => renderAnyToolCard(tool, index + 1))}
          </div>
        </section>
      )}

      {/* Featured Smart Card Crop Banner Card */}
      {(() => {
        const cardCropTool = tools.find((t) => t.id === 'smart-card-crop');
        if (!cardCropTool) return null;
        return (
          <section className="rounded-[22px] p-1 border-2 border-[#f57c00] bg-[var(--card)]">
            <button
              type="button"
              onClick={() => onSelectTool(cardCropTool)}
              style={{
                background: 'linear-gradient(120deg, #0f2a5c, #1e4fa3 55%, #f57c00)',
              }}
              className="group relative overflow-hidden w-full rounded-[18px] p-6 sm:p-7 text-left text-white flex flex-col sm:flex-row sm:items-center justify-between gap-4 cursor-pointer transition-transform duration-150 hover:-translate-y-0.5"
            >
              <span className="absolute top-3 left-4 bg-[#ffb347] text-[#3a2a00] text-[10px] font-bold px-2.5 py-0.5 rounded-[6px] tracking-wide">
                NEW FEATURED TOOL
              </span>
              <span className="absolute top-[12px] -right-[32px] rotate-45 bg-[#ffb347] text-[#3a2a00] text-[9px] font-bold px-[36px] py-[2px] tracking-wider">
                AUTO CROP
              </span>

              <div className="flex items-center gap-4 pt-4 sm:pt-2">
                <div className="w-14 h-14 rounded-[14px] bg-white/20 grid place-items-center text-3xl shrink-0 group-hover:scale-105 transition-transform">
                  {cardCropTool.icon}
                </div>
                <div>
                  <h2 className="text-xl sm:text-2xl font-bold m-0 mb-1 text-white">
                    {cardCropTool.title}
                  </h2>
                  <p className="text-sm text-white/90 m-0">
                    {cardCropTool.subtitle}
                  </p>
                </div>
              </div>

              <span className="inline-flex items-center justify-center rounded-[10px] px-5 py-2.5 text-sm font-bold bg-[#f57c00] group-hover:bg-[#ff8f1f] text-white shrink-0">
                Open Card Crop →
              </span>
            </button>
          </section>
        );
      })()}

      {/* Newly Added Tools Highlight */}
      {newlyAddedTools.length > 0 && (
        <section
          id="newly-added"
          className="border-2 border-[#f57c00]/50 rounded-[22px] p-5 sm:p-6 bg-[var(--card)] space-y-4"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg sm:text-xl font-bold m-0 flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-[#f57c00]" />
                নতুন যোগ করা টুলস / Newly Added Tools ({newlyAddedTools.length})
              </h2>
              <p className="text-[13px] text-[var(--mut)] m-0 mt-0.5">
                PDF Redact, Digital Stamp ও সই, Cash Counter, Certificate, Forms, Labels/Token, Collage ও Auto-Validator
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
            {newlyAddedTools.map((tool, index) => renderAnyToolCard(tool, index))}
          </div>
        </section>
      )}

      {/* Premium Tools Grid */}
      <section
        id="premium"
        className="border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 bg-[var(--card)]"
      >
        <div className="text-center mb-5">
          <h2 className="text-xl sm:text-2xl font-bold m-0 mb-1">
            ⭐ {t.premiumSection}
          </h2>
          <p className="text-[14px] text-[var(--mut)] m-0">
            ফটো, আইডি কার্ড, বায়োডাটা ও ভিজিটিং কার্ড — সম্পূর্ণ ব্রাউজারে বিনামূল্যে ব্যবহার করুন
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {premiumTools.map((tool, index) => (
            <GradientToolCard
              key={tool.id}
              tool={tool}
              index={index}
              onSelect={onSelectTool}
              isFavorite={favoriteIds.includes(tool.id)}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      </section>

      {/* Free Tools Grid */}
      <section
        id="free"
        className="border border-[var(--bd)] rounded-[22px] p-5 sm:p-6 bg-[var(--card)]"
      >
        <div className="text-center mb-5">
          <h2 className="text-xl sm:text-2xl font-bold m-0 mb-1">
            🎁 {t.freeSection}
          </h2>
          <p className="text-[14px] text-[var(--mut)] m-0">
            দৈনন্দিন কাজের বিনামূল্যের PDF, Image ও ডকুমেন্ট টুলস
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
          {freeTools.map((tool, index) => (
            <GradientToolCard
              key={tool.id}
              tool={tool}
              index={index + 2}
              onSelect={onSelectTool}
              isFavorite={favoriteIds.includes(tool.id)}
              onToggleFavorite={onToggleFavorite}
            />
          ))}
        </div>
      </section>

      <SponsorBanner placement="below-tools" />

      {/* Latest Blogs, Job Updates & Notifications (YouTube 16:9 Banner Style) */}
      <section className="pt-2 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-xl sm:text-2xl font-bold m-0">
              Latest Blogs, Jobs &amp; Notifications / ব্লগ, চাকরি ও নোটিফিকেশন
            </h2>
            <p className="text-xs sm:text-sm text-[var(--mut)] m-0 mt-0.5">
              চাকরির আপডেট, পরীক্ষার নোটিফিকেশন, সরকারি প্রকল্প ও টুল ব্যবহারের গাইড
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate({ page: 'blog' })}
            className="rounded-[10px] px-4 py-2 text-sm font-semibold bg-[#f57c00] hover:bg-[#e06e00] text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            View All Blogs →
          </button>
        </div>

        {/* Segmented Filter Tabs */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {(
            [
              { id: 'all', label: 'সবগুলো / All' },
              { id: 'job-update', label: 'চাকরির আপডেট' },
              { id: 'notification', label: 'নোটিফিকেশন' },
              { id: 'guide', label: 'গাইড ও টিউটোরিয়াল' },
              { id: 'scheme', label: 'সরকারি প্রকল্প' },
            ] as const
          ).map((tab) => {
            const active = blogFilter === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setBlogFilter(tab.id)}
                className={`px-3.5 py-1.5 rounded-[8px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                    : 'bg-[var(--card)] border border-[var(--bd)] text-[var(--tx)] hover:border-[#f57c00]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {latestPosts.length === 0 ? (
          <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--card)] p-6 text-center text-sm text-[var(--mut)]">
            এই বিভাগে এখনো কোনো পোস্ট নেই।
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4 gap-4">
            {latestPosts.map((post) => (
              <BlogCard
                key={post.id}
                post={post}
                onSelect={(postId) => onNavigate({ page: 'blog-post', postId })}
              />
            ))}
          </div>
        )}
      </section>

      <SponsorBanner placement="home-bottom" />
    </div>
  );
};
