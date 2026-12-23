import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  AlertTriangle,
  BarChart3,
  BellRing,
  ChefHat,
  ClipboardList,
  Download,
  ImagePlus,
  LayoutDashboard,
  Pencil,
  Plus,
  ShoppingBag,
  SlidersHorizontal,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  daysUntilDate,
  formatCurrency,
  formatShortDate,
  formatTimestamp,
  getOrderUrgency,
  isSameDay,
} from '../lib/dateUtils';
import {
  deleteKitchenStaffMember,
  deleteProduct,
  fetchAllUsers,
  fetchBroadcastHistory,
  importCakePlusCatalogToFirestore,
  saveKitchenStaffMember,
  saveProductAndNotify,
  syncTwoDayDeliveryReminders,
  updateOrderByOwner,
  updateUserProfile,
  uploadCompressedImage,
} from '../lib/firestoreService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import {
  PRODUCT_CATEGORIES,
  type CustomCakeOptionsConfig,
  type KitchenStaff,
  type Order,
  type OrderStatus,
  type Product,
  type ProductBroadcast,
  type UserProfile,
  type UserRole,
} from '../types/bakery';
import { CustomCakeOptionsEditor } from './CustomCakeOptionsEditor';
import { SafeImage } from './SafeImage';

type OwnerTab = 'overview' | 'orders' | 'products' | 'custom-options' | 'customers' | 'kitchen' | 'reports';

const ALL_ORDER_STATUSES: OrderStatus[] = [
  'Order Received',
  'Confirmed',
  'Preparation Started',
  'In Progress',
  'Preparation Completed',
  'Ready for Pickup / Delivery',
  'Out for Delivery',
  'Completed',
  'Rejected',
];

interface OwnerDashboardProps {
  ownerProfile: UserProfile;
  products: Product[];
  orders: Order[];
  staff: KitchenStaff[];
  customOptions: CustomCakeOptionsConfig;
  onCustomOptionsSaved: (next: CustomCakeOptionsConfig) => void;
  onToast: (message: string) => void;
}

