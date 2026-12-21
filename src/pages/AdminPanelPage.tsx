import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bell,
  BookOpen,
  Briefcase,
  Check,
  CheckCircle2,
  Copy,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FileSliders,
  Inbox,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings,
  ShieldCheck,
  Trash2,
  Users,
  Wrench,
} from 'lucide-react';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { BLOG_POSTS, TOOLS_CONFIG } from '../config/toolsConfig';
import { PHOTO_SIGNATURE_PRESETS } from '../config/photoPresetsConfig';
import {
  BLOG_BANNER_PRESETS,
  getDefaultBannerPresetKey,
  getPostTypeLabel,
  resolveBlogBannerUrl,
} from '../config/blogBanners';
import { BlogPostType, BlogStep } from '../types/tools';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  BOOTSTRAPPED_ADMIN_EMAILS,
  OperationType,
  db,
  handleFirestoreError,
  isBootstrappedAdminEmail,
} from '../lib/firebase';
import {
  BlogPostWithMeta,
  PhotoPresetWithMeta,
  SiteConfigData,
  SubmissionData,
  useSiteConfig,
} from '../contexts/SiteConfigContext';
import firestoreRulesText from '../../firestore.rules?raw';
import { AdminSponsorsTab } from '../components/AdminSponsorsTab';

interface AdminPanelPageProps {
  onBack: () => void;
}

type AdminTab =
  | 'overview'
  | 'settings'
  | 'tools'
  | 'blogs'
  | 'presets'
  | 'inbox'
  | 'sponsors'
  | 'admins';

interface AdminUserRow {
  uid: string;
  email: string;
  displayName?: string;
  role: 'superadmin' | 'admin';
}

interface AdminEmailRow {
  email: string;
  displayName?: string;
  role: 'superadmin' | 'admin';
}

const SLUG_REGEX = /^[a-zA-Z0-9_\-]+$/;
const EMAIL_REGEX = /^[a-z0-9._%+\-]+@[a-z0-9.\-]+\.[a-z]{2,}$/;

