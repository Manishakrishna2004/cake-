import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, doc, limit, onSnapshot, query, where } from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  isTransientFirestoreError,
  OperationType,
  OWNER_EMAIL,
} from './lib/firebase';
import { isNonCakeCategory } from './lib/cakeplusBrand';
import {
  ensureUserProfile,
  fetchCustomCakeOptions,
  markAllNotificationsRead,
  markNotificationRead,
  syncTwoDayDeliveryReminders,
} from './lib/firestoreService';
import { isStaffActivationInProgress } from './lib/staffInviteService';
import {
  isCampaignActiveAt,
  parseCampaignBoundMs,
  subscribeToPublishedStorefrontCampaigns,
} from './lib/broadcastService';
import { CAKEPLUS_PUBLIC_FALLBACK, DEFAULT_CUSTOM_CAKE_OPTIONS } from './lib/seedData';
import {
  isKitchenRole,
  type Address,
  type AppView,
  type BakeryNotification,
  type BroadcastCampaign,
  type CartItem,
  type CustomCakeOptionsConfig,
  type KitchenStaff,
  type Order,
  type Product,
  type UserProfile,
} from './types/bakery';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { AuthView } from './components/AuthView';
import { StorefrontHome } from './components/StorefrontHome';
import { CatalogView } from './components/CatalogView';
import { AboutView, ContactView } from './components/AboutContactViews';
import { KitchenStoryView } from './components/KitchenStoryView';
import { GalleryView } from './components/GalleryView';
import { CustomCakeStudio } from './components/CustomCakeStudio';
import { CartView } from './components/CartView';
import { OrdersView } from './components/OrdersView';
import { AccountView } from './components/AccountView';
import { FestivalPromotionPopup } from './components/FestivalPromotionPopup';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OwnerDashboard, type OwnerTab } from './components/OwnerDashboard';
import { KitchenDashboard } from './components/KitchenDashboard';
import { PasswordChangeGate } from './components/PasswordChangeGate';
import { StaffActivationView } from './components/StaffActivationView';

const CART_STORAGE_KEY = 'cakeplus_cart_v1';

const VALID_VIEWS: AppView[] = [
  'store',
  'about',
  'our-kitchen',
  'cakes',
  'products',
  'catalog',
  'contact',
  'gallery',
  'custom-cake',
  'cart',
  'orders',
  'account',
  'owner',
  'kitchen',
  'login',
  'activate-staff',
];

