import React, { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import { BlogPost, BlogPostType } from '../types/tools';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import { BlogCard } from '../components/BlogCard';

interface BlogPageProps {
  onSelectPost: (postId: string) => void;
}

export const BlogPage: React.FC<BlogPageProps> = ({ onSelectPost }) => {
  const { blogPosts } = useSiteConfig();
  const [search, setSearch] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedType, setSelectedType] = useState<'ALL' | BlogPostType>('ALL');

  const categories = useMemo(() => {
    const counts = new Map<string, number>();
    blogPosts.forEach((p) => {
      counts.set(p.category, (counts.get(p.category) || 0) + 1);
    });
    return Array.from(counts.entries());
  }, [blogPosts]);

  const filteredPosts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return blogPosts.filter((p: BlogPost) => {
      const typeOk = selectedType === 'ALL' || (p.postType || 'guide') === selectedType;
      if (!typeOk) return false;
      const catOk = selectedCategory === 'ALL' || p.category === selectedCategory;
      if (!catOk) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.excerpt.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q) ||
        (p.organization || '').toLowerCase().includes(q)
      );
    });
  }, [blogPosts, search, selectedCategory, selectedType]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold m-0">
            Blogs, Job Updates &amp; Notifications / বাংলা গাইড ও চাকরির আপডেট
          </h1>
          <p className="text-xs sm:text-sm text-[var(--mut)] m-0 mt-0.5">
            চাকরির বিজ্ঞপ্তি, পরীক্ষার নোটিফিকেশন এবং অনলাইন কাজের সহজ গাইড
          </p>
        </div>
      </div>

      {/* Post Type Segmented Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {(
          [
            { id: 'ALL', label: 'সবগুলো / All' },
            { id: 'job-update', label: 'চাকরির আপডেট / Jobs' },
            { id: 'notification', label: 'নোটিফিকেশন / Notices' },
            { id: 'guide', label: 'গাইড / Guides' },
            { id: 'scheme', label: 'সরকারি প্রকল্প / Schemes' },
          ] as const
        ).map((tab) => {
          const active = selectedType === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSelectedType(tab.id)}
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

      <div className="grid grid-cols-1 lg:grid-cols-[1fr_290px] gap-5 items-start">
        {/* Posts Grid */}
        {filteredPosts.length === 0 ? (
          <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[16px] p-10 text-center text-[var(--mut)]">
            কোনো পোস্ট পাওয়া যায়নি। অনুগ্রহ করে অন্য কীওয়ার্ড বা ক্যাটাগরি দিয়ে খুঁজুন।
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filteredPosts.map((post) => (
              <BlogCard
                key={post.id}
                post={post}
                onSelect={onSelectPost}
                showExcerpt
              />
            ))}
          </div>
        )}

        {/* Sidebar */}
        <aside className="space-y-4">
          <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[16px] p-4">
            <h3 className="text-base font-bold m-0 mb-2.5">Search Blogs &amp; Jobs</h3>
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search keywords, exam, org..."
                className="w-full pl-9 pr-3 py-2.5 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-[var(--tx)] text-sm focus:outline-none focus:border-[#f57c00]"
              />
            </div>
          </div>

          <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[16px] p-4">
            <h3 className="text-base font-bold m-0 mb-2.5">Categories</h3>
            <ul className="p-0 m-0 space-y-1.5 list-none">
              <li>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className={`w-full flex items-center justify-between rounded-[8px] px-3 py-2 text-sm font-semibold cursor-pointer transition-colors ${
                    selectedCategory === 'ALL'
                      ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                      : 'bg-[var(--bg)] text-[var(--tx)] hover:border-[#f57c00]'
                  }`}
                >
                  <span>সবগুলো / All Categories</span>
                  <span className="tabular-nums">{blogPosts.length}</span>
                </button>
              </li>
              {categories.map(([cat, count]) => (
                <li key={cat}>
                  <button
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    className={`w-full flex items-center justify-between rounded-[8px] px-3 py-2 text-sm font-semibold cursor-pointer transition-colors ${
                      selectedCategory === cat
                        ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                        : 'bg-[var(--bg)] text-[var(--tx)] hover:opacity-90'
                    }`}
                  >
                    <span>{cat}</span>
                    <span className="tabular-nums">{count < 10 ? `0${count}` : count}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
};
