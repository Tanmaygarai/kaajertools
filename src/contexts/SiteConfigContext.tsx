import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
} from 'firebase/auth';
import {
  Timestamp,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { BLOG_POSTS, TOOLS_CONFIG } from '../config/toolsConfig';
import {
  PHOTO_SIGNATURE_PRESETS,
  PhotoSignaturePreset,
} from '../config/photoPresetsConfig';
import { BlogPost, ToolItem } from '../types/tools';
import {
  BOOTSTRAPPED_ADMIN_EMAIL,
  OperationType,
  auth,
  db,
  ensureFirebaseInitialized,
  googleProvider,
  handleFirestoreError,
  isFirebaseConfigured,
} from '../lib/firebase';

export interface SiteConfigData {
  tickerText: string;
  noticeBanner: string;
  noticeEnabled: boolean;
  whatsappNumber: string;
  helpdeskEmail: string;
  heroTitle: string;
  heroHighlight: string;
  heroSubtitle: string;
}

export interface ToolOverrideData {
  toolId: string;
  enabled: boolean;
  title: string;
  subtitle: string;
  isNew: boolean;
  ribbonText: string;
  sortOrder: number;
}

export interface BlogPostWithMeta extends BlogPost {
  published: boolean;
  isFromFirestore?: boolean;
  createdAt?: Timestamp;
}

export interface PhotoPresetWithMeta extends PhotoSignaturePreset {
  enabled: boolean;
  isFromFirestore?: boolean;
}

export interface SubmissionData {
  id: string;
  type: 'contact' | 'tool-suggestion';
  name: string;
  email: string;
  message: string;
  searchQuery: string;
  status: 'new' | 'reviewed' | 'resolved';
  adminNote: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const DEFAULT_SITE_CONFIG: SiteConfigData = {
  tickerText:
    '📞 WhatsApp: 90000 00000    📢 Helpdesk Email: hello@kaajertools.example    📢 নতুন টুলস যোগ হয়েছে — PDF, Image, Passport Photo, Invoice ও Salary Slip সব টুল সম্পূর্ণ ব্রাউজারে চলে!',
  noticeBanner: '',
  noticeEnabled: false,
  whatsappNumber: '90000 00000',
  helpdeskEmail: 'hello@kaajertools.example',
  heroTitle: 'আপনার সমস্যার',
  heroHighlight: 'একমাত্র সমাধান',
  heroSubtitle:
    'সরকারি পরিষেবার তথ্য, অনলাইন গাইড, PDF এডিট, ফটো সাইজ ও ডিজিটাল ডকুমেন্ট তৈরি — সব এক জায়গায়, সম্পূর্ণ ব্রাউজারে।',
};

interface SubmitInput {
  type: 'contact' | 'tool-suggestion';
  name: string;
  email: string;
  message: string;
  searchQuery?: string;
}

interface SiteConfigContextValue {
  siteConfig: SiteConfigData;
  tools: ToolItem[];
  allToolsForAdmin: (ToolItem & { enabled: boolean; sortOrder: number; hasOverride: boolean })[];
  toolOverridesMap: Record<string, ToolOverrideData>;
  blogPosts: BlogPostWithMeta[];
  photoPresets: PhotoSignaturePreset[];
  allPhotoPresetsForAdmin: PhotoPresetWithMeta[];
  loadingConfig: boolean;
  firebaseReady: boolean;
  authReady: boolean;
  user: User | null;
  isAdmin: boolean;
  rulesBlocked: boolean;
  adminChecking: boolean;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  refreshPublicConfig: () => Promise<void>;
  recheckAdminSession: () => Promise<void>;
  submitFeedbackOrContact: (input: SubmitInput) => Promise<{ savedToCloud: boolean }>;
}

const SiteConfigContext = createContext<SiteConfigContextValue | null>(null);

export const SiteConfigProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [siteConfig, setSiteConfig] = useState<SiteConfigData>(DEFAULT_SITE_CONFIG);
  const [toolOverridesMap, setToolOverridesMap] = useState<Record<string, ToolOverrideData>>({});
  const [firestoreBlogs, setFirestoreBlogs] = useState<BlogPostWithMeta[]>([]);
  const [firestorePresets, setFirestorePresets] = useState<PhotoPresetWithMeta[]>([]);
  const [loadingConfig, setLoadingConfig] = useState<boolean>(true);
  const [firebaseReady, setFirebaseReady] = useState<boolean>(isFirebaseConfigured);

  const [authReady, setAuthReady] = useState<boolean>(false);
  const [user, setUser] = useState<User | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [rulesBlocked, setRulesBlocked] = useState<boolean>(false);
  const [adminChecking, setAdminChecking] = useState<boolean>(false);

  const verifyAdminRole = useCallback(
    async (currentUser: User | null): Promise<{ allowed: boolean; blockedByRules: boolean }> => {
      if (!currentUser || !currentUser.emailVerified || !currentUser.email) {
        return { allowed: false, blockedByRules: false };
      }
      if (!db) {
        return { allowed: false, blockedByRules: false };
      }
      const emailLower = currentUser.email.trim().toLowerCase();
      let deniedCount = 0;

      try {
        const emailSnap = await getDoc(doc(db, 'adminEmails', emailLower));
        if (emailSnap.exists()) return { allowed: true, blockedByRules: false };
      } catch (err) {
        if (String(err).toLowerCase().includes('permission')) deniedCount++;
      }

      try {
        const uidSnap = await getDoc(doc(db, 'admins', currentUser.uid));
        if (uidSnap.exists()) return { allowed: true, blockedByRules: false };
      } catch (err) {
        if (String(err).toLowerCase().includes('permission')) deniedCount++;
      }

      if (emailLower === BOOTSTRAPPED_ADMIN_EMAIL.toLowerCase()) {
        try {
          const bootSnap = await getDoc(doc(db, 'adminSettings', 'bootstrap'));
          return { allowed: !bootSnap.exists(), blockedByRules: false };
        } catch (err) {
          const isPermErr = String(err).toLowerCase().includes('permission');
          return { allowed: true, blockedByRules: isPermErr };
        }
      }

      return { allowed: false, blockedByRules: deniedCount >= 2 };
    },
    []
  );

  const recheckAdminSession = useCallback(async () => {
    const current = auth?.currentUser ?? user;
    if (!current) {
      setIsAdmin(false);
      setRulesBlocked(false);
      return;
    }
    setAdminChecking(true);
    const res = await verifyAdminRole(current);
    setIsAdmin(res.allowed);
    setRulesBlocked(res.blockedByRules);
    setAdminChecking(false);
  }, [user, verifyAdminRole]);

  useEffect(() => {
    let active = true;
    let unsub: (() => void) | undefined;

    const bootstrapAuth = async () => {
      const ready = await ensureFirebaseInitialized();
      if (!active) return;
      setFirebaseReady(ready);
      if (!ready || !auth) {
        setAuthReady(true);
        setLoadingConfig(false);
        return;
      }
      unsub = onAuthStateChanged(auth, async (nextUser) => {
        setUser(nextUser);
        if (nextUser) {
          setAdminChecking(true);
          const res = await verifyAdminRole(nextUser);
          setIsAdmin(res.allowed);
          setRulesBlocked(res.blockedByRules);
          setAdminChecking(false);
        } else {
          setIsAdmin(false);
          setRulesBlocked(false);
          setAdminChecking(false);
        }
        setAuthReady(true);
      });
    };

    void bootstrapAuth();
    return () => {
      active = false;
      if (unsub) unsub();
    };
  }, [verifyAdminRole]);

  const refreshPublicConfig = useCallback(async () => {
    if (!db) {
      setLoadingConfig(false);
      return;
    }
    setLoadingConfig(true);
    try {
      const [configRes, toolsRes, blogsRes, presetsRes] = await Promise.allSettled([
        getDoc(doc(db, 'siteConfig', 'main')),
        getDocs(query(collection(db, 'toolOverrides'), limit(100))),
        getDocs(
          query(
            collection(db, 'blogPosts'),
            where('published', '==', true),
            limit(50)
          )
        ),
        getDocs(
          query(
            collection(db, 'photoPresets'),
            where('enabled', '==', true),
            limit(50)
          )
        ),
      ]);

      if (configRes.status === 'fulfilled' && configRes.value.exists()) {
        const d = configRes.value.data() as Partial<SiteConfigData>;
        setSiteConfig({
          tickerText: d.tickerText || DEFAULT_SITE_CONFIG.tickerText,
          noticeBanner: d.noticeBanner || '',
          noticeEnabled: Boolean(d.noticeEnabled),
          whatsappNumber: d.whatsappNumber ?? DEFAULT_SITE_CONFIG.whatsappNumber,
          helpdeskEmail: d.helpdeskEmail ?? DEFAULT_SITE_CONFIG.helpdeskEmail,
          heroTitle: d.heroTitle || DEFAULT_SITE_CONFIG.heroTitle,
          heroHighlight: d.heroHighlight || DEFAULT_SITE_CONFIG.heroHighlight,
          heroSubtitle: d.heroSubtitle || DEFAULT_SITE_CONFIG.heroSubtitle,
        });
      }

      if (toolsRes.status === 'fulfilled') {
        const map: Record<string, ToolOverrideData> = {};
        toolsRes.value.forEach((docSnap) => {
          const data = docSnap.data() as ToolOverrideData;
          if (data.toolId) {
            map[data.toolId] = data;
          }
        });
        setToolOverridesMap(map);
      }

      if (blogsRes.status === 'fulfilled') {
        const list: BlogPostWithMeta[] = [];
        blogsRes.value.forEach((docSnap) => {
          const data = docSnap.data() as BlogPostWithMeta;
          if (data && data.id && data.title) {
            list.push({ ...data, isFromFirestore: true });
          }
        });
        setFirestoreBlogs(list);
      }

      if (presetsRes.status === 'fulfilled') {
        const list: PhotoPresetWithMeta[] = [];
        presetsRes.value.forEach((docSnap) => {
          const data = docSnap.data() as PhotoPresetWithMeta;
          if (data && data.id && data.name) {
            list.push({ ...data, isFromFirestore: true });
          }
        });
        setFirestorePresets(list);
      }
    } catch {
      // Keep public defaults gracefully if offline or rules block
    } finally {
      setLoadingConfig(false);
    }
  }, []);

  useEffect(() => {
    if (firebaseReady) {
      void refreshPublicConfig();
    }
  }, [firebaseReady, refreshPublicConfig]);

  const signInWithGoogle = useCallback(async () => {
    if (!auth || !googleProvider) {
      throw new Error('Firebase is not configured yet. Set VITE_FIREBASE_API_KEY first.');
    }
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signOutUser = useCallback(async () => {
    if (!auth) return;
    await signOut(auth);
  }, []);

  const submitFeedbackOrContact = useCallback(
    async (input: SubmitInput): Promise<{ savedToCloud: boolean }> => {
      if (!db) {
        return { savedToCloud: false };
      }
      const cleanId = `sub-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const path = `submissions/${cleanId}`;
      const payload = {
        type: input.type,
        name: input.name.trim().slice(0, 100),
        email: input.email.trim().slice(0, 160),
        message: input.message.trim().slice(0, 1500),
        searchQuery: (input.searchQuery || '').trim().slice(0, 120),
        status: 'new',
        adminNote: '',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      try {
        await setDoc(doc(db, 'submissions', cleanId), payload);
        return { savedToCloud: true };
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, path);
      }
    },
    []
  );

  const allToolsForAdmin = useMemo(() => {
    return TOOLS_CONFIG.map((tool, index) => {
      const ov = toolOverridesMap[tool.id];
      if (!ov) {
        return {
          ...tool,
          enabled: true,
          sortOrder: index + 1,
          hasOverride: false,
        };
      }
      return {
        ...tool,
        title: ov.title || tool.title,
        subtitle: ov.subtitle || tool.subtitle,
        isNew: ov.isNew,
        ribbonText: ov.ribbonText,
        enabled: ov.enabled,
        sortOrder: typeof ov.sortOrder === 'number' ? ov.sortOrder : index + 1,
        hasOverride: true,
      };
    }).sort((a, b) => a.sortOrder - b.sortOrder);
  }, [toolOverridesMap]);

  const tools = useMemo(
    () => allToolsForAdmin.filter((t) => t.enabled),
    [allToolsForAdmin]
  );

  const blogPosts = useMemo<BlogPostWithMeta[]>(() => {
    const merged = new Map<string, BlogPostWithMeta>();
    BLOG_POSTS.forEach((p) => {
      merged.set(p.id, { ...p, published: true, isFromFirestore: false });
    });
    firestoreBlogs.forEach((p) => {
      merged.set(p.id, { ...p, isFromFirestore: true });
    });
    return Array.from(merged.values()).filter((p) => p.published !== false);
  }, [firestoreBlogs]);

  const allPhotoPresetsForAdmin = useMemo<PhotoPresetWithMeta[]>(() => {
    const merged = new Map<string, PhotoPresetWithMeta>();
    PHOTO_SIGNATURE_PRESETS.forEach((p) => {
      merged.set(p.id, { ...p, enabled: true, isFromFirestore: false });
    });
    firestorePresets.forEach((p) => {
      merged.set(p.id, { ...p, isFromFirestore: true });
    });
    return Array.from(merged.values());
  }, [firestorePresets]);

  const photoPresets = useMemo<PhotoSignaturePreset[]>(
    () => allPhotoPresetsForAdmin.filter((p) => p.enabled),
    [allPhotoPresetsForAdmin]
  );

  const value = useMemo<SiteConfigContextValue>(
    () => ({
      siteConfig,
      tools,
      allToolsForAdmin,
      toolOverridesMap,
      blogPosts,
      photoPresets,
      allPhotoPresetsForAdmin,
      loadingConfig,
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
      submitFeedbackOrContact,
    }),
    [
      siteConfig,
      tools,
      allToolsForAdmin,
      toolOverridesMap,
      blogPosts,
      photoPresets,
      allPhotoPresetsForAdmin,
      loadingConfig,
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
      submitFeedbackOrContact,
    ]
  );

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
};

export function useSiteConfig(): SiteConfigContextValue {
  const ctx = useContext(SiteConfigContext);
  if (!ctx) {
    throw new Error('useSiteConfig must be used inside SiteConfigProvider');
  }
  return ctx;
}