export function OwnerDashboard({
  ownerProfile,
  products,
  orders,
  staff,
  customOptions,
  onCustomOptionsSaved,
  onToast,
}: OwnerDashboardProps) {
  const [tab, setTab] = useState<OwnerTab>('overview');
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [broadcasts, setBroadcasts] = useState<ProductBroadcast[]>([]);
  const [importing, setImporting] = useState(false);

  const [orderFilter, setOrderFilter] = useState<'all' | 'pending' | 'urgent' | 'custom' | 'completed'>('all');
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [orderAssignId, setOrderAssignId] = useState('');
  const [orderDeadline, setOrderDeadline] = useState('');
  const [orderStatus, setOrderStatus] = useState<OrderStatus>('Confirmed');
  const [orderPayment, setOrderPayment] = useState<Order['paymentStatus']>('pending');
  const [orderNotes, setOrderNotes] = useState('');
  const [orderQuotePrice, setOrderQuotePrice] = useState('');
  const [orderQuoteNote, setOrderQuoteNote] = useState('');

  const [productSearch, setProductSearch] = useState('');
  const [showProductForm, setShowProductForm] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [pName, setPName] = useState('');
  const [pCategory, setPCategory] = useState<string>('Fresh Cream Cake');
  const [pFlavour, setPFlavour] = useState('');
  const [pPrice, setPPrice] = useState('450');
  const [pMaxPrice, setPMaxPrice] = useState('');
  const [pCakeTypes, setPCakeTypes] = useState('Eggless, With Egg');
  const [pWeights, setPWeights] = useState('0.5 Kg, 1 Kg, 1.5 Kg, 2 Kg, 5 Kg');
  const [pDesc, setPDesc] = useState('');
  const [pImageUrl, setPImageUrl] = useState('https://cakeplus.in/wp-content/uploads/2026/02/Chocolate-cake.png');
  const [pImagePreview, setPImagePreview] = useState<string | null>(null);
  const [pAvailable, setPAvailable] = useState(true);
  const [pFeatured, setPFeatured] = useState(false);
  const [pPublished, setPPublished] = useState(true);
  const [pSaving, setPSaving] = useState(false);

  const [showStaffForm, setShowStaffForm] = useState(false);
  const [sName, setSName] = useState('');
  const [sEmail, setSEmail] = useState('');
  const [sPhone, setSPhone] = useState('');
  const [sSpecialty, setSSpecialty] = useState('');
  const [sShift, setSShift] = useState('Morning · 09:00 – 17:00');

  const [salesRange, setSalesRange] = useState<'daily' | 'weekly' | 'monthly'>('weekly');

  const refreshOwnerMeta = async () => {
    const [u, b] = await Promise.all([fetchAllUsers(), fetchBroadcastHistory()]);
    setUsers(u);
    setBroadcasts(b);
  };

  useEffect(() => {
    void refreshOwnerMeta();
  }, [tab]);

  const metrics = useMemo(() => {
    const pending = orders.filter((o) => o.status === 'Order Received').length;
    const completed = orders.filter((o) => o.status === 'Completed').length;
    const urgent = orders.filter((o) => {
      const u = getOrderUrgency(o);
      return u === 'overdue' || u === 'today' || u === 'due_soon';
    });
    const revenue = orders
      .filter((o) => o.status !== 'Rejected')
      .reduce((sum, o) => sum + o.total, 0);
    return { total: orders.length, pending, completed, urgent, revenue };
  }, [orders]);

  const salesChartData = useMemo(() => {
    const now = new Date();
    if (salesRange === 'daily') {
      return Array.from({ length: 7 }, (_, idx) => {
        const d = new Date(now);
        d.setDate(now.getDate() - (6 - idx));
        const dayOrders = orders.filter(
          (o) => o.status !== 'Rejected' && isSameDay(o.createdAt, d)
        );
        return {
          label: d.toLocaleDateString('en-IN', { weekday: 'short' }),
          sales: dayOrders.reduce((s, o) => s + o.total, 0),
        };
      });
    }
    if (salesRange === 'weekly') {
      return [3, 2, 1, 0].map((w) => {
        const start = new Date(now);
        start.setDate(now.getDate() - (w + 1) * 7);
        const end = new Date(now);
        end.setDate(now.getDate() - w * 7);
        const weekOrders = orders.filter((o) => {
          if (o.status === 'Rejected' || !o.createdAt) return false;
          const t = o.createdAt.toDate().getTime();
          return t >= start.getTime() && t <= end.getTime();
        });
        return {
          label: w === 0 ? 'This Week' : `${w}w Ago`,
          sales: weekOrders.reduce((s, o) => s + o.total, 0),
        };
      });
    }
    const groups = new Map<string, number>();
    orders
      .filter((o) => o.status !== 'Rejected')
      .forEach((o) => {
        const key = o.orderType === 'catalog' ? 'Menu Orders' : 'Custom Cakes';
        groups.set(key, (groups.get(key) ?? 0) + o.total);
      });
    return Array.from(groups.entries()).map(([label, sales]) => ({ label, sales }));
  }, [orders, salesRange]);

  const filteredOrders = useMemo(
    () =>
      orders.filter((o) => {
        if (orderFilter === 'pending') return o.status === 'Order Received';
        if (orderFilter === 'urgent') {
          const u = getOrderUrgency(o);
          return u === 'overdue' || u === 'today' || u === 'due_soon';
        }
        if (orderFilter === 'custom') return o.orderType !== 'catalog';
        if (orderFilter === 'completed') return o.status === 'Completed';
        return true;
      }),
    [orders, orderFilter]
  );

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    if (!q) return products;
    return products.filter(
      (p) => p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q)
    );
  }, [products, productSearch]);

  const handleImportCatalog = async () => {
    setImporting(true);
    try {
      const count = await importCakePlusCatalogToFirestore(ownerProfile.uid);
      onToast(`Imported ${count} authentic Cake+ products from cakeplus.in into Firestore.`);
    } finally {
      setImporting(false);
    }
  };

  const openOrderModal = (order: Order) => {
    setSelectedOrder(order);
    setOrderAssignId(order.assignedStaffId);
    setOrderDeadline(order.prepDeadline || order.deliveryDate);
    setOrderStatus(order.status);
    setOrderPayment(order.paymentStatus);
    setOrderNotes(order.kitchenNotes);
    if (order.customCake) {
      const existingConfirmed = order.customCake.confirmedPrice ?? order.subtotal;
      setOrderQuotePrice(
        existingConfirmed > 0 ? String(existingConfirmed) : String(order.customCake.estimatedPrice || '')
      );
      setOrderQuoteNote(order.customCake.quoteNote ?? '');
    } else {
      setOrderQuotePrice('');
      setOrderQuoteNote('');
    }
  };

  const handleSaveOrder = async () => {
    if (!selectedOrder) return;
    const member = staff.find((s) => s.id === orderAssignId);
    const patch: Parameters<typeof updateOrderByOwner>[1] = {
      status: orderStatus,
      assignedStaffId: orderAssignId,
      assignedStaffName: member?.name ?? '',
      prepDeadline: orderDeadline,
      kitchenNotes: orderNotes,
      paymentStatus: orderPayment,
    };

    if (selectedOrder.customCake) {
      const parsedPrice = Number(orderQuotePrice);
      const confirmQuote =
        !Number.isNaN(parsedPrice) && parsedPrice > 0 && orderStatus !== 'Rejected';
      const updatedSpec = {
        ...selectedOrder.customCake,
        quoteNote: orderQuoteNote.trim(),
        ...(confirmQuote
          ? {
              confirmedPrice: Math.round(parsedPrice),
              quoteStatus: 'confirmed' as const,
            }
          : {}),
      };
      patch.customCake = updatedSpec;
      if (confirmQuote) {
        patch.subtotal = Math.round(parsedPrice);
        patch.total = Math.round(parsedPrice) + selectedOrder.deliveryFee;
      }
    }

    await updateOrderByOwner(selectedOrder, patch);
    onToast(`Order ${selectedOrder.orderNumber} updated.`);
    setSelectedOrder(null);
  };

  const openNewProductForm = () => {
    setEditingProduct(null);
    setPName('');
    setPCategory('Fresh Cream Cake');
    setPFlavour('');
    setPPrice('450');
    setPMaxPrice('950');
    setPCakeTypes('Eggless, With Egg');
    setPWeights('0.5 Kg, 1 Kg, 1.5 Kg, 2 Kg, 5 Kg');
    setPDesc('');
    setPImageUrl('https://cakeplus.in/wp-content/uploads/2026/02/Chocolate-cake.png');
    setPImagePreview(null);
    setPAvailable(true);
    setPFeatured(false);
    setPPublished(true);
    setShowProductForm(true);
  };

  const openEditProductForm = (p: Product) => {
    setEditingProduct(p);
    setPName(p.name);
    setPCategory(p.category);
    setPFlavour(p.flavour);
    setPPrice(String(p.price));
    setPMaxPrice(p.maxPrice ? String(p.maxPrice) : '');
    setPCakeTypes((p.cakeTypes ?? []).join(', '));
    setPWeights((p.weights ?? []).join(', '));
    setPDesc(p.description);
    setPImageUrl(p.imageUrl);
    setPImagePreview(null);
    setPAvailable(p.isAvailable);
    setPFeatured(p.isFeatured);
    setPPublished(p.isPublished);
    setShowProductForm(true);
  };

  const handleProductImageUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const compressed = await compressImageToDataUrl(file, 720, 0.72);
    setPImagePreview(compressed);
  };

  const handleSaveProduct = async (e: FormEvent) => {
    e.preventDefault();
    setPSaving(true);
    try {
      let imageId = editingProduct?.imageId ?? '';
      let imageUrl = pImageUrl;
      if (pImagePreview) {
        imageId = await uploadCompressedImage(
          ownerProfile.uid,
          'product',
          pImagePreview,
          `${pName || 'cakeplus-product'}.jpg`
        );
        imageUrl = `imgref:${imageId}`;
      }

      const typesList = pCakeTypes
        .split(',')
        .map((t) => t.trim())
        .filter(Boolean);
      const weightsList = pWeights
        .split(',')
        .map((w) => w.trim())
        .filter(Boolean);

      const result = await saveProductAndNotify(
        ownerProfile.uid,
        {
          name: pName,
          category: pCategory,
          categories: [pCategory],
          flavour: pFlavour || pName,
          price: Number(pPrice) || 0,
          minPrice: Number(pPrice) || 0,
          maxPrice: Number(pMaxPrice) || Number(pPrice) || 0,
          weight: weightsList.join(', '),
          cakeTypes: typesList,
          weights: weightsList,
          description: pDesc,
          imageUrl,
          imageId,
          gallery: editingProduct?.gallery ?? [imageUrl],
          isAvailable: pAvailable,
          isFeatured: pFeatured,
          isPublished: pPublished,
        },
        editingProduct?.id,
        editingProduct?.isPublished ?? false
      );

      setShowProductForm(false);
      await refreshOwnerMeta();
      if (result.notifiedCount > 0) {
        onToast(`Published "${pName}" and notified ${result.notifiedCount} registered customer(s).`);
      } else {
        onToast(`Saved "${pName}".`);
      }
    } finally {
      setPSaving(false);
    }
  };

  const handleAddStaff = async (e: FormEvent) => {
    e.preventDefault();
    if (!sName.trim() || !sEmail.trim()) return;
    await saveKitchenStaffMember({
      name: sName,
      email: sEmail,
      phone: sPhone,
      specialty: sSpecialty || 'Fresh Cream & Custom Cakes',
      shift: sShift,
      status: 'active',
      linkedUid: '',
    });
    setSName('');
    setSEmail('');
    setSPhone('');
    setSSpecialty('');
    setShowStaffForm(false);
    onToast('Kitchen staff member added.');
  };

  const handleCheckReminders = async () => {
    const triggered = await syncTwoDayDeliveryReminders(orders);
    onToast(
      triggered > 0
        ? `Sent 2-day delivery reminder alerts for ${triggered} order(s).`
        : 'All 2-day reminders are up to date.'
    );
  };

  const handleRoleChange = async (user: UserProfile, role: UserRole) => {
    await updateUserProfile(user.uid, { role });
    await refreshOwnerMeta();
    onToast(`Updated ${user.name}'s role to ${role}.`);
  };

  const navTabs: { id: OwnerTab; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ClipboardList },
    { id: 'products', label: `Products (${products.length})`, icon: ShoppingBag },
    { id: 'custom-options', label: 'Custom Options', icon: SlidersHorizontal },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'kitchen', label: 'Kitchen Team', icon: ChefHat },
    { id: 'reports', label: 'Broadcasts & Reports', icon: BarChart3 },
  ];

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
            Cake Plus Owner Dashboard
          </p>
          <h1 className="font-display text-3xl sm:text-4xl text-[#303030]">
            Bakery Management
          </h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={handleImportCatalog}
            disabled={importing}
            className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-xl hover:border-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
          >
            <Download className="w-3.5 h-3.5 text-[#E34F4D]" />
            {importing ? 'Importing...' : 'Import cakeplus.in (135 Items)'}
          </button>
          <button
            onClick={handleCheckReminders}
            className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] text-[#303030] rounded-xl hover:border-[#E34F4D] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 text-[#E34F4D]" />
            Check 2-Day Alerts
          </button>
          <button
            onClick={openNewProductForm}
            className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c93e3c] inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            New Product
          </button>
        </div>
      </div>

      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 mb-8 border-b border-[#F4C4CF]">
        {navTabs.map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id)}
              className={`px-3.5 py-2 text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
                tab === t.id ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A] hover:bg-white'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {t.label}
            </button>
          );
        })}
      </div>

      {tab === 'overview' && (
        <div className="space-y-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#4A4A4A] mb-1">Total Orders</p>
              <p className="font-mono text-2xl font-semibold text-[#303030] tabular-nums">
                {metrics.total}
              </p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#4A4A4A] mb-1">Pending</p>
              <p className="font-mono text-2xl font-semibold text-[#B45309] tabular-nums">
                {metrics.pending}
              </p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#4A4A4A] mb-1">Completed</p>
              <p className="font-mono text-2xl font-semibold text-[#2F5E4E] tabular-nums">
                {metrics.completed}
              </p>
            </div>
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-5">
              <p className="text-xs text-[#4A4A4A] mb-1">Sales (INR)</p>
              <p className="font-mono text-2xl font-semibold text-[#E34F4D] tabular-nums">
                {formatCurrency(metrics.revenue)}
              </p>
            </div>
          </div>

          {metrics.urgent.length > 0 && (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
              <div className="flex items-center gap-2 mb-4">
                <AlertTriangle className="w-4 h-4 text-[#E34F4D]" />
                <h2 className="font-display text-xl text-[#303030]">
                  Upcoming Deliveries (Next 2 Days / Overdue)
                </h2>
              </div>
              <div className="divide-y divide-[#FFDBE2]">
                {metrics.urgent.map((o) => {
                  const d = daysUntilDate(o.deliveryDate);
                  return (
                    <div
                      key={o.id}
                      className="py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div>
                        <p className="text-sm font-semibold text-[#303030]">
                          <span className="font-mono">{o.orderNumber}</span> · {o.customerName}
                        </p>
                        <p className="text-xs text-[#4A4A4A]">
                          Due {formatShortDate(o.deliveryDate)} ({d < 0 ? `${Math.abs(d)}d overdue` : d === 0 ? 'Today' : `In ${d}d`}) · {o.status}
                        </p>
                      </div>
                      <button
                        onClick={() => openOrderModal(o)}
                        className="px-3.5 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg cursor-pointer self-start"
                      >
                        Manage Order
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
            <div className="flex items-center justify-between gap-4 mb-6">
              <h2 className="font-display text-xl text-[#303030]">Sales Summary (₹)</h2>
              <div className="flex gap-1 p-1 bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl">
                {(['daily', 'weekly', 'monthly'] as const).map((r) => (
                  <button
                    key={r}
                    onClick={() => setSalesRange(r)}
                    className={`px-3 py-1 text-xs font-semibold rounded-lg capitalize cursor-pointer ${
                      salesRange === r ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={salesChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#FFDBE2" vertical={false} />
                  <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#4A4A4A' }} />
                  <YAxis tick={{ fontSize: 12, fill: '#4A4A4A' }} />
                  <Tooltip formatter={(value) => formatCurrency(Number(value))} />
                  <Bar dataKey="sales" fill="#E34F4D" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'orders' && (
        <div className="space-y-5">
          <div className="flex items-center gap-1.5 overflow-x-auto">
            {(['all', 'pending', 'urgent', 'custom', 'completed'] as const).map((f) => (
              <button
                key={f}
                onClick={() => setOrderFilter(f)}
                className={`px-3.5 py-2 text-xs font-semibold rounded-xl capitalize whitespace-nowrap cursor-pointer ${
                  orderFilter === f
                    ? 'bg-[#E34F4D] text-white'
                    : 'bg-white border border-[#F4C4CF] text-[#4A4A4A]'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
          <div className="bg-white border border-[#F4C4CF] rounded-2xl overflow-x-auto">
            <table className="w-full text-sm text-left min-w-[780px]">
              <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Order</th>
                  <th className="px-4 py-3 font-semibold">Customer</th>
                  <th className="px-4 py-3 font-semibold">Type</th>
                  <th className="px-4 py-3 font-semibold">Delivery</th>
                  <th className="px-4 py-3 font-semibold">Kitchen Staff</th>
                  <th className="px-4 py-3 font-semibold">Status</th>
                  <th className="px-4 py-3 font-semibold text-right">Total</th>
                  <th className="px-4 py-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FFDBE2]">
                {filteredOrders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="px-4 py-10 text-center text-[#4A4A4A]">
                      No orders match this filter.
                    </td>
                  </tr>
                ) : (
                  filteredOrders.map((o) => {
                    const urgency = getOrderUrgency(o);
                    return (
                      <tr key={o.id} className="hover:bg-[#FFF7F8]">
                        <td className="px-4 py-3.5 font-mono text-xs font-semibold text-[#303030]">
                          {o.orderNumber}
                        </td>
                        <td className="px-4 py-3.5">
                          <p className="font-semibold text-[#303030]">{o.customerName}</p>
                          <p className="text-xs text-[#4A4A4A]">{o.customerEmail}</p>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#4A4A4A]">
                          {o.orderType === 'catalog' ? 'Catalogue' : o.orderType === 'custom_upload' ? 'Custom (Upload)' : 'Custom (Guided)'}
                        </td>
                        <td className="px-4 py-3.5 font-mono text-xs">
                          <span className={urgency === 'overdue' ? 'text-[#B91C1C] font-semibold' : urgency === 'due_soon' || urgency === 'today' ? 'text-[#B45309] font-semibold' : 'text-[#4A4A4A]'}>
                            {o.deliveryDate}
                          </span>
                        </td>
                        <td className="px-4 py-3.5 text-xs text-[#4A4A4A]">
                          {o.assignedStaffName || 'Unassigned'}
                        </td>
                        <td className="px-4 py-3.5 text-xs font-semibold text-[#303030]">
                          {o.status}
                        </td>
                        <td className="px-4 py-3.5 text-right font-mono text-xs font-semibold tabular-nums">
                          {o.customCake?.quoteStatus === 'pending_quote' ? (
                            <span className="text-[#B45309] font-sans font-semibold">
                              Quote Pending
                            </span>
                          ) : (
                            <span className="text-[#E34F4D]">{formatCurrency(o.total)}</span>
                          )}
                        </td>
                        <td className="px-4 py-3.5 text-right">
                          <button
                            onClick={() => openOrderModal(o)}
                            className="px-3 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg cursor-pointer"
                          >
                            Review
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'products' && (
        <div className="space-y-5">
          {products.length === 0 ? (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center space-y-4">
              <p className="font-display text-2xl text-[#303030]">
                Import the live Cake+ catalogue into your database
              </p>
              <p className="text-sm text-[#4A4A4A] max-w-lg mx-auto">
                Click below to import all 135 authentic products, 24 categories, INR prices, and Eggless / With Egg &amp; Weight variations directly from cakeplus.in into Firestore so you can edit or delete any item.
              </p>
              <button
                onClick={handleImportCatalog}
                disabled={importing}
                className="px-6 py-3 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl cursor-pointer disabled:opacity-60"
              >
                {importing ? 'Importing 135 Products...' : 'Import All 135 Cake+ Products'}
              </button>
            </div>
          ) : (
            <>
              <input
                type="text"
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                placeholder="Search Cake+ products by name or category..."
                className="w-full max-w-md px-4 py-2.5 text-sm bg-white border border-[#F4C4CF] rounded-xl"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
                {filteredProducts.slice(0, 60).map((p) => (
                  <article
                    key={p.id}
                    className="bg-white border border-[#F4C4CF] rounded-2xl overflow-hidden flex flex-col"
                  >
                    <div className="aspect-square bg-[#FFF7F8]">
                      <SafeImage
                        src={p.imageUrl}
                        imageId={p.imageId}
                        alt={p.name}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <div className="p-4 flex-1 flex flex-col">
                      <p className="text-[11px] font-medium text-[#E34F4D] truncate">{p.category}</p>
                      <h3 className="font-semibold text-sm text-[#303030] line-clamp-1 mt-0.5">
                        {p.name}
                      </h3>
                      <p className="font-mono text-sm font-semibold text-[#303030] mt-1 mb-3 tabular-nums">
                        {p.maxPrice && p.maxPrice > p.price
                          ? `${formatCurrency(p.price)}–${formatCurrency(p.maxPrice)}`
                          : formatCurrency(p.price)}
                      </p>
                      <div className="mt-auto flex items-center gap-2 pt-3 border-t border-[#FFDBE2]">
                        <button
                          onClick={() => openEditProductForm(p)}
                          className="flex-1 py-1.5 text-xs font-semibold bg-[#FFF7F8] border border-[#F4C4CF] rounded-lg inline-flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          Edit
                        </button>
                        <button
                          onClick={() => {
                            void deleteProduct(p.id);
                            onToast(`Deleted "${p.name}".`);
                          }}
                          aria-label="Delete product"
                          className="p-1.5 text-[#4A4A4A] hover:text-[#E34F4D] border border-[#F4C4CF] rounded-lg cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  </article>
                ))}
              </div>
              {filteredProducts.length > 60 && (
                <p className="text-xs text-center text-[#4A4A4A]">
                  Showing first 60 of {filteredProducts.length} matching products. Narrow your search to edit specific items.
                </p>
              )}
            </>
          )}
        </div>
      )}

      {tab === 'custom-options' && (
        <CustomCakeOptionsEditor
          config={customOptions}
          onSaved={onCustomOptionsSaved}
          onToast={onToast}
        />
      )}

      {tab === 'customers' && (
        <div className="bg-white border border-[#F4C4CF] rounded-2xl overflow-x-auto">
          <table className="w-full text-sm text-left min-w-[680px]">
            <thead className="border-b border-[#F4C4CF] text-xs text-[#4A4A4A] bg-[#FFF7F8]">
              <tr>
                <th className="px-4 py-3 font-semibold">Name</th>
                <th className="px-4 py-3 font-semibold">Email</th>
                <th className="px-4 py-3 font-semibold">Phone</th>
                <th className="px-4 py-3 font-semibold">Orders</th>
                <th className="px-4 py-3 font-semibold">Product Alerts</th>
                <th className="px-4 py-3 font-semibold">Role</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FFDBE2]">
              {users.map((u) => (
                <tr key={u.uid} className="hover:bg-[#FFF7F8]">
                  <td className="px-4 py-3 font-semibold text-[#303030]">{u.name}</td>
                  <td className="px-4 py-3 text-xs text-[#4A4A4A]">{u.email}</td>
                  <td className="px-4 py-3 text-xs text-[#4A4A4A]">{u.phone || '—'}</td>
                  <td className="px-4 py-3 font-mono text-xs tabular-nums">
                    {orders.filter((o) => o.customerId === u.uid).length}
                  </td>
                  <td className="px-4 py-3 text-xs text-[#4A4A4A]">
                    {u.notifyNewProducts ? 'Subscribed' : 'Muted'}
                  </td>
                  <td className="px-4 py-3">
                    {u.uid === ownerProfile.uid ? (
                      <span className="text-xs font-semibold text-[#E34F4D]">Owner</span>
                    ) : (
                      <select
                        value={u.role}
                        onChange={(e) => handleRoleChange(u, e.target.value as UserRole)}
                        className="px-2.5 py-1 text-xs border border-[#F4C4CF] rounded-lg bg-white"
                      >
                        <option value="customer">Customer</option>
                        <option value="kitchen">Kitchen Staff</option>
                      </select>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'kitchen' && (
        <div className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-2xl text-[#303030]">Kitchen Team Roster</h2>
            <button
              onClick={() => setShowStaffForm((p) => !p)}
              className="px-4 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Staff Member
            </button>
          </div>

          {showStaffForm && (
            <form
              onSubmit={handleAddStaff}
              className="bg-white border border-[#F4C4CF] rounded-2xl p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <input
                type="text"
                required
                value={sName}
                onChange={(e) => setSName(e.target.value)}
                placeholder="Staff name"
                className="px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <input
                type="email"
                required
                value={sEmail}
                onChange={(e) => setSEmail(e.target.value)}
                placeholder="Email"
                className="px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <input
                type="tel"
                value={sPhone}
                onChange={(e) => setSPhone(e.target.value)}
                placeholder="Mobile number"
                className="px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <input
                type="text"
                value={sSpecialty}
                onChange={(e) => setSSpecialty(e.target.value)}
                placeholder="Specialty"
                className="px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <input
                type="text"
                value={sShift}
                onChange={(e) => setSShift(e.target.value)}
                placeholder="Shift hours"
                className="px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <button
                type="submit"
                className="px-4 py-2.5 text-xs font-semibold bg-[#303030] text-white rounded-xl cursor-pointer"
              >
                Save Staff Record
              </button>
            </form>
          )}

          {staff.length === 0 ? (
            <div className="bg-white border border-[#F4C4CF] rounded-2xl p-10 text-center text-sm text-[#4A4A4A]">
              No kitchen staff members added yet. Add your Tiruppur kitchen bakers to assign orders directly.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {staff.map((m) => (
                <div
                  key={m.id}
                  className="bg-white border border-[#F4C4CF] rounded-2xl p-5 space-y-2"
                >
                  <div className="flex items-start justify-between">
                    <h3 className="font-display text-lg text-[#303030]">{m.name}</h3>
                    <button
                      onClick={() => deleteKitchenStaffMember(m.id)}
                      className="text-[#4A4A4A] hover:text-[#E34F4D] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <p className="text-xs text-[#E34F4D] font-medium">{m.specialty}</p>
                  <p className="text-xs text-[#4A4A4A]">{m.email}</p>
                  <p className="text-xs text-[#4A4A4A]">{m.shift}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'reports' && (
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-6">
          <h2 className="font-display text-xl text-[#303030] mb-1">
            New Product Notification History
          </h2>
          <p className="text-xs text-[#4A4A4A] mb-5">
            Each newly published Cake+ product automatically notifies all subscribed registered customers once with zero duplicates.
          </p>
          {broadcasts.length === 0 ? (
            <p className="text-sm text-[#4A4A4A] py-6 text-center">
              No new-product notifications sent yet.
            </p>
          ) : (
            <div className="divide-y divide-[#FFDBE2]">
              {broadcasts.map((b) => (
                <div key={b.id} className="py-3.5 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-12 h-12 rounded-xl overflow-hidden bg-[#FFF7F8] shrink-0">
                      <SafeImage src={b.productImage} alt={b.productName} className="w-full h-full object-cover" />
                    </div>
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-[#303030] truncate">{b.productName}</p>
                      <p className="text-xs text-[#4A4A4A] font-mono">
                        {formatCurrency(b.productPrice)} · {formatTimestamp(b.sentAt)}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs font-semibold text-[#2F5E4E] shrink-0">
                    {b.recipientCount} sent
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Product CRUD Modal */}
      {showProductForm && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setShowProductForm(false)}
        >
          <form
            onSubmit={handleSaveProduct}
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h2 className="font-display text-2xl text-[#303030]">
                {editingProduct ? 'Edit Cake+ Product' : 'Add & Publish New Product'}
              </h2>
              <button type="button" onClick={() => setShowProductForm(false)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <input
                type="text"
                required
                value={pName}
                onChange={(e) => setPName(e.target.value)}
                placeholder="Product Name *"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <select
                value={pCategory}
                onChange={(e) => setPCategory(e.target.value)}
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <input
                type="number"
                required
                value={pPrice}
                onChange={(e) => setPPrice(e.target.value)}
                placeholder="Base Price (₹)"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
              />
              <input
                type="number"
                value={pMaxPrice}
                onChange={(e) => setPMaxPrice(e.target.value)}
                placeholder="Max Price (₹, optional)"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono"
              />
              <input
                type="text"
                value={pCakeTypes}
                onChange={(e) => setPCakeTypes(e.target.value)}
                placeholder="Cake Types (Eggless, With Egg)"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
              />
              <input
                type="text"
                value={pWeights}
                onChange={(e) => setPWeights(e.target.value)}
                placeholder="Weights (0.5 Kg, 1 Kg, 2 Kg)"
                className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
              />
            </div>
            <textarea
              rows={3}
              required
              value={pDesc}
              onChange={(e) => setPDesc(e.target.value)}
              placeholder="Product description *"
              className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
            />
            <div className="space-y-2">
              <div className="flex items-center gap-3">
                <label className="px-3.5 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl inline-flex items-center gap-1.5 cursor-pointer">
                  <ImagePlus className="w-4 h-4 text-[#E34F4D]" />
                  Upload Image
                  <input type="file" accept="image/*" onChange={handleProductImageUpload} className="sr-only" />
                </label>
                {pImagePreview && (
                  <img src={pImagePreview} alt="Preview" className="w-12 h-12 rounded-lg object-cover" />
                )}
              </div>
              {!pImagePreview && (
                <input
                  type="text"
                  value={pImageUrl}
                  onChange={(e) => setPImageUrl(e.target.value)}
                  placeholder="Image URL"
                  className="w-full px-3 py-2 text-xs border border-[#F4C4CF] rounded-xl font-mono"
                />
              )}
            </div>
            <div className="flex flex-wrap gap-4 text-xs font-medium text-[#4A4A4A]">
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={pAvailable} onChange={(e) => setPAvailable(e.target.checked)} className="accent-[#E34F4D]" />
                In Stock
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={pFeatured} onChange={(e) => setPFeatured(e.target.checked)} className="accent-[#E34F4D]" />
                Featured
              </label>
              <label className="inline-flex items-center gap-2">
                <input type="checkbox" checked={pPublished} onChange={(e) => setPPublished(e.target.checked)} className="accent-[#E34F4D]" />
                Published (notifies customers)
              </label>
            </div>
            <div className="flex justify-end gap-2 pt-3 border-t border-[#FFDBE2]">
              <button type="button" onClick={() => setShowProductForm(false)} className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer">
                Cancel
              </button>
              <button type="submit" disabled={pSaving} className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl cursor-pointer disabled:opacity-60">
                {pSaving ? 'Saving...' : editingProduct ? 'Save Changes' : 'Publish & Notify'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Order Review Modal */}
      {selectedOrder && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => setSelectedOrder(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 sm:p-8 space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="font-mono text-xs text-[#E34F4D]">{selectedOrder.orderNumber}</p>
                <h2 className="font-display text-2xl text-[#303030]">{selectedOrder.customerName}</h2>
                <p className="text-xs text-[#4A4A4A]">
                  {selectedOrder.customerEmail} · {selectedOrder.customerPhone || 'No phone'}
                </p>
              </div>
              <button onClick={() => setSelectedOrder(null)} className="cursor-pointer">
                <X className="w-5 h-5" />
              </button>
            </div>
            {selectedOrder.customCake && (() => {
              const cc = selectedOrder.customCake;
              const refIds = cc.referenceImageIds?.length
                ? cc.referenceImageIds
                : cc.referenceImageId
                  ? [cc.referenceImageId]
                  : [];
              return (
                <div className="p-4 bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-[#303030]">Custom Cake Requirements</p>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded-lg ${
                        cc.quoteStatus === 'confirmed'
                          ? 'bg-[#ECFDF5] text-[#2F5E4E]'
                          : 'bg-[#FFFBEB] text-[#B45309]'
                      }`}
                    >
                      {cc.quoteStatus === 'confirmed' ? 'Quote Confirmed' : 'Quote Pending'}
                    </span>
                  </div>
                  {refIds.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                      {refIds.map((imgId, idx) => (
                        <div
                          key={`${imgId}-${idx}`}
                          className="aspect-square rounded-xl overflow-hidden bg-white border border-[#F4C4CF]"
                        >
                          <SafeImage
                            imageId={imgId}
                            alt={`Custom cake reference ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                        </div>
                      ))}
                    </div>
                  )}
                  <p className="text-[#4A4A4A]">
                    {cc.occasion ? `${cc.occasion} · ` : ''}
                    {cc.shape ? `${cc.shape} · ` : ''}
                    {cc.cakeType ? `${cc.cakeType} · ` : ''}
                    {cc.flavour} · {cc.size}
                  </p>
                  {(cc.frosting || cc.filling) && (
                    <p className="text-[#4A4A4A]">
                      {cc.frosting ? `Frosting: ${cc.frosting}` : ''}
                      {cc.frosting && cc.filling ? ' · ' : ''}
                      {cc.filling ? `Filling: ${cc.filling}` : ''}
                    </p>
                  )}
                  <p className="text-[#4A4A4A]">
                    Design: {cc.designStyle || 'See photo'} · Colours: {cc.colorCombination || 'See photo'}
                  </p>
                  {cc.decorations && cc.decorations.length > 0 && (
                    <p className="text-[#303030]">
                      Decorations: <strong>{cc.decorations.join(', ')}</strong>
                    </p>
                  )}
                  {cc.messageOnCake && (
                    <p className="italic text-[#303030]">Message: “{cc.messageOnCake}”</p>
                  )}
                  {cc.dietaryNotes && (
                    <p className="text-[#B91C1C] font-semibold">Dietary: {cc.dietaryNotes}</p>
                  )}
                  {cc.additionalInstructions && (
                    <p className="text-[#4A4A4A]">Notes: {cc.additionalInstructions}</p>
                  )}

                  <div className="pt-3 border-t border-[#F4C4CF] grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                        Confirmed Cake Price (₹) — Base Ref: {formatCurrency(cc.estimatedPrice)}
                      </label>
                      <input
                        type="number"
                        min={0}
                        value={orderQuotePrice}
                        onChange={(e) => setOrderQuotePrice(e.target.value)}
                        placeholder="Final cake price in ₹"
                        className="w-full px-3 py-2 text-sm bg-white border border-[#F4C4CF] rounded-xl font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-[#303030] mb-1">
                        Customer Quote Note (Optional)
                      </label>
                      <input
                        type="text"
                        value={orderQuoteNote}
                        onChange={(e) => setOrderQuoteNote(e.target.value)}
                        placeholder="e.g., Includes fondant topper & advance note"
                        className="w-full px-3 py-2 text-xs bg-white border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                  </div>
                </div>
              );
            })()}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <select value={orderStatus} onChange={(e) => setOrderStatus(e.target.value as OrderStatus)} className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white">
                {ALL_ORDER_STATUSES.map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
              <select value={orderAssignId} onChange={(e) => setOrderAssignId(e.target.value)} className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white">
                <option value="">Unassigned</option>
                {staff.map((s) => (
                  <option key={s.id} value={s.id}>{s.name}</option>
                ))}
              </select>
              <input type="date" value={orderDeadline} onChange={(e) => setOrderDeadline(e.target.value)} className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl font-mono" />
              <select value={orderPayment} onChange={(e) => setOrderPayment(e.target.value as Order['paymentStatus'])} className="px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white">
                <option value="pending">Pending</option>
                <option value="paid">Paid</option>
                <option value="refunded">Refunded</option>
              </select>
            </div>
            <textarea rows={3} value={orderNotes} onChange={(e) => setOrderNotes(e.target.value)} placeholder="Kitchen instructions..." className="w-full px-3 py-2 text-sm border border-[#F4C4CF] rounded-xl" />
            <div className="flex justify-end gap-2 pt-3 border-t border-[#FFDBE2]">
              <button onClick={() => setSelectedOrder(null)} className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl cursor-pointer">
                Cancel
              </button>
              <button onClick={handleSaveOrder} className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl cursor-pointer">
                Update Order
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
