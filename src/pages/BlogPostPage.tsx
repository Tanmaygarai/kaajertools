import React, { useState } from 'react';
import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useSiteConfig } from '../contexts/SiteConfigContext';
import {
  getPostTypeLabel,
  isSafeHttpUrl,
  resolveBlogBannerUrl,
} from '../config/blogBanners';

interface BlogPostPageProps {
  postId: string;
  onBack: () => void;
  onSelectPost: (postId: string) => void;
}

export const BlogPostPage: React.FC<BlogPostPageProps> = ({
  postId,
  onBack,
  onSelectPost,
}) => {
  const { blogPosts } = useSiteConfig();
  const post = blogPosts.find((p) => p.id === postId) || blogPosts[0];
  const related = blogPosts.filter((p) => p.id !== post.id).slice(0, 2);
  const [imgError, setImgError] = useState(false);

  const bannerSrc = resolveBlogBannerUrl(post.bannerUrl, post.postType);
  const typeLabel = getPostTypeLabel(post.postType);
  const hasOfficialLink = isSafeHttpUrl(post.officialLink);
  const hasNoticeMeta = Boolean(
    post.organization || post.vacancy || post.lastDate || hasOfficialLink
  );

  return (
    <div className="max-w-[820px] mx-auto space-y-5">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold bg-[#111827] text-white hover:bg-[#1f2937] transition-colors cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to Blogs
      </button>

      <article className="bg-[var(--card)] border border-[var(--bd)] rounded-[18px] overflow-hidden">
        {/* 16:9 Hero Banner */}
        <div className="relative aspect-video w-full bg-slate-900 overflow-hidden">
          {!imgError ? (
            <img
              src={bannerSrc}
              alt={post.title}
              referrerPolicy="no-referrer"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover"
            />
          ) : (
            <div
              className="w-full h-full flex items-center justify-center p-6 text-white font-bold text-xl text-center"
              style={{
                background: `linear-gradient(135deg, ${post.thumbColor || '#0f2a5c'}, #0f2a5c)`,
              }}
            >
              {post.category}
            </div>
          )}
          <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
          {typeLabel && (
            <span
              className={`absolute top-4 left-4 px-2.5 py-1 rounded-[6px] text-xs font-bold text-white shadow ${
                post.postType === 'job-update'
                  ? 'bg-[#c81e1e]'
                  : post.postType === 'notification'
                    ? 'bg-[#d97706]'
                    : 'bg-[#0f2a5c]'
              }`}
            >
              {typeLabel}
            </span>
          )}
        </div>

        <div className="p-6 sm:p-8">
          <h1 className="text-2xl sm:text-3xl font-bold m-0 mb-3 leading-snug">
            {post.title}
          </h1>

          {/* Unboxed typographic metadata */}
          <div className="flex flex-wrap items-center gap-2 text-[13px] text-[var(--mut)] mb-5 tabular-nums">
            <span className="font-bold text-[#b45309] dark:text-[#ffb347]">
              {post.category}
            </span>
            <span aria-hidden="true">·</span>
            <span>{post.date}</span>
            <span aria-hidden="true">·</span>
            <span>{post.readTime}</span>
            <span aria-hidden="true">·</span>
            <span>{post.views} views</span>
          </div>

          {/* Job Update / Notification Key Summary Strip */}
          {hasNoticeMeta && (
            <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-4 mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3 items-center">
              {post.organization && (
                <div>
                  <div className="text-[11px] font-semibold text-[var(--mut)]">
                    Organization / সংস্থা
                  </div>
                  <div className="text-sm font-bold text-[var(--tx)]">
                    {post.organization}
                  </div>
                </div>
              )}
              {post.vacancy && (
                <div>
                  <div className="text-[11px] font-semibold text-[var(--mut)]">
                    Highlight / পদ ও তথ্য
                  </div>
                  <div className="text-sm font-bold text-[var(--tx)]">{post.vacancy}</div>
                </div>
              )}
              {post.lastDate && (
                <div>
                  <div className="text-[11px] font-semibold text-[var(--mut)]">
                    Important Date / শেষ তারিখ
                  </div>
                  <div className="text-sm font-bold text-[#c81e1e] dark:text-[#ffb347] tabular-nums">
                    {post.lastDate}
                  </div>
                </div>
              )}
              {hasOfficialLink && (
                <div className="sm:col-span-3 pt-1">
                  <a
                    href={post.officialLink}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 rounded-[9px] px-4 py-2 text-xs sm:text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white transition-colors"
                  >
                    Official Website / Apply Portal
                    <ExternalLink className="w-4 h-4" />
                  </a>
                </div>
              )}
            </div>
          )}

          <p className="text-base leading-relaxed text-[var(--tx)] mb-5">{post.excerpt}</p>

          {post.steps.map((step, idx) => (
            <div key={idx} className="mb-4">
              <div
                className="rounded-[12px] px-4 py-2.5 font-bold text-white my-4"
                style={{ background: 'linear-gradient(90deg, #c81e1e, #ef4444)' }}
              >
                {step.heading}
              </div>
              <p className="text-[15px] leading-relaxed text-[var(--tx)] m-0 whitespace-pre-line">
                {step.body}
              </p>
              {step.highlight && (
                <div className="bg-[#1a3f8f] text-white rounded-[12px] p-4 my-4">
                  <div className="font-bold mb-1">{step.highlight.title}</div>
                  <div className="text-sm text-white/95">{step.highlight.body}</div>
                </div>
              )}
            </div>
          ))}
        </div>
      </article>

      {/* Related */}
      <div className="space-y-3">
        <h2 className="text-lg font-bold m-0">আরও পড়ুন / Related Posts</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {related.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => onSelectPost(r.id)}
              className="bg-[var(--card)] border border-[var(--bd)] rounded-[14px] overflow-hidden text-left hover:border-[#f57c00] transition-colors cursor-pointer flex items-center gap-3 p-3"
            >
              <img
                src={resolveBlogBannerUrl(r.bannerUrl, r.postType)}
                alt={r.title}
                referrerPolicy="no-referrer"
                className="w-24 aspect-video rounded-[8px] object-cover shrink-0 bg-slate-900"
              />
              <div className="min-w-0">
                <div className="text-xs font-bold text-[#f57c00] mb-0.5">{r.category}</div>
                <div className="font-bold text-sm text-[var(--tx)] line-clamp-2">{r.title}</div>
              </div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};
