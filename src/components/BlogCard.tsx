import React, { useState } from 'react';
import { Bell, BookOpen, Briefcase, Landmark } from 'lucide-react';
import { BlogPost } from '../types/tools';
import { getPostTypeLabel, resolveBlogBannerUrl } from '../config/blogBanners';

interface BlogCardProps {
  post: BlogPost;
  onSelect: (postId: string) => void;
  showExcerpt?: boolean;
}

export const BlogCard: React.FC<BlogCardProps> = ({
  post,
  onSelect,
  showExcerpt = false,
}) => {
  const [imgError, setImgError] = useState(false);
  const bannerSrc = resolveBlogBannerUrl(post.bannerUrl, post.postType);
  const typeLabel = getPostTypeLabel(post.postType);

  const renderFallbackIcon = () => {
    switch (post.postType) {
      case 'job-update':
        return <Briefcase className="w-8 h-8 text-white/90" />;
      case 'notification':
        return <Bell className="w-8 h-8 text-white/90" />;
      case 'scheme':
        return <Landmark className="w-8 h-8 text-white/90" />;
      default:
        return <BookOpen className="w-8 h-8 text-white/90" />;
    }
  };

  const stampText = post.lastDate?.trim()
    ? `শেষ তারিখ: ${post.lastDate.trim()}`
    : post.readTime;

  return (
    <button
      type="button"
      onClick={() => onSelect(post.id)}
      className="group bg-[var(--card)] border border-[var(--bd)] rounded-[14px] overflow-hidden text-left cursor-pointer transition-transform duration-150 hover:-translate-y-0.5 hover:border-[#f57c00]/60 flex flex-col focus-visible:outline-2 focus-visible:outline-[#f57c00]"
    >
      {/* YouTube-style 16:9 Thumbnail Banner */}
      <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
        {!imgError ? (
          <img
            src={bannerSrc}
            alt={post.title}
            referrerPolicy="no-referrer"
            onError={() => setImgError(true)}
            className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-[1.03]"
          />
        ) : (
          <div
            className="w-full h-full flex flex-col items-center justify-center gap-2 p-4 text-white"
            style={{
              background: `linear-gradient(135deg, ${post.thumbColor || '#0f2a5c'}, #0f2a5c)`,
            }}
          >
            {renderFallbackIcon()}
            <span className="text-xs font-semibold text-white/85">{post.category}</span>
          </div>
        )}

        {/* Measured Scrim for readability */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

        {/* Type Stamp on Job Updates / Notifications / Schemes */}
        {typeLabel && (
          <span
            className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded-[5px] text-[11px] font-bold tracking-tight text-white shadow-sm ${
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

        {/* Bottom-right YouTube-style duration / deadline chip */}
        <span className="absolute bottom-2 right-2 bg-black/80 text-white text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-[4px]">
          {stampText}
        </span>

        {/* Optional organization / vacancy bottom-left caption */}
        {(post.organization || post.vacancy) && (
          <span className="absolute bottom-2 left-2 max-w-[58%] truncate text-[11px] font-semibold text-white/95 drop-shadow">
            {post.organization || post.vacancy}
          </span>
        )}
      </div>

      {/* Clean Editorial Card Body (Zero-Pill Metadata) */}
      <div className="p-4 flex-1 flex flex-col">
        <h3 className="text-[15px] font-bold m-0 mb-1.5 text-[var(--tx)] group-hover:text-[#f57c00] transition-colors leading-snug line-clamp-2">
          {post.title}
        </h3>

        {showExcerpt && (
          <p className="text-[13px] text-[var(--mut)] m-0 mb-2.5 line-clamp-2 leading-relaxed">
            {post.excerpt}
          </p>
        )}

        <div className="mt-auto pt-1 flex flex-wrap items-center gap-1.5 text-[12px] text-[var(--mut)] tabular-nums">
          <span className="font-semibold text-[#b45309] dark:text-[#ffb347]">
            {post.category}
          </span>
          <span aria-hidden="true">·</span>
          <span>{post.date}</span>
          {post.vacancy && (
            <>
              <span aria-hidden="true">·</span>
              <span className="truncate max-w-[140px]">{post.vacancy}</span>
            </>
          )}
        </div>
      </div>
    </button>
  );
};
