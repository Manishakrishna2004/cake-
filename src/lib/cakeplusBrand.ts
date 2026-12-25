import type { Product } from '../types/bakery';

export const PRODUCTS_PAGE_CATEGORIES = [
  'Ice Creams',
  'Fresh Juices',
  'Drinks',
  'Cookies',
  'Chat Items',
  'Milk Shakes',
  'Desserts',
] as const;

export const WHATSAPP_DEFAULT_MESSAGE =
  'Hello Cake+, I would like to enquire about your products.';

export function getWhatsAppUrl(message: string = WHATSAPP_DEFAULT_MESSAGE): string {
  return `https://wa.me/919787855755?text=${encodeURIComponent(message)}`;
}

const MAPS_DESTINATION =
  'Cake Plus, 8/2, Kanthapa Gounden Pudur post, Near APS Academy School, Pooluvapatti, Tiruppur - 641602, Tamil Nadu, India';

export const CAKEPLUS_BRAND = {
  name: 'Cake Plus',
  shortName: 'Cake+',
  website: 'https://cakeplus.in/',
  logoUrl: 'https://cakeplus.in/wp-content/uploads/2024/02/cakeplus_logo-300-x-100-px.png',
  faviconUrl:
    'https://cakeplus.in/wp-content/uploads/2026/03/cropped-cropped-Cake_Favicon_48x48-px-192x192.png',
  iconMarkUrl: 'https://cakeplus.in/wp-content/uploads/2026/03/Cake_Favicon_48x48-px.png',
  footerDecorSvg: 'https://cakeplus.in/wp-content/uploads/2024/02/decor-color-bg-2.svg',
  cakeIcon1: 'https://cakeplus.in/wp-content/uploads/2024/02/cake-icon-1.png',
  cakeIcon2: 'https://cakeplus.in/wp-content/uploads/2024/02/sweeny-home-1-cake-icon-2.png',
  cakeSlicesDecor:
    'https://cakeplus.in/wp-content/uploads/2024/02/wdt-home-1-filler-section-cake-pieces.png',
  phoneDisplay: '9787 855 755',
  phoneCompact: '9787855755',
  phoneHref: 'tel:+919787855755',
  whatsappNumber: '919787855755',
  email: 'cakeplustup@gmail.com',
  address:
    'No: 8/2, Kanthapa Gounden Pudur post, Near APS Academy School, Pooluvapatti, Tiruppur - 641602, Tamil Nadu, India',
  addressLines: [
    'No: 8/2, Kanthapa Gounden Pudur post,',
    'Near APS Academy School, Pooluvapatti,',
    'Tiruppur - 641602.',
  ],
  mapsQuery: MAPS_DESTINATION,
  googleMapsSearchUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(MAPS_DESTINATION)}`,
  googleMapsDirectionsUrl: `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(MAPS_DESTINATION)}`,
  googleMapsEmbedUrl:
    'https://maps.google.com/maps?q=cake%20plus%208%2F2%2C%20Kanthapa%20Gounden%20Pudur%20post%2C%20Near%20APS%20Academy%20School%2C%20Pooluvapatti%2C%20Tiruppur%20-%20641602&t=m&z=15&output=embed&iwloc=near',
  hoursSummary: 'Mon–Sun: 9:00 AM – 10:00 PM',
  hoursWeekday: 'Monday - Friday (9.00 AM to 10.00 PM)',
  hoursWeekend: 'Saturday - Sunday (9.00 AM to 5.00 PM)',
  instagram: 'https://www.instagram.com/cakeplus.in/',
  facebook: 'https://www.facebook.com/p/CAKE-PLUS-61553690852252/',
  youtube: 'https://www.youtube.com/@cakeplus-in',
  tagline: 'A premium cake manufacturer proudly serving the Tirupur area.',
  aboutP1:
    'At Cake Plus, we specialize in creating trending cakes, ice cakes, and cream cakes that perfectly blend taste, quality, and visual appeal. Every cake is crafted using fresh, high-quality ingredients, prepared in a hygienic environment, and designed to match the latest cake trends.',
  aboutP2:
    'Whether it’s a birthday, anniversary, wedding, or corporate celebration, our cakes are made to turn your special moments into unforgettable memories. From elegant designs to rich flavors, Cake Plus stands for premium craftsmanship and delightful taste in every bite.',
  footerSummary:
    'We create fresh cakes, pastries, and indulgent desserts to brighten your day. Celebrate special moments with us and enjoy sweet treats that bring joy!',
  heroSlides: [
    {
      image: 'https://cakeplus.in/wp-content/uploads/2026/04/Slider-1.png',
      alt: 'Cake Plus fresh celebration cakes banner 1',
    },
    {
      image: 'https://cakeplus.in/wp-content/uploads/2026/04/Slider-2.png',
      alt: 'Cake Plus fresh celebration cakes banner 2',
    },
    {
      image: 'https://cakeplus.in/wp-content/uploads/2026/04/Slider-3.png',
      alt: 'Cake Plus fresh celebration cakes banner 3',
    },
  ],
  deliciousToppings: [
    {
      name: 'Chocolate Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Chocolate-cake.png',
    },
    {
      name: 'Strawberry Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Strawberry-cake.png',
    },
    {
      name: 'Vanilla Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Vanilla-Cake.png',
    },
    {
      name: 'White Forest Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/White-Forest-Cake.png',
    },
    {
      name: 'Black Forest Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Black-Forest-Cake.png',
    },
    {
      name: 'Birthday Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Birthday-Cake.png',
    },
    {
      name: 'Wedding Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Wedding-Cake.png',
    },
    {
      name: 'Party Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Party-Cake.png',
    },
    {
      name: 'Anniversary Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Anniversary-Cake.png',
    },
    {
      name: 'Christmas Cakes',
      image: 'https://cakeplus.in/wp-content/uploads/2026/02/Christmas-Cake.png',
    },
  ],
  promises: [
    {
      title: 'Signature Cakes',
      text: 'Crafted using trusted recipes, refined for today’s taste while retaining rich flavours.',
    },
    {
      title: 'Premium Quality',
      text: 'Made with quality ingredients and hygienic standards for consistent premium quality.',
    },
    {
      title: 'Freshly Packed',
      text: 'Carefully packed to ensure freshness, safety, and neat presentation.',
    },
    {
      title: 'Fair Pricing',
      text: 'Fairly priced products that deliver great taste without compromising quality.',
    },
  ],
  shopOnlineCategories: [...PRODUCTS_PAGE_CATEGORIES],
  // Authentic Trustindex / Google reviews displayed on https://cakeplus.in/
  excellentRating: {
    heading: 'Loved by Cake Lovers',
    subheading:
      'Every review reflects the love and trust our customers share with us. From delicious cakes to memorable celebrations, we’re proud to be part of their happy moments.',
    label: 'Excellent rating',
    reviewCount: 32,
    source: 'Google',
    verifiedNote: 'Trustindex verifies that the original source of the review is Google.',
    reviews: [
      {
        author: 'Mohanraj Subramaniam',
        stars: 5,
        text: "On a Sunday evening, 2 weeks before I visited to this place. As it's first time, I just ordered a Black forest cake. It's tasked yummy better even I had with shops near Avinashi road too. Then, I ordered more cake to family as parcel. Recommended for taste & value ❤️",
      },
      {
        author: 'Gowtham Karuppusamy',
        stars: 1,
        text: 'Very very wrost cake and customised design too….. verum vai peachu tha….. totally money waste',
      },
      {
        author: 'POORNIMA DEVI',
        stars: 5,
        text: 'Good food !!!',
      },
    ],
  },
  // Authentic Frozen Treats & Online Shop showcase images from https://cakeplus.in/
  homeOnlineShowcase: [
    {
      category: 'Ice Creams',
      image: 'https://cakeplus.in/wp-content/uploads/2024/03/arun-ice-cream.png',
    },
    {
      category: 'Fresh Juices',
      image: 'https://cakeplus.in/wp-content/uploads/2024/03/Orange_Juice_1000.png',
    },
    {
      category: 'Chat Items',
      image: 'https://cakeplus.in/wp-content/uploads/2024/03/Momos-1000-3.png',
    },
    {
      category: 'Milk Shakes',
      image: 'https://cakeplus.in/wp-content/uploads/2024/03/Badham_MilkSide_view_1000.png',
    },
    {
      category: 'Desserts',
      image: 'https://cakeplus.in/wp-content/uploads/2024/03/Brownie-with-Ice-Cream-1000.png',
    },
  ],
  // Authentic About page data from https://cakeplus.in/about-us/
  aboutPage: {
    heroImage: 'https://cakeplus.in/wp-content/uploads/2025/12/WebCake564-X-564Px10-1.png',
    heroAccentImage: 'https://cakeplus.in/wp-content/uploads/2025/12/WebCake357-X-353-Px20-1.png',
    celebrateImage: 'https://cakeplus.in/wp-content/uploads/2025/12/WebCake410-X-270-Px7-1.png',
    galleryImages: [
      'https://cakeplus.in/wp-content/uploads/2025/12/1-1.png',
      'https://cakeplus.in/wp-content/uploads/2025/12/3-1.png',
      'https://cakeplus.in/wp-content/uploads/2025/12/2-1.png',
      'https://cakeplus.in/wp-content/uploads/2025/12/4.png',
    ],
    sweetMemoryImages: [
      'https://cakeplus.in/wp-content/uploads/2025/12/WebCake-275X275-2-1.png',
      'https://cakeplus.in/wp-content/uploads/2025/12/275-x-275-.png',
      'https://cakeplus.in/wp-content/uploads/2025/12/WebCake335-X-295-Px23-1.png',
    ],
    timingsImage: 'https://cakeplus.in/wp-content/uploads/2025/12/WebCake1200-X-1200-Px25-1.png',
    stats: [
      { value: '2+', label: 'Stores' },
      { value: '10+', label: 'Staffs' },
      { value: '2+', label: 'Years' },
      { value: '3K', label: 'Customers' },
    ],
    introParagraphs: [
      'Welcome to Cake Plus, a premium cake manufacturer proudly serving the Tirupur region. We are passionate about crafting cakes that are not just delicious but visually stunning and truly memorable.',
      'At Cake Plus, we specialize in trending designer cakes, ice cream cakes, and classic cream cakes, thoughtfully created to balance rich taste, refined quality, and modern aesthetics. Every cake is made using fresh, high-quality ingredients and prepared in a clean, hygienic environment, ensuring premium standards in every detail.',
      'From intimate celebrations to grand occasions, birthdays, anniversaries, weddings, and corporate events our cakes are designed to elevate your special moments. With elegant designs, smooth textures, and indulgent flavors, each creation reflects our commitment to craftsmanship and creativity.',
      'At Cake Plus, we believe a great cake should delight the eyes and satisfy the soul. If you’re looking for a cake that looks exceptional and tastes even better, Cake Plus is where your celebrations begin.',
    ],
    sweetMemoryParagraphs: [
      'At Cake Plus, we make every celebration special with our premium cakes, desserts, customized gifts, fresh juices, drinks, ice creams, and chat items. Each creation is made with quality ingredients, great care, and a love for taste.',
      'From birthdays to festive moments, our delights are crafted to please both the eyes and the palate—turning every occasion into a sweet memory.',
    ],
    sweetMemoryHighlights: [
      'Happy Customers',
      'Premium Ingredients',
      'Expert Craftsmanship',
    ],
    dessertPackages: [
      {
        name: 'Birthday',
        price: 500,
        capacity: 'Max 20 Peoples',
        color: '#E34F4D',
        image: 'https://cakeplus.in/wp-content/uploads/2026/02/Birthday-Cake.png',
        features: [
          'Choice of birthday cake flavour',
          'Name & age custom message',
          'Simple theme decoration on cake',
          'Same-day fresh preparation',
          'Safe & neat packing',
        ],
      },
      {
        name: 'Wedding',
        price: 1000,
        capacity: 'Max 80 Peoples',
        color: '#FD85B2',
        image: 'https://cakeplus.in/wp-content/uploads/2026/02/Wedding-Cake.png',
        features: [
          'Premium multi-layer cake design',
          'Couple names & date customization',
          'Rich cream & exotic flavours',
          'Elegant wedding theme finish',
          'On-time delivery support',
        ],
      },
      {
        name: 'Occasional Cakes',
        price: 1000,
        capacity: 'Max 100 Peoples',
        color: '#A8A3D8',
        image: 'https://cakeplus.in/wp-content/uploads/2026/02/Anniversary-Cake.png',
        features: [
          'Cakes for all special occasions',
          'Theme & colour customization',
          'Wide range of flavours',
          'Personalized message on cake',
          'Party-ready premium packing',
        ],
      },
    ],
    deliveryPartners: [
      {
        name: 'Swiggy',
        logo: 'https://cakeplus.in/wp-content/uploads/2025/12/Swiggy.png',
      },
      {
        name: 'Zomato',
        logo: 'https://cakeplus.in/wp-content/uploads/2025/12/Zomato.png',
      },
    ],
    branches: [
      {
        id: 'nallur',
        number: '01',
        name: 'Nallur Branch',
        address:
          '48/100, Near KVB Bank, Kangayam Road, Nallur, Tiruppur – 641606, Tamil Nadu.',
        photos: [] as string[],
      },
      {
        id: 'pooluvapatti',
        number: '02',
        name: 'Pooluvapatti Branch',
        address:
          '8/2, Kanthapa Gounden Pudur Post, Near APS Academy School, Pitchampalayam Pudur, Pooluvapatti, Tiruppur – 641602, Tamil Nadu.',
        photos: [] as string[],
      },
      {
        id: 'sathya-colony',
        number: '03',
        name: 'Sathya Colony Branch',
        address:
          '1, Rajiv Nagar, Pirivu, Parappalayam, Uthukuli Road, Sathya Colony East, Tiruppur – 641607, Tamil Nadu.',
        photos: [] as string[],
      },
    ],
    testimonials: [
      {
        name: 'Sowmiya',
        feedback: 'Food: 5/5  |  Service: 5/5  |  Atmosphere: 5/5',
      },
      {
        name: 'Manikandan',
        feedback: 'Food: 5/5  |  Service: 5/5  |  Atmosphere: 5/5',
      },
      {
        name: 'Mohanraj',
        feedback: 'Food: 5/5  |  Service: 5/5  |  Atmosphere: 5/5',
      },
      {
        name: 'Maha Lakshmi Kumar',
        feedback: 'Good food and nice place',
      },
    ],
    weeklyTimings: [
      { day: 'Monday', hours: '9:00 AM to 10:00 PM' },
      { day: 'Tuesday', hours: '9:00 AM to 10:00 PM' },
      { day: 'Wednesday', hours: '9:00 AM to 10:00 PM' },
      { day: 'Thursday', hours: '9:00 AM to 10:00 PM' },
      { day: 'Friday', hours: '9:00 AM to 10:00 PM' },
      { day: 'Saturday', hours: '9:00 AM to 10:00 PM' },
      { day: 'Sunday', hours: '9:00 AM to 10:00 PM' },
    ],
  },
  contactBannerImage: 'https://cakeplus.in/wp-content/uploads/2025/12/WebCake384-X-354-Px26-1.png',
  contactCategories: [
    'Cakes',
    'Customized Gifts',
    'Desserts',
    'Fresh Juices',
    'Drinks',
    'Ice Creams',
    'Chat Items',
  ],
};

/**
 * Mirrors Cake+ live WooCommerce variation pricing:
 * - Eggless 0.5 Kg = minPrice (e.g. ₹450)
 * - With Egg 0.5 Kg = minPrice + ₹50 (e.g. ₹500)
 * - Eggless 1 Kg = minPrice * 2 (e.g. ₹900)
 * - With Egg 1 Kg = maxPrice or minPrice * 2 + ₹50 (e.g. ₹950)
 * - Larger weights scale linearly from the 0.5 Kg base.
 */
export function calculateCakePlusVariantPrice(
  product: Product,
  cakeType?: string,
  weight?: string
): number {
  const baseHalfKg = product.minPrice && product.minPrice > 0 ? product.minPrice : product.price;
  if (!weight && !cakeType) return product.price;

  const isWithEgg = (cakeType ?? '').toLowerCase().includes('with egg');
  const eggSurcharge = isWithEgg ? 50 : 0;

  if (!weight) return baseHalfKg + eggSurcharge;

  const normalized = weight.toLowerCase().replace(/\s+/g, '');
  let weightKg = 0.5;
  if (normalized.includes('0.5')) weightKg = 0.5;
  else if (normalized.includes('1.5')) weightKg = 1.5;
  else if (normalized.includes('2')) weightKg = 2;
  else if (normalized.includes('5')) weightKg = 5;
  else if (normalized.includes('1')) weightKg = 1;

  if (weightKg === 1 && isWithEgg && product.maxPrice && product.maxPrice > baseHalfKg) {
    return product.maxPrice;
  }

  return Math.round(baseHalfKg * (weightKg / 0.5) + eggSurcharge);
}

export function isNonCakeCategory(category: string): boolean {
  return (PRODUCTS_PAGE_CATEGORIES as readonly string[]).some(
    (c) => c.toLowerCase() === category.toLowerCase()
  );
}
