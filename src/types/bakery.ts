import { Timestamp } from 'firebase/firestore';
import catalogData from '../data/cakeplusCatalog.json';

export type UserRole = 'customer' | 'kitchen' | 'owner';

export type ProductCategory = string;

export const PRODUCT_CATEGORIES: ProductCategory[] = catalogData.categories.map((c) => c.name);

export interface CakePlusCategory {
  id: number;
  name: string;
  slug: string;
  count: number;
  image: string;
}

export const CAKEPLUS_CATEGORIES: CakePlusCategory[] = catalogData.categories;

export type OrderStatus =
  | 'Order Received'
  | 'Confirmed'
  | 'Preparation Started'
  | 'In Progress'
  | 'Preparation Completed'
  | 'Ready for Pickup / Delivery'
  | 'Out for Delivery'
  | 'Completed'
  | 'Rejected';

export const KITCHEN_STATUSES: OrderStatus[] = [
  'Order Received',
  'Preparation Started',
  'In Progress',
  'Preparation Completed',
  'Ready for Pickup / Delivery',
];

export const CUSTOMER_TRACKING_STEPS: OrderStatus[] = [
  'Order Received',
  'Confirmed',
  'Preparation Started',
  'In Progress',
  'Ready for Pickup / Delivery',
  'Out for Delivery',
  'Completed',
];

export type NotificationType =
  | 'new_product'
  | 'order_status'
  | 'new_order'
  | 'deadline_reminder'
  | 'overdue_alert';

export interface Product {
  id: string;
  name: string;
  category: ProductCategory;
  categories?: string[];
  flavour: string;
  price: number;
  minPrice?: number;
  maxPrice?: number;
  weight?: string;
  cakeTypes?: string[];
  weights?: string[];
  description: string;
  ingredients?: string;
  nutrition?: string;
  imageUrl: string;
  imageId?: string;
  gallery?: string[];
  isAvailable: boolean;
  isFeatured: boolean;
  isPublished: boolean;
  dietary?: string[];
  createdBy: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface UserProfile {
  uid: string;
  name: string;
  email: string;
  phone?: string;
  role: UserRole;
  notifyNewProducts: boolean;
  notifyOrderUpdates: boolean;
  notifyReminders: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface Address {
  id: string;
  ownerId: string;
  label: string;
  recipientName: string;
  phone?: string;
  street: string;
  city: string;
  postalCode?: string;
  instructions?: string;
  isDefault: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface KitchenStaff {
  id: string;
  name: string;
  email: string;
  phone?: string;
  specialty: string;
  shift: string;
  status: 'active' | 'off_duty';
  linkedUid?: string;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface OrderItem {
  productId: string;
  name: string;
  price: number;
  quantity: number;
  imageUrl: string;
  weight?: string;
  cakeType?: string;
}

export interface CustomCakeSizeOption {
  label: string;
  weight: string;
  serves: string;
  price: number;
}

export interface CustomCakeFlavourOption {
  name: string;
  category: string;
  basePriceHalfKg: number;
  imageUrl?: string;
}

export interface CustomCakeColorOption {
  name: string;
  swatches: string[];
}

export interface CustomCakeVisualOption {
  name: string;
  description?: string;
  imageUrl?: string;
}

export interface CustomCakeOptionsConfig {
  occasions: CustomCakeVisualOption[];
  shapes: CustomCakeVisualOption[];
  cakeTypes: string[];
  flavours: CustomCakeFlavourOption[];
  sizes: CustomCakeSizeOption[];
  frostings: string[];
  fillings: string[];
  colors: CustomCakeColorOption[];
  themes: CustomCakeVisualOption[];
  decorations: string[];
  updatedAt?: Timestamp | null;
}

export interface CustomCakeSpec {
  method: 'upload' | 'guided';
  occasion?: string;
  shape?: string;
  cakeType?: string;
  flavour: string;
  size: string;
  weight: string;
  designStyle?: string;
  colorCombination?: string;
  decorations?: string[];
  messageOnCake?: string;
  filling?: string;
  frosting?: string;
  tiers?: string;
  dietaryNotes?: string;
  additionalInstructions?: string;
  referenceImageId?: string;
  referenceImageUrl?: string;
  referenceImageIds?: string[];
  estimatedPrice: number;
  quoteStatus?: 'pending_quote' | 'confirmed';
  confirmedPrice?: number;
  quoteNote?: string;
}

export interface Order {
  id: string;
  orderNumber: string;
  customerId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  orderType: 'catalog' | 'custom_upload' | 'custom_guided' | 'mixed';
  items: OrderItem[];
  customCake?: CustomCakeSpec;
  fulfillmentType: 'delivery' | 'pickup';
  deliveryAddress?: string;
  deliveryDate: string;
  deliveryTime: string;
  prepDeadline: string;
  subtotal: number;
  deliveryFee: number;
  total: number;
  paymentMethod: 'cash_on_delivery' | 'pay_on_pickup' | 'card_confirmed';
  paymentStatus: 'pending' | 'paid' | 'refunded';
  status: OrderStatus;
  assignedStaffId: string;
  assignedStaffName: string;
  kitchenNotes: string;
  reminderSentTwoDays: boolean;
  createdAt?: Timestamp | null;
  updatedAt?: Timestamp | null;
}

export interface BakeryNotification {
  id: string;
  recipientUid: string;
  recipientRole: UserRole;
  type: NotificationType;
  title: string;
  message: string;
  productId?: string;
  productName?: string;
  productImage?: string;
  productPrice?: number;
  orderId?: string;
  orderNumber?: string;
  isRead: boolean;
  dedupeKey: string;
  createdAt?: Timestamp | null;
}

export interface ProductBroadcast {
  id: string;
  productId: string;
  productName: string;
  productImage?: string;
  productPrice: number;
  recipientCount: number;
  sentBy: string;
  status: 'sent' | 'partial';
  sentAt?: Timestamp | null;
}

export interface CartItem {
  cartKey: string;
  product: Product;
  quantity: number;
  selectedCakeType?: string;
  selectedWeight?: string;
  unitPrice: number;
}

export type AppView =
  | 'store'
  | 'cakes'
  | 'products'
  | 'catalog'
  | 'about'
  | 'contact'
  | 'custom-cake'
  | 'cart'
  | 'orders'
  | 'account'
  | 'notifications'
  | 'owner'
  | 'kitchen'
  | 'login';
