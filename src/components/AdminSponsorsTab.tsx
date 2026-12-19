import React, { useState } from 'react';
import { ExternalLink, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import {
  SponsorBannerConfig,
  SponsorPlacement,
  getSponsorBanners,
  isSafeHttpUrl,
  saveSponsorBanners,
} from '../utils/sponsorStorage';

const PLACEMENT_LABELS: Record<SponsorPlacement, string> = {
  'home-top': 'হোম পেজের উপরে (Hero-এর নিচে)',
  'below-tools': 'টুলস গ্রিডের নিচে (Blog-এর আগে)',
  'home-bottom': 'হোম পেজের একদম নিচে',
};

const EMPTY_FORM: Omit<SponsorBannerConfig, 'id'> = {
  enabled: true,
  title: '',
  subtitle: '',
  ctaLabel: 'বিস্তারিত দেখুন',
  targetUrl: '',
  placement: 'home-top',
  accentColor: '#0f2a5c',
};

export const AdminSponsorsTab: React.FC = () => {
  const [banners, setBanners] = useState<SponsorBannerConfig[]>(() =>
    getSponsorBanners()
  );
  const [form, setForm] = useState<Omit<SponsorBannerConfig, 'id'>>(EMPTY_FORM);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);

  const persist = (next: SponsorBannerConfig[], message: string) => {
    setBanners(next);
    saveSponsorBanners(next);
    setSavedMsg(message);
    setError(null);
    window.setTimeout(() => setSavedMsg(null), 2600);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const title = form.title.trim();
    const targetUrl = form.targetUrl.trim();

    if (!title) {
      setError('ব্যানারের শিরোনাম (Title) লিখুন।');
      return;
    }
    if (targetUrl && !isSafeHttpUrl(targetUrl)) {
      setError('লিংকটি অবশ্যই https://, http:// অথবা # দিয়ে শুরু হতে হবে।');
      return;
    }

    const cleanEntry: Omit<SponsorBannerConfig, 'id'> = {
      ...form,
      title,
      subtitle: form.subtitle.trim(),
      ctaLabel: form.ctaLabel.trim() || 'বিস্তারিত দেখুন',
      targetUrl,
    };

    if (editingId) {
      const next = banners.map((b) =>
        b.id === editingId ? { id: editingId, ...cleanEntry } : b
      );
      persist(next, 'স্পনসর ব্যানার আপডেট হয়েছে।');
      setEditingId(null);
    } else {
      const id = `sp-${Date.now()}`;
      persist([{ id, ...cleanEntry }, ...banners], 'নতুন স্পনসর ব্যানার যোগ হয়েছে।');
    }
    setForm(EMPTY_FORM);
  };

  const handleEdit = (banner: SponsorBannerConfig) => {
    setEditingId(banner.id);
    setForm({
      enabled: banner.enabled,
      title: banner.title,
      subtitle: banner.subtitle,
      ctaLabel: banner.ctaLabel,
      targetUrl: banner.targetUrl,
      placement: banner.placement,
      accentColor: banner.accentColor || '#0f2a5c',
    });
    setError(null);
  };

  const handleToggle = (id: string) => {
    const next = banners.map((b) =>
      b.id === id ? { ...b, enabled: !b.enabled } : b
    );
    persist(next, 'ব্যানারের অবস্থা পরিবর্তন হয়েছে।');
  };

  const handleDelete = (id: string) => {
    const next = banners.filter((b) => b.id !== id);
    if (editingId === id) {
      setEditingId(null);
      setForm(EMPTY_FORM);
    }
    persist(next, 'ব্যানার মুছে ফেলা হয়েছে।');
  };

  return (
    <div className="space-y-5">
      <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold m-0">Sponsors &amp; Ads Manager</h2>
          <p className="text-xs text-[var(--mut)] m-0 mt-1">
            দোকান, কোচিং সেন্টার বা স্থানীয় ব্র্যান্ডের স্পনসর ব্যানার তৈরি করুন। এগুলো আপনার ব্রাউজারেই (localStorage) সংরক্ষিত থাকে — তাই Firebase rules পরিবর্তনের প্রয়োজন নেই।
          </p>
        </div>
        <div className="text-xs font-semibold tabular-nums text-[var(--mut)] shrink-0">
          মোট ব্যানার: {banners.length} • সক্রিয়: {banners.filter((b) => b.enabled).length}
        </div>
      </div>

      {/* Add / Edit Form */}
      <form
        onSubmit={handleSubmit}
        className="rounded-[16px] border border-[var(--bd)] bg-[var(--card)] p-4 sm:p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold m-0">
            {editingId ? 'ব্যানার এডিট করুন' : 'নতুন স্পনসর ব্যানার যোগ করুন'}
          </h3>
          {editingId && (
            <button
              type="button"
              onClick={() => {
                setEditingId(null);
                setForm(EMPTY_FORM);
              }}
              className="text-xs font-semibold text-[#f57c00] cursor-pointer"
            >
              বাতিল করুন
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs font-bold mb-1">Title (শিরোনাম) *</label>
            <input
              type="text"
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="যেমন: মা তারা কম্পিউটার ও জেরক্স সেন্টার"
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Placement (কোথায় দেখাবে)</label>
            <select
              value={form.placement}
              onChange={(e) =>
                setForm((f) => ({ ...f, placement: e.target.value as SponsorPlacement }))
              }
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            >
              <option value="home-top">{PLACEMENT_LABELS['home-top']}</option>
              <option value="below-tools">{PLACEMENT_LABELS['below-tools']}</option>
              <option value="home-bottom">{PLACEMENT_LABELS['home-bottom']}</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold mb-1">Subtitle / বিবরণ</label>
            <input
              type="text"
              value={form.subtitle}
              onChange={(e) => setForm((f) => ({ ...f, subtitle: e.target.value }))}
              placeholder="সংক্ষিপ্ত অফার বা ঠিকানা লিখুন..."
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
          </div>

          <div>
            <label className="block text-xs font-bold mb-1">Target URL (ঐচ্ছিক)</label>
            <input
              type="text"
              value={form.targetUrl}
              onChange={(e) => setForm((f) => ({ ...f, targetUrl: e.target.value }))}
              placeholder="https://example.com বা #contact"
              className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
            />
          </div>

          <div className="grid grid-cols-[1fr_72px] gap-2.5">
            <div>
              <label className="block text-xs font-bold mb-1">Button Label</label>
              <input
                type="text"
                value={form.ctaLabel}
                onChange={(e) => setForm((f) => ({ ...f, ctaLabel: e.target.value }))}
                placeholder="বিস্তারিত দেখুন"
                className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">Color</label>
              <input
                type="color"
                value={form.accentColor}
                onChange={(e) => setForm((f) => ({ ...f, accentColor: e.target.value }))}
                className="w-full h-[38px] p-1 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] cursor-pointer"
              />
            </div>
          </div>
        </div>

        {/* Live Preview */}
        {form.title.trim() && (
          <div className="rounded-xl border border-dashed border-[var(--bd)] bg-[var(--bg)] p-3.5 space-y-1.5">
            <div className="text-[11px] font-semibold text-[var(--mut)]">Live Preview</div>
            <div className="rounded-xl border border-[var(--bd)] bg-[var(--card)] px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="text-[10px] font-semibold text-[var(--mut)]">Sponsored</div>
                <div className="text-sm font-bold text-[var(--tx)] truncate">{form.title}</div>
                {form.subtitle && (
                  <div className="text-xs text-[var(--mut)] truncate">{form.subtitle}</div>
                )}
              </div>
              {form.targetUrl.trim() && isSafeHttpUrl(form.targetUrl) && (
                <span
                  style={{ backgroundColor: form.accentColor || '#0f2a5c' }}
                  className="inline-flex items-center gap-1 px-3.5 py-2 rounded-lg text-white text-xs font-semibold shrink-0"
                >
                  {form.ctaLabel || 'বিস্তারিত দেখুন'}
                  <ExternalLink className="w-3 h-3" />
                </span>
              )}
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-xs sm:text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            {editingId ? 'আপডেট সেভ করুন' : 'ব্যানার যোগ করুন'}
          </button>

          <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
            <input
              type="checkbox"
              checked={form.enabled}
              onChange={(e) => setForm((f) => ({ ...f, enabled: e.target.checked }))}
              className="accent-[#f57c00]"
            />
            সাথে সাথে সক্রিয় রাখুন
          </label>
        </div>

        {error && (
          <div className="rounded-lg px-3 py-2 text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
            {error}
          </div>
        )}
        {savedMsg && (
          <div className="rounded-lg px-3 py-2 text-xs font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border border-emerald-500/30">
            ✓ {savedMsg}
          </div>
        )}
      </form>

      {/* Existing Banners List */}
      <div className="rounded-[16px] border border-[var(--bd)] bg-[var(--card)] overflow-hidden">
        <div className="px-4 py-3 border-b border-[var(--bd)] text-xs font-bold text-[var(--mut)]">
          সংরক্ষিত ব্যানারসমূহ
        </div>

        {banners.length === 0 ? (
          <div className="p-6 text-center text-xs text-[var(--mut)]">
            এখনো কোনো স্পনসর ব্যানার যোগ করা হয়নি। উপরের ফর্ম থেকে প্রথম ব্যানার তৈরি করুন।
          </div>
        ) : (
          <div className="divide-y divide-[var(--bd)]">
            {banners.map((banner) => (
              <div
                key={banner.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className="w-2.5 h-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: banner.accentColor || '#0f2a5c' }}
                    />
                    <span className="text-sm font-bold text-[var(--tx)] truncate">
                      {banner.title}
                    </span>
                    <span className="text-[11px] font-semibold text-[var(--mut)]">
                      ({banner.enabled ? 'সক্রিয়' : 'বন্ধ'})
                    </span>
                  </div>
                  {banner.subtitle && (
                    <div className="text-xs text-[var(--mut)]">{banner.subtitle}</div>
                  )}
                  <div className="text-[11px] text-[var(--mut)]">
                    অবস্থান: {PLACEMENT_LABELS[banner.placement]}
                    {banner.targetUrl ? ` • ${banner.targetUrl}` : ''}
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => handleToggle(banner.id)}
                    title={banner.enabled ? 'বন্ধ করুন' : 'চালু করুন'}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold hover:border-[#f57c00] cursor-pointer"
                  >
                    {banner.enabled ? (
                      <>
                        <EyeOff className="w-3.5 h-3.5" /> Hide
                      </>
                    ) : (
                      <>
                        <Eye className="w-3.5 h-3.5" /> Show
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleEdit(banner)}
                    className="px-2.5 py-1.5 rounded-lg border border-[var(--bd)] bg-[var(--bg)] text-xs font-semibold hover:border-[#f57c00] cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDelete(banner.id)}
                    title="মুছুন"
                    className="p-1.5 rounded-lg border border-[var(--bd)] text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