function parseRouteFromLocation(): {
  view: AppView;
  staffMode: boolean;
  inviteToken: string;
} {
  if (typeof window === 'undefined') {
    return { view: 'store', staffMode: false, inviteToken: '' };
  }
  const rawHashFull = window.location.hash.replace(/^#\/?/, '').trim();
  const [hashRoutePart, hashQueryPart = ''] = rawHashFull.split('?');
  const rawPath = window.location.pathname.replace(/^\/+|\/+$/g, '').trim().toLowerCase();
  const hashRoute = hashRoutePart.trim().toLowerCase();
  const token = hashRoute || rawPath;

  const hashParams = new URLSearchParams(hashQueryPart);
  const searchParams = new URLSearchParams(window.location.search);
  const inviteToken = (hashParams.get('token') || searchParams.get('token') || '').trim();

  if (token === 'activate-staff') {
    return { view: 'activate-staff', staffMode: false, inviteToken };
  }
  if (!token || token === 'store' || token === 'home') {
    return { view: 'store', staffMode: false, inviteToken: '' };
  }
  if (token === 'admin' || token === 'owner') {
    return { view: 'owner', staffMode: false, inviteToken: '' };
  }
  if (token === 'staff-login' || token === 'kitchen-login') {
    return { view: 'login', staffMode: true, inviteToken: '' };
  }
  if (VALID_VIEWS.includes(token as AppView)) {
    return { view: token as AppView, staffMode: false, inviteToken: '' };
  }
  return { view: 'store', staffMode: false, inviteToken: '' };
}

function getDashboardForRole(profile: UserProfile | null, fallback: AppView = 'account'): AppView {
  if (profile?.role === 'owner') return 'owner';
  if (isKitchenRole(profile?.role)) return 'kitchen';
  return fallback;
}

export default function App() {
  const initialRoute = useMemo(() => parseRouteFromLocation(), []);
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [view, setView] = useState<AppView>(initialRoute.view);
  const [staffLoginMode, setStaffLoginMode] = useState<boolean>(initialRoute.staffMode);
  const [staffInviteToken, setStaffInviteToken] = useState<string>(initialRoute.inviteToken);
  const [postAuthRedirect, setPostAuthRedirect] = useState<AppView | null>(null);
  const [catalogCategory, setCatalogCategory] = useState<string>('All Cakes');
  const [ownerTab, setOwnerTab] = useState<OwnerTab>('overview');

  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [legacyAssignedOrders, setLegacyAssignedOrders] = useState<Order[]>([]);
  const [teamAssignedOrders, setTeamAssignedOrders] = useState<Order[]>([]);
  const [openBranchOrders, setOpenBranchOrders] = useState<Order[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [staff, setStaff] = useState<KitchenStaff[]>([]);
  const [personalNotifications, setPersonalNotifications] = useState<BakeryNotification[]>([]);
  const [roleNotifications, setRoleNotifications] = useState<BakeryNotification[]>([]);

  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);
  const [customOptions, setCustomOptions] = useState<CustomCakeOptionsConfig>(
    DEFAULT_CUSTOM_CAKE_OPTIONS
  );
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [mapsQuotaExceeded, setMapsQuotaExceeded] = useState(false);
  const [firestoreOffline, setFirestoreOffline] = useState(false);
  const [rawStorefrontCampaigns, setRawStorefrontCampaigns] = useState<BroadcastCampaign[]>([]);
  const [promoClockMs, setPromoClockMs] = useState<number>(() => Date.now());
  const [dismissedPromoKeys, setDismissedPromoKeys] = useState<string[]>(() => {
    try {
      const raw = sessionStorage.getItem('cakeplus_seen_promo_keys_v1');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  });

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    const onQuota = () => setMapsQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => window.removeEventListener('gmp-quota-exceeded', onQuota);
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(cart));
    } catch {
      // Ignore storage quota errors
    }
  }, [cart]);

  const showToast = useCallback((message: string) => {
    setToast(message);
    window.setTimeout(() => {
      setToast((cur) => (cur === message ? null : cur));
    }, 3400);
  }, []);

  const syncHash = useCallback((next: AppView, staffMode = false) => {
    if (typeof window === 'undefined') return;
    const nextHash =
      next === 'login' && staffMode ? '#staff-login' : next === 'store' ? '' : `#${next}`;
    const isLeavingActivation =
      next !== 'activate-staff' &&
      (window.location.pathname.toLowerCase().replace(/^\/+|\/+$/g, '') === 'activate-staff' ||
        new URLSearchParams(window.location.search).has('token'));
    const base = isLeavingActivation
      ? '/'
      : window.location.pathname + window.location.search;
    if (isLeavingActivation || window.location.hash !== nextHash) {
      window.history.replaceState(null, '', base + nextHash);
    }
  }, []);

  const navigate = useCallback(
    (next: AppView, category?: string, options?: { staffMode?: boolean }) => {
      if (next === 'owner') {
        const validOwnerTabs: OwnerTab[] = [
          'overview',
          'production',
          'orders',
          'products',
          'custom-options',
          'customers',
          'kitchen',
          'reports',
        ];
        if (category && validOwnerTabs.includes(category as OwnerTab)) {
          setOwnerTab(category as OwnerTab);
        } else {
          setOwnerTab('overview');
        }
      } else if (category) {
        setCatalogCategory(category);
      } else if (next === 'cakes') {
        setCatalogCategory('All Cakes');
      } else if (next === 'products') {
        setCatalogCategory('All Products');
      }
      const nextStaffMode = next === 'login' ? Boolean(options?.staffMode) : false;
      setStaffLoginMode(nextStaffMode);
      if (next !== 'login') {
        setPostAuthRedirect(null);
      }
      setView(next);
      syncHash(next, nextStaffMode);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
    [syncHash]
  );

  useEffect(() => {
    const onLocationChange = () => {
      const parsed = parseRouteFromLocation();
      setStaffLoginMode(parsed.staffMode);
      setStaffInviteToken(parsed.inviteToken);
      setView(parsed.view);
    };
    window.addEventListener('hashchange', onLocationChange);
    window.addEventListener('popstate', onLocationChange);
    return () => {
      window.removeEventListener('hashchange', onLocationChange);
      window.removeEventListener('popstate', onLocationChange);
    };
  }, []);

  const loadProfile = useCallback(
    async (uid: string, email: string, displayName: string): Promise<UserProfile | null> => {
      try {
        const profile = await ensureUserProfile(uid, email, displayName);
        if (
          (profile.role === 'owner' || isKitchenRole(profile.role)) &&
          !auth.currentUser?.emailVerified
        ) {
          setUserProfile(null);
          return null;
        }
        setUserProfile(profile);
        setFirestoreOffline(false);
        return profile;
      } catch (err) {
        if (isTransientFirestoreError(err)) {
          setFirestoreOffline(true);
          const isOwnerAccount = email.toLowerCase() === OWNER_EMAIL.toLowerCase();
          if (isOwnerAccount && !auth.currentUser?.emailVerified) {
            setUserProfile(null);
            return null;
          }
          const fallback: UserProfile = {
            uid,
            name: displayName || email.split('@')[0] || 'Cake Plus Guest',
            email,
            phone: '',
            role: isOwnerAccount ? 'owner' : 'customer',
            notifyNewProducts: true,
            notifyOrderUpdates: true,
            notifyReminders: true,
          };
          setUserProfile((prev) => (prev?.uid === uid ? prev : fallback));
          return fallback;
        }
        setUserProfile(null);
        return null;
      }
    },
    []
  );

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser && firebaseUser.email) {
        if (isStaffActivationInProgress()) {
          setAuthReady(true);
          return;
        }
        const isOwnerEmail =
          firebaseUser.email.toLowerCase() === OWNER_EMAIL.toLowerCase();
        if (isOwnerEmail && !firebaseUser.emailVerified) {
          setUserProfile(null);
        } else {
          await loadProfile(
            firebaseUser.uid,
            firebaseUser.email,
            firebaseUser.displayName || firebaseUser.email.split('@')[0]
          );
        }
      } else {
        setUserProfile(null);
        setOrders([]);
        setLegacyAssignedOrders([]);
        setTeamAssignedOrders([]);
        setOpenBranchOrders([]);
        setAddresses([]);
        setPersonalNotifications([]);
        setRoleNotifications([]);
        setStaff([]);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [loadProfile]);

  const isOwner = userProfile?.role === 'owner';
  const isKitchenOnly = isKitchenRole(userProfile?.role);
  const isKitchen = isKitchenOnly || isOwner;
  const needsCustomerProfileCompletion = Boolean(
    userProfile &&
      userProfile.role === 'customer' &&
      (!userProfile.phone?.trim() || !userProfile.dateOfBirth?.trim())
  );

  useEffect(() => {
    if (!authReady || !userProfile) return;
    if (view === 'owner' && !isOwner) {
      navigate(isKitchenOnly ? 'kitchen' : 'account');
      showToast('Access restricted to Cake+ Admin.');
    } else if (view === 'kitchen' && !isKitchen) {
      navigate('account');
      showToast('Access restricted to Kitchen Staff.');
    } else if (view === 'account' && isOwner) {
      navigate('owner');
    } else if (view === 'account' && isKitchenOnly) {
      navigate('kitchen');
    } else if (view === 'orders' && isKitchenOnly) {
      navigate('kitchen');
      showToast('Kitchen Staff accounts can access only the Kitchen Dashboard.');
    }
  }, [authReady, userProfile, view, isOwner, isKitchenOnly, isKitchen, navigate, showToast]);

  useEffect(() => {
    void fetchCustomCakeOptions().then(setCustomOptions);
  }, []);

  // Single live listener for published storefront Festival Promotions (drives both popup & homepage section).
  useEffect(() => {
    return subscribeToPublishedStorefrontCampaigns((items) => {
      setRawStorefrontCampaigns(items);
      setPromoClockMs(Date.now());
    });
  }, []);

  // Wake up right at the next scheduled start or expiry timestamp (max 60s poll fallback)
  // so popups auto-close on expiry and start on schedule even without a page reload.
  useEffect(() => {
    if (rawStorefrontCampaigns.length === 0) return;
    const now = Date.now();
    let nextBoundaryMs = now + 60_000;
    for (const c of rawStorefrontCampaigns) {
      const bounds = [
        parseCampaignBoundMs(c.scheduledFor, 'start'),
        parseCampaignBoundMs(c.validFrom, 'start'),
        parseCampaignBoundMs(c.validUntil, 'end'),
      ];
      for (const b of bounds) {
        if (b !== null && b > now && b < nextBoundaryMs) {
          nextBoundaryMs = b + 250;
        }
      }
    }
    const delay = Math.max(500, Math.min(60_000, nextBoundaryMs - now));
    const timer = window.setTimeout(() => {
      setPromoClockMs(Date.now());
    }, delay);
    return () => window.clearTimeout(timer);
  }, [rawStorefrontCampaigns, promoClockMs]);

  const activeStorefrontCampaigns = useMemo(
    () => rawStorefrontCampaigns.filter((c) => isCampaignActiveAt(c, promoClockMs)),
    [rawStorefrontCampaigns, promoClockMs]
  );

  const promoViewerKey = useMemo(() => {
    if (!authReady) return null;
    if (isOwner || isKitchenOnly) return null;
    if (!userProfile) return 'guest';
    if (userProfile.role === 'customer') return `user:${userProfile.uid}`;
    return null;
  }, [authReady, isOwner, isKitchenOnly, userProfile]);

  const canShowPromoPopup = Boolean(
    promoViewerKey &&
      view !== 'login' &&
      view !== 'owner' &&
      view !== 'kitchen' &&
      view !== 'activate-staff' &&
      !needsCustomerProfileCompletion
  );

  const activePopupPromotion = useMemo(() => {
    if (!canShowPromoPopup || !promoViewerKey) return null;
    const activePromos = activeStorefrontCampaigns.filter((c) => c.kind === 'promotion');
    return (
      activePromos.find((promo) => !dismissedPromoKeys.includes(`${promoViewerKey}:${promo.id}`)) ??
      null
    );
  }, [canShowPromoPopup, promoViewerKey, activeStorefrontCampaigns, dismissedPromoKeys]);

  const handleClosePromoPopup = useCallback(() => {
    if (!activePopupPromotion || !promoViewerKey) return;
    const key = `${promoViewerKey}:${activePopupPromotion.id}`;
    setDismissedPromoKeys((prev) => {
      if (prev.includes(key)) return prev;
      const next = [...prev, key];
      try {
        sessionStorage.setItem('cakeplus_seen_promo_keys_v1', JSON.stringify(next));
      } catch {
        // Ignore sessionStorage errors in restricted browsing modes
      }
      return next;
    });
  }, [activePopupPromotion, promoViewerKey]);

  useEffect(() => {
    const q = isOwner
      ? query(collection(db, 'products'), limit(250))
      : query(collection(db, 'products'), where('isPublished', '==', true), limit(250));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setFirestoreOffline(false);
        setDbProducts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
        );
      },
      (error) => {
        if (isTransientFirestoreError(error)) {
          setFirestoreOffline(true);
          return;
        }
        if (isOwner) handleFirestoreError(error, OperationType.LIST, 'products');
      }
    );
    return unsubscribe;
  }, [isOwner]);

  const products = useMemo(() => {
    if (dbProducts.length > 0) return dbProducts;
    return CAKEPLUS_PUBLIC_FALLBACK;
  }, [dbProducts]);

  // Real-time session lockout & deactivation check for signed-in users
  const userUid = userProfile?.uid ?? null;
  useEffect(() => {
    if (!authReady || !userUid) return;
    let active = true;
    const unsubscribe = onSnapshot(
      doc(db, 'users', userUid),
      async (snap) => {
        if (!active || !snap.exists()) return;
        const data = snap.data() as UserProfile;
        if (isKitchenRole(data.role)) {
          if (data.employmentStatus === 'Inactive') {
            await signOut(auth);
            if (active) {
              navigate('login', undefined, { staffMode: true });
              showToast('This staff account has been deactivated. Please contact Cake+ Admin.');
            }
            return;
          }
          const validAfter = typeof data.sessionValidAfter === 'number' ? data.sessionValidAfter : 0;
          if (validAfter > 0 && auth.currentUser) {
            try {
              const tokenResult = await auth.currentUser.getIdTokenResult();
              const authTimeSec = Math.floor(new Date(tokenResult.authTime).getTime() / 1000);
              if (authTimeSec < validAfter) {
                await signOut(auth);
                if (active) {
                  navigate('login', undefined, { staffMode: true });
                  showToast(
                    'Your session ended because this account was reset or reassigned. Please sign in with your new password.'
                  );
                }
                return;
              }
            } catch {
              // Ignore transient token read issues
            }
          }
        }
        setUserProfile(data);
      },
      (error) => {
        if (isTransientFirestoreError(error)) return;
        // Ignore expected permission errors during immediate sign-out
      }
    );
    return () => {
      active = false;
      unsubscribe();
    };
  }, [authReady, userUid, navigate, showToast]);

  const userBranch = userProfile?.branch ?? '';
  const isKitchenInactive = isKitchenOnly && userProfile?.employmentStatus === 'Inactive';

  useEffect(() => {
    if (!authReady || !userUid || isKitchenInactive) return;

    if (isKitchenOnly) {
      const legacyQ = query(
        collection(db, 'orders'),
        where('assignedStaffUid', '==', userUid),
        limit(100)
      );
      const teamQ = query(
        collection(db, 'orders'),
        where('assignedStaffUids', 'array-contains', userUid),
        limit(100)
      );

      const unsubLegacy = onSnapshot(
        legacyQ,
        (snap) => {
          setLegacyAssignedOrders(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          );
        },
        (error) => {
          if (isTransientFirestoreError(error)) {
            setFirestoreOffline(true);
            return;
          }
          const code = (error as { code?: string })?.code ?? '';
          if (code === 'permission-denied') return;
          handleFirestoreError(error, OperationType.LIST, 'orders');
        }
      );

      const unsubTeam = onSnapshot(
        teamQ,
        (snap) => {
          setTeamAssignedOrders(
            snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
          );
        },
        (error) => {
          if (isTransientFirestoreError(error)) {
            setFirestoreOffline(true);
            return;
          }
          const code = (error as { code?: string })?.code ?? '';
          if (code === 'permission-denied') return;
          handleFirestoreError(error, OperationType.LIST, 'orders');
        }
      );

      return () => {
        unsubLegacy();
        unsubTeam();
      };
    }

    const q = isOwner
      ? query(collection(db, 'orders'), limit(120))
      : query(collection(db, 'orders'), where('customerId', '==', userUid), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setOrders(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
        );
      },
      (error) => {
        if (isTransientFirestoreError(error)) {
          setFirestoreOffline(true);
          return;
        }
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
    return unsubscribe;
  }, [authReady, userUid, isOwner, isKitchenOnly, isKitchenInactive]);

  useEffect(() => {
    if (!authReady || !userUid || !isKitchenOnly || isKitchenInactive || !userBranch) {
      setOpenBranchOrders([]);
      return;
    }
    const openQ = query(
      collection(db, 'orders'),
      where('assignmentMethod', '==', 'staff_self_selection'),
      where('teamOpenForVolunteers', '==', true),
      where('branch', '==', userBranch),
      limit(60)
    );
    return onSnapshot(
      openQ,
      (snap) => {
        setOpenBranchOrders(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
        );
      },
      (error) => {
        if (isTransientFirestoreError(error)) {
          setFirestoreOffline(true);
          return;
        }
        const code = (error as { code?: string })?.code ?? '';
        if (code === 'permission-denied') return;
        handleFirestoreError(error, OperationType.LIST, 'orders');
      }
    );
  }, [authReady, userUid, isKitchenOnly, isKitchenInactive, userBranch]);

  const effectiveKitchenOrders = useMemo(() => {
    if (!isKitchenOnly) return orders;
    const map = new Map<string, Order>();
    [...legacyAssignedOrders, ...teamAssignedOrders].forEach((o) => map.set(o.id, o));
    return Array.from(map.values()).sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
  }, [isKitchenOnly, orders, legacyAssignedOrders, teamAssignedOrders]);

  const currentStaffSlot = useMemo(() => {
    if (!userProfile) return null;
    return (
      staff.find(
        (s) =>
          s.linkedUid === userProfile.uid ||
          (Boolean(userProfile.staffSlotId) && s.id === userProfile.staffSlotId)
      ) || null
    );
  }, [staff, userProfile]);

  useEffect(() => {
    if (!authReady || !isOwner || orders.length === 0) return;
    const hasPending = orders.some(
      (o) => o.status !== 'Completed' && o.status !== 'Rejected' && !o.reminderSentTwoDays
    );
    if (hasPending) {
      void syncTwoDayDeliveryReminders(orders).catch(() => {});
    }
  }, [authReady, isOwner, orders]);

  useEffect(() => {
    if (!authReady || !userProfile) return;
    const uid = userProfile.uid;
    const q = query(collection(db, 'users', uid, 'addresses'), limit(20));
    return onSnapshot(
      q,
      (snap) => {
        setAddresses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Address, 'id'>) })));
      },
      (error) => {
        if (isTransientFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.LIST, `users/${uid}/addresses`);
      }
    );
  }, [authReady, userProfile]);

  useEffect(() => {
    if (!authReady || !userProfile || (!isOwner && !isKitchenOnly)) {
      setStaff([]);
      return;
    }
    const q = isOwner
      ? query(collection(db, 'kitchenStaff'), limit(50))
      : query(collection(db, 'kitchenStaff'), where('linkedUid', '==', userProfile.uid), limit(5));
    return onSnapshot(
      q,
      (snap) => {
        setStaff(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KitchenStaff, 'id'>) })));
      },
      (error) => {
        if (isTransientFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'kitchenStaff');
      }
    );
  }, [authReady, userProfile, isOwner, isKitchenOnly]);

  useEffect(() => {
    if (!authReady || !userProfile) return;
    const uid = userProfile.uid;
    return onSnapshot(
      query(collection(db, 'notifications'), where('recipientUid', '==', uid), limit(60)),
      (snap) => {
        setPersonalNotifications(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BakeryNotification, 'id'>) }))
        );
      },
      (error) => {
        if (isTransientFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );
  }, [authReady, userProfile]);

  useEffect(() => {
    if (!authReady || !userProfile || !isOwner) {
      setRoleNotifications([]);
      return;
    }
    return onSnapshot(
      query(collection(db, 'notifications'), where('recipientRole', '==', 'owner'), limit(60)),
      (snap) => {
        setRoleNotifications(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BakeryNotification, 'id'>) }))
        );
      },
      (error) => {
        if (isTransientFirestoreError(error)) return;
        handleFirestoreError(error, OperationType.LIST, 'notifications');
      }
    );
  }, [authReady, userProfile, isOwner]);

  const mergedNotifications = useMemo(() => {
    const map = new Map<string, BakeryNotification>();
    [...personalNotifications, ...roleNotifications].forEach((n) => map.set(n.id, n));
    return Array.from(map.values()).sort(
      (a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)
    );
  }, [personalNotifications, roleNotifications]);

  const unreadCount = useMemo(
    () => mergedNotifications.filter((n) => !n.isRead).length,
    [mergedNotifications]
  );

  const customerOrders = useMemo(
    () => (userProfile ? orders.filter((o) => o.customerId === userProfile.uid) : []),
    [orders, userProfile]
  );

  const cartCount = cart.reduce((sum, i) => sum + i.quantity, 0);

  const handleAddToCart = (
    product: Product,
    quantity = 1,
    options?: { cakeType?: string; weight?: string; unitPrice?: number }
  ) => {
    const cakeType = options?.cakeType ?? '';
    const weight = options?.weight ?? '';
    const unitPrice = options?.unitPrice ?? product.price;
    const cartKey = `${product.id}__${cakeType}__${weight}`;

    setCart((prev) => {
      const existing = prev.find((i) => i.cartKey === cartKey);
      if (existing) {
        return prev.map((i) =>
          i.cartKey === cartKey ? { ...i, quantity: i.quantity + quantity } : i
        );
      }
      return [
        ...prev,
        { cartKey, product, quantity, selectedCakeType: cakeType, selectedWeight: weight, unitPrice },
      ];
    });
    showToast(`Added ${product.name} to cart.`);
  };

  const handleUpdateCartQty = (cartKey: string, qty: number) => {
    if (qty <= 0) {
      setCart((prev) => prev.filter((i) => i.cartKey !== cartKey));
      return;
    }
    setCart((prev) => prev.map((i) => (i.cartKey === cartKey ? { ...i, quantity: qty } : i)));
  };

  const handleRemoveCartItem = (cartKey: string) => {
    setCart((prev) => prev.filter((i) => i.cartKey !== cartKey));
  };

  const handleSignOut = async () => {
    await signOut(auth);
    navigate('store');
    showToast('Signed out.');
  };

  const handleAuthSuccess = useCallback(
    async (customerFallback: AppView = 'store', toastMessage?: string) => {
      const current = auth.currentUser;
      if (current?.email) {
        const profile = await loadProfile(
          current.uid,
          current.email,
          current.displayName || current.email.split('@')[0]
        );
        if (!profile) {
          navigate('login');
          return;
        }
        const target = getDashboardForRole(profile, customerFallback);
        navigate(target);
        if (toastMessage) showToast(toastMessage);
      } else {
        navigate(customerFallback);
      }
    },
    [loadProfile, navigate, showToast]
  );

  const handleSelectProduct = (product: Product) => {
    setSelectedProduct(product);
    if (isNonCakeCategory(product.category)) {
      navigate('products', product.category);
    } else {
      navigate('cakes', 'All Cakes');
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#FFDBE2] text-[#303030]">
      {firestoreOffline && (
        <div className="bg-[#FFFBEB] border-b border-[#FDE68A] text-[#92400E] px-4 py-2 text-xs md:text-sm text-center sticky top-0 z-50 flex flex-wrap items-center justify-center gap-3">
          <span>
            Having trouble reaching the live database. Please check your internet connection — menu
            browsing still works.
          </span>
          <button
            onClick={() => {
              const u = auth.currentUser;
              if (u?.email) {
                void loadProfile(u.uid, u.email, u.displayName || u.email.split('@')[0]);
              }
            }}
            className="px-3 py-1 bg-white border border-[#F59E0B] rounded-lg text-xs font-semibold text-[#92400E] hover:bg-[#FEF3C7] cursor-pointer"
          >
            Retry Connection
          </button>
        </div>
      )}

      {mapsQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <Header
        view={view}
        onNavigate={navigate}
        userProfile={userProfile}
        cartCount={cartCount}
        unreadCount={unreadCount}
        onOpenNotifications={() => setNotificationsOpen(true)}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1">
        {!authReady ? (
          <div className="max-w-7xl mx-auto px-6 py-24 text-center text-sm text-[#4A4A4A]">
            Loading Cake Plus...
          </div>
        ) : (
          <>
            {view === 'store' && (
              <StorefrontHome
                products={products}
                activeCampaigns={activeStorefrontCampaigns}
                onNavigate={navigate}
                onSelectProduct={handleSelectProduct}
                onToast={showToast}
              />
            )}

            {view === 'cakes' && (
              <CatalogView
                mode="cakes"
                products={products}
                initialCategory={catalogCategory}
                selectedProduct={selectedProduct}
                onSelectProduct={setSelectedProduct}
                onAddToCart={handleAddToCart}
              />
            )}

            {view === 'products' && (
              <CatalogView
                mode="products"
                products={products}
                initialCategory={catalogCategory}
                selectedProduct={selectedProduct}
                onSelectProduct={setSelectedProduct}
                onAddToCart={handleAddToCart}
              />
            )}

            {view === 'catalog' && (
              <CatalogView
                mode="all"
                products={products}
                initialCategory={catalogCategory}
                selectedProduct={selectedProduct}
                onSelectProduct={setSelectedProduct}
                onAddToCart={handleAddToCart}
              />
            )}

            {view === 'about' && <AboutView onNavigate={navigate} />}
            {view === 'our-kitchen' && <KitchenStoryView onNavigate={navigate} />}
            {view === 'contact' && <ContactView onNavigate={navigate} />}
            {view === 'gallery' && <GalleryView onNavigate={navigate} />}

            {view === 'custom-cake' && (
              <CustomCakeStudio
                userProfile={userProfile}
                addresses={addresses}
                products={products}
                customOptions={customOptions}
                onRequireLogin={() => navigate('login')}
                onOrderCreated={(orderNumber) =>
                  showToast(`Custom cake request ${orderNumber} sent to Cake Plus.`)
                }
                onViewOrders={() => navigate('orders')}
              />
            )}

            {view === 'cart' && (
              <CartView
                cart={cart}
                userProfile={userProfile}
                addresses={addresses}
                onUpdateQty={handleUpdateCartQty}
                onRemoveItem={handleRemoveCartItem}
                onClearCart={() => setCart([])}
                onNavigate={(next, category) => {
                  if (next === 'login') {
                    setPostAuthRedirect('cart');
                    setStaffLoginMode(false);
                    setView('login');
                    syncHash('login', false);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                    return;
                  }
                  navigate(next, category);
                }}
              />
            )}

            {view === 'orders' &&
              (userProfile ? (
                isKitchenOnly ? null : needsCustomerProfileCompletion ? (
                  <AuthView
                    completionProfile={userProfile}
                    onSuccess={() => void handleAuthSuccess('orders', 'Profile completed!')}
                    onNavigateStaffLogin={() => navigate('login', undefined, { staffMode: true })}
                  />
                ) : (
                  <OrdersView orders={customerOrders} onNavigate={navigate} />
                )
              ) : (
                <AuthView
                  onSuccess={() => void handleAuthSuccess('orders')}
                  onNavigateStaffLogin={() => navigate('login', undefined, { staffMode: true })}
                />
              ))}

            {view === 'account' &&
              (userProfile ? (
                isOwner ? (
                  <OwnerDashboard
                    ownerProfile={userProfile}
                    products={dbProducts}
                    orders={orders}
                    staff={staff}
                    customOptions={customOptions}
                    activeTab={ownerTab}
                    onTabChange={setOwnerTab}
                    onCustomOptionsSaved={setCustomOptions}
                    onToast={showToast}
                  />
                ) : needsCustomerProfileCompletion ? (
                  <AuthView
                    completionProfile={userProfile}
                    onSuccess={() => void handleAuthSuccess('account', 'Profile completed!')}
                  />
                ) : (
                  <AccountView
                    userProfile={userProfile}
                    addresses={addresses}
                    onProfileUpdated={() => {
                      if (auth.currentUser?.email) {
                        void loadProfile(
                          auth.currentUser.uid,
                          auth.currentUser.email,
                          auth.currentUser.displayName || ''
                        );
                      }
                    }}
                    onAddressesUpdated={() => showToast('Delivery addresses updated.')}
                    onSignOut={handleSignOut}
                  />
                )
              ) : (
                <AuthView
                  onSuccess={() => void handleAuthSuccess('account')}
                  onNavigateStaffLogin={() => navigate('login', undefined, { staffMode: true })}
                />
              ))}

            {view === 'owner' &&
              (isOwner && userProfile ? (
                <OwnerDashboard
                  ownerProfile={userProfile}
                  products={dbProducts}
                  orders={orders}
                  staff={staff}
                  customOptions={customOptions}
                  activeTab={ownerTab}
                  onTabChange={setOwnerTab}
                  onCustomOptionsSaved={setCustomOptions}
                  onToast={showToast}
                />
              ) : (
                <AuthView
                  onSuccess={() => void handleAuthSuccess('account', 'Signed in successfully.')}
                  onNavigateStaffLogin={() => navigate('login', undefined, { staffMode: true })}
                />
              ))}

            {view === 'kitchen' &&
              (isKitchen && userProfile ? (
                isKitchenOnly && userProfile.mustChangePassword ? (
                  <PasswordChangeGate
                    userProfile={userProfile}
                    onComplete={() => {
                      setUserProfile((prev) =>
                        prev ? { ...prev, mustChangePassword: false } : prev
                      );
                      showToast('Password updated. Welcome to Cake+ Kitchen!');
                    }}
                  />
                ) : (
                  <KitchenDashboard
                    staffProfile={userProfile}
                    staffSlot={currentStaffSlot}
                    orders={effectiveKitchenOrders}
                    openBranchOrders={isOwner ? orders : openBranchOrders}
                    notifications={mergedNotifications}
                    onMarkNotificationRead={(id) => void markNotificationRead(id)}
                    onMarkAllNotificationsRead={() =>
                      void markAllNotificationsRead(mergedNotifications)
                    }
                    onProfileUpdated={setUserProfile}
                    onSignOut={() => void handleSignOut()}
                    onToast={showToast}
                  />
                )
              ) : (
                <AuthView
                  defaultStaffMode={true}
                  onSuccess={() => void handleAuthSuccess('kitchen', 'Signed in successfully.')}
                />
              ))}

            {view === 'login' && (
              <AuthView
                defaultStaffMode={staffLoginMode}
                onSuccess={(msg) =>
                  void handleAuthSuccess(postAuthRedirect || 'store', msg || 'Signed in successfully.')
                }
                onNavigateStaffLogin={() => navigate('login', undefined, { staffMode: true })}
              />
            )}

            {view === 'activate-staff' && (
              <StaffActivationView
                token={staffInviteToken}
                onGoToStaffLogin={() => navigate('login', undefined, { staffMode: true })}
                onGoHome={() => navigate('store')}
              />
            )}
          </>
        )}
      </main>

      <Footer onNavigate={navigate} />

      <NotificationsDrawer
        open={notificationsOpen}
        onClose={() => setNotificationsOpen(false)}
        notifications={mergedNotifications}
        onMarkRead={(id) => void markNotificationRead(id)}
        onMarkAllRead={() => void markAllNotificationsRead(mergedNotifications)}
        onSelectProduct={(productId) => {
          const found = products.find((p) => p.id === productId);
          if (found) {
            handleSelectProduct(found);
          } else {
            navigate('cakes', 'All Cakes');
          }
        }}
        onSelectOrder={() => navigate(isOwner ? 'owner' : isKitchen ? 'kitchen' : 'orders')}
      />

      <FestivalPromotionPopup
        promotion={activePopupPromotion}
        onClose={handleClosePromoPopup}
        onToast={showToast}
      />

      {toast && (
        <div className="fixed bottom-20 right-5 z-50 bg-[#303030] text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-lg max-w-sm">
          {toast}
        </div>
      )}
    </div>
  );
}
