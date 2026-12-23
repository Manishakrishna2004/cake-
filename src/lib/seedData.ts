import catalogJson from '../data/cakeplusCatalog.json';
import type { Product } from '../types/bakery';

export interface SeedProductInput {
  id: string;
  name: string;
  category: string;
  categories?: string[];
  flavour: string;
  price: number;
  minPrice?: number;
  maxPrice?: number;
  weight?: string;
  cakeTypes?: string[];
  weights?: string[];
  description: string;
  nutrition?: string;
  imageUrl: string;
  gallery?: string[];
  isAvailable: boolean;
  isFeatured: boolean;
  isPublished: boolean;
}

/**
 * Authentic Cake+ (https://cakeplus.in/) catalog snapshot:
 * 135 real products across 24 categories with original images, INR prices,
 * and Cake Type (With Egg / Eggless) + Weight (0.5 Kg – 5 Kg) variations.
 */
export const CAKEPLUS_CATALOG_PRODUCTS: SeedProductInput[] = catalogJson.products;

export const CAKEPLUS_PUBLIC_FALLBACK: Product[] = CAKEPLUS_CATALOG_PRODUCTS.map((item) => ({
  ...item,
  createdBy: 'cakeplus_import',
}));

export const CUSTOM_CAKE_OPTIONS = {
  occasions: ['Birthday', 'Anniversary', 'Wedding', 'Party', 'Christmas', 'Corporate Event', 'Other'],
  cakeTypes: ['Eggless', 'With Egg'],
  flavours: [
    'Black Forest',
    'White Forest',
    'Chocolate Truffle',
    'Pineapple Fresh Cream',
    'Strawberry Fresh Cream',
    'Vanilla Classic',
    'Butterscotch',
    'Red Velvet',
    'Mango Fresh Cream',
    'Kiwi Fresh Cream',
    'Blueberry',
    'Choco Chips',
  ],
  sizes: [
    { label: '0.5 Kg (Half Kg)', weight: '0.5 Kg', serves: '4–6 guests', price: 450 },
    { label: '1 Kg', weight: '1 Kg', serves: '8–12 guests', price: 900 },
    { label: '1.5 Kg', weight: '1.5 Kg', serves: '12–18 guests', price: 1350 },
    { label: '2 Kg', weight: '2 Kg', serves: '18–24 guests', price: 1800 },
    { label: '3 Kg (2-Tier)', weight: '3 Kg', serves: '25–35 guests', price: 2700 },
    { label: '5 Kg (Grand Tier)', weight: '5 Kg', serves: '45–60 guests', price: 4500 },
  ],
  designs: [
    'Fresh Cream Classic Swirl',
    'Photo Print Theme Cake',
    'Fondant Customized Theme',
    'Pinata / Surprise Inside',
    'Floral Wedding Tier Design',
    'Chocolate Drip & Toppings',
    'Minimalist Pastel Finish',
  ],
  colors: [
    'Pink & White',
    'Coral Red & Cream',
    'Gold & Ivory',
    'Chocolate & Caramel',
    'Lavender & Pearl',
    'Sky Blue & White',
    'Custom Theme Colours',
  ],
  fillings: [
    'Fresh Whipped Cream',
    'Rich Chocolate Ganache',
    'Strawberry Crush & Cream',
    'Pineapple Tidbits & Cream',
    'Butterscotch Praline',
    'Cream Cheese Frosting',
  ],
};
