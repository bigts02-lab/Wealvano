import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut as fbSignOut,
  updatePassword,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  isAdminEmail,
  normalizeAuthEmail,
  OperationType,
} from '../firebase';
import {
  DEFAULT_CATEGORIES,
  DEFAULT_PRODUCTS,
  DEFAULT_PROMO_BANNERS,
  DEFAULT_SITE_SETTINGS,
} from '../data/catalogSeed';
import {
  calculateSubtotal,
  isProductVisibleToShopper,
  mergeCatalogProducts,
  resolveStoreCategories,
} from '../utils/commerce';
import {
  convertGbpAmount,
  detectRegionFromCountry,
  detectRegionFromSignals,
  formatMoney,
  isValidStoreRegion,
  resolveProductRegionPrices,
  STORE_REGIONS,
  type StoreRegionMeta,
} from '../utils/currency';
import type {
  AnalyticsEventType,
  CartItem,
  Product,
  PromoBanner,
  SiteSettings,
  StoreCategoryConfig,
  StoreCurrencyCode,
  StoreRegionKey,
} from '../types/store';

export type ConsentChoice = 'pending' | 'accepted' | 'declined';

interface TrackEventPayload {
  eventType: AnalyticsEventType;
  path?: string;
  productId?: string;
  productName?: string;
  category?: string;
  value?: number;
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsVerification?: boolean;
  consoleSetupNeeded?: boolean;
}

interface StoreContextValue {
  route: string;
  navigate: (to: string) => void;
  user: User | null;
  authReady: boolean;
  isAdmin: boolean;
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<AuthActionResult>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<AuthActionResult>;
  sendPasswordReset: (email: string) => Promise<AuthActionResult>;
  changePassword: (currentPassword: string, newPassword: string) => Promise<AuthActionResult>;
  resendVerificationEmail: () => Promise<AuthActionResult>;
  refreshAuthSession: () => Promise<{ verified: boolean }>;
  signOut: () => Promise<void>;
  products: Product[]; // All products (admin sees drafts/scheduled)
  visibleProducts: Product[]; // Active/published products for shoppers
  categories: StoreCategoryConfig[];
  activeCategories: StoreCategoryConfig[];
  firestoreProductIds: string[];
  promoBanners: PromoBanner[];
  siteSettings: SiteSettings;
  catalogFromFirestore: boolean;
  loadingCatalog: boolean;
  refreshCatalog: () => Promise<void>;
  cart: CartItem[];
  cartCount: number;
  addToCart: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void;
  updateCartQty: (productId: string, size: string, colorName: string, delta: number) => void;
  removeFromCart: (productId: string, size: string, colorName: string) => void;
  clearCart: () => void;
  cartDrawerOpen: boolean;
  setCartDrawerOpen: (open: boolean) => void;
  searchOpen: boolean;
  setSearchOpen: (open: boolean) => void;
  wishlistIds: string[];
  toggleWishlist: (product: Product) => Promise<void>;
  isWishlisted: (productId: string) => boolean;
  toast: string | null;
  showToast: (msg: string) => void;
  consent: ConsentChoice;
  setConsentChoice: (choice: 'accepted' | 'declined') => void;
  trackEvent: (payload: TrackEventPayload) => void;
  activeStoreName: string;
  storeRegion: StoreRegionKey;
  activeStore: StoreRegionMeta;
  detectedRegion: StoreRegionKey | null;
  regionMismatchDismissed: boolean;
  setStoreRegion: (region: StoreRegionKey, manual?: boolean) => void;
  dismissRegionMismatch: () => void;
  reportShippingCountry: (country: string) => void;
  getProductRegionPricing: (product: Product) => {
    currency: StoreCurrencyCode;
    regularPrice: number;
    effectivePrice: number;
    hasDiscount: boolean;
  };
  convertGbpToStore: (gbpAmount: number) => number;
  formatStoreAmount: (amountInStoreCurrency: number, currencyOverride?: string) => string;
  formatFromGbp: (gbpAmount: number) => string;
  resolveCartItemPrice: (item: CartItem) => number;
}

const StoreContext = createContext<StoreContextValue | null>(null);

