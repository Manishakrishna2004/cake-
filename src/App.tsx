import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { collection, limit, onSnapshot, query, where } from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import { isNonCakeCategory } from './lib/cakeplusBrand';
import {
  ensureUserProfile,
  fetchCustomCakeOptions,
  markAllNotificationsRead,
  markNotificationRead,
  syncTwoDayDeliveryReminders,
} from './lib/firestoreService';
import { CAKEPLUS_PUBLIC_FALLBACK, DEFAULT_CUSTOM_CAKE_OPTIONS } from './lib/seedData';
import type {
  Address,
  AppView,
  BakeryNotification,
  CartItem,
  CustomCakeOptionsConfig,
  KitchenStaff,
  Order,
  Product,
  UserProfile,
} from './types/bakery';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { AuthView } from './components/AuthView';
import { StorefrontHome } from './components/StorefrontHome';
import { CatalogView } from './components/CatalogView';
import { AboutView, ContactView } from './components/AboutContactViews';
import { CustomCakeStudio } from './components/CustomCakeStudio';
import { CartView } from './components/CartView';
import { OrdersView } from './components/OrdersView';
import { AccountView } from './components/AccountView';
import { NotificationsDrawer } from './components/NotificationsDrawer';
import { OwnerDashboard } from './components/OwnerDashboard';
import { KitchenDashboard } from './components/KitchenDashboard';

const CART_STORAGE_KEY = 'cakeplus_cart_v1';

export default function App() {
  const [authReady, setAuthReady] = useState(false);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [view, setView] = useState<AppView>('store');
  const [catalogCategory, setCatalogCategory] = useState<string>('All Cakes');

  const [dbProducts, setDbProducts] = useState<Product[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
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

  const navigate = useCallback((next: AppView, category?: string) => {
    if (category) {
      setCatalogCategory(category);
    } else if (next === 'cakes') {
      setCatalogCategory('All Cakes');
    } else if (next === 'products') {
      setCatalogCategory('All Products');
    }
    setView(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const loadProfile = useCallback(async (uid: string, email: string, displayName: string) => {
    try {
      const profile = await ensureUserProfile(uid, email, displayName);
      setUserProfile(profile);
    } catch {
      setUserProfile(null);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (firebaseUser && firebaseUser.email) {
        await loadProfile(
          firebaseUser.uid,
          firebaseUser.email,
          firebaseUser.displayName || firebaseUser.email.split('@')[0]
        );
      } else {
        setUserProfile(null);
        setOrders([]);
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
  const isKitchen = userProfile?.role === 'kitchen' || isOwner;

  useEffect(() => {
    void fetchCustomCakeOptions().then(setCustomOptions);
  }, []);

  useEffect(() => {
    const q = isOwner
      ? query(collection(db, 'products'), limit(250))
      : query(collection(db, 'products'), where('isPublished', '==', true), limit(250));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setDbProducts(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Product, 'id'>) }))
        );
      },
      (error) => {
        if (isOwner) handleFirestoreError(error, OperationType.LIST, 'products');
      }
    );
    return unsubscribe;
  }, [isOwner]);

  const products = useMemo(() => {
    if (dbProducts.length > 0) return dbProducts;
    return CAKEPLUS_PUBLIC_FALLBACK;
  }, [dbProducts]);

  useEffect(() => {
    if (!authReady || !userProfile) return;
    const uid = userProfile.uid;
    const q = isKitchen
      ? query(collection(db, 'orders'), limit(120))
      : query(collection(db, 'orders'), where('customerId', '==', uid), limit(60));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        setOrders(
          snap.docs
            .map((d) => ({ id: d.id, ...(d.data() as Omit<Order, 'id'>) }))
            .sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'orders')
    );
    return unsubscribe;
  }, [authReady, userProfile, isKitchen]);

  useEffect(() => {
    if (!authReady || !isKitchen || orders.length === 0) return;
    const hasPending = orders.some(
      (o) => o.status !== 'Completed' && o.status !== 'Rejected' && !o.reminderSentTwoDays
    );
    if (hasPending) {
      void syncTwoDayDeliveryReminders(orders).catch(() => {});
    }
  }, [authReady, isKitchen, orders]);

  useEffect(() => {
    if (!authReady || !userProfile) return;
    const uid = userProfile.uid;
    const q = query(collection(db, 'users', uid, 'addresses'), limit(20));
    return onSnapshot(
      q,
      (snap) => {
        setAddresses(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<Address, 'id'>) })));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, `users/${uid}/addresses`)
    );
  }, [authReady, userProfile]);

  useEffect(() => {
    if (!authReady || !isKitchen) return;
    return onSnapshot(
      query(collection(db, 'kitchenStaff'), limit(50)),
      (snap) => {
        setStaff(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<KitchenStaff, 'id'>) })));
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'kitchenStaff')
    );
  }, [authReady, isKitchen]);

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
      (error) => handleFirestoreError(error, OperationType.LIST, 'notifications')
    );
  }, [authReady, userProfile]);

  useEffect(() => {
    if (!authReady || !userProfile || (!isOwner && !isKitchen)) {
      setRoleNotifications([]);
      return;
    }
    const role = isOwner ? 'owner' : 'kitchen';
    return onSnapshot(
      query(collection(db, 'notifications'), where('recipientRole', '==', role), limit(60)),
      (snap) => {
        setRoleNotifications(
          snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<BakeryNotification, 'id'>) }))
        );
      },
      (error) => handleFirestoreError(error, OperationType.LIST, 'notifications')
    );
  }, [authReady, userProfile, isOwner, isKitchen]);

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
                onNavigate={navigate}
                onSelectProduct={handleSelectProduct}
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
            {view === 'contact' && <ContactView onNavigate={navigate} />}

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
                onNavigate={navigate}
              />
            )}

            {view === 'orders' &&
              (userProfile ? (
                <OrdersView orders={customerOrders} onNavigate={navigate} />
              ) : (
                <AuthView onSuccess={() => navigate('orders')} />
              ))}

            {view === 'account' &&
              (userProfile ? (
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
              ) : (
                <AuthView onSuccess={() => navigate('account')} />
              ))}

            {view === 'owner' &&
              (isOwner && userProfile ? (
                <OwnerDashboard
                  ownerProfile={userProfile}
                  products={dbProducts}
                  orders={orders}
                  staff={staff}
                  customOptions={customOptions}
                  onCustomOptionsSaved={setCustomOptions}
                  onToast={showToast}
                />
              ) : (
                <AuthView onSuccess={() => navigate('store')} />
              ))}

            {view === 'kitchen' &&
              (isKitchen ? (
                <KitchenDashboard orders={orders} onToast={showToast} />
              ) : (
                <AuthView onSuccess={() => navigate('store')} />
              ))}

            {view === 'login' && (
              <AuthView
                onSuccess={() => {
                  navigate('store');
                  showToast('Signed in successfully.');
                }}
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

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 bg-[#303030] text-white text-xs font-semibold px-4 py-3 rounded-xl shadow-lg max-w-sm">
          {toast}
        </div>
      )}
    </div>
  );
}
