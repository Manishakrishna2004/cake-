import catalogJson from '../data/cakeplusCatalog.json';
import type { CustomCakeOptionsConfig, Product } from '../types/bakery';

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

export const DEFAULT_CUSTOM_CAKE_OPTIONS: CustomCakeOptionsConfig = {
  occasions: [
    {
      name: 'Birthday',
      description: 'Kids, milestone & surprise birthdays',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Birthday-Cake.png',
    },
    {
      name: 'Wedding',
      description: 'Elegant floral & multi-tier cakes',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Wedding-Cake.png',
    },
    {
      name: 'Anniversary',
      description: 'Heart, floral & milestone designs',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Anniversary-Cake.png',
    },
    {
      name: 'Kids & Theme',
      description: 'Character, safari, dino & ballerina cakes',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/03/Jungle-Safari-Adventure-Cake.png',
    },
    {
      name: 'Party',
      description: 'Sprinkles, drips & celebration centerpieces',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Party-Cake.png',
    },
    {
      name: 'Christmas & Festive',
      description: 'Snow, Santa & seasonal plum cakes',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Christmas-Cake.png',
    },
  ],
  shapes: [
    { name: 'Round', description: 'Classic single-tier circle' },
    { name: 'Heart', description: 'Popular for anniversaries' },
    { name: 'Square', description: 'Clean modern sheet finish' },
    { name: 'Rectangle', description: 'Best for larger party servings' },
    { name: 'Two-Tier / Multi-Tier', description: 'Weddings & grand celebrations' },
  ],
  cakeTypes: ['Eggless', 'With Egg'],
  flavours: [
    {
      name: 'Black Forest',
      category: 'Classic',
      basePriceHalfKg: 400,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Black-Forest-Cake-1.png',
    },
    {
      name: 'White Forest',
      category: 'Classic',
      basePriceHalfKg: 400,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/White-Forest-Cake-1-1.png',
    },
    {
      name: 'Vanilla Cream',
      category: 'Classic',
      basePriceHalfKg: 400,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Vanilla-Cream-Cake-1.png',
    },
    {
      name: 'Pineapple Fresh Cream',
      category: 'Fresh Cream',
      basePriceHalfKg: 450,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Fresh-Cream-Cake_Pineapple-2.png',
    },
    {
      name: 'Strawberry Fresh Cream',
      category: 'Fresh Cream',
      basePriceHalfKg: 450,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Fresh-Cream-Cake_Strawberry-3.png',
    },
    {
      name: 'Mango Fresh Cream',
      category: 'Fresh Cream',
      basePriceHalfKg: 450,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Fresh-Cream-Cake_Mango-3.png',
    },
    {
      name: 'Black Currant',
      category: 'Fresh Cream',
      basePriceHalfKg: 450,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Fresh-Cream-Cake_Black-Current-3.png',
    },
    {
      name: 'Blueberry',
      category: 'Fresh Cream',
      basePriceHalfKg: 450,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Fresh-Cream-Cake_Blu-Berry-3.png',
    },
    {
      name: 'Kiwi Fresh Cream',
      category: 'Fresh Cream',
      basePriceHalfKg: 450,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Fresh-Cream-Cake_Kiwi.png',
    },
    {
      name: 'Butterscotch',
      category: 'Butter Cream',
      basePriceHalfKg: 450,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Butter-Cream-Cake_Butter-Scotch-3.png',
    },
    {
      name: 'Chocolate Truffle',
      category: 'Special Flavour',
      basePriceHalfKg: 500,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Special-Flavour-Cakes_Choco-Truffle-cake-3.png',
    },
    {
      name: 'Red Velvet',
      category: 'Special Flavour',
      basePriceHalfKg: 500,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Special-Flavour-Cakesr_Red-Velvet-cake.png',
    },
    {
      name: 'Oreo Truffle',
      category: 'Special Flavour',
      basePriceHalfKg: 550,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Special-Flavour-Cakes_Oreo-Truffle-cake-3.png',
    },
    {
      name: 'Kitkat Cake',
      category: 'Special Flavour',
      basePriceHalfKg: 600,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Special-Flavour-Cakes_Kitkat-Cake.png',
    },
    {
      name: 'Rainbow Cake',
      category: "Cake+'s Special",
      basePriceHalfKg: 600,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Cakes-Special-Flavour_Rain-Bow-cake-3.png',
    },
    {
      name: 'Death By Chocolate',
      category: "Cake+'s Special",
      basePriceHalfKg: 650,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Cakes-Special-Flavour_Death-by-chocolate-cake.png',
    },
    {
      name: 'Mango Rasamalai',
      category: "Cake+'s Special",
      basePriceHalfKg: 650,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Cakes-Special-Flavour_Mango-Rasmalai-cake-3.png',
    },
    {
      name: 'Lotus Biscoff',
      category: "Cake+'s Special",
      basePriceHalfKg: 700,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Cakes-Special-Flavour_Lotus-Biscoff-cake-3.png',
    },
    {
      name: 'Nutella Delight',
      category: "Cake+'s Special",
      basePriceHalfKg: 700,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Cakes-Special-Flavour_Nutella-Delight-cake-3.png',
    },
    {
      name: 'Choco Hazelnuts',
      category: "Cake+'s Special",
      basePriceHalfKg: 700,
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/07/Cakes-Special-Flavour_Choco-Hazelnuts-cake-3.png',
    },
  ],
  sizes: [
    { label: '0.5 Kg (Half Kg)', weight: '0.5 Kg', serves: '4–6 guests', price: 450 },
    { label: '1 Kg', weight: '1 Kg', serves: '8–12 guests', price: 900 },
    { label: '1.5 Kg', weight: '1.5 Kg', serves: '12–18 guests', price: 1350 },
    { label: '2 Kg', weight: '2 Kg', serves: '18–24 guests', price: 1800 },
    { label: '5 Kg (Grand Celebration)', weight: '5 Kg', serves: '45–60 guests', price: 4500 },
  ],
  frostings: [
    'Fresh Whipped Cream',
    'Butter Cream',
    'Chocolate Ganache / Truffle',
    'Cream Cheese Frosting',
    'Fondant Finish',
  ],
  fillings: [
    'Fresh Whipped Cream',
    'Rich Chocolate Ganache',
    'Strawberry Crush & Cream',
    'Pineapple Tidbits & Cream',
    'Butterscotch Praline Crunch',
    'Red Velvet Cream Cheese',
  ],
  colors: [
    { name: 'Blush Pink & White', swatches: ['#FFDBE2', '#FD85B2', '#FFFFFF'] },
    { name: 'Coral Red & Cream', swatches: ['#E34F4D', '#FFF7F8', '#EAC76F'] },
    { name: 'Gold & Ivory', swatches: ['#EAC76F', '#FFFDF7', '#D4A373'] },
    { name: 'Chocolate & Caramel', swatches: ['#4A2C2A', '#A0522D', '#EAC76F'] },
    { name: 'Lavender & Pearl', swatches: ['#A8A3D8', '#EDE9FE', '#FFFFFF'] },
    { name: 'Sky Blue & White', swatches: ['#93C5FD', '#DBEAFE', '#FFFFFF'] },
    { name: 'Custom Theme Palette', swatches: ['#E34F4D', '#EAC76F', '#A8A3D8'] },
  ],
  themes: [
    {
      name: 'Fresh Cream Classic Swirl',
      description: 'Soft piped rosettes & seasonal fruit garnish',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Vanilla-Cream-Cake-1.png',
    },
    {
      name: 'Chocolate Drip & Toppings',
      description: 'Rich glossy drip with choco pieces & sprinkles',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Black-Forest-Drip-Cake-1.png',
    },
    {
      name: 'Fondant Customized Theme',
      description: 'Hand-crafted toppers & bespoke character scenes',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Black-Designer-Fondant-Cake-1.png',
    },
    {
      name: 'Floral Wedding / Anniversary',
      description: 'Delicate florals & elegant layered styling',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Floral-Wedding-Cake-1.png',
    },
    {
      name: 'Kids Theme Character',
      description: 'Safari, dino, princess, ballerina & playful themes',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/03/Dino-Roar-Cake.png',
    },
    {
      name: 'Minimalist Pastel / Heart',
      description: 'Smooth modern aesthetic for intimate celebrations',
      imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/White-Forest-Heart-Cake-1-1.png',
    },
  ],
  decorations: [
    'Name & Age Topper',
    'Fresh Floral Styling',
    'Choco Chips & Drip',
    'Edible Sprinkles & Pearls',
    'Fondant Figurines / Theme Elements',
    'Macaron / Cookie Accents',
  ],
};

export const CUSTOM_CAKE_OPTIONS = {
  occasions: DEFAULT_CUSTOM_CAKE_OPTIONS.occasions.map((o) => o.name),
  cakeTypes: DEFAULT_CUSTOM_CAKE_OPTIONS.cakeTypes,
  flavours: DEFAULT_CUSTOM_CAKE_OPTIONS.flavours.map((f) => f.name),
  sizes: DEFAULT_CUSTOM_CAKE_OPTIONS.sizes,
  designs: DEFAULT_CUSTOM_CAKE_OPTIONS.themes.map((t) => t.name),
  colors: DEFAULT_CUSTOM_CAKE_OPTIONS.colors.map((c) => c.name),
  fillings: DEFAULT_CUSTOM_CAKE_OPTIONS.fillings,
};