const CART_STORAGE_KEY = 'wealvano_cart_v1';
const WISHLIST_STORAGE_KEY = 'wealvano_wishlist_v1';
const CONSENT_STORAGE_KEY = 'wealvano_analytics_consent_v1';
const SESSION_STORAGE_KEY = 'wealvano_session_id_v1';
const RETURNING_STORAGE_KEY = 'wealvano_returning_visitor_v1';
const REGION_STORAGE_KEY = 'wealvano_store_region_v1';
const REGION_MANUAL_KEY = 'wealvano_store_region_manual_v1';

function parseStoreParam(raw: string | null): StoreRegionKey | null {
  if (!raw) return null;
  const upper = raw.trim().toUpperCase();
  if (isValidStoreRegion(upper)) return upper;
  return detectRegionFromCountry(raw);
}

function getBrowserDetectedRegion(): StoreRegionKey | null {
  try {
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const locale = navigator.language;
    return detectRegionFromSignals({ timeZone, locale });
  } catch {
    return null;
  }
}

function getOrCreateSessionId(): { sessionId: string; isReturning: boolean } {
  try {
    const existing = sessionStorage.getItem(SESSION_STORAGE_KEY);
    const hasVisitedBefore = localStorage.getItem(RETURNING_STORAGE_KEY) === '1';
    if (existing) return { sessionId: existing, isReturning: hasVisitedBefore };
    const created = `wlv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    sessionStorage.setItem(SESSION_STORAGE_KEY, created);
    localStorage.setItem(RETURNING_STORAGE_KEY, '1');
    return { sessionId: created, isReturning: hasVisitedBefore };
  } catch {
    return { sessionId: `wlv_${Date.now().toString(36)}`, isReturning: false };
  }
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [route, setRoute] = useState<string>(() => window.location.pathname + window.location.search);
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [, setAuthTick] = useState(0);

  const [products, setProducts] = useState<Product[]>(DEFAULT_PRODUCTS);
  const [firestoreProductIds, setFirestoreProductIds] = useState<string[]>([]);
  const [promoBanners, setPromoBanners] = useState<PromoBanner[]>(DEFAULT_PROMO_BANNERS);
  const [siteSettings, setSiteSettings] = useState<SiteSettings>(DEFAULT_SITE_SETTINGS);
  const [catalogFromFirestore, setCatalogFromFirestore] = useState(false);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [consent, setConsent] = useState<ConsentChoice>(() => {
    try {
      const saved = localStorage.getItem(CONSENT_STORAGE_KEY);
      if (saved === 'accepted' || saved === 'declined') return saved;
    } catch {
      // ignore
    }
    return 'pending';
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const saved = localStorage.getItem(CART_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [wishlistIds, setWishlistIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem(WISHLIST_STORAGE_KEY);
      return saved ? (JSON.parse(saved) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  const [storeRegion, setStoreRegionState] = useState<StoreRegionKey>(() => {
    try {
      const urlParam = parseStoreParam(new URLSearchParams(window.location.search).get('store'));
      if (urlParam) return urlParam;
      const saved = localStorage.getItem(REGION_STORAGE_KEY);
      if (isValidStoreRegion(saved)) return saved;
    } catch {
      // ignore
    }
    return getBrowserDetectedRegion() || 'GB';
  });

  const [detectedRegion, setDetectedRegion] = useState<StoreRegionKey | null>(() =>
    getBrowserDetectedRegion()
  );
  const [regionMismatchDismissed, setRegionMismatchDismissed] = useState(false);

  const sessionCreatedRef = useRef(false);
  const lastPageTrackedRef = useRef<string>('');
  const cartSyncTimerRef = useRef<number | null>(null);

  const activeStoreName = useMemo(
    () => (siteSettings.storeName || 'WEALVANO').trim() || 'WEALVANO',
    [siteSettings.storeName]
  );

  useEffect(() => {
    document.title = `${activeStoreName} — Contemporary Fashion`;
  }, [activeStoreName]);

  const setStoreRegion = useCallback((region: StoreRegionKey, manual = true) => {
    setStoreRegionState(region);
    setRegionMismatchDismissed(false);
    try {
      localStorage.setItem(REGION_STORAGE_KEY, region);
      if (manual) {
        localStorage.setItem(REGION_MANUAL_KEY, '1');
      }
    } catch {
      // ignore
    }
  }, []);

  const dismissRegionMismatch = useCallback(() => {
    setRegionMismatchDismissed(true);
  }, []);

  const reportShippingCountry = useCallback((country: string) => {
    const mapped = detectRegionFromCountry(country);
    if (mapped) {
      setDetectedRegion(mapped);
      setRegionMismatchDismissed(false);
    }
  }, []);

  useEffect(() => {
    const queryStore = parseStoreParam(new URLSearchParams(route.split('?')[1] || '').get('store'));
    if (queryStore) {
      setStoreRegionState(queryStore);
      setRegionMismatchDismissed(false);
    }
  }, [route]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await fetch('/api/geo');
        const data = (await res.json()) as {
          countryCode?: string | null;
          detectedRegion?: StoreRegionKey | null;
        };
        if (cancelled) return;
        const browserFallback = getBrowserDetectedRegion();
        const serverRegion =
          (isValidStoreRegion(data.detectedRegion) ? data.detectedRegion : null) ||
          detectRegionFromCountry(data.countryCode) ||
          browserFallback;

        if (serverRegion) {
          setDetectedRegion(serverRegion);
          const hasQueryOverride = Boolean(
            parseStoreParam(new URLSearchParams(window.location.search).get('store'))
          );
          let isManual = false;
          try {
            isManual = localStorage.getItem(REGION_MANUAL_KEY) === '1';
          } catch {
            // ignore
          }
          if (!hasQueryOverride && !isManual) {
            setStoreRegionState(serverRegion);
            try {
              localStorage.setItem(REGION_STORAGE_KEY, serverRegion);
            } catch {
              // ignore
            }
          }
        }
      } catch {
        // fallback cleanly to browser timezone/locale
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 3200);
    return () => clearTimeout(t);
  }, [toast]);

  const setConsentChoice = useCallback((choice: 'accepted' | 'declined') => {
    setConsent(choice);
    try {
      localStorage.setItem(CONSENT_STORAGE_KEY, choice);
    } catch {
      // ignore
    }
  }, []);

  const trackEvent = useCallback(
    (payload: TrackEventPayload) => {
      if (consent !== 'accepted') return;
      const pathNow = payload.path || window.location.pathname;
      if (pathNow.startsWith('/admin')) return;

      const { sessionId, isReturning } = getOrCreateSessionId();
      const deviceType: 'desktop' | 'mobile' = window.innerWidth < 768 ? 'mobile' : 'desktop';
      const searchParams = new URLSearchParams(window.location.search);
      const utmSource = searchParams.get('utm_source') || '';
      const utmMedium = searchParams.get('utm_medium') || '';
      const utmCampaign = searchParams.get('utm_campaign') || '';
      let referrerHost = '';
      try {
        if (document.referrer) {
          const parsed = new URL(document.referrer);
          if (parsed.hostname !== window.location.hostname) referrerHost = parsed.hostname;
        }
      } catch {
        // ignore
      }

      const eventPayload: Record<string, unknown> = {
        eventType: payload.eventType,
        sessionId,
        path: pathNow.slice(0, 300),
        deviceType,
        locale: navigator.language || 'en-GB',
        createdAt: serverTimestamp(),
      };
      if (user?.uid) eventPayload.userId = user.uid;
      if (payload.productId) eventPayload.productId = payload.productId;
      if (payload.productName) eventPayload.productName = payload.productName.slice(0, 160);
      if (payload.category) eventPayload.category = payload.category;
      if (typeof payload.value === 'number' && payload.value >= 0) eventPayload.value = payload.value;
      if (referrerHost) eventPayload.referrer = referrerHost;
      if (utmSource) eventPayload.utmSource = utmSource.slice(0, 100);
      if (utmMedium) eventPayload.utmMedium = utmMedium.slice(0, 100);
      if (utmCampaign) eventPayload.utmCampaign = utmCampaign.slice(0, 120);

      void addDoc(collection(db, 'analyticsEvents'), eventPayload).catch(() => {
        // telemetry errors stay non-blocking
      });

      const sessRef = doc(db, 'visitorSessions', sessionId);
      if (!sessionCreatedRef.current) {
        sessionCreatedRef.current = true;
        void setDoc(sessRef, {
          sessionId,
          isReturning,
          deviceType,
          referrer: referrerHost,
          utmSource: utmSource.slice(0, 100),
          lastPath: pathNow.slice(0, 300),
          locale: navigator.language || 'en-GB',
          lastActiveAt: serverTimestamp(),
          createdAt: serverTimestamp(),
        }).catch(() => {});
      } else {
        void setDoc(
          sessRef,
          {
            lastPath: pathNow.slice(0, 300),
            lastActiveAt: serverTimestamp(),
          },
          { merge: true }
        ).catch(() => {});
      }
    },
    [consent, user]
  );

  // Track page_view when route changes (with consent)
  useEffect(() => {
    if (consent !== 'accepted') return;
    const pathOnly = route.split('?')[0] || '/';
    if (lastPageTrackedRef.current === route) return;
    lastPageTrackedRef.current = route;
    trackEvent({ eventType: 'page_view', path: pathOnly });
  }, [route, consent, trackEvent]);

  const navigate = useCallback((to: string) => {
    if (to === window.location.pathname + window.location.search) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    window.history.pushState({}, '', to);
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      setRoute(window.location.pathname + window.location.search);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // ignore storage quota errors
    }
  }, [cart]);

  // Lightweight debounced abandoned basket tracking for verified customers (never per keystroke)
  useEffect(() => {
    if (!authReady || !user || !user.emailVerified || !user.email) return;
    if (cartSyncTimerRef.current) {
      window.clearTimeout(cartSyncTimerRef.current);
    }
    cartSyncTimerRef.current = window.setTimeout(() => {
      void (async () => {
        try {
          const cartDocRef = doc(db, 'abandonedCarts', user.uid);
          if (cart.length === 0) {
            await deleteDoc(cartDocRef).catch(() => {});
            return;
          }
          const privSnap = await getDoc(doc(db, 'users', user.uid, 'private', 'profile')).catch(() => null);
          const privData = privSnap && privSnap.exists() ? privSnap.data() : {};
          const marketingOptIn = privData.marketingOptIn !== false;
          await setDoc(cartDocRef, {
            userId: user.uid,
            customerName: user.displayName || 'Customer',
            email: user.email || '',
            items: cart.slice(0, 30),
            subtotal: calculateSubtotal(cart),
            marketingOptIn,
            status: 'active',
            reminderStage: 0,
            updatedAt: serverTimestamp(),
          });
        } catch {
          // non-blocking
        }
      })();
    }, 1800);

    return () => {
      if (cartSyncTimerRef.current) window.clearTimeout(cartSyncTimerRef.current);
    };
  }, [cart, authReady, user]);

  useEffect(() => {
    try {
      localStorage.setItem(WISHLIST_STORAGE_KEY, JSON.stringify(wishlistIds));
    } catch {
      // ignore
    }
  }, [wishlistIds]);

  const refreshCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    try {
      const [settingsSnap, productsSnap, bannersSnap] = await Promise.all([
        getDoc(doc(db, 'siteSettings', 'main')),
        getDocs(query(collection(db, 'products'), limit(120))),
        getDocs(query(collection(db, 'promoBanners'), limit(25))).catch(() => null),
      ]);

      const nextSettings: SiteSettings = settingsSnap.exists()
        ? {
            ...DEFAULT_SITE_SETTINGS,
            ...(settingsSnap.data() as Partial<SiteSettings>),
          }
        : DEFAULT_SITE_SETTINGS;
      setSiteSettings(nextSettings);

      if (!productsSnap.empty) {
        const fsList: Product[] = productsSnap.docs.map((d) => ({
          ...(d.data() as Omit<Product, 'id'>),
          id: d.id,
        }));
        const seeded = Boolean(nextSettings.catalogSeeded);
        setFirestoreProductIds(fsList.map((p) => p.id));
        setProducts(mergeCatalogProducts(fsList, DEFAULT_PRODUCTS, seeded));
        setCatalogFromFirestore(seeded);
      } else {
        setFirestoreProductIds([]);
        setProducts(DEFAULT_PRODUCTS);
        setCatalogFromFirestore(false);
      }

      if (bannersSnap && !bannersSnap.empty) {
        const list = bannersSnap.docs
          .map((d) => ({ ...(d.data() as Omit<PromoBanner, 'id'>), id: d.id }))
          .sort((a, b) => a.displayOrder - b.displayOrder);
        setPromoBanners(list);
      } else {
        setPromoBanners(DEFAULT_PROMO_BANNERS);
      }
    } catch (err) {
      console.warn('Using bundled catalog fallback:', err);
      setFirestoreProductIds([]);
      setProducts(DEFAULT_PRODUCTS);
      setPromoBanners(DEFAULT_PROMO_BANNERS);
      setSiteSettings(DEFAULT_SITE_SETTINGS);
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  useEffect(() => {
    void refreshCatalog();
  }, [refreshCatalog]);

  const syncSignedInUser = useCallback(async (currentUser: User | null) => {
    setUser(currentUser);
    if (currentUser && currentUser.emailVerified) {
      let adminFlag = isAdminEmail(currentUser.email);
      if (!adminFlag) {
        try {
          const adminMarker = await getDoc(doc(db, 'admins', currentUser.uid));
          adminFlag = adminMarker.exists();
        } catch {
          adminFlag = false;
        }
      }
      setIsAdmin(adminFlag);

      try {
        const userRef = doc(db, 'users', currentUser.uid);
        const existingUser = await getDoc(userRef);
        if (!existingUser.exists()) {
          await setDoc(userRef, {
            uid: currentUser.uid,
            displayName: currentUser.displayName || 'Wealvano Customer',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        const privRef = doc(db, 'users', currentUser.uid, 'private', 'profile');
        const existingPriv = await getDoc(privRef);
        if (!existingPriv.exists()) {
          await setDoc(privRef, {
            uid: currentUser.uid,
            email: currentUser.email || '',
            accountStatus: 'active',
            marketingOptIn: true,
            updatedAt: serverTimestamp(),
          });
        }
        const wlSnap = await getDocs(
          query(collection(db, 'users', currentUser.uid, 'wishlist'), limit(50))
        );
        if (!wlSnap.empty) {
          setWishlistIds(wlSnap.docs.map((d) => d.id));
        }
      } catch (err) {
        console.warn('Profile sync notice:', err);
      }
    } else {
      setIsAdmin(false);
    }
    setAuthReady(true);
  }, []);

  useEffect(() => {
    const unsub = onAuthStateChanged(
      auth,
      (currentUser) => {
        void syncSignedInUser(currentUser);
      },
      (err) => {
        console.warn('Auth state notice:', err);
        setIsAdmin(false);
        setAuthReady(true);
      }
    );
    return unsub;
  }, [syncSignedInUser]);

  const mapAuthError = useCallback((err: unknown): AuthActionResult => {
    const code =
      typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code) : '';
    if (code === 'auth/operation-not-allowed') {
      return {
        ok: false,
        consoleSetupNeeded: true,
        error:
          'Email/Password authentication must be enabled in Firebase Console (Authentication → Sign-in method) for this project.',
      };
    }
    if (
      code === 'auth/invalid-credential' ||
      code === 'auth/wrong-password' ||
      code === 'auth/user-not-found'
    ) {
      return {
        ok: false,
        error:
          'Incorrect email or password. If this is your first time using this email, select Create Account first.',
      };
    }
    if (code === 'auth/email-already-in-use') {
      return {
        ok: false,
        error: 'An account with this email already exists. Switch to Sign In to continue.',
      };
    }
    if (code === 'auth/weak-password') {
      return {
        ok: false,
        error: 'Password must be at least 6 characters long.',
      };
    }
    if (code === 'auth/invalid-email') {
      return {
        ok: false,
        error: 'Please enter a valid email address.',
      };
    }
    if (code === 'auth/too-many-requests') {
      return {
        ok: false,
        error: 'Too many sign-in attempts. Please wait a moment and try again.',
      };
    }
    if (code === 'auth/requires-recent-login') {
      return {
        ok: false,
        error: 'Please verify your current password or sign in again before updating your password.',
      };
    }
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Authentication failed. Please try again.',
    };
  }, []);

  const signInWithGoogle = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      showToast('Signed in to WEALVANO');
    } catch (err) {
      const code =
        typeof err === 'object' && err && 'code' in err ? String((err as { code?: string }).code) : '';
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
        showToast('Sign-in popup blocked — use Email & Password or open a full browser tab');
      } else {
        showToast(err instanceof Error ? err.message : 'Sign-in cancelled');
      }
    }
  }, [showToast]);

  const signInWithEmail = useCallback(
    async (rawEmail: string, password: string): Promise<AuthActionResult> => {
      const email = normalizeAuthEmail(rawEmail);
      if (!email || !email.includes('@')) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (!password) {
        return { ok: false, error: 'Please enter your password.' };
      }
      try {
        const cred = await signInWithEmailAndPassword(auth, email, password);
        if (!cred.user.emailVerified) {
          void sendEmailVerification(cred.user).catch(() => {});
          showToast('Verify your email via the link sent to your inbox');
          return { ok: true, needsVerification: true };
        }
        await syncSignedInUser(cred.user);
        showToast('Signed in to WEALVANO');
        return { ok: true, needsVerification: false };
      } catch (err) {
        return mapAuthError(err);
      }
    },
    [mapAuthError, showToast, syncSignedInUser]
  );

  const signUpWithEmail = useCallback(
    async (name: string, rawEmail: string, password: string): Promise<AuthActionResult> => {
      const email = normalizeAuthEmail(rawEmail);
      if (!email || !email.includes('@')) {
        return { ok: false, error: 'Please enter a valid email address.' };
      }
      if (password.length < 6) {
        return { ok: false, error: 'Password must be at least 6 characters.' };
      }
      try {
        const cred = await createUserWithEmailAndPassword(auth, email, password);
        if (name.trim()) {
          await updateProfile(cred.user, { displayName: name.trim().slice(0, 80) }).catch(() => {});
        }
        await sendEmailVerification(cred.user).catch(() => {});
        await syncSignedInUser(cred.user);
        showToast('Account created — check your inbox to verify your email');
        return { ok: true, needsVerification: !cred.user.emailVerified };
      } catch (err) {
        return mapAuthError(err);
      }
    },
    [mapAuthError, showToast, syncSignedInUser]
  );

  const sendPasswordReset = useCallback(
    async (rawEmail: string): Promise<AuthActionResult> => {
      const email = normalizeAuthEmail(rawEmail);
      if (!email || !email.includes('@')) {
        return { ok: false, error: 'Please enter the account email address first.' };
      }
      try {
        await sendPasswordResetEmail(auth, email);
        showToast(`Password reset sent to ${email}`);
        return { ok: true };
      } catch (err) {
        return mapAuthError(err);
      }
    },
    [mapAuthError, showToast]
  );

  const changePassword = useCallback(
    async (currentPassword: string, newPassword: string): Promise<AuthActionResult> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.email) {
        return { ok: false, error: 'Sign in first to update your password.' };
      }
      const hasPasswordProvider = currentUser.providerData.some(
        (provider) => provider.providerId === 'password'
      );
      if (!hasPasswordProvider) {
        return {
          ok: false,
          error:
            'This session uses Google Sign-In. Manage your password in Google Account settings, or sign in with an email/password account.',
        };
      }
      if (!currentPassword) {
        return { ok: false, error: 'Enter your current password to verify your identity.' };
      }
      if (newPassword.length < 6) {
        return { ok: false, error: 'New password must be at least 6 characters long.' };
      }
      if (newPassword === currentPassword) {
        return { ok: false, error: 'Choose a new password that differs from your current password.' };
      }
      try {
        const credential = EmailAuthProvider.credential(currentUser.email, currentPassword);
        await reauthenticateWithCredential(currentUser, credential);
        await updatePassword(currentUser, newPassword);
        showToast('Password updated successfully');
        return { ok: true };
      } catch (err) {
        return mapAuthError(err);
      }
    },
    [mapAuthError, showToast]
  );

  const resendVerificationEmail = useCallback(async (): Promise<AuthActionResult> => {
    if (!auth.currentUser) {
      return { ok: false, error: 'No signed-in session found.' };
    }
    try {
      await sendEmailVerification(auth.currentUser);
      showToast(`Verification link sent to ${auth.currentUser.email}`);
      return { ok: true };
    } catch (err) {
      return mapAuthError(err);
    }
  }, [mapAuthError, showToast]);

  const refreshAuthSession = useCallback(async (): Promise<{ verified: boolean }> => {
    if (!auth.currentUser) return { verified: false };
    try {
      await auth.currentUser.reload();
      await auth.currentUser.getIdToken(true);
      await syncSignedInUser(auth.currentUser);
      setAuthTick((n) => n + 1);
      if (auth.currentUser.emailVerified) {
        showToast('Email verified — full access unlocked');
        return { verified: true };
      }
      showToast('Verification not detected yet — open the link in your email inbox');
      return { verified: false };
    } catch {
      return { verified: false };
    }
  }, [showToast, syncSignedInUser]);

  const signOut = useCallback(async () => {
    await fbSignOut(auth);
    setIsAdmin(false);
    showToast('Signed out');
  }, [showToast]);

  const addToCart = useCallback(
    (item: Omit<CartItem, 'quantity'>, quantity = 1) => {
      setCart((prev) => {
        const idx = prev.findIndex(
          (i) =>
            i.productId === item.productId &&
            i.size === item.size &&
            i.colorName === item.colorName
        );
        if (idx >= 0) {
          const updated = [...prev];
          const nextQty = Math.min(item.maxStock || 99, updated[idx].quantity + quantity);
          updated[idx] = { ...updated[idx], quantity: nextQty };
          return updated;
        }
        return [...prev, { ...item, quantity: Math.min(item.maxStock || 99, quantity) }];
      });
      setCartDrawerOpen(true);
      showToast(`${item.name} added to bag`);
      trackEvent({
        eventType: 'add_to_cart',
        productId: item.productId,
        productName: item.name,
        value: item.price * quantity,
      });
    },
    [showToast, trackEvent]
  );

  const updateCartQty = useCallback(
    (productId: string, size: string, colorName: string, delta: number) => {
      setCart((prev) =>
        prev
          .map((item) => {
            if (
              item.productId === productId &&
              item.size === size &&
              item.colorName === colorName
            ) {
              const next = item.quantity + delta;
              if (next <= 0) {
                trackEvent({ eventType: 'remove_from_cart', productId, productName: item.name });
                return null;
              }
              return { ...item, quantity: Math.min(item.maxStock || 99, next) };
            }
            return item;
          })
          .filter((x): x is CartItem => x !== null)
      );
    },
    [trackEvent]
  );

  const removeFromCart = useCallback(
    (productId: string, size: string, colorName: string) => {
      const target = cart.find(
        (i) => i.productId === productId && i.size === size && i.colorName === colorName
      );
      if (target) {
        trackEvent({ eventType: 'remove_from_cart', productId, productName: target.name });
      }
      setCart((prev) =>
        prev.filter(
          (i) => !(i.productId === productId && i.size === size && i.colorName === colorName)
        )
      );
    },
    [cart, trackEvent]
  );

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleWishlist = useCallback(
    async (product: Product) => {
      const exists = wishlistIds.includes(product.id);
      const nextIds = exists
        ? wishlistIds.filter((id) => id !== product.id)
        : [...wishlistIds, product.id];
      setWishlistIds(nextIds);
      showToast(exists ? 'Removed from wishlist' : 'Saved to wishlist');

      if (user && user.emailVerified) {
        const wlPath = `users/${user.uid}/wishlist`;
        try {
          if (exists) {
            await deleteDoc(doc(db, wlPath, product.id));
          } else {
            await setDoc(doc(db, wlPath, product.id), {
              productId: product.id,
              name: product.name,
              price: product.discountPrice ?? product.price,
              image: product.images[0] || '',
              createdAt: serverTimestamp(),
            });
          }
        } catch (err) {
          handleFirestoreError(err, exists ? OperationType.DELETE : OperationType.WRITE, wlPath);
        }
      }
    },
    [user, wishlistIds, showToast]
  );

  const isWishlisted = useCallback(
    (productId: string) => wishlistIds.includes(productId),
    [wishlistIds]
  );

  const categories = useMemo(
    () => resolveStoreCategories(siteSettings, DEFAULT_CATEGORIES),
    [siteSettings]
  );

  const activeCategories = useMemo(
    () => categories.filter((c) => c.enabled),
    [categories]
  );

  const visibleProducts = useMemo(
    () => products.filter((p) => isProductVisibleToShopper(p)),
    [products]
  );

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const activeStore = useMemo(() => STORE_REGIONS[storeRegion], [storeRegion]);

  const getProductRegionPricing = useCallback(
    (product: Product) => resolveProductRegionPrices(product, storeRegion, siteSettings),
    [storeRegion, siteSettings]
  );

  const convertGbpToStore = useCallback(
    (gbpAmount: number) => convertGbpAmount(gbpAmount, storeRegion, siteSettings),
    [storeRegion, siteSettings]
  );

  const formatStoreAmount = useCallback(
    (amountInStoreCurrency: number, currencyOverride?: string) =>
      formatMoney(amountInStoreCurrency, currencyOverride || activeStore.currency),
    [activeStore.currency]
  );

  const formatFromGbp = useCallback(
    (gbpAmount: number) =>
      formatMoney(convertGbpAmount(gbpAmount, storeRegion, siteSettings), activeStore.currency),
    [storeRegion, siteSettings, activeStore.currency]
  );

  const resolveCartItemPrice = useCallback(
    (item: CartItem) => {
      const product = products.find((p) => p.id === item.productId);
      if (product) {
        return resolveProductRegionPrices(product, storeRegion, siteSettings).effectivePrice;
      }
      return convertGbpAmount(item.price, storeRegion, siteSettings);
    },
    [products, storeRegion, siteSettings]
  );

  const value = useMemo<StoreContextValue>(
    () => ({
      route,
      navigate,
      user,
      authReady,
      isAdmin,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      changePassword,
      resendVerificationEmail,
      refreshAuthSession,
      signOut,
      products,
      visibleProducts,
      categories,
      activeCategories,
      firestoreProductIds,
      promoBanners,
      siteSettings,
      catalogFromFirestore,
      loadingCatalog,
      refreshCatalog,
      cart,
      cartCount,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      cartDrawerOpen,
      setCartDrawerOpen,
      searchOpen,
      setSearchOpen,
      wishlistIds,
      toggleWishlist,
      isWishlisted,
      toast,
      showToast,
      consent,
      setConsentChoice,
      trackEvent,
      activeStoreName,
      storeRegion,
      activeStore,
      detectedRegion,
      regionMismatchDismissed,
      setStoreRegion,
      dismissRegionMismatch,
      reportShippingCountry,
      getProductRegionPricing,
      convertGbpToStore,
      formatStoreAmount,
      formatFromGbp,
      resolveCartItemPrice,
    }),
    [
      route,
      navigate,
      user,
      authReady,
      isAdmin,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      changePassword,
      resendVerificationEmail,
      refreshAuthSession,
      signOut,
      products,
      visibleProducts,
      categories,
      activeCategories,
      firestoreProductIds,
      promoBanners,
      siteSettings,
      catalogFromFirestore,
      loadingCatalog,
      refreshCatalog,
      cart,
      cartCount,
      addToCart,
      updateCartQty,
      removeFromCart,
      clearCart,
      cartDrawerOpen,
      searchOpen,
      wishlistIds,
      toggleWishlist,
      isWishlisted,
      toast,
      showToast,
      consent,
      setConsentChoice,
      trackEvent,
      activeStoreName,
      storeRegion,
      activeStore,
      detectedRegion,
      regionMismatchDismissed,
      setStoreRegion,
      dismissRegionMismatch,
      reportShippingCountry,
      getProductRegionPricing,
      convertGbpToStore,
      formatStoreAmount,
      formatFromGbp,
      resolveCartItemPrice,
    ]
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