function sanitizeSlug(raw: string): string {
  return raw
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9_\-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

export const AdminPanelPage: React.FC<AdminPanelPageProps> = ({ onBack }) => {
  const {
    siteConfig,
    allToolsForAdmin,
    toolOverridesMap,
    blogPosts,
    allPhotoPresetsForAdmin,
    firebaseReady,
    authReady,
    user,
    isAdmin,
    rulesBlocked,
    adminChecking,
    signInWithGoogle,
    signOutUser,
    refreshPublicConfig,
    recheckAdminSession,
  } = useSiteConfig();

  const [copiedRules, setCopiedRules] = useState(false);
  const [rulesSyncNeeded, setRulesSyncNeeded] = useState(false);

  const [activeTab, setActiveTab] = useState<AdminTab>('overview');
  const [bannerMsg, setBannerMsg] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [busyAction, setBusyAction] = useState<string | null>(null);

  // Admin-fetched collections (bounded reads only inside verified admin session)
  const [adminBlogs, setAdminBlogs] = useState<BlogPostWithMeta[]>([]);
  const [adminPresets, setAdminPresets] = useState<PhotoPresetWithMeta[]>([]);
  const [submissions, setSubmissions] = useState<SubmissionData[]>([]);
  const [adminUsers, setAdminUsers] = useState<AdminUserRow[]>([]);
  const [adminEmails, setAdminEmails] = useState<AdminEmailRow[]>([]);
  const [bootstrapDisabled, setBootstrapDisabled] = useState(false);
  const [loadingAdminData, setLoadingAdminData] = useState(false);

  // 1. Site Config Draft State
  const [configDraft, setConfigDraft] = useState<SiteConfigData>(siteConfig);
  useEffect(() => {
    setConfigDraft(siteConfig);
  }, [siteConfig]);

  // 2. Tools Manager State
  const [toolSearch, setToolSearch] = useState('');
  const [editingToolId, setEditingToolId] = useState<string | null>(null);
  const [toolDraft, setToolDraft] = useState<{
    enabled: boolean;
    title: string;
    subtitle: string;
    isNew: boolean;
    ribbonText: string;
    sortOrder: number;
  } | null>(null);

  // 3. Blog CRUD State
  const [editingBlog, setEditingBlog] = useState<BlogPostWithMeta | null>(null);
  const [isNewBlog, setIsNewBlog] = useState(false);

  // 4. Photo Preset CRUD State
  const [editingPreset, setEditingPreset] = useState<PhotoPresetWithMeta | null>(null);
  const [isNewPreset, setIsNewPreset] = useState(false);

  // 5. Inbox Filter State
  const [inboxFilter, setInboxFilter] = useState<'all' | 'new' | 'reviewed' | 'resolved'>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  // 6. Admins Add Forms (Email-first + UID fallback)
  const [newEmailOnly, setNewEmailOnly] = useState('');
  const [newEmailName, setNewEmailName] = useState('');
  const [newEmailRole, setNewEmailRole] = useState<'superadmin' | 'admin'>('superadmin');
  const [newAdminUid, setNewAdminUid] = useState('');
  const [newAdminEmail, setNewAdminEmail] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminRole, setNewAdminRole] = useState<'admin' | 'superadmin'>('admin');

  const showToast = (type: 'ok' | 'err', text: string) => {
    setBannerMsg({ type, text });
    window.setTimeout(() => {
      setBannerMsg((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  };

  const copyRulesToClipboard = async () => {
    try {
      await navigator.clipboard.writeText(firestoreRulesText);
      setCopiedRules(true);
      showToast(
        'ok',
        'নতুন Firestore Rules কপি হয়েছে! এবার Firebase Console → Rules-এ পেস্ট করে Publish করুন।'
      );
      window.setTimeout(() => setCopiedRules(false), 3000);
    } catch {
      showToast('err', 'কপি করা যায়নি — অনুগ্রহ করে Overview ট্যাব থেকে আবার চেষ্টা করুন।');
    }
  };

  const [fatalError, setFatalError] = useState<Error | null>(null);

  if (fatalError) {
    throw fatalError;
  }

  const runAdminOp = async <T,>(
    op: OperationType,
    path: string,
    fn: () => Promise<T>
  ): Promise<T> => {
    try {
      return await fn();
    } catch (err) {
      handleFirestoreError(err, op, path);
    }
  };

  const loadAdminCollections = useCallback(async () => {
    if (!db || !isAdmin) return;
    const firestore = db;
    setLoadingAdminData(true);
    setFatalError(null);
    try {
      const [blogsSnap, presetsSnap, subsSnap, adminsSnap, emailsSnap, bootSnap] =
        await Promise.all([
          runAdminOp(OperationType.LIST, 'blogPosts', () =>
            getDocs(query(collection(firestore, 'blogPosts'), limit(50)))
          ),
          runAdminOp(OperationType.LIST, 'photoPresets', () =>
            getDocs(query(collection(firestore, 'photoPresets'), limit(50)))
          ),
          runAdminOp(OperationType.LIST, 'submissions', () =>
            getDocs(
              query(
                collection(firestore, 'submissions'),
                orderBy('createdAt', 'desc'),
                limit(50)
              )
            )
          ),
          runAdminOp(OperationType.LIST, 'admins', () =>
            getDocs(query(collection(firestore, 'admins'), limit(50)))
          ),
          runAdminOp(OperationType.LIST, 'adminEmails', () =>
            getDocs(query(collection(firestore, 'adminEmails'), limit(50)))
          ),
          runAdminOp(OperationType.GET, 'adminSettings/bootstrap', () =>
            getDoc(doc(firestore, 'adminSettings', 'bootstrap'))
          ),
        ]);

      const bMap = new Map<string, BlogPostWithMeta>();
      BLOG_POSTS.forEach((p) => bMap.set(p.id, { ...p, published: true, isFromFirestore: false }));
      blogsSnap.forEach((d) => {
        const data = d.data() as BlogPostWithMeta;
        if (data?.id) bMap.set(data.id, { ...data, isFromFirestore: true });
      });
      setAdminBlogs(Array.from(bMap.values()));

      const pMap = new Map<string, PhotoPresetWithMeta>();
      PHOTO_SIGNATURE_PRESETS.forEach((p) =>
        pMap.set(p.id, { ...p, enabled: true, isFromFirestore: false })
      );
      presetsSnap.forEach((d) => {
        const data = d.data() as PhotoPresetWithMeta;
        if (data?.id) pMap.set(data.id, { ...data, isFromFirestore: true });
      });
      setAdminPresets(Array.from(pMap.values()));

      const subs: SubmissionData[] = [];
      const notes: Record<string, string> = {};
      subsSnap.forEach((d) => {
        const data = d.data() as Omit<SubmissionData, 'id'>;
        subs.push({ id: d.id, ...data });
        notes[d.id] = data.adminNote || '';
      });
      setSubmissions(subs);
      setNoteDrafts(notes);

      const admList: AdminUserRow[] = [];
      adminsSnap.forEach((d) => {
        const data = d.data() as AdminUserRow;
        if (data?.uid) admList.push(data);
      });
      setAdminUsers(admList);

      const emailList: AdminEmailRow[] = [];
      emailsSnap.forEach((d) => {
        const data = d.data() as AdminEmailRow;
        if (data?.email) emailList.push(data);
      });
      setAdminEmails(emailList);
      setBootstrapDisabled(bootSnap.exists());
    } catch (err) {
      setFatalError(err instanceof Error ? err : new Error(String(err)));
    } finally {
      setLoadingAdminData(false);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (isAdmin && !rulesBlocked) {
      void loadAdminCollections();
    }
  }, [isAdmin, rulesBlocked, loadAdminCollections]);

  const handleSaveSiteConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user) return;
    setBusyAction('save-config');
    try {
      const payload = {
        tickerText: (configDraft.tickerText.trim() || 'Kaajer Tools').slice(0, 400),
        noticeBanner: configDraft.noticeBanner.trim().slice(0, 400),
        noticeEnabled: Boolean(configDraft.noticeEnabled),
        whatsappNumber: configDraft.whatsappNumber.trim().slice(0, 40),
        helpdeskEmail: configDraft.helpdeskEmail.trim().slice(0, 120),
        heroTitle: (configDraft.heroTitle.trim() || 'আপনার সমস্যার').slice(0, 120),
        heroHighlight: (configDraft.heroHighlight.trim() || 'একমাত্র সমাধান').slice(0, 120),
        heroSubtitle: (configDraft.heroSubtitle.trim() || 'সব এক জায়গায়, সম্পূর্ণ ব্রাউজারে।').slice(
          0,
          300
        ),
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      };
      await setDoc(doc(db, 'siteConfig', 'main'), payload);
      await refreshPublicConfig();
      showToast('ok', 'Site settings ও Ticker সফলভাবে সেভ হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'siteConfig/main');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveToolOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user || !editingToolId || !toolDraft) return;
    setBusyAction(`tool-${editingToolId}`);
    const path = `toolOverrides/${editingToolId}`;
    try {
      await setDoc(doc(db, 'toolOverrides', editingToolId), {
        toolId: editingToolId,
        enabled: Boolean(toolDraft.enabled),
        title: toolDraft.title.trim().slice(0, 120) || editingToolId,
        subtitle: toolDraft.subtitle.trim().slice(0, 240) || 'Browser tool',
        isNew: Boolean(toolDraft.isNew),
        ribbonText: toolDraft.ribbonText.trim().slice(0, 24),
        sortOrder: Math.max(0, Math.min(1000, Math.round(Number(toolDraft.sortOrder) || 1))),
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      await refreshPublicConfig();
      setEditingToolId(null);
      setToolDraft(null);
      showToast('ok', `Tool "${editingToolId}" আপডেট হয়েছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleToolQuick = async (toolId: string) => {
    if (!db || !user) return;
    const current = allToolsForAdmin.find((t) => t.id === toolId);
    if (!current) return;
    setBusyAction(`toggle-${toolId}`);
    const path = `toolOverrides/${toolId}`;
    try {
      await setDoc(doc(db, 'toolOverrides', toolId), {
        toolId,
        enabled: !current.enabled,
        title: current.title.slice(0, 120),
        subtitle: current.subtitle.slice(0, 240),
        isNew: Boolean(current.isNew),
        ribbonText: (current.ribbonText || '').slice(0, 24),
        sortOrder: Math.max(0, Math.min(1000, current.sortOrder)),
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      await refreshPublicConfig();
      showToast('ok', `${current.title} এখন ${!current.enabled ? 'Enabled' : 'Hidden'}।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleResetToolOverride = async (toolId: string) => {
    if (!db) return;
    setBusyAction(`reset-${toolId}`);
    const path = `toolOverrides/${toolId}`;
    try {
      await deleteDoc(doc(db, 'toolOverrides', toolId));
      await refreshPublicConfig();
      setEditingToolId(null);
      setToolDraft(null);
      showToast('ok', `"${toolId}" ডিফল্ট সেটিংসে ফিরে গেছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSaveBlog = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user || !editingBlog) return;
    const slug = sanitizeSlug(editingBlog.id);
    if (!slug || slug.length < 2 || !SLUG_REGEX.test(slug)) {
      showToast('err', 'Post ID কেবল ইংরেজি অক্ষর, সংখ্যা ও হাইফেন (-) দিয়ে দিন।');
      return;
    }
    const cleanSteps: BlogStep[] = editingBlog.steps
      .slice(0, 15)
      .map((st) => {
        const base: BlogStep = {
          heading: st.heading.trim().slice(0, 200) || 'Step',
          body: st.body.trim().slice(0, 2000) || 'Details',
        };
        if (st.highlight && (st.highlight.title.trim() || st.highlight.body.trim())) {
          base.highlight = {
            title: st.highlight.title.trim().slice(0, 150),
            body: st.highlight.body.trim().slice(0, 600),
          };
        }
        return base;
      });
    if (cleanSteps.length === 0) {
      showToast('err', 'কমপক্ষে ১টি Step যোগ করুন।');
      return;
    }

    const postType: BlogPostType = editingBlog.postType || 'guide';
    const rawBanner = (editingBlog.bannerUrl || '').trim().slice(0, 500);
    const validBanner =
      rawBanner === '' ||
      rawBanner.startsWith('preset:') ||
      rawBanner.startsWith('/assets/') ||
      rawBanner.startsWith('/src/assets/') ||
      rawBanner.startsWith('https://') ||
      rawBanner.startsWith('http://')
        ? rawBanner
        : '';
    if (rawBanner && !validBanner) {
      showToast('err', 'Banner URL অবশ্যই https:// বা একটি প্রিসেট হতে হবে।');
      return;
    }

    const rawOfficial = (editingBlog.officialLink || '').trim().slice(0, 500);
    if (rawOfficial && !rawOfficial.startsWith('https://') && !rawOfficial.startsWith('http://')) {
      showToast('err', 'Official Link অবশ্যই https:// বা http:// দিয়ে শুরু হতে হবে।');
      return;
    }

    setBusyAction('save-blog');
    const path = `blogPosts/${slug}`;
    try {
      const existsInFirestore = editingBlog.isFromFirestore && !isNewBlog;
      const sharedFields = {
        title: editingBlog.title.trim().slice(0, 200),
        category: editingBlog.category.trim().slice(0, 60) || 'গাইড',
        date: editingBlog.date.trim().slice(0, 40) || 'Dec 2026',
        readTime: editingBlog.readTime.trim().slice(0, 30) || '4 min read',
        views: Math.max(0, Math.round(Number(editingBlog.views) || 0)),
        thumbColor: editingBlog.thumbColor.trim().slice(0, 24) || '#0f2a5c',
        excerpt: editingBlog.excerpt.trim().slice(0, 600),
        steps: cleanSteps,
        published: Boolean(editingBlog.published),
        postType,
        bannerUrl: validBanner || getDefaultBannerPresetKey(postType),
        organization: (editingBlog.organization || '').trim().slice(0, 120),
        vacancy: (editingBlog.vacancy || '').trim().slice(0, 80),
        lastDate: (editingBlog.lastDate || '').trim().slice(0, 60),
        officialLink: rawOfficial,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      };

      if (existsInFirestore && editingBlog.createdAt) {
        await updateDoc(doc(db, 'blogPosts', slug), sharedFields);
      } else {
        await setDoc(doc(db, 'blogPosts', slug), {
          id: slug,
          ...sharedFields,
          createdAt: serverTimestamp(),
        });
      }
      await Promise.all([loadAdminCollections(), refreshPublicConfig()]);
      setEditingBlog(null);
      setIsNewBlog(false);
      showToast('ok', 'ব্লগ / আপডেট সফলভাবে সেভ হয়েছে।');
    } catch (err) {
      if (String(err).toLowerCase().includes('permission')) {
        setRulesSyncNeeded(true);
        showToast(
          'err',
          'নতুন ব্যানার ও জব ফিল্ড সেভ করতে উপরের "Copy Rules" বাটনে ক্লিক করে Firebase Console-এ Publish করুন।'
        );
      }
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteBlog = async (postId: string) => {
    if (!db) return;
    setBusyAction(`del-blog-${postId}`);
    const path = `blogPosts/${postId}`;
    try {
      await deleteDoc(doc(db, 'blogPosts', postId));
      await Promise.all([loadAdminCollections(), refreshPublicConfig()]);
      showToast('ok', `"${postId}" Firestore থেকে মুছে ফেলা হয়েছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleSavePreset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user || !editingPreset) return;
    const slug = sanitizeSlug(editingPreset.id);
    if (!slug || slug.length < 2 || !SLUG_REGEX.test(slug)) {
      showToast('err', 'Preset ID কেবল ইংরেজি অক্ষর, সংখ্যা ও হাইফেন (-) দিয়ে দিন।');
      return;
    }
    const minKB = Math.max(1, Math.min(5000, Math.round(Number(editingPreset.minKB) || 10)));
    const maxKB = Math.max(minKB, Math.min(10000, Math.round(Number(editingPreset.maxKB) || minKB)));
    const widthPx = Math.max(16, Math.min(6000, Math.round(Number(editingPreset.widthPx) || 200)));
    const heightPx = Math.max(16, Math.min(6000, Math.round(Number(editingPreset.heightPx) || 200)));

    setBusyAction('save-preset');
    const path = `photoPresets/${slug}`;
    try {
      await setDoc(doc(db, 'photoPresets', slug), {
        id: slug,
        name: editingPreset.name.trim().slice(0, 120) || slug,
        bnName: editingPreset.bnName.trim().slice(0, 140) || slug,
        category: editingPreset.category,
        widthPx,
        heightPx,
        minKB,
        maxKB,
        format: editingPreset.format,
        isCustom: Boolean(editingPreset.isCustom),
        enabled: Boolean(editingPreset.enabled),
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });
      await Promise.all([loadAdminCollections(), refreshPublicConfig()]);
      setEditingPreset(null);
      setIsNewPreset(false);
      showToast('ok', 'Photo Preset সফলভাবে সেভ হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeletePreset = async (presetId: string) => {
    if (!db) return;
    setBusyAction(`del-preset-${presetId}`);
    const path = `photoPresets/${presetId}`;
    try {
      await deleteDoc(doc(db, 'photoPresets', presetId));
      await Promise.all([loadAdminCollections(), refreshPublicConfig()]);
      showToast('ok', `Preset "${presetId}" Firestore থেকে মুছে ফেলা হয়েছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleUpdateSubmission = async (
    subId: string,
    status: 'new' | 'reviewed' | 'resolved'
  ) => {
    if (!db) return;
    setBusyAction(`sub-${subId}`);
    const path = `submissions/${subId}`;
    try {
      await updateDoc(doc(db, 'submissions', subId), {
        status,
        adminNote: (noteDrafts[subId] || '').trim().slice(0, 500),
        updatedAt: serverTimestamp(),
      });
      await loadAdminCollections();
      showToast('ok', `Submission status "${status}" করা হয়েছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleDeleteSubmission = async (subId: string) => {
    if (!db) return;
    setBusyAction(`del-sub-${subId}`);
    const path = `submissions/${subId}`;
    try {
      await deleteDoc(doc(db, 'submissions', subId));
      await loadAdminCollections();
      showToast('ok', 'বার্তাটি মুছে ফেলা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddAdminEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db || !user) return;
    const emailLower = newEmailOnly.trim().toLowerCase();
    if (!EMAIL_REGEX.test(emailLower) || emailLower.length > 160) {
      showToast('err', 'সঠিক Gmail / Google Email ঠিকানা লিখুন।');
      return;
    }
    setBusyAction('add-admin-email');
    const path = `adminEmails/${emailLower}`;
    try {
      await setDoc(doc(db, 'adminEmails', emailLower), {
        email: emailLower,
        displayName: newEmailName.trim().slice(0, 100),
        role: newEmailRole,
        addedBy: user.uid,
        createdAt: serverTimestamp(),
      });
      setNewEmailOnly('');
      setNewEmailName('');
      await loadAdminCollections();
      showToast(
        'ok',
        `${emailLower} এখন Admin হিসেবে যুক্ত হয়েছে! এই Gmail দিয়ে লগইন করলে সরাসরি প্যানেল খুলবে।`
      );
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveAdminEmail = async (emailLower: string) => {
    if (!db || user?.email?.toLowerCase() === emailLower) return;
    setBusyAction(`del-email-${emailLower}`);
    const path = `adminEmails/${emailLower}`;
    try {
      await deleteDoc(doc(db, 'adminEmails', emailLower));
      await loadAdminCollections();
      showToast('ok', `${emailLower}-এর অ্যাডমিন অ্যাক্সেস সরানো হয়েছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleToggleBootstrapFallback = async () => {
    if (!db || !user) return;
    const hasOtherSuperAdmin = adminEmails.some(
      (a) => a.role === 'superadmin' && !isBootstrappedAdminEmail(a.email)
    );
    if (!bootstrapDisabled && !hasOtherSuperAdmin) {
      showToast(
        'err',
        `ডিফল্ট ${BOOTSTRAPPED_ADMIN_EMAIL} বন্ধ করার আগে নিচে কমপক্ষে ১টি নতুন Super Admin Gmail যোগ করুন।`
      );
      return;
    }
    setBusyAction('toggle-bootstrap');
    const path = 'adminSettings/bootstrap';
    try {
      if (bootstrapDisabled) {
        await deleteDoc(doc(db, 'adminSettings', 'bootstrap'));
        showToast('ok', `ডিফল্ট ${BOOTSTRAPPED_ADMIN_EMAIL} আবার সক্রিয় করা হয়েছে।`);
      } else {
        await setDoc(doc(db, 'adminSettings', 'bootstrap'), {
          disabled: true,
          updatedAt: serverTimestamp(),
          updatedBy: user.uid,
        });
        showToast(
          'ok',
          `ডিফল্ট ${BOOTSTRAPPED_ADMIN_EMAIL} বন্ধ করা হয়েছে। এখন আপনার নতুন Admin Gmail ব্যবহার করুন।`
        );
      }
      await loadAdminCollections();
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleAddAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!db) return;
    const uid = newAdminUid.trim();
    const email = newAdminEmail.trim();
    if (!SLUG_REGEX.test(uid) || uid.length < 3 || uid.length > 128) {
      showToast('err', 'সঠিক Firebase Auth UID দিন।');
      return;
    }
    if (!email || email.length < 5) {
      showToast('err', 'সঠিক Google Email দিন।');
      return;
    }
    setBusyAction('add-admin');
    const path = `admins/${uid}`;
    try {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email: email.slice(0, 160),
        displayName: newAdminName.trim().slice(0, 100),
        role: newAdminRole,
        createdAt: serverTimestamp(),
      });
      setNewAdminUid('');
      setNewAdminEmail('');
      setNewAdminName('');
      await loadAdminCollections();
      showToast('ok', `নতুন Admin (${email}) যুক্ত হয়েছে।`);
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleRemoveAdmin = async (uid: string) => {
    if (!db || uid === user?.uid) return;
    setBusyAction(`del-admin-${uid}`);
    const path = `admins/${uid}`;
    try {
      await deleteDoc(doc(db, 'admins', uid));
      await loadAdminCollections();
      showToast('ok', 'Admin অ্যাক্সেস বাতিল করা হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, path);
    } finally {
      setBusyAction(null);
    }
  };

  const handleExplicitSyncDefaults = async () => {
    if (!db || !user) return;
    setBusyAction('sync-defaults');
    try {
      // Explicit admin action to sync default siteConfig + up to 5 presets + 6 blog posts
      await setDoc(doc(db, 'siteConfig', 'main'), {
        ...siteConfig,
        updatedAt: serverTimestamp(),
        updatedBy: user.uid,
      });

      const presetsToSeed = PHOTO_SIGNATURE_PRESETS.filter(
        (p) => !adminPresets.find((ap) => ap.id === p.id && ap.isFromFirestore)
      ).slice(0, 6);
      for (const preset of presetsToSeed) {
        await setDoc(doc(db, 'photoPresets', preset.id), {
          id: preset.id,
          name: preset.name,
          bnName: preset.bnName,
          category: preset.category,
          widthPx: preset.widthPx,
          heightPx: preset.heightPx,
          minKB: preset.minKB,
          maxKB: preset.maxKB,
          format: preset.format,
          isCustom: Boolean(preset.isCustom),
          enabled: true,
          updatedAt: serverTimestamp(),
          updatedBy: user.uid,
        });
      }

      const blogsToSeed = BLOG_POSTS.filter(
        (b) => !adminBlogs.find((ab) => ab.id === b.id && ab.isFromFirestore)
      ).slice(0, 6);
      for (const post of blogsToSeed) {
        await setDoc(doc(db, 'blogPosts', post.id), {
          id: post.id,
          title: post.title,
          category: post.category,
          date: post.date,
          readTime: post.readTime,
          views: post.views,
          thumbColor: post.thumbColor,
          excerpt: post.excerpt,
          steps: post.steps,
          published: true,
          postType: post.postType || 'guide',
          bannerUrl: post.bannerUrl || getDefaultBannerPresetKey(post.postType),
          organization: post.organization || '',
          vacancy: post.vacancy || '',
          lastDate: post.lastDate || '',
          officialLink: post.officialLink || '',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
          updatedBy: user.uid,
        });
      }

      await Promise.all([loadAdminCollections(), refreshPublicConfig()]);
      showToast('ok', 'ডিফল্ট Site Config, Presets ও Blog Guides Firestore-এ সিঙ্ক হয়েছে।');
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'sync-defaults');
    } finally {
      setBusyAction(null);
    }
  };

  const filteredTools = useMemo(() => {
    const q = toolSearch.trim().toLowerCase();
    if (!q) return allToolsForAdmin;
    return allToolsForAdmin.filter(
      (t) =>
        t.id.toLowerCase().includes(q) ||
        t.title.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        t.group.toLowerCase().includes(q)
    );
  }, [allToolsForAdmin, toolSearch]);

  const filteredSubmissions = useMemo(() => {
    if (inboxFilter === 'all') return submissions;
    return submissions.filter((s) => s.status === inboxFilter);
  }, [submissions, inboxFilter]);

  const newSubmissionsCount = useMemo(
    () => submissions.filter((s) => s.status === 'new').length,
    [submissions]
  );

  // ==========================
  // SETUP / AUTH GATES
  // ==========================
  if (authReady && !firebaseReady) {
    return (
      <div className="max-w-2xl mx-auto space-y-5">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold border border-[var(--bd)] bg-[var(--card)] hover:border-[#f57c00] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Kaajer Tools
        </button>

        <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[20px] p-6 sm:p-7 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-[#0f2a5c] text-[#ffb347] grid place-items-center shrink-0">
              <Database className="w-5 h-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold m-0">Admin Panel Setup Required</h1>
              <p className="text-xs text-[var(--mut)] m-0">
                Project ID: <span className="font-mono font-semibold">kaajertools</span>
              </p>
            </div>
          </div>

          <div className="rounded-[14px] border border-amber-500/35 bg-amber-500/10 p-4 text-sm space-y-2">
            <div className="font-bold">
              Firebase Web API Key (<code className="font-mono">VITE_FIREBASE_API_KEY</code>) এখনো সেট করা নেই।
            </div>
            <p className="text-xs text-[var(--mut)] m-0 leading-relaxed">
              আপনার পেস্ট করা <code className="font-mono">firebaseConfig</code>-এ <code className="font-mono">apiKey</code> লাইনটি ছিল না। নিচের ধাপ দুটি সম্পন্ন করলেই অ্যাডমিন প্যানেল চালু হয়ে যাবে:
            </p>
          </div>

          <ol className="text-sm space-y-2.5 pl-5 m-0 leading-relaxed">
            <li>
              <strong>Vercel / Local <code className="font-mono">.env.local</code>:</strong> আপনার Firebase Console → Project Settings → General → <code className="font-mono">apiKey</code> মানটি <code className="font-mono font-bold">VITE_FIREBASE_API_KEY</code> নামে যোগ করুন।
            </li>
            <li>
              <strong>Firestore Rules:</strong> প্রজেক্টের <code className="font-mono">firestore.rules</code> ফাইলটি Firebase Console → Firestore → Rules-এ পেস্ট করে Publish করুন (অথবা <code className="font-mono">firebase deploy --only firestore:rules</code> চালান)।
            </li>
          </ol>

          <p className="text-xs text-[var(--mut)] m-0">
            * অন্যান্য সব পাবলিক টুল (Card Crop, Photo+Signature, PDF Tools) কোনো Firebase ছাড়াই সম্পূর্ণ অফলাইনে চলতে থাকবে।
          </p>
        </div>
      </div>
    );
  }

  if (!authReady || adminChecking) {
    return (
      <div className="max-w-xl mx-auto bg-[var(--card)] border border-[var(--bd)] rounded-[20px] p-8 text-center space-y-3">
        <RefreshCw className="w-6 h-6 mx-auto text-[#f57c00] animate-spin" />
        <div className="text-sm font-bold">অ্যাডমিন সেশন যাচাই হচ্ছে...</div>
      </div>
    );
  }

  if (!user) {
    return (
      <div className="max-w-lg mx-auto space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold border border-[var(--bd)] bg-[var(--card)] hover:border-[#f57c00] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-7 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-[16px] bg-[#0f2a5c] text-[#ffb347] grid place-items-center">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <h1 className="text-2xl font-bold m-0 mb-1">Kaajer Tools Admin Panel</h1>
            <p className="text-sm text-[var(--mut)] m-0">
              টুলস, নোটিস টিকার, ব্লগ গাইড এবং ইউজার ফিডব্যাক পরিচালনা করতে অনুমোদিত Google অ্যাকাউন্ট দিয়ে সাইন-ইন করুন।
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              void signInWithGoogle().catch((err) => {
                const rawMsg = err instanceof Error ? err.message : 'Sign-in failed';
                const code =
                  err && typeof err === 'object' && 'code' in err
                    ? String((err as { code?: unknown }).code || '')
                    : '';
                if (code === 'auth/popup-blocked' || rawMsg.includes('popup-blocked')) {
                  showToast(
                    'err',
                    'ব্রাউজার পপ-আপ ব্লক করেছে (auth/popup-blocked)। অ্যাড্রেস বার থেকে Pop-up Allow করুন অথবা নিচের "নতুন ট্যাবে খুলুন" বাটনটি ব্যবহার করুন।'
                  );
                } else if (
                  code === 'auth/popup-closed-by-user' ||
                  rawMsg.includes('popup-closed-by-user')
                ) {
                  showToast('err', 'লগইন পপ-আপ বন্ধ করা হয়েছে। আবার চেষ্টা করুন।');
                } else if (
                  code === 'auth/unauthorized-domain' ||
                  rawMsg.includes('unauthorized-domain')
                ) {
                  showToast(
                    'err',
                    'এই ডোমেইনটি Firebase Console → Authentication → Authorized Domains-এ যোগ করা নেই।'
                  );
                } else {
                  showToast('err', rawMsg);
                }
              });
            }}
            className="w-full rounded-[12px] py-3 px-5 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer transition-colors"
          >
            Sign in with Google / গুগল দিয়ে লগইন করুন
          </button>

          <a
            href={typeof window !== 'undefined' ? window.location.href : '#admin'}
            target="_blank"
            rel="noopener noreferrer"
            className="w-full inline-flex items-center justify-center gap-2 rounded-[12px] py-2.5 px-4 text-xs sm:text-sm font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] text-[var(--tx)] transition-colors"
          >
            <ExternalLink className="w-4 h-4 text-[#f57c00]" />
            নতুন ট্যাবে খুলে লগইন করুন (Popup Block হলে)
          </a>

          {bannerMsg && (
            <div className="rounded-[10px] p-3 text-xs font-semibold bg-rose-500/15 text-rose-700 dark:text-rose-300 border border-rose-500/30">
              {bannerMsg.text}
            </div>
          )}

          <p className="text-[11px] text-[var(--mut)] m-0 leading-relaxed">
            অনুমোদিত Admin Gmail দিয়ে সাইন-ইন করুন:
            <br />
            <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAILS.join(' • ')}</span>
          </p>
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    return (
      <div className="max-w-lg mx-auto space-y-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold border border-[var(--bd)] bg-[var(--card)] hover:border-[#f57c00] cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          Back to Home
        </button>

        <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-7 text-center space-y-4">
          <div className="w-12 h-12 mx-auto rounded-[14px] bg-rose-500/15 text-rose-600 dark:text-rose-400 grid place-items-center">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold m-0 mb-1">অনুমতি নেই / Access Denied</h1>
            <p className="text-sm text-[var(--mut)] m-0">
              আপনি বর্তমানে <span className="font-mono font-bold text-[var(--tx)]">{user.email}</span> দিয়ে লগইন আছেন। এই অ্যাকাউন্টে অ্যাডমিন অ্যাক্সেস নেই।
            </p>
          </div>
          <div className="text-xs text-[var(--mut)] bg-[var(--bg)] border border-[var(--bd)] rounded-[12px] p-3 font-mono break-all">
            UID: {user.uid}
          </div>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Sign Out & Switch Account
          </button>
        </div>
      </div>
    );
  }

  if (isAdmin && rulesBlocked) {
    const handleCopyRules = async () => {
      try {
        await navigator.clipboard.writeText(firestoreRulesText);
        setCopiedRules(true);
        window.setTimeout(() => setCopiedRules(false), 3000);
      } catch {
        showToast('err', 'Clipboard copy failed — অনুগ্রহ করে প্রজেক্টের firestore.rules ফাইলটি কপি করুন।');
      }
    };

    return (
      <div className="max-w-3xl mx-auto space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-sm font-semibold border border-[var(--bd)] bg-[var(--card)] hover:border-[#f57c00] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Home
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--card)] hover:border-rose-500 cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out ({user.email})
          </button>
        </div>

        <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[22px] p-6 sm:p-7 space-y-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-[12px] bg-[#f57c00]/15 text-[#f57c00] grid place-items-center shrink-0">
              <ShieldCheck className="w-6 h-6" />
            </div>
            <div>
              <h1 className="text-xl font-bold m-0">
                Firestore Rules Publish করুন (১ মিনিটের কাজ)
              </h1>
              <p className="text-xs text-[var(--mut)] m-0">
                আপনার Google লগইন সফল হয়েছে (<span className="font-mono">{user.email}</span>), কিন্তু Firebase Console-এ এখনো নতুন <code className="font-mono">firestore.rules</code> পাবলিশ করা হয়নি।
              </p>
            </div>
          </div>

          <ol className="text-sm space-y-2 pl-5 m-0 leading-relaxed">
            <li>
              নিচের <strong>Copy Firestore Rules</strong> বাটনে ক্লিক করে সম্পূর্ণ রুলস কপি করুন।
            </li>
            <li>
              <a
                href="https://console.firebase.google.com/project/kaajertools/firestore/rules"
                target="_blank"
                rel="noreferrer"
                className="font-bold text-[#f57c00] underline"
              >
                Firebase Console → Firestore → Rules
              </a>{' '}
              খুলে আগের রুলস মুছে নতুন রুলস পেস্ট করুন এবং <strong>Publish</strong> বাটনে ক্লিক করুন।
            </li>
            <li>
              পাবলিশ হয়ে গেলে নিচের <strong>I Published Rules — Retry</strong> বাটনে ক্লিক করুন।
            </li>
          </ol>

          <div className="flex flex-wrap gap-2.5">
            <button
              type="button"
              onClick={() => void handleCopyRules()}
              className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
            >
              {copiedRules ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copiedRules ? 'Copied firestore.rules!' : 'Copy Firestore Rules'}
            </button>

            <button
              type="button"
              onClick={() => {
                void recheckAdminSession().then(() => refreshPublicConfig());
              }}
              className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2.5 text-sm font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
            >
              <RefreshCw className="w-4 h-4" />
              I Published Rules — Retry
            </button>
          </div>

          <pre className="max-h-60 overflow-auto rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-3 text-[11px] font-mono leading-relaxed m-0">
            {firestoreRulesText}
          </pre>
        </div>
      </div>
    );
  }

  const navTabs: { id: AdminTab; label: string; icon: React.ReactNode; badge?: number }[] = [
    { id: 'overview', label: 'Overview', icon: <LayoutDashboard className="w-4 h-4" /> },
    { id: 'settings', label: 'Site & Ticker', icon: <Settings className="w-4 h-4" /> },
    { id: 'tools', label: 'Tools Manager', icon: <Wrench className="w-4 h-4" /> },
    { id: 'blogs', label: 'Blog & Guides', icon: <BookOpen className="w-4 h-4" /> },
    { id: 'presets', label: 'Photo Presets', icon: <FileSliders className="w-4 h-4" /> },
    {
      id: 'inbox',
      label: 'Inbox & Feedback',
      icon: <Inbox className="w-4 h-4" />,
      badge: newSubmissionsCount > 0 ? newSubmissionsCount : undefined,
    },
    { id: 'sponsors', label: 'Sponsors & Ads', icon: <Megaphone className="w-4 h-4" /> },
    { id: 'admins', label: 'Admins (RBAC)', icon: <Users className="w-4 h-4" /> },
  ];

  const activeTabLabel = navTabs.find((t) => t.id === activeTab)?.label || 'Overview';

  return (
    <div className="space-y-4">
      {/* Top Contextual Bar (3_saas_dashboard Top Bar Contract) */}
      <div className="bg-[var(--card)] border border-[var(--bd)] rounded-[16px] px-4 py-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Public Site
          </button>
          <div className="text-xs sm:text-sm text-[var(--mut)] truncate">
            <span>Kaajer Tools</span>
            <span className="mx-1.5">/</span>
            <span>Admin Panel</span>
            <span className="mx-1.5">/</span>
            <span className="font-bold text-[var(--tx)]">{activeTabLabel}</span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <span className="hidden md:inline-block text-xs font-mono text-[var(--mut)] px-2.5 py-1 rounded-md bg-[var(--bg)] border border-[var(--bd)]">
            {user.email}
          </span>
          <button
            type="button"
            onClick={() => void copyRulesToClipboard()}
            className="inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer whitespace-nowrap shrink-0"
            title="Copy updated firestore.rules"
          >
            {copiedRules ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedRules ? 'Copied Rules' : 'Copy Rules'}
          </button>
          <button
            type="button"
            onClick={() => void Promise.all([loadAdminCollections(), refreshPublicConfig()])}
            disabled={loadingAdminData}
            className="inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-bold border border-[var(--bd)] bg-[var(--bg)] hover:border-[#f57c00] cursor-pointer whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingAdminData ? 'animate-spin' : ''}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={() => void signOutUser()}
            className="inline-flex items-center gap-1.5 rounded-[9px] px-3 py-1.5 text-xs font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </div>

      {rulesSyncNeeded && (
        <div className="rounded-[14px] border border-amber-500/40 bg-amber-500/10 p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="text-xs sm:text-sm space-y-0.5">
            <div className="font-bold text-[var(--tx)]">
              Firebase Console-এ আপডেটেড Rules Publish করা দরকার
            </div>
            <div className="text-[var(--mut)]">
              ১) <strong>Copy Rules</strong> চাপুন → ২) <strong>Open Firebase Rules Console</strong> খুলে আগের রুলস বদলে পেস্ট ও <strong>Publish</strong> করুন → ৩) আবার Save করুন।
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void copyRulesToClipboard()}
              className="inline-flex items-center gap-1.5 rounded-[9px] px-3.5 py-2 text-xs font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
            >
              {copiedRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copiedRules ? 'Copied!' : 'Copy Firestore Rules'}
            </button>
            <a
              href="https://console.firebase.google.com/project/kaajertools/firestore/rules"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-[9px] px-3.5 py-2 text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white"
            >
              Open Firebase Rules Console →
            </a>
            <button
              type="button"
              onClick={() => setRulesSyncNeeded(false)}
              className="text-xs font-semibold text-[var(--mut)] hover:text-[var(--tx)] px-2 py-1 cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {bannerMsg && (
        <div
          className={`rounded-[12px] px-4 py-2.5 text-sm font-semibold flex items-center gap-2 border ${
            bannerMsg.type === 'ok'
              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 border-emerald-500/30'
              : 'bg-rose-500/15 text-rose-700 dark:text-rose-300 border-rose-500/30'
          }`}
        >
          <CheckCircle2 className="w-4 h-4 shrink-0" />
          <span>{bannerMsg.text}</span>
        </div>
      )}

      {/* Workspace Canvas: Sidebar (240px) + Main Content */}
      <div className="grid grid-cols-1 lg:grid-cols-[240px_1fr] gap-4 items-start">
        <aside className="bg-[var(--card)] border border-[var(--bd)] rounded-[16px] p-2 lg:sticky lg:top-20">
          <div className="flex lg:flex-col gap-1 overflow-x-auto pb-1 lg:pb-0">
            {navTabs.map((tab) => {
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-[10px] text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                      : 'text-[var(--tx)] hover:bg-[var(--bg)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5">
                    {tab.icon}
                    {tab.label}
                  </span>
                  {typeof tab.badge === 'number' && (
                    <span className="tabular-nums px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#f57c00] text-white">
                      {tab.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Viewport */}
        <section className="bg-[var(--card)] border border-[var(--bd)] rounded-[16px] p-4 sm:p-6 space-y-5 min-w-0">
          {/* ================= OVERVIEW ================= */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bd)] pb-4">
                <div>
                  <h1 className="text-xl font-bold m-0">Admin Overview / অ্যাডমিন ড্যাশবোর্ড</h1>
                  <p className="text-xs text-[var(--mut)] m-0 mt-0.5">
                    প্রজেক্ট: <span className="font-mono font-semibold">kaajertools</span> • সব ইউজার ফাইল ব্রাউজারেই প্রসেস হয়
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleExplicitSyncDefaults()}
                  disabled={busyAction === 'sync-defaults'}
                  className="inline-flex items-center gap-2 rounded-[10px] px-4 py-2 text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-60"
                >
                  <Database className="w-4 h-4" />
                  {busyAction === 'sync-defaults'
                    ? 'Syncing Defaults...'
                    : 'Sync Default Content to Firestore'}
                </button>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-4">
                  <div className="text-xs text-[var(--mut)] font-semibold">Active Tools</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">
                    {allToolsForAdmin.filter((t) => t.enabled).length} / {TOOLS_CONFIG.length}
                  </div>
                </div>
                <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-4">
                  <div className="text-xs text-[var(--mut)] font-semibold">Published Guides</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">
                    {blogPosts.length}
                  </div>
                </div>
                <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-4">
                  <div className="text-xs text-[var(--mut)] font-semibold">Photo Presets</div>
                  <div className="text-2xl font-bold tabular-nums mt-1">
                    {allPhotoPresetsForAdmin.filter((p) => p.enabled).length}
                  </div>
                </div>
                <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-4">
                  <div className="text-xs text-[var(--mut)] font-semibold">New Inbox Items</div>
                  <div className="text-2xl font-bold tabular-nums mt-1 text-[#f57c00]">
                    {newSubmissionsCount}
                  </div>
                </div>
              </div>

              <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-3 text-xs text-[var(--mut)] leading-relaxed">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-bold text-sm text-[var(--tx)] flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Firestore Rules &amp; Privacy Summary
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        void navigator.clipboard.writeText(firestoreRulesText).then(() => {
                          setCopiedRules(true);
                          showToast('ok', 'আপডেটেড firestore.rules কপি হয়েছে!');
                          window.setTimeout(() => setCopiedRules(false), 3000);
                        });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-[8px] px-3 py-1.5 text-xs font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
                    >
                      {copiedRules ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      {copiedRules ? 'Copied!' : 'Copy Updated Firestore Rules'}
                    </button>
                    <a
                      href="https://console.firebase.google.com/project/kaajertools/firestore/rules"
                      target="_blank"
                      rel="noreferrer"
                      className="text-xs font-bold text-[#f57c00] underline"
                    >
                      Open Rules Console →
                    </a>
                  </div>
                </div>
                <p className="m-0">
                  এখান থেকে আপনি কেবল সাইটের সেটিংস, টিকার, টুলের নাম/দৃশ্যমানতা, ইউটিউব-স্টাইল ব্যানারসহ ব্লগ ও চাকরির আপডেট, ফটো প্রিসেট এবং কন্টাক্ট ফর্মের বার্তা পরিচালনা করতে পারবেন। ব্যবহারকারীদের কোনো ছবি, আধার কার্ড বা PDF কখনোই ফায়ারবেসে আপলোড বা সেভ করা হয় না।
                </p>
              </div>
            </div>
          )}

          {/* ================= SITE & TICKER ================= */}
          {activeTab === 'settings' && (
            <form onSubmit={handleSaveSiteConfig} className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--bd)] pb-3">
                <div>
                  <h2 className="text-lg font-bold m-0">Site Settings & Ticker</h2>
                  <p className="text-xs text-[var(--mut)] m-0">
                    হেডার স্ক্রলিং টিকার, হোম নোটিস ব্যানার ও হেল্পডেস্ক কনফিগার করুন
                  </p>
                </div>
                <button
                  type="submit"
                  disabled={busyAction === 'save-config'}
                  className="inline-flex items-center gap-1.5 rounded-[10px] px-4 py-2 text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer disabled:opacity-60"
                >
                  <Save className="w-4 h-4" />
                  {busyAction === 'save-config' ? 'Saving...' : 'Save Settings'}
                </button>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">
                  Scrolling Ticker Text (সর্বোচ্চ ৪০০ অক্ষর)
                </label>
                <textarea
                  rows={2}
                  maxLength={400}
                  required
                  value={configDraft.tickerText}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({ ...prev, tickerText: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">WhatsApp Support Number</label>
                  <input
                    type="text"
                    maxLength={40}
                    value={configDraft.whatsappNumber}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({ ...prev, whatsappNumber: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Helpdesk Email</label>
                  <input
                    type="email"
                    maxLength={120}
                    value={configDraft.helpdeskEmail}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({ ...prev, helpdeskEmail: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                  />
                </div>
              </div>

              <div className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-3.5 space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="text-xs font-bold flex items-center gap-1.5">
                    <Bell className="w-4 h-4 text-[#f57c00]" />
                    Home Notice Banner (হোম পেজ নোটিস বক্স)
                  </label>
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={configDraft.noticeEnabled}
                      onChange={(e) =>
                        setConfigDraft((prev) => ({
                          ...prev,
                          noticeEnabled: e.target.checked,
                        }))
                      }
                    />
                    Show on Home
                  </label>
                </div>
                <input
                  type="text"
                  maxLength={400}
                  value={configDraft.noticeBanner}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({ ...prev, noticeBanner: e.target.value }))
                  }
                  placeholder="যেমন: নতুন Aadhaar Masking এবং Photo Size টুল আপডেট করা হয়েছে!"
                  className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">Hero Title Line 1</label>
                  <input
                    type="text"
                    maxLength={120}
                    required
                    value={configDraft.heroTitle}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({ ...prev, heroTitle: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">Hero Highlight Line 2</label>
                  <input
                    type="text"
                    maxLength={120}
                    required
                    value={configDraft.heroHighlight}
                    onChange={(e) =>
                      setConfigDraft((prev) => ({ ...prev, heroHighlight: e.target.value }))
                    }
                    className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold mb-1">Hero Subtitle</label>
                <textarea
                  rows={2}
                  maxLength={300}
                  required
                  value={configDraft.heroSubtitle}
                  onChange={(e) =>
                    setConfigDraft((prev) => ({ ...prev, heroSubtitle: e.target.value }))
                  }
                  className="w-full px-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-sm"
                />
              </div>
            </form>
          )}

          {/* ================= TOOLS MANAGER ================= */}
          {activeTab === 'tools' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bd)] pb-3">
                <div>
                  <h2 className="text-lg font-bold m-0">Tools Manager ({allToolsForAdmin.length})</h2>
                  <p className="text-xs text-[var(--mut)] m-0">
                    যেকোনো টুল চালু/বন্ধ করুন বা শিরোনাম ও ব্যাজ বদলান
                  </p>
                </div>
                <div className="relative w-full sm:w-64">
                  <Search className="w-4 h-4 text-[var(--mut)] absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="search"
                    value={toolSearch}
                    onChange={(e) => setToolSearch(e.target.value)}
                    placeholder="Filter tools..."
                    className="w-full pl-9 pr-3 py-2 rounded-[10px] border border-[var(--bd)] bg-[var(--bg)] text-xs sm:text-sm"
                  />
                </div>
              </div>

              {editingToolId && toolDraft && (
                <form
                  onSubmit={handleSaveToolOverride}
                  className="rounded-[14px] border-2 border-[#f57c00] bg-[var(--bg)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-sm">
                      Editing Tool: <span className="font-mono text-[#f57c00]">{editingToolId}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingToolId(null);
                        setToolDraft(null);
                      }}
                      className="text-xs text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">Title (Bangla / English)</label>
                      <input
                        type="text"
                        maxLength={120}
                        required
                        value={toolDraft.title}
                        onChange={(e) =>
                          setToolDraft((d) => (d ? { ...d, title: e.target.value } : d))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Subtitle</label>
                      <input
                        type="text"
                        maxLength={240}
                        required
                        value={toolDraft.subtitle}
                        onChange={(e) =>
                          setToolDraft((d) => (d ? { ...d, subtitle: e.target.value } : d))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-bold mb-1">Ribbon Text</label>
                      <input
                        type="text"
                        maxLength={24}
                        value={toolDraft.ribbonText}
                        onChange={(e) =>
                          setToolDraft((d) => (d ? { ...d, ribbonText: e.target.value } : d))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Sort Order</label>
                      <input
                        type="number"
                        min={0}
                        max={1000}
                        value={toolDraft.sortOrder}
                        onChange={(e) =>
                          setToolDraft((d) =>
                            d ? { ...d, sortOrder: Number(e.target.value) || 0 } : d
                          )
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm tabular-nums"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-bold py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={toolDraft.enabled}
                        onChange={(e) =>
                          setToolDraft((d) => (d ? { ...d, enabled: e.target.checked } : d))
                        }
                      />
                      Enabled
                    </label>
                    <label className="inline-flex items-center gap-2 text-xs font-bold py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={toolDraft.isNew}
                        onChange={(e) =>
                          setToolDraft((d) => (d ? { ...d, isNew: e.target.checked } : d))
                        }
                      />
                      NEW Badge
                    </label>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="submit"
                      disabled={busyAction === `tool-${editingToolId}`}
                      className="inline-flex items-center gap-1.5 rounded-[9px] px-4 py-2 text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Override
                    </button>
                    {toolOverridesMap[editingToolId] && (
                      <button
                        type="button"
                        onClick={() => void handleResetToolOverride(editingToolId)}
                        className="inline-flex items-center gap-1.5 rounded-[9px] px-3 py-2 text-xs font-bold border border-[var(--bd)] bg-[var(--card)] hover:border-rose-500 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        Reset to Default
                      </button>
                    )}
                  </div>
                </form>
              )}

              <div className="overflow-x-auto border border-[var(--bd)] rounded-[12px]">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--bd)] bg-[var(--bg)] text-[11px] uppercase tracking-wider text-[var(--mut)]">
                      <th className="py-2.5 px-3">Tool</th>
                      <th className="py-2.5 px-3">Group</th>
                      <th className="py-2.5 px-3 text-right">Order</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredTools.map((tool) => (
                      <tr
                        key={tool.id}
                        className="border-b last:border-b-0 border-[var(--bd)] hover:bg-[var(--bg)]/60"
                      >
                        <td className="py-2.5 px-3">
                          <div className="font-bold flex items-center gap-1.5">
                            <span>{tool.icon}</span>
                            <span className="truncate max-w-[260px]">{tool.title}</span>
                            {tool.hasOverride && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-700 dark:text-amber-300 font-semibold">
                                Edited
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] font-mono text-[var(--mut)]">{tool.id}</div>
                        </td>
                        <td className="py-2.5 px-3 uppercase text-[11px] font-bold text-[var(--mut)]">
                          {tool.group}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">{tool.sortOrder}</td>
                        <td className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => void handleToggleToolQuick(tool.id)}
                            disabled={busyAction === `toggle-${tool.id}`}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold cursor-pointer ${
                              tool.enabled
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-500/15 text-[var(--mut)]'
                            }`}
                          >
                            {tool.enabled ? (
                              <>
                                <Eye className="w-3 h-3" /> Active
                              </>
                            ) : (
                              <>
                                <EyeOff className="w-3 h-3" /> Hidden
                              </>
                            )}
                          </button>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingToolId(tool.id);
                              setToolDraft({
                                enabled: tool.enabled,
                                title: tool.title,
                                subtitle: tool.subtitle,
                                isNew: Boolean(tool.isNew),
                                ribbonText: tool.ribbonText || '',
                                sortOrder: tool.sortOrder,
                              });
                            }}
                            className="px-2.5 py-1 rounded-md text-xs font-bold bg-[#0f2a5c] text-white hover:bg-[#193d7f] cursor-pointer"
                          >
                            Edit
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= BLOG, JOBS & NOTIFICATIONS CRUD ================= */}
          {activeTab === 'blogs' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bd)] pb-3">
                <div>
                  <h2 className="text-lg font-bold m-0">
                    Blogs, Job Updates &amp; Notifications
                  </h2>
                  <p className="text-xs text-[var(--mut)] m-0">
                    ইউটিউব-স্টাইল ১৬:৯ ব্যানারসহ চাকরির আপডেট, পরীক্ষার নোটিফিকেশন ও বাংলা গাইড পোস্ট করুন
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewBlog(true);
                      setEditingBlog({
                        id: `job-${Date.now().toString(36)}`,
                        title: '',
                        category: 'চাকরি',
                        postType: 'job-update',
                        bannerUrl: 'preset:job-updates',
                        organization: '',
                        vacancy: '',
                        lastDate: '',
                        officialLink: '',
                        date: new Date().toLocaleDateString('en-US', {
                          month: 'short',
                          day: '2-digit',
                          year: 'numeric',
                        }),
                        readTime: '3 min read',
                        views: 1,
                        thumbColor: '#0f2a5c',
                        excerpt: '',
                        steps: [
                          { heading: '1. শূন্যপদ ও শিক্ষাগত যোগ্যতা', body: '' },
                          { heading: '2. আবেদন পদ্ধতি ও গুরুত্বপূর্ণ তারিখ', body: '' },
                        ],
                        published: true,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-bold bg-[#c81e1e] hover:bg-[#a91818] text-white cursor-pointer"
                  >
                    <Briefcase className="w-3.5 h-3.5" />
                    + Job Update
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewBlog(true);
                      setEditingBlog({
                        id: `notice-${Date.now().toString(36)}`,
                        title: '',
                        category: 'নোটিফিকেশন',
                        postType: 'notification',
                        bannerUrl: 'preset:exam-notification',
                        organization: '',
                        vacancy: 'Important Notice',
                        lastDate: '',
                        officialLink: '',
                        date: new Date().toLocaleDateString('en-US', {
                          month: 'short',
                          day: '2-digit',
                          year: 'numeric',
                        }),
                        readTime: '2 min read',
                        views: 1,
                        thumbColor: '#d97706',
                        excerpt: '',
                        steps: [
                          { heading: '1. নোটিফিকেশনের মূল বিবরণ', body: '' },
                        ],
                        published: true,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-bold bg-[#d97706] hover:bg-[#b45309] text-white cursor-pointer"
                  >
                    <Bell className="w-3.5 h-3.5" />
                    + Notification
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsNewBlog(true);
                      setEditingBlog({
                        id: `guide-${Date.now().toString(36)}`,
                        title: '',
                        category: 'অনলাইন ফর্ম ফিলাপ',
                        postType: 'guide',
                        bannerUrl: 'preset:pdf-guide',
                        organization: '',
                        vacancy: '',
                        lastDate: '',
                        officialLink: '',
                        date: new Date().toLocaleDateString('en-US', {
                          month: 'short',
                          day: '2-digit',
                          year: 'numeric',
                        }),
                        readTime: '4 min read',
                        views: 1,
                        thumbColor: '#0f2a5c',
                        excerpt: '',
                        steps: [{ heading: '1. প্রথম ধাপ', body: '' }],
                        published: true,
                      });
                    }}
                    className="inline-flex items-center gap-1.5 rounded-[10px] px-3 py-2 text-xs font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    + Guide
                  </button>
                </div>
              </div>

              {editingBlog && (
                <form
                  onSubmit={handleSaveBlog}
                  className="rounded-[14px] border-2 border-[#f57c00] bg-[var(--bg)] p-4 space-y-4"
                >
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-sm">
                      {isNewBlog ? 'Create New Post / Banner' : `Editing: ${editingBlog.id}`}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingBlog(null);
                        setIsNewBlog(false);
                      }}
                      className="text-xs text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  {/* Live 16:9 YouTube Banner Preview + Preset Picker */}
                  <div className="grid grid-cols-1 lg:grid-cols-[320px_1fr] gap-4 items-start rounded-[12px] border border-[var(--bd)] bg-[var(--card)] p-3.5">
                    <div className="space-y-1.5">
                      <div className="text-[11px] font-bold text-[var(--mut)]">
                        YouTube-Style 16:9 Banner Preview
                      </div>
                      <div className="relative aspect-video w-full rounded-[10px] overflow-hidden bg-slate-900 border border-[var(--bd)]">
                        <img
                          src={resolveBlogBannerUrl(editingBlog.bannerUrl, editingBlog.postType)}
                          alt="Banner preview"
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover"
                        />
                        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                        {getPostTypeLabel(editingBlog.postType) && (
                          <span
                            className={`absolute top-2 left-2 px-2 py-0.5 rounded-[5px] text-[10px] font-bold text-white ${
                              editingBlog.postType === 'job-update'
                                ? 'bg-[#c81e1e]'
                                : editingBlog.postType === 'notification'
                                  ? 'bg-[#d97706]'
                                  : 'bg-[#0f2a5c]'
                            }`}
                          >
                            {getPostTypeLabel(editingBlog.postType)}
                          </span>
                        )}
                        <span className="absolute bottom-2 right-2 bg-black/80 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded">
                          {editingBlog.lastDate?.trim()
                            ? `শেষ তারিখ: ${editingBlog.lastDate.trim()}`
                            : editingBlog.readTime}
                        </span>
                      </div>
                    </div>

                    <div className="space-y-3">
                      <div>
                        <div className="text-xs font-bold mb-1.5">
                          Choose Built-in Banner Template (অথবা নিচে Custom Image URL দিন)
                        </div>
                        <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
                          {BLOG_BANNER_PRESETS.map((preset) => {
                            const selected =
                              (editingBlog.bannerUrl ||
                                getDefaultBannerPresetKey(editingBlog.postType)) === preset.key;
                            return (
                              <button
                                key={preset.key}
                                type="button"
                                onClick={() =>
                                  setEditingBlog((b) =>
                                    b ? { ...b, bannerUrl: preset.key } : b
                                  )
                                }
                                title={preset.label}
                                className={`group relative aspect-video rounded-[8px] overflow-hidden border-2 cursor-pointer transition-all ${
                                  selected
                                    ? 'border-[#f57c00] ring-2 ring-[#f57c00]/30'
                                    : 'border-[var(--bd)] opacity-80 hover:opacity-100'
                                }`}
                              >
                                <img
                                  src={preset.src}
                                  alt={preset.label}
                                  className="w-full h-full object-cover"
                                />
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs font-bold mb-1">
                          Banner Image URL or Preset Key
                        </label>
                        <input
                          type="text"
                          maxLength={500}
                          value={editingBlog.bannerUrl || ''}
                          onChange={(e) =>
                            setEditingBlog((b) =>
                              b ? { ...b, bannerUrl: e.target.value } : b
                            )
                          }
                          placeholder="https://example.com/banner.jpg বা উপরের যেকোনো ব্যানারে ক্লিক করুন"
                          className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--bg)] text-xs font-mono"
                        />
                      </div>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">Post Type</label>
                      <select
                        value={editingBlog.postType || 'guide'}
                        onChange={(e) => {
                          const nextType = e.target.value as BlogPostType;
                          setEditingBlog((b) =>
                            b
                              ? {
                                  ...b,
                                  postType: nextType,
                                  bannerUrl:
                                    !b.bannerUrl || b.bannerUrl.startsWith('preset:')
                                      ? getDefaultBannerPresetKey(nextType)
                                      : b.bannerUrl,
                                }
                              : b
                          );
                        }}
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm font-semibold"
                      >
                        <option value="guide">Guide / টিউটোরিয়াল</option>
                        <option value="job-update">Job Update / চাকরির আপডেট</option>
                        <option value="notification">Notification / নোটিফিকেশন</option>
                        <option value="scheme">Govt Scheme / সরকারি প্রকল্প</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Slug ID</label>
                      <input
                        type="text"
                        required
                        disabled={!isNewBlog}
                        value={editingBlog.id}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, id: e.target.value } : b))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm font-mono disabled:opacity-60"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-bold mb-1">Title *</label>
                      <input
                        type="text"
                        required
                        minLength={3}
                        maxLength={200}
                        value={editingBlog.title}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, title: e.target.value } : b))
                        }
                        placeholder="যেমন: WBPSC Clerkship 2026 বিজ্ঞপ্তি ও আবেদন পদ্ধতি"
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                  </div>

                  {/* Job Update / Notification Metadata Fields */}
                  <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-[10px] border border-[var(--bd)] bg-[var(--card)] p-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Organization / সংস্থা (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={120}
                        value={editingBlog.organization || ''}
                        onChange={(e) =>
                          setEditingBlog((b) =>
                            b ? { ...b, organization: e.target.value } : b
                          )
                        }
                        placeholder="WBPSC / SSC / Rail"
                        className="w-full px-3 py-1.5 rounded-[8px] border border-[var(--bd)] bg-[var(--bg)] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Vacancy / Highlight (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={80}
                        value={editingBlog.vacancy || ''}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, vacancy: e.target.value } : b))
                        }
                        placeholder="1,200 Posts / Admit Out"
                        className="w-full px-3 py-1.5 rounded-[8px] border border-[var(--bd)] bg-[var(--bg)] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Last Date / তারিখ (Optional)
                      </label>
                      <input
                        type="text"
                        maxLength={60}
                        value={editingBlog.lastDate || ''}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, lastDate: e.target.value } : b))
                        }
                        placeholder="31 Dec 2026"
                        className="w-full px-3 py-1.5 rounded-[8px] border border-[var(--bd)] bg-[var(--bg)] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">
                        Official Link (https://...)
                      </label>
                      <input
                        type="url"
                        maxLength={500}
                        value={editingBlog.officialLink || ''}
                        onChange={(e) =>
                          setEditingBlog((b) =>
                            b ? { ...b, officialLink: e.target.value } : b
                          )
                        }
                        placeholder="https://psc.wb.gov.in"
                        className="w-full px-3 py-1.5 rounded-[8px] border border-[var(--bd)] bg-[var(--bg)] text-xs font-mono"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 items-end">
                    <div>
                      <label className="block text-xs font-bold mb-1">Category</label>
                      <input
                        type="text"
                        required
                        maxLength={60}
                        value={editingBlog.category}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, category: e.target.value } : b))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Date</label>
                      <input
                        type="text"
                        required
                        maxLength={40}
                        value={editingBlog.date}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, date: e.target.value } : b))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Read Time</label>
                      <input
                        type="text"
                        required
                        maxLength={30}
                        value={editingBlog.readTime}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, readTime: e.target.value } : b))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Fallback Color</label>
                      <input
                        type="color"
                        value={editingBlog.thumbColor}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, thumbColor: e.target.value } : b))
                        }
                        className="w-full h-9 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] p-1 cursor-pointer"
                      />
                    </div>
                    <label className="inline-flex items-center gap-2 text-xs font-bold py-2 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={editingBlog.published}
                        onChange={(e) =>
                          setEditingBlog((b) => (b ? { ...b, published: e.target.checked } : b))
                        }
                      />
                      Published
                    </label>
                  </div>

                  <div>
                    <label className="block text-xs font-bold mb-1">Excerpt / সংক্ষিপ্ত বিবরণ *</label>
                    <textarea
                      rows={2}
                      required
                      minLength={5}
                      maxLength={600}
                      value={editingBlog.excerpt}
                      onChange={(e) =>
                        setEditingBlog((b) => (b ? { ...b, excerpt: e.target.value } : b))
                      }
                      className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                    />
                  </div>

                  <div className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold">
                        Steps / Details ({editingBlog.steps.length}/15)
                      </span>
                      {editingBlog.steps.length < 15 && (
                        <button
                          type="button"
                          onClick={() =>
                            setEditingBlog((b) =>
                              b
                                ? {
                                    ...b,
                                    steps: [
                                      ...b.steps,
                                      { heading: `${b.steps.length + 1}. নতুন ধাপ`, body: '' },
                                    ],
                                  }
                                : b
                            )
                          }
                          className="text-xs font-bold text-[#f57c00] hover:underline cursor-pointer"
                        >
                          + Add Step
                        </button>
                      )}
                    </div>

                    {editingBlog.steps.map((st, idx) => (
                      <div
                        key={idx}
                        className="rounded-[10px] border border-[var(--bd)] bg-[var(--card)] p-3 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <input
                            type="text"
                            required
                            maxLength={200}
                            value={st.heading}
                            onChange={(e) =>
                              setEditingBlog((b) => {
                                if (!b) return b;
                                const next = [...b.steps];
                                next[idx] = { ...next[idx], heading: e.target.value };
                                return { ...b, steps: next };
                              })
                            }
                            placeholder="Step heading"
                            className="flex-1 px-2.5 py-1.5 rounded-[8px] border border-[var(--bd)] bg-[var(--bg)] text-xs font-bold"
                          />
                          {editingBlog.steps.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setEditingBlog((b) =>
                                  b
                                    ? {
                                        ...b,
                                        steps: b.steps.filter((_, i) => i !== idx),
                                      }
                                    : b
                                )
                              }
                              className="text-rose-600 text-xs font-bold cursor-pointer px-2"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <textarea
                          rows={2}
                          required
                          maxLength={2000}
                          value={st.body}
                          onChange={(e) =>
                            setEditingBlog((b) => {
                              if (!b) return b;
                              const next = [...b.steps];
                              next[idx] = { ...next[idx], body: e.target.value };
                              return { ...b, steps: next };
                            })
                          }
                          placeholder="Step explanation..."
                          className="w-full px-2.5 py-1.5 rounded-[8px] border border-[var(--bd)] bg-[var(--bg)] text-xs"
                        />
                      </div>
                    ))}
                  </div>

                  <button
                    type="submit"
                    disabled={busyAction === 'save-blog'}
                    className="inline-flex items-center gap-1.5 rounded-[9px] px-4 py-2 text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" />
                    {busyAction === 'save-blog' ? 'Saving...' : 'Save & Publish Post'}
                  </button>
                </form>
              )}

              <div className="divide-y divide-[var(--bd)] border border-[var(--bd)] rounded-[12px]">
                {adminBlogs.map((post) => (
                  <div
                    key={post.id}
                    className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={resolveBlogBannerUrl(post.bannerUrl, post.postType)}
                        alt={post.title}
                        referrerPolicy="no-referrer"
                        className="w-20 aspect-video rounded-[7px] object-cover shrink-0 bg-slate-900 border border-[var(--bd)]"
                      />
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-bold text-sm truncate max-w-md">{post.title}</span>
                          {getPostTypeLabel(post.postType) && (
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0f2a5c] text-white">
                              {getPostTypeLabel(post.postType)}
                            </span>
                          )}
                          <span
                            className={`text-[10px] font-bold px-2 py-0.5 rounded ${
                              post.published
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {post.published ? 'Published' : 'Draft'}
                          </span>
                        </div>
                        <div className="text-[11px] text-[var(--mut)]">
                          {post.category} · {post.date}
                          {post.lastDate ? ` · শেষ তারিখ: ${post.lastDate}` : ''} ·{' '}
                          <span className="font-mono">{post.id}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setIsNewBlog(false);
                          setEditingBlog(post);
                        }}
                        className="px-3 py-1.5 rounded-[8px] text-xs font-bold bg-[#0f2a5c] text-white hover:bg-[#193d7f] cursor-pointer"
                      >
                        Edit
                      </button>
                      {post.isFromFirestore && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteBlog(post.id)}
                          disabled={busyAction === `del-blog-${post.id}`}
                          className="p-1.5 rounded-[8px] border border-[var(--bd)] text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          title="Delete from Firestore"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ================= PHOTO PRESETS CRUD ================= */}
          {activeTab === 'presets' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bd)] pb-3">
                <div>
                  <h2 className="text-lg font-bold m-0">Photo & Signature Presets</h2>
                  <p className="text-xs text-[var(--mut)] m-0">
                    পরীক্ষা বা সরকারি ফর্মের নতুন পিক্সেল ও KB সাইজ প্রিসেট যোগ বা পরিবর্তন করুন
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsNewPreset(true);
                    setEditingPreset({
                      id: `preset-${Date.now().toString(36)}`,
                      name: 'New Form Preset',
                      bnName: 'নতুন ফর্ম প্রিসেট',
                      category: 'photo',
                      widthPx: 300,
                      heightPx: 300,
                      minKB: 20,
                      maxKB: 50,
                      format: 'jpeg',
                      isCustom: false,
                      enabled: true,
                    });
                  }}
                  className="inline-flex items-center gap-1.5 rounded-[10px] px-3.5 py-2 text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
                >
                  <Plus className="w-4 h-4" />
                  Add Preset
                </button>
              </div>

              {editingPreset && (
                <form
                  onSubmit={handleSavePreset}
                  className="rounded-[14px] border-2 border-[#f57c00] bg-[var(--bg)] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <div className="font-bold text-sm">
                      {isNewPreset ? 'New Preset' : `Edit Preset: ${editingPreset.id}`}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingPreset(null);
                        setIsNewPreset(false);
                      }}
                      className="text-xs text-[var(--mut)] hover:text-[var(--tx)] cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div>
                      <label className="block text-xs font-bold mb-1">Preset ID</label>
                      <input
                        type="text"
                        required
                        disabled={!isNewPreset}
                        value={editingPreset.id}
                        onChange={(e) =>
                          setEditingPreset((p) => (p ? { ...p, id: e.target.value } : p))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm font-mono disabled:opacity-60"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Name (English)</label>
                      <input
                        type="text"
                        required
                        maxLength={120}
                        value={editingPreset.name}
                        onChange={(e) =>
                          setEditingPreset((p) => (p ? { ...p, name: e.target.value } : p))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Bangla Label</label>
                      <input
                        type="text"
                        required
                        maxLength={140}
                        value={editingPreset.bnName}
                        onChange={(e) =>
                          setEditingPreset((p) => (p ? { ...p, bnName: e.target.value } : p))
                        }
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-2.5 items-end">
                    <div>
                      <label className="block text-xs font-bold mb-1">Category</label>
                      <select
                        value={editingPreset.category}
                        onChange={(e) =>
                          setEditingPreset((p) =>
                            p
                              ? {
                                  ...p,
                                  category: e.target.value as 'photo' | 'signature' | 'custom',
                                }
                              : p
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs font-semibold"
                      >
                        <option value="photo">Photo</option>
                        <option value="signature">Signature</option>
                        <option value="custom">Custom</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Width px</label>
                      <input
                        type="number"
                        min={16}
                        max={6000}
                        value={editingPreset.widthPx}
                        onChange={(e) =>
                          setEditingPreset((p) =>
                            p ? { ...p, widthPx: Number(e.target.value) || 16 } : p
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Height px</label>
                      <input
                        type="number"
                        min={16}
                        max={6000}
                        value={editingPreset.heightPx}
                        onChange={(e) =>
                          setEditingPreset((p) =>
                            p ? { ...p, heightPx: Number(e.target.value) || 16 } : p
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Min KB</label>
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={editingPreset.minKB}
                        onChange={(e) =>
                          setEditingPreset((p) =>
                            p ? { ...p, minKB: Number(e.target.value) || 1 } : p
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Max KB</label>
                      <input
                        type="number"
                        min={1}
                        max={10000}
                        value={editingPreset.maxKB}
                        onChange={(e) =>
                          setEditingPreset((p) =>
                            p ? { ...p, maxKB: Number(e.target.value) || 1 } : p
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs tabular-nums"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Format</label>
                      <select
                        value={editingPreset.format}
                        onChange={(e) =>
                          setEditingPreset((p) =>
                            p ? { ...p, format: e.target.value as 'jpeg' | 'png' } : p
                          )
                        }
                        className="w-full px-2.5 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs font-semibold"
                      >
                        <option value="jpeg">JPG</option>
                        <option value="png">PNG</option>
                      </select>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-4">
                      <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={editingPreset.enabled}
                          onChange={(e) =>
                            setEditingPreset((p) =>
                              p ? { ...p, enabled: e.target.checked } : p
                            )
                          }
                        />
                        Enabled
                      </label>
                      <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(editingPreset.isCustom)}
                          onChange={(e) =>
                            setEditingPreset((p) =>
                              p ? { ...p, isCustom: e.target.checked } : p
                            )
                          }
                        />
                        Allow Custom Dimensions
                      </label>
                    </div>

                    <button
                      type="submit"
                      disabled={busyAction === 'save-preset'}
                      className="inline-flex items-center gap-1.5 rounded-[9px] px-4 py-2 text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      Save Preset
                    </button>
                  </div>
                </form>
              )}

              <div className="overflow-x-auto border border-[var(--bd)] rounded-[12px]">
                <table className="w-full text-left border-collapse text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-[var(--bd)] bg-[var(--bg)] text-[11px] uppercase tracking-wider text-[var(--mut)]">
                      <th className="py-2.5 px-3">Preset</th>
                      <th className="py-2.5 px-3 text-right">Size (px)</th>
                      <th className="py-2.5 px-3 text-right">KB Range</th>
                      <th className="py-2.5 px-3">Format</th>
                      <th className="py-2.5 px-3">Status</th>
                      <th className="py-2.5 px-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {adminPresets.map((preset) => (
                      <tr key={preset.id} className="border-b last:border-b-0 border-[var(--bd)]">
                        <td className="py-2.5 px-3">
                          <div className="font-bold">{preset.name}</div>
                          <div className="text-[11px] text-[var(--mut)]">{preset.bnName}</div>
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-mono">
                          {preset.widthPx} × {preset.heightPx}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums">
                          {preset.minKB}–{preset.maxKB} KB
                        </td>
                        <td className="py-2.5 px-3 uppercase font-bold text-xs">
                          {preset.format}
                        </td>
                        <td className="py-2.5 px-3">
                          <span
                            className={`text-[11px] font-bold px-2 py-0.5 rounded ${
                              preset.enabled
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-slate-500/15 text-[var(--mut)]'
                            }`}
                          >
                            {preset.enabled ? 'Active' : 'Disabled'}
                          </span>
                        </td>
                        <td className="py-2.5 px-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => {
                                setIsNewPreset(false);
                                setEditingPreset(preset);
                              }}
                              className="px-2.5 py-1 rounded-[7px] text-xs font-bold bg-[#0f2a5c] text-white cursor-pointer"
                            >
                              Edit
                            </button>
                            {preset.isFromFirestore && (
                              <button
                                type="button"
                                onClick={() => void handleDeletePreset(preset.id)}
                                disabled={busyAction === `del-preset-${preset.id}`}
                                className="p-1 rounded-[7px] border border-[var(--bd)] text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* ================= INBOX & FEEDBACK ================= */}
          {activeTab === 'inbox' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--bd)] pb-3">
                <div>
                  <h2 className="text-lg font-bold m-0">Inbox & Tool Suggestions</h2>
                  <p className="text-xs text-[var(--mut)] m-0">
                    Contact পেজ ও Search Suggestion ফর্ম থেকে আসা বার্তা (শুধুমাত্র অ্যাডমিন দেখতে পারবেন)
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  {(['all', 'new', 'reviewed', 'resolved'] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setInboxFilter(st)}
                      className={`px-3 py-1.5 rounded-[8px] text-xs font-bold capitalize cursor-pointer ${
                        inboxFilter === st
                          ? 'bg-[#0f2a5c] text-white dark:bg-[#f57c00]'
                          : 'border border-[var(--bd)] bg-[var(--bg)]'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              {filteredSubmissions.length === 0 ? (
                <div className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-8 text-center text-sm text-[var(--mut)]">
                  এই ক্যাটাগরিতে কোনো বার্তা বা পরামর্শ নেই।
                </div>
              ) : (
                <div className="space-y-3">
                  {filteredSubmissions.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-[14px] border border-[var(--bd)] bg-[var(--bg)] p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded bg-[#0f2a5c] text-white">
                            {item.type === 'contact' ? 'Contact' : 'Tool Suggestion'}
                          </span>
                          <span className="font-bold text-sm">
                            {item.name || 'Anonymous Visitor'}
                          </span>
                          {item.email && (
                            <span className="text-xs font-mono text-[var(--mut)]">
                              ({item.email})
                            </span>
                          )}
                        </div>

                        <span
                          className={`text-[11px] font-bold uppercase px-2 py-0.5 rounded-full ${
                            item.status === 'new'
                              ? 'bg-[#f57c00] text-white'
                              : item.status === 'reviewed'
                                ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                                : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          }`}
                        >
                          {item.status}
                        </span>
                      </div>

                      <p className="text-sm m-0 whitespace-pre-wrap leading-relaxed">
                        {item.message}
                      </p>

                      {item.searchQuery && (
                        <div className="text-xs text-[var(--mut)]">
                          Searched keyword: <span className="font-mono">{item.searchQuery}</span>
                        </div>
                      )}

                      <div className="flex flex-col sm:flex-row gap-2 pt-1">
                        <input
                          type="text"
                          maxLength={500}
                          value={noteDrafts[item.id] ?? ''}
                          onChange={(e) =>
                            setNoteDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                          }
                          placeholder="Internal admin note..."
                          className="flex-1 px-3 py-1.5 rounded-[8px] border border-[var(--bd)] bg-[var(--card)] text-xs"
                        />
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() => void handleUpdateSubmission(item.id, 'reviewed')}
                            disabled={busyAction === `sub-${item.id}`}
                            className="px-2.5 py-1.5 rounded-[8px] text-xs font-bold border border-[var(--bd)] bg-[var(--card)] hover:border-blue-500 cursor-pointer"
                          >
                            Mark Reviewed
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleUpdateSubmission(item.id, 'resolved')}
                            disabled={busyAction === `sub-${item.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-[8px] text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Resolve
                          </button>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSubmission(item.id)}
                            disabled={busyAction === `del-sub-${item.id}`}
                            className="p-1.5 rounded-[8px] border border-[var(--bd)] text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* ================= ADMINS RBAC ================= */}
          {activeTab === 'admins' && (
            <div className="space-y-5">
              <div className="border-b border-[var(--bd)] pb-3">
                <h2 className="text-lg font-bold m-0">Admin Gmail & Access Control</h2>
                <p className="text-xs text-[var(--mut)] m-0">
                  এখান থেকেই সরাসরি নতুন Admin Gmail যোগ করুন বা আগের ডিফল্ট Gmail পরিবর্তন করুন (কোনো UID বা কোড এডিট ছাড়াই)
                </p>
              </div>

              {/* Quick Gmail Allowlist Form */}
              <form
                onSubmit={handleAddAdminEmail}
                className="rounded-[14px] border-2 border-[#f57c00]/60 bg-[var(--bg)] p-4 space-y-3"
              >
                <div className="text-sm font-bold">
                  1. Add or Change Admin Gmail (নতুন অ্যাডমিন Gmail যোগ করুন)
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end">
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold mb-1">Admin Gmail Address *</label>
                    <input
                      type="email"
                      required
                      value={newEmailOnly}
                      onChange={(e) => setNewEmailOnly(e.target.value)}
                      placeholder="yournewgmail@gmail.com"
                      className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1">Name & Role</label>
                    <div className="flex gap-1.5">
                      <input
                        type="text"
                        value={newEmailName}
                        onChange={(e) => setNewEmailName(e.target.value)}
                        placeholder="Label"
                        className="flex-1 min-w-0 px-2.5 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs"
                      />
                      <select
                        value={newEmailRole}
                        onChange={(e) =>
                          setNewEmailRole(e.target.value as 'superadmin' | 'admin')
                        }
                        className="px-2 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs font-bold"
                      >
                        <option value="superadmin">superadmin</option>
                        <option value="admin">admin</option>
                      </select>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={busyAction === 'add-admin-email'}
                    className="rounded-[9px] py-2 px-4 text-xs font-bold bg-[#f57c00] hover:bg-[#e06d00] text-white cursor-pointer"
                  >
                    + Save Admin Gmail
                  </button>
                </div>
              </form>

              {/* Allowed Admin Gmails Table */}
              <div className="space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--mut)]">
                  Active Admin Gmail List ({adminEmails.length})
                </div>
                <div className="border border-[var(--bd)] rounded-[12px] divide-y divide-[var(--bd)]">
                  {adminEmails.length === 0 ? (
                    <div className="p-4 text-xs text-[var(--mut)] text-center">
                      এখনো আলাদা কোনো Admin Gmail যোগ করা হয়নি — ওপরের ফর্ম থেকে যোগ করুন।
                    </div>
                  ) : (
                    adminEmails.map((row) => {
                      const isSelf = user.email?.toLowerCase() === row.email.toLowerCase();
                      return (
                        <div
                          key={row.email}
                          className="p-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                        >
                          <div className="min-w-0">
                            <div className="font-bold flex items-center gap-2 flex-wrap">
                              <span className="font-mono">{row.email}</span>
                              <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-[#0f2a5c]/10 dark:bg-white/10 font-bold">
                                {row.role}
                              </span>
                              {isSelf && (
                                <span className="text-[10px] px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-bold">
                                  Current Login
                                </span>
                              )}
                            </div>
                            {row.displayName && (
                              <div className="text-[11px] text-[var(--mut)]">{row.displayName}</div>
                            )}
                          </div>
                          {!isSelf && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveAdminEmail(row.email)}
                              disabled={busyAction === `del-email-${row.email}`}
                              className="p-1.5 rounded-[8px] border border-[var(--bd)] text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                              title="Remove Gmail Access"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                        </div>
                      );
                    })
                  )}
                </div>
              </div>

              {/* Default Bootstrapped Gmail Control */}
              <div
                className={`rounded-[12px] border p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                  bootstrapDisabled
                    ? 'border-[var(--bd)] bg-[var(--bg)]'
                    : 'border-emerald-500/35 bg-emerald-500/10'
                }`}
              >
                <div className="space-y-1">
                  <div className="font-bold text-sm">
                    Default Super Admin:{' '}
                    <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>{' '}
                    <span
                      className={`ml-1 text-[10px] uppercase px-2 py-0.5 rounded ${
                        bootstrapDisabled
                          ? 'bg-slate-500/20 text-[var(--mut)]'
                          : 'bg-emerald-600 text-white'
                      }`}
                    >
                      {bootstrapDisabled ? 'Disabled' : 'Active'}
                    </span>
                  </div>
                  <p className="m-0 text-[var(--mut)]">
                    নতুন Super Admin Gmail যোগ করে সেটিতে লগইন করার পর আপনি চাইলে ডিফল্ট{' '}
                    <span className="font-mono">{BOOTSTRAPPED_ADMIN_EMAIL}</span>-এর অ্যাক্সেস এখান থেকেই বন্ধ বা চালু করতে পারবেন।
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleToggleBootstrapFallback()}
                  disabled={busyAction === 'toggle-bootstrap'}
                  className={`px-3.5 py-2 rounded-[9px] text-xs font-bold shrink-0 cursor-pointer ${
                    bootstrapDisabled
                      ? 'bg-[#0f2a5c] hover:bg-[#193d7f] text-white'
                      : 'border border-rose-500/40 bg-rose-500/10 text-rose-700 dark:text-rose-300 hover:bg-rose-500/20'
                  }`}
                >
                  {bootstrapDisabled ? 'Re-enable Default Gmail' : 'Disable Default Gmail'}
                </button>
              </div>

              {/* Advanced UID-based RBAC */}
              <details className="rounded-[12px] border border-[var(--bd)] bg-[var(--bg)] p-3.5">
                <summary className="text-xs font-bold cursor-pointer select-none">
                  Advanced: Manage by Firebase UID ({adminUsers.length}) · Your UID:{' '}
                  <span className="font-mono">{user.uid}</span>
                </summary>
                <div className="mt-3 space-y-3">
                  <form
                    onSubmit={handleAddAdmin}
                    className="grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
                  >
                    <div>
                      <label className="block text-xs font-bold mb-1">Firebase Auth UID *</label>
                      <input
                        type="text"
                        required
                        value={newAdminUid}
                        onChange={(e) => setNewAdminUid(e.target.value)}
                        placeholder="e.g. XyZ123abc..."
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Google Email *</label>
                      <input
                        type="email"
                        required
                        value={newAdminEmail}
                        onChange={(e) => setNewAdminEmail(e.target.value)}
                        placeholder="colleague@gmail.com"
                        className="w-full px-3 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-bold mb-1">Name & Role</label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={newAdminName}
                          onChange={(e) => setNewAdminName(e.target.value)}
                          placeholder="Name"
                          className="flex-1 min-w-0 px-2.5 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs"
                        />
                        <select
                          value={newAdminRole}
                          onChange={(e) =>
                            setNewAdminRole(e.target.value as 'admin' | 'superadmin')
                          }
                          className="px-2 py-2 rounded-[9px] border border-[var(--bd)] bg-[var(--card)] text-xs font-bold"
                        >
                          <option value="admin">admin</option>
                          <option value="superadmin">superadmin</option>
                        </select>
                      </div>
                    </div>
                    <button
                      type="submit"
                      disabled={busyAction === 'add-admin'}
                      className="rounded-[9px] py-2 px-4 text-xs font-bold bg-[#0f2a5c] hover:bg-[#193d7f] text-white cursor-pointer"
                    >
                      + Grant by UID
                    </button>
                  </form>

                  {adminUsers.length > 0 && (
                    <div className="border border-[var(--bd)] bg-[var(--card)] rounded-[10px] divide-y divide-[var(--bd)]">
                      {adminUsers.map((adm) => (
                        <div
                          key={adm.uid}
                          className="p-2.5 flex items-center justify-between gap-3 text-xs"
                        >
                          <div className="min-w-0">
                            <div className="font-bold">
                              {adm.email}{' '}
                              <span className="text-[10px] uppercase px-2 py-0.5 rounded bg-[#0f2a5c]/10 dark:bg-white/10 font-bold">
                                {adm.role}
                              </span>
                            </div>
                            <div className="font-mono text-[11px] text-[var(--mut)]">
                              {adm.uid} {adm.displayName ? `· ${adm.displayName}` : ''}
                            </div>
                          </div>
                          {adm.uid !== user.uid && (
                            <button
                              type="button"
                              onClick={() => void handleRemoveAdmin(adm.uid)}
                              disabled={busyAction === `del-admin-${adm.uid}`}
                              className="p-1.5 rounded-[8px] border border-[var(--bd)] text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            </div>
          )}

          {activeTab === 'sponsors' && <AdminSponsorsTab />}
        </section>
      </div>
    </div>
  );
};
