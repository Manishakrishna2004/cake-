import { useMemo, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardCheck,
  ImagePlus,
  Info,
  MapPin,
  Phone,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { CAKEPLUS_BRAND, getWhatsAppUrl } from '../lib/cakeplusBrand';
import { WhatsAppLogo } from './SocialIcons';
import { DEFAULT_CUSTOM_CAKE_OPTIONS } from '../lib/seedData';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { addDaysISO, formatCurrency } from '../lib/dateUtils';
import { createOrder, uploadCompressedImage } from '../lib/firestoreService';
import { submitCustomCakeEnquiry } from '../lib/broadcastService';
import type {
  Address,
  CustomCakeOptionsConfig,
  CustomCakeSpec,
  Product,
  UserProfile,
} from '../types/bakery';
import { BulkEnquiryModal } from './BulkEnquiryModal';
import { SafeImage } from './SafeImage';

interface CustomCakeStudioProps {
  userProfile: UserProfile | null;
  addresses: Address[];
  products: Product[];
  customOptions?: CustomCakeOptionsConfig;
  onRequireLogin: () => void;
  onOrderCreated: (orderNumber: string) => void;
  onViewOrders?: () => void;
}

interface UploadedRefImage {
  dataUrl: string;
  fileName: string;
}

type GalleryFilter =
  | 'All'
  | 'Birthday'
  | 'Wedding'
  | 'Anniversary'
  | 'Kids & Theme'
  | 'Party'
  | 'Special Flavours';

const GALLERY_FILTERS: GalleryFilter[] = [
  'All',
  'Birthday',
  'Wedding',
  'Anniversary',
  'Kids & Theme',
  'Party',
  'Special Flavours',
];

const HOW_IT_WORKS_STEPS = [
  {
    num: '01',
    title: 'Choose Your Method',
    text: 'Upload your own inspiration photo(s) or design your cake step by step using our guided builder.',
  },
  {
    num: '02',
    title: 'Share Design Preferences',
    text: 'Attach reference images or pick your occasion, shape, colour palette, theme, and toppers.',
  },
  {
    num: '03',
    title: 'Pick Flavour, Size & Weight',
    text: 'Select from authentic Cake+ flavours, Eggless or With Egg, frosting, filling, and weight.',
  },
  {
    num: '04',
    title: 'Date & Additional Notes',
    text: 'Enter your celebration date, pickup or Tiruppur delivery details, cake message, and dietary notes.',
  },
  {
    num: '05',
    title: 'Submit Your Request',
    text: 'Send your brief to our team with zero upfront payment — nothing is charged until confirmed.',
  },
  {
    num: '06',
    title: 'Owner Confirms Quote',
    text: 'Our bakery owner reviews availability, confirms the final price, and moves your cake to our kitchen.',
  },
];

function getWeightMultiplier(weight: string): number {
  const norm = weight.toLowerCase().replace(/\s+/g, '');
  if (norm.includes('0.5')) return 1;
  if (norm.includes('1.5')) return 3;
  if (norm.includes('2')) return 4;
  if (norm.includes('3')) return 6;
  if (norm.includes('5')) return 10;
  if (norm.includes('1')) return 2;
  return 2;
}

function ShapeIcon({ name, active }: { name: string; active: boolean }) {
  const n = name.toLowerCase();
  const stroke = active ? '#E34F4D' : '#6E6E6E';
  const fill = active ? '#FFDBE2' : '#FFF7F8';
  if (n.includes('heart')) {
    return (
      <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
        <path
          d="M20 33s-12-7.4-12-15.4C8 13.4 11.2 10 15.2 10c2.2 0 4 1.1 4.8 2.8C20.8 11.1 22.6 10 24.8 10 28.8 10 32 13.4 32 17.6 32 25.6 20 33 20 33z"
          fill={fill}
          stroke={stroke}
          strokeWidth="2"
        />
      </svg>
    );
  }
  if (n.includes('square')) {
    return (
      <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
        <rect x="8" y="8" width="24" height="24" rx="3" fill={fill} stroke={stroke} strokeWidth="2" />
      </svg>
    );
  }
  if (n.includes('rect')) {
    return (
      <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
        <rect x="5" y="11" width="30" height="18" rx="3" fill={fill} stroke={stroke} strokeWidth="2" />
      </svg>
    );
  }
  if (n.includes('tier')) {
    return (
      <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
        <rect x="7" y="21" width="26" height="12" rx="2" fill={fill} stroke={stroke} strokeWidth="2" />
        <rect x="12" y="10" width="16" height="11" rx="2" fill={fill} stroke={stroke} strokeWidth="2" />
        <line x1="20" y1="6" x2="20" y2="10" stroke={stroke} strokeWidth="2" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 40 40" className="w-9 h-9" fill="none">
      <circle cx="20" cy="20" r="12" fill={fill} stroke={stroke} strokeWidth="2" />
    </svg>
  );
}

function mapGalleryFilter(product: Product): GalleryFilter[] {
  const cat = product.category.toLowerCase();
  const name = product.name.toLowerCase();
  const tags: GalleryFilter[] = [];
  if (cat.includes('birthday')) tags.push('Birthday');
  if (
    cat.includes('birthday') &&
    (name.includes('safari') ||
      name.includes('dino') ||
      name.includes('ballerina') ||
      name.includes('princess') ||
      name.includes('cocomelon') ||
      name.includes('jungle') ||
      name.includes('murug') ||
      name.includes('bear'))
  ) {
    tags.push('Kids & Theme');
  }
  if (cat.includes('wedding') || name.includes('wedding')) tags.push('Wedding');
  if (cat.includes('anniversary') || name.includes('heart')) tags.push('Anniversary');
  if (cat.includes('party') || cat.includes('christmas')) tags.push('Party');
  if (cat.includes("cake+'s special") || cat.includes('special flavour')) tags.push('Special Flavours');
  return tags;
}

export function CustomCakeStudio({
  userProfile,
  addresses,
  products,
  customOptions,
  onRequireLogin,
  onOrderCreated,
  onViewOrders,
}: CustomCakeStudioProps) {
  const options = customOptions ?? DEFAULT_CUSTOM_CAKE_OPTIONS;
  const studioRef = useRef<HTMLDivElement>(null);
  const pricingRef = useRef<HTMLDivElement>(null);

  const [galleryFilter, setGalleryFilter] = useState<GalleryFilter>('All');
  const [method, setMethod] = useState<'upload' | 'guided'>('upload');
  const [step, setStep] = useState(1);

  // Builder & Upload shared state
  const [occasion, setOccasion] = useState(options.occasions[0]?.name ?? 'Birthday');
  const [shape, setShape] = useState(options.shapes[0]?.name ?? 'Round');
  const [cakeType, setCakeType] = useState(options.cakeTypes[0] ?? 'Eggless');
  const [flavour, setFlavour] = useState(options.flavours[0]?.name ?? 'Black Forest');
  const [sizeIdx, setSizeIdx] = useState(Math.min(1, Math.max(0, options.sizes.length - 1)));
  const [frosting, setFrosting] = useState(options.frostings[0] ?? 'Fresh Whipped Cream');
  const [filling, setFilling] = useState(options.fillings[0] ?? 'Fresh Whipped Cream');
  const [designStyle, setDesignStyle] = useState(options.themes[0]?.name ?? 'Fresh Cream Classic Swirl');
  const [colorCombination, setColorCombination] = useState(options.colors[0]?.name ?? 'Blush Pink & White');
  const [selectedDecorations, setSelectedDecorations] = useState<string[]>([]);
  const [messageOnCake, setMessageOnCake] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [customDesignDesc, setCustomDesignDesc] = useState('');
  const [customColorDesc, setCustomColorDesc] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(addDaysISO(3));
  const [deliveryTime, setDeliveryTime] = useState('14:00');
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState(() => {
    const def = addresses.find((a) => a.isDefault) ?? addresses[0];
    return def ? `${def.street}, ${def.city} ${def.postalCode ?? ''}`.trim() : '';
  });
  const [guestName, setGuestName] = useState('');
  const [guestEmail, setGuestEmail] = useState('');
  const [phone, setPhone] = useState(userProfile?.phone ?? '');
  const [confirmedAsGuest, setConfirmedAsGuest] = useState(false);

  // Multi-image uploads (up to 4)
  const [uploadedImages, setUploadedImages] = useState<UploadedRefImage[]>([]);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [processingUpload, setProcessingUpload] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<string | null>(null);
  const [bulkModalOpen, setBulkModalOpen] = useState(false);

  const inspirationCakes = useMemo(() => {
    return products
      .filter((p) => {
        const tags = mapGalleryFilter(p);
        return tags.length > 0 && p.imageUrl;
      })
      .map((p) => ({ product: p, tags: mapGalleryFilter(p) }));
  }, [products]);

  const filteredGallery = useMemo(() => {
    if (galleryFilter === 'All') return inspirationCakes.slice(0, 12);
    return inspirationCakes.filter((item) => item.tags.includes(galleryFilter)).slice(0, 12);
  }, [inspirationCakes, galleryFilter]);

  const recentCreations = useMemo(() => {
    const seen = new Set<string>();
    const preferredCats = [
      'Birthday Cakes',
      'Wedding Cakes',
      'Anniversary Cakes',
      'Party Cakes',
      "Cake+'s Special Flavour",
      'Black Forest Cakes',
      'White Forest Cakes',
    ];
    const picked: Product[] = [];
    for (const cat of preferredCats) {
      for (const p of products) {
        if (p.category === cat && p.imageUrl && !seen.has(p.imageUrl)) {
          seen.add(p.imageUrl);
          picked.push(p);
          if (picked.length >= 9) return picked;
        }
      }
    }
    return picked;
  }, [products]);

  const pricingGroups = useMemo(() => {
    const map = new Map<string, typeof options.flavours>();
    for (const fl of options.flavours) {
      const group = fl.category || 'Classic';
      if (!map.has(group)) map.set(group, []);
      map.get(group)!.push(fl);
    }
    return Array.from(map.entries());
  }, [options.flavours]);

  const selectedSize = options.sizes[sizeIdx] ?? options.sizes[0] ?? {
    label: '1 Kg',
    weight: '1 Kg',
    serves: '8–12 guests',
    price: 900,
  };
  const selectedFlavourObj = options.flavours.find((f) => f.name === flavour);
  const weightMultiplier = getWeightMultiplier(selectedSize.weight);
  const eggSurcharge = cakeType.toLowerCase().includes('with egg') ? 50 : 0;
  // Base reference price only — NOT a final promised custom cake price.
  const baseStartingEstimate = selectedFlavourObj
    ? selectedFlavourObj.basePriceHalfKg * weightMultiplier + eggSurcharge
    : selectedSize.price + eggSurcharge;

  const jumpToStudio = (targetMethod: 'upload' | 'guided') => {
    setMethod(targetMethod);
    setConfirmedOrder(null);
    setError(null);
    if (targetMethod === 'guided') setStep(1);
    studioRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCustomizeFromGallery = (product: Product, tags: GalleryFilter[]) => {
    const primaryOcc = tags.find((t) =>
      ['Birthday', 'Wedding', 'Anniversary', 'Kids & Theme', 'Party'].includes(t)
    );
    if (primaryOcc && options.occasions.some((o) => o.name === primaryOcc)) {
      setOccasion(primaryOcc);
    }
    const matchingFlavour = options.flavours.find((f) =>
      product.name.toLowerCase().includes(f.name.split(' ')[0].toLowerCase())
    );
    if (matchingFlavour) setFlavour(matchingFlavour.name);
    setCustomDesignDesc(`Inspired by Cake+ "${product.name}"`);
    setDesignStyle(options.themes[0]?.name ?? 'Fresh Cream Classic Swirl');
    setAdditionalInstructions((prev) =>
      prev.trim()
        ? prev
        : `I would love a custom design inspired by Cake+ "${product.name}" (${product.category}).`
    );
    jumpToStudio('guided');
  };

  const toggleDecoration = (dec: string) => {
    setSelectedDecorations((prev) =>
      prev.includes(dec) ? prev.filter((item) => item !== dec) : [...prev, dec]
    );
  };

  const handleFilesChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;

    const remaining = 4 - uploadedImages.length;
    if (remaining <= 0) {
      setUploadError('You can upload up to 4 reference images per request.');
      e.target.value = '';
      return;
    }

    setProcessingUpload(true);
    try {
      const processed: UploadedRefImage[] = [];
      for (const file of files.slice(0, remaining)) {
        const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
        processed.push({ dataUrl, fileName: file.name });
      }
      setUploadedImages((prev) => [...prev, ...processed]);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process image(s).');
    } finally {
      setProcessingUpload(false);
      e.target.value = '';
    }
  };

  const removeUploadedImage = (index: number) => {
    setUploadedImages((prev) => prev.filter((_, idx) => idx !== index));
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setError(null);

    const isGuest = !userProfile;
    const resolvedName = (userProfile?.name || guestName).trim();
    const resolvedEmail = (userProfile?.email || guestEmail).trim();
    const resolvedPhone = (phone || userProfile?.phone || '').trim();

    if (isGuest) {
      if (resolvedName.length < 2) {
        setError('Please enter your full name so our team can contact you with your quote.');
        return;
      }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
        setError('Please enter a valid email address for your quote.');
        return;
      }
      if (resolvedPhone.length < 7) {
        setError('Please enter a valid mobile number for your quote.');
        return;
      }
    }
    if (method === 'upload' && uploadedImages.length === 0) {
      setError('Please upload at least one reference cake image.');
      return;
    }
    if (!deliveryDate) {
      setError('Please select a preferred delivery or pickup date.');
      return;
    }
    if (fulfillmentType === 'delivery' && deliveryAddress.trim().length < 5) {
      setError('Please enter your delivery address in Tiruppur.');
      return;
    }

    setSubmitting(true);
    try {
      const actorId = userProfile?.uid ?? 'guest';
      const referenceImageIds: string[] = [];
      if (method === 'upload' && uploadedImages.length > 0) {
        for (const img of uploadedImages) {
          const id = await uploadCompressedImage(
            actorId,
            'custom_cake',
            img.dataUrl,
            img.fileName || 'cake-reference.jpg'
          );
          referenceImageIds.push(id);
        }
      }
      const primaryImageId = referenceImageIds[0] ?? '';

      const customCake: CustomCakeSpec = {
        method,
        occasion,
        shape,
        cakeType,
        flavour,
        frosting,
        filling,
        size: selectedSize.label,
        weight: selectedSize.weight,
        designStyle:
          method === 'upload'
            ? customDesignDesc.trim() || 'Match uploaded reference photo(s)'
            : designStyle,
        colorCombination:
          method === 'upload'
            ? customColorDesc.trim() || 'Match uploaded reference photo(s)'
            : colorCombination,
        decorations: selectedDecorations,
        messageOnCake: messageOnCake.trim(),
        dietaryNotes: dietaryNotes.trim(),
        additionalInstructions: additionalInstructions.trim(),
        referenceImageId: primaryImageId,
        referenceImageUrl: primaryImageId ? `imgref:${primaryImageId}` : '',
        referenceImageIds,
        estimatedPrice: baseStartingEstimate,
        quoteStatus: 'pending_quote',
      };

      const resolvedAddress =
        fulfillmentType === 'delivery'
          ? deliveryAddress.trim()
          : `Cake Plus Pickup — ${CAKEPLUS_BRAND.address}`;

      if (isGuest) {
        const { enquiryNumber } = await submitCustomCakeEnquiry({
          customerId: 'guest',
          customerName: resolvedName,
          contactEmail: resolvedEmail,
          contactPhone: resolvedPhone,
          isGuest: true,
          customCake,
          fulfillmentType,
          deliveryAddress: resolvedAddress,
          deliveryDate,
          deliveryTime,
        });
        setConfirmedAsGuest(true);
        setConfirmedOrder(enquiryNumber);
        onOrderCreated(enquiryNumber);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }

      const { orderNumber } = await createOrder({
        customerId: userProfile.uid,
        customerName: resolvedName,
        customerEmail: resolvedEmail,
        customerPhone: resolvedPhone,
        orderType: method === 'upload' ? 'custom_upload' : 'custom_guided',
        items: [
          {
            productId: `custom_${method}`,
            name: `Custom Cake Request — ${flavour} (${occasion})`,
            price: 0,
            quantity: 1,
            imageUrl:
              selectedFlavourObj?.imageUrl ||
              'https://cakeplus.in/wp-content/uploads/2026/02/Birthday-Cake.png',
            weight: selectedSize.weight,
            cakeType,
          },
        ],
        customCake,
        fulfillmentType,
        deliveryAddress: resolvedAddress,
        deliveryDate,
        deliveryTime,
        prepDeadline: deliveryDate,
        subtotal: 0,
        deliveryFee: fulfillmentType === 'delivery' ? 60 : 0,
        total: 0,
        paymentMethod: fulfillmentType === 'delivery' ? 'cash_on_delivery' : 'pay_on_pickup',
        paymentStatus: 'pending',
      });

      setConfirmedAsGuest(false);
      setConfirmedOrder(orderNumber);
      onOrderCreated(orderNumber);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit custom cake request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-[#F4C4CF] rounded-3xl p-8 sm:p-12 shadow-sm space-y-5">
          <div className="w-16 h-16 rounded-full bg-[#FFDBE2] flex items-center justify-center mx-auto">
            <CheckCircle2 className="w-9 h-9 text-[#E34F4D]" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E34F4D] mb-1">
              Quote Request Submitted
            </p>
            <h1 className="font-display text-3xl text-[#303030]">
              We’ve received your dream cake brief!
            </h1>
          </div>
          <p className="font-mono text-sm font-semibold text-[#303030] bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl py-2.5 px-4 inline-block">
            Request #{confirmedOrder}
          </p>
          <p className="text-sm text-[#4A4A4A] leading-relaxed max-w-lg mx-auto">
            Your specifications
            {method === 'upload' && uploadedImages.length > 0
              ? ` and ${uploadedImages.length} reference image${uploadedImages.length > 1 ? 's' : ''}`
              : ''}{' '}
            have been sent to the Cake+ owner for review. No payment has been charged yet — once we
            confirm availability and your final quoted price,{' '}
            {confirmedAsGuest
              ? 'our team will reach out using your email or phone number.'
              : 'you’ll be notified and our Tiruppur kitchen will begin preparation.'}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            {confirmedAsGuest ? (
              <button
                onClick={onRequireLogin}
                className="px-6 py-3 bg-white border border-[#F4C4CF] hover:border-[#E34F4D] text-[#E34F4D] text-sm font-semibold rounded-xl cursor-pointer transition-colors"
              >
                Create Account / Sign In
              </button>
            ) : (
              onViewOrders && (
                <button
                  onClick={onViewOrders}
                  className="px-6 py-3 bg-[#E34F4D] hover:bg-[#cc413f] text-white text-sm font-semibold rounded-xl cursor-pointer transition-colors"
                >
                  Track in Your Orders
                </button>
              )
            )}
            <button
              onClick={() => {
                setConfirmedOrder(null);
                setConfirmedAsGuest(false);
                setUploadedImages([]);
                setStep(1);
              }}
              className="px-6 py-3 bg-white border border-[#F4C4CF] hover:border-[#E34F4D] text-[#303030] text-sm font-semibold rounded-xl cursor-pointer transition-colors"
            >
              Submit Another Request
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="pb-16">
      {/* 1. HERO SECTION */}
      <section className="bg-[#FFF7F8] border-b border-[#F4C4CF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 lg:py-18 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
          <div className="lg:col-span-6 space-y-6">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E34F4D]">
              Cake Plus Tiruppur · Bespoke Cakes
            </p>
            <h1 className="font-display text-4xl sm:text-5xl lg:text-[54px] text-[#303030] leading-[1.08]">
              Bring Your Dream Cake to Life
            </h1>
            <p className="text-base text-[#4A4A4A] leading-relaxed max-w-xl">
              From joyful kids’ theme birthdays and milestone anniversaries to elegant multi-tier
              weddings — share your inspiration photos or build your cake step by step. Crafted
              fresh in Pooluvapatti, Tiruppur in both Eggless and With Egg options.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 pt-1">
              <button
                onClick={() => jumpToStudio('upload')}
                className="px-6 py-3.5 bg-[#E34F4D] hover:bg-[#cc413f] text-white text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <ImagePlus className="w-4 h-4" />
                Upload Your Cake Inspiration
              </button>
              <button
                onClick={() => jumpToStudio('guided')}
                className="px-6 py-3.5 bg-white hover:bg-[#FFDBE2] text-[#303030] border border-[#F4C4CF] hover:border-[#E34F4D] text-sm font-semibold rounded-xl inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
              >
                <Sparkles className="w-4 h-4 text-[#E34F4D]" />
                Customize Your Cake Step by Step
              </button>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-2 text-xs text-[#4A4A4A]">
              <span>Eggless &amp; With Egg</span>
              <span className="text-[#F4C4CF]">•</span>
              <span>0.5 Kg to 5 Kg &amp; Multi-Tier</span>
              <span className="text-[#F4C4CF]">•</span>
              <span>Owner-Confirmed Fair Quote</span>
            </div>
            <div className="pt-1">
              <button
                type="button"
                onClick={() => setBulkModalOpen(true)}
                className="inline-flex items-center gap-2 text-xs font-semibold text-[#E34F4D] bg-white border border-[#F4C4CF] hover:border-[#E34F4D] px-4 py-2.5 rounded-xl cursor-pointer transition-colors"
              >
                <Building2 className="w-4 h-4" />
                Need a Bulk or Institutional Cake (10–50 KG)? Request Quote
              </button>
            </div>
          </div>

          <div className="lg:col-span-6 grid grid-cols-12 gap-4 items-center">
            <div className="col-span-7 aspect-[4/5] rounded-3xl overflow-hidden border border-[#F4C4CF] bg-white shadow-sm">
              <SafeImage
                src="https://cakeplus.in/wp-content/uploads/2026/02/Floral-Wedding-Cake-1.png"
                alt="Cake Plus floral custom celebration cake"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="col-span-5 space-y-4">
              <div className="aspect-square rounded-3xl overflow-hidden border border-[#F4C4CF] bg-white shadow-sm">
                <SafeImage
                  src="https://cakeplus.in/wp-content/uploads/2026/03/Jungle-Safari-Adventure-Cake.png"
                  alt="Cake Plus kids safari theme custom birthday cake"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="aspect-square rounded-3xl overflow-hidden border border-[#F4C4CF] bg-white shadow-sm">
                <SafeImage
                  src="https://cakeplus.in/wp-content/uploads/2026/02/Luxury-Wedding-Cake-1.png"
                  alt="Cake Plus luxury tiered wedding cake"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. CAKE INSPIRATION GALLERY */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E34F4D] mb-1">
              Real Cake+ Creations
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
              Cake Inspiration Gallery
            </h2>
            <p className="text-sm text-[#4A4A4A] mt-2 max-w-2xl">
              Browse authentic Cake+ designs by celebration type. Tap any design to start a custom
              request inspired by it.
            </p>
          </div>
          <button
            onClick={() => pricingRef.current?.scrollIntoView({ behavior: 'smooth' })}
            className="text-xs font-semibold text-[#E34F4D] hover:underline self-start md:self-auto cursor-pointer"
          >
            View Flavour &amp; Weight Pricing Guide →
          </button>
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-3 mb-7">
          {GALLERY_FILTERS.map((cat) => (
            <button
              key={cat}
              onClick={() => setGalleryFilter(cat)}
              className={`px-4 py-2 text-xs font-semibold rounded-xl border whitespace-nowrap shrink-0 cursor-pointer ${
                galleryFilter === cat
                  ? 'bg-[#E34F4D] text-white border-[#E34F4D]'
                  : 'bg-white text-[#4A4A4A] border-[#F4C4CF] hover:border-[#E34F4D]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {filteredGallery.map(({ product, tags }) => (
            <article
              key={product.id}
              className="group bg-white border border-[#F4C4CF] rounded-2xl overflow-hidden flex flex-col hover:border-[#E34F4D] transition-colors"
            >
              <div className="aspect-square bg-[#FFF7F8] overflow-hidden">
                <SafeImage
                  src={product.imageUrl}
                  imageId={product.imageId}
                  alt={product.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-[#E34F4D]">
                  {product.category}
                </p>
                <h3 className="font-display text-lg text-[#303030] mt-1 line-clamp-1">
                  {product.name}
                </h3>
                <p className="text-xs text-[#4A4A4A] mt-1 line-clamp-2 leading-relaxed">
                  {product.description || `Freshly handcrafted ${product.category.toLowerCase()} by Cake+ Tiruppur.`}
                </p>
                <div className="mt-auto pt-4 flex items-center justify-between gap-2 border-t border-[#FFDBE2]">
                  <span className="font-mono text-xs font-semibold text-[#303030] tabular-nums">
                    From {formatCurrency(product.minPrice ?? product.price)}
                  </span>
                  <button
                    onClick={() => handleCustomizeFromGallery(product, tags)}
                    className="px-3 py-1.5 text-xs font-semibold text-[#E34F4D] bg-[#FFF7F8] hover:bg-[#E34F4D] hover:text-white border border-[#F4C4CF] hover:border-[#E34F4D] rounded-lg cursor-pointer transition-colors"
                  >
                    Customize Similar
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 3. HOW CUSTOMIZATION WORKS */}
      <section className="bg-white border-y border-[#F4C4CF]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16">
          <div className="text-center max-w-2xl mx-auto mb-10">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E34F4D] mb-1">
              Simple &amp; Transparent Process
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
              How Customization Works
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {HOW_IT_WORKS_STEPS.map((item) => (
              <div
                key={item.num}
                className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-6 space-y-2.5"
              >
                <span className="font-mono text-xs font-bold text-[#E34F4D] bg-white border border-[#F4C4CF] px-2.5 py-1 rounded-lg inline-block">
                  Step {item.num}
                </span>
                <h3 className="font-display text-xl text-[#303030]">{item.title}</h3>
                <p className="text-sm text-[#4A4A4A] leading-relaxed">{item.text}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 4. INTERACTIVE CUSTOMIZATION STUDIO */}
      <section
        ref={studioRef}
        id="custom-studio"
        className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-18 scroll-mt-24"
      >
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E34F4D] mb-1">
              Design Your Order
            </p>
            <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
              Start Your Custom Cake Request
            </h2>
          </div>
          <div className="inline-flex p-1 bg-white border border-[#F4C4CF] rounded-xl self-start">
            <button
              onClick={() => {
                setMethod('upload');
                setError(null);
              }}
              className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                method === 'upload' ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A] hover:text-[#303030]'
              }`}
            >
              <ImagePlus className="w-4 h-4" />
              Upload Reference Image
            </button>
            <button
              onClick={() => {
                setMethod('guided');
                setError(null);
              }}
              className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 whitespace-nowrap cursor-pointer ${
                method === 'guided' ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A] hover:text-[#303030]'
              }`}
            >
              <Sparkles className="w-4 h-4" />
              Guided Cake Builder
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          <div className="lg:col-span-8 bg-white border border-[#F4C4CF] rounded-3xl p-6 sm:p-8 shadow-xs">
            {error && (
              <div className="mb-6 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs font-medium text-[#991B1B]">
                {error}
              </div>
            )}

            {/* METHOD 1: UPLOAD REFERENCE IMAGE */}
            {method === 'upload' ? (
              <form onSubmit={handleSubmit} className="space-y-6">
                <div>
                  <h3 className="font-display text-2xl text-[#303030]">
                    Share Your Cake Inspiration
                  </h3>
                  <p className="text-xs text-[#4A4A4A] mt-1">
                    Upload one or up to 4 inspiration photos and tell us your flavour, size, and
                    celebration details. Our owner will confirm the final quote after review.
                  </p>
                </div>

                {/* Multi-Image Uploader */}
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#303030]">
                    Reference Cake Photos * ({uploadedImages.length}/4)
                  </label>
                  <div className="border-2 border-dashed border-[#F4C4CF] rounded-2xl p-6 bg-[#FFF7F8] text-center">
                    <label className="cursor-pointer block">
                      <ImagePlus className="w-8 h-8 text-[#E34F4D] mx-auto mb-2" />
                      <p className="text-sm font-semibold text-[#303030]">
                        {processingUpload
                          ? 'Processing photos...'
                          : uploadedImages.length >= 4
                            ? 'Maximum 4 reference photos reached'
                            : 'Click to upload one or multiple cake photos'}
                      </p>
                      <p className="text-xs text-[#4A4A4A] mt-1">
                        PNG, JPG, or WebP · Front view, side detail, colour reference, etc.
                      </p>
                      <input
                        type="file"
                        accept="image/*"
                        multiple
                        disabled={processingUpload || uploadedImages.length >= 4}
                        onChange={handleFilesChange}
                        className="sr-only"
                      />
                    </label>
                  </div>

                  {uploadedImages.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
                      {uploadedImages.map((img, idx) => (
                        <div
                          key={`${img.fileName}-${idx}`}
                          className="relative aspect-square rounded-xl overflow-hidden border border-[#F4C4CF] bg-[#FFF7F8]"
                        >
                          <img
                            src={img.dataUrl}
                            alt={`Cake reference ${idx + 1}`}
                            className="w-full h-full object-cover"
                          />
                          <button
                            type="button"
                            onClick={() => removeUploadedImage(idx)}
                            aria-label="Remove image"
                            className="absolute top-1.5 right-1.5 p-1.5 rounded-lg bg-white/95 text-[#E34F4D] border border-[#F4C4CF] hover:bg-[#E34F4D] hover:text-white cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                  {uploadError && <p className="text-xs text-[#B91C1C]">{uploadError}</p>}
                </div>

                {/* Freeform Design Requirements */}
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Describe your dream cake requirements
                  </label>
                  <textarea
                    rows={3}
                    value={additionalInstructions}
                    onChange={(e) => setAdditionalInstructions(e.target.value)}
                    placeholder="Share anything specific from your reference photos — toppers, height, fondant details, what to keep or change..."
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]"
                  />
                </div>

                {/* Guided Details */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                      Occasion
                    </label>
                    <select
                      value={occasion}
                      onChange={(e) => setOccasion(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                    >
                      {options.occasions.map((o) => (
                        <option key={o.name} value={o.name}>
                          {o.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                      Cake Type
                    </label>
                    <div className="grid grid-cols-2 gap-2">
                      {options.cakeTypes.map((ct) => (
                        <button
                          key={ct}
                          type="button"
                          onClick={() => setCakeType(ct)}
                          className={`py-2.5 text-xs font-semibold rounded-xl border cursor-pointer ${
                            cakeType === ct
                              ? 'bg-[#303030] text-white border-[#303030]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF] hover:border-[#E34F4D]'
                          }`}
                        >
                          {ct}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                      Preferred Flavour
                    </label>
                    <select
                      value={flavour}
                      onChange={(e) => setFlavour(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                    >
                      {options.flavours.map((f) => (
                        <option key={f.name} value={f.name}>
                          {f.name} (from {formatCurrency(f.basePriceHalfKg)} / 0.5 Kg)
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                      Approximate Weight &amp; Size
                    </label>
                    <select
                      value={sizeIdx}
                      onChange={(e) => setSizeIdx(Number(e.target.value))}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                    >
                      {options.sizes.map((s, idx) => (
                        <option key={s.label} value={idx}>
                          {s.label} · {s.serves}
                        </option>
                      ))}
                    </select>
                  </div>
                  <input
                    type="text"
                    value={customColorDesc}
                    onChange={(e) => setCustomColorDesc(e.target.value)}
                    placeholder="Preferred colours (e.g., Pastel pink & gold)"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                  <input
                    type="text"
                    value={customDesignDesc}
                    onChange={(e) => setCustomDesignDesc(e.target.value)}
                    placeholder="Design finish preference (Cream / Fondant)"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                  <input
                    type="text"
                    maxLength={80}
                    value={messageOnCake}
                    onChange={(e) => setMessageOnCake(e.target.value)}
                    placeholder="Message on cake (e.g., Happy Birthday Aarav)"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                  <input
                    type="text"
                    value={dietaryNotes}
                    onChange={(e) => setDietaryNotes(e.target.value)}
                    placeholder="Dietary / allergy instructions"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                </div>

                {/* Delivery / Pickup */}
                <div className="pt-5 border-t border-[#FFDBE2] space-y-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#E34F4D]">
                    Pickup or Tiruppur Delivery Details
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <div className="grid grid-cols-2 gap-2">
                      {(['delivery', 'pickup'] as const).map((mode) => (
                        <button
                          key={mode}
                          type="button"
                          onClick={() => setFulfillmentType(mode)}
                          className={`py-2.5 text-xs font-semibold rounded-xl border capitalize cursor-pointer ${
                            fulfillmentType === mode
                              ? 'bg-[#E34F4D] text-white border-[#E34F4D]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF]'
                          }`}
                        >
                          {mode}
                        </button>
                      ))}
                    </div>
                    <input
                      type="date"
                      required
                      value={deliveryDate}
                      onChange={(e) => setDeliveryDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl font-mono"
                    />
                    <input
                      type="time"
                      value={deliveryTime}
                      onChange={(e) => setDeliveryTime(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl font-mono"
                    />
                  </div>
                  {!userProfile && (
                    <div className="pt-2 space-y-2.5">
                      <p className="text-xs text-[#6E6E6E]">
                        No account required — share your contact details and our bakery team will reply with your quote.
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                        <input
                          type="text"
                          required
                          value={guestName}
                          onChange={(e) => setGuestName(e.target.value)}
                          placeholder="Your Full Name *"
                          className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                        />
                        <input
                          type="email"
                          required
                          value={guestEmail}
                          onChange={(e) => setGuestEmail(e.target.value)}
                          placeholder="Your Email Address *"
                          className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                        />
                      </div>
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    {fulfillmentType === 'delivery' && (
                      <input
                        type="text"
                        required
                        value={deliveryAddress}
                        onChange={(e) => setDeliveryAddress(e.target.value)}
                        placeholder="Delivery address in Tiruppur *"
                        className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                      />
                    )}
                    <input
                      type="tel"
                      required={!userProfile}
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder={userProfile ? 'Contact mobile number' : 'Contact mobile number *'}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] flex items-start gap-2.5 text-xs text-[#4A4A4A]">
                  <Info className="w-4 h-4 text-[#E34F4D] shrink-0 mt-0.5" />
                  <span>
                    Final price is confirmed by the Cake+ owner after reviewing your reference
                    photo(s), design complexity, and weight. Submitting this form does not charge
                    you anything.
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting || processingUpload}
                  className="w-full py-3.5 bg-[#E34F4D] hover:bg-[#cc413f] text-white text-sm font-semibold rounded-xl cursor-pointer disabled:opacity-60 transition-colors"
                >
                  {submitting ? 'Submitting Request...' : 'Request Custom Cake Quote'}
                </button>
              </form>
            ) : (
              /* METHOD 2: GUIDED CAKE BUILDER (5 VISUAL STEPS) */
              <div className="space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-5 border-b border-[#FFDBE2]">
                  <div>
                    <h3 className="font-display text-2xl text-[#303030]">Guided Cake Builder</h3>
                    <p className="text-xs text-[#4A4A4A] font-mono mt-0.5">
                      Step {step} of 5 ·{' '}
                      {
                        [
                          'Occasion & Shape',
                          'Flavour, Size & Cream',
                          'Colours, Theme & Toppers',
                          'Message & Schedule',
                          'Review & Submit',
                        ][step - 1]
                      }
                    </p>
                  </div>
                  <div className="flex gap-1.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setStep(s)}
                        aria-label={`Go to step ${s}`}
                        className={`h-2 w-8 rounded-full cursor-pointer ${
                          s <= step ? 'bg-[#E34F4D]' : 'bg-[#FFDBE2]'
                        }`}
                      />
                    ))}
                  </div>
                </div>

                {/* STEP 1: OCCASION & SHAPE */}
                {step === 1 && (
                  <div className="space-y-7">
                    <div>
                      <p className="text-sm font-semibold text-[#303030] mb-3">
                        1. What are we celebrating?
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        {options.occasions.map((occ) => {
                          const active = occasion === occ.name;
                          return (
                            <button
                              key={occ.name}
                              type="button"
                              onClick={() => setOccasion(occ.name)}
                              className={`text-left rounded-2xl border overflow-hidden cursor-pointer ${
                                active
                                  ? 'border-[#E34F4D] bg-[#FFF7F8]'
                                  : 'border-[#F4C4CF] bg-white hover:border-[#E34F4D]'
                              }`}
                            >
                              {occ.imageUrl && (
                                <div className="aspect-[16/10] bg-[#FFF7F8] overflow-hidden">
                                  <SafeImage
                                    src={occ.imageUrl}
                                    alt={occ.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              )}
                              <div className="p-3">
                                <p className="text-xs font-semibold text-[#303030] flex items-center justify-between gap-1">
                                  <span>{occ.name}</span>
                                  {active && <Check className="w-3.5 h-3.5 text-[#E34F4D]" />}
                                </p>
                                {occ.description && (
                                  <p className="text-[11px] text-[#6E6E6E] mt-0.5 line-clamp-1">
                                    {occ.description}
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-[#303030] mb-3">
                        2. Choose a cake shape
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                        {options.shapes.map((sh) => {
                          const active = shape === sh.name;
                          return (
                            <button
                              key={sh.name}
                              type="button"
                              onClick={() => setShape(sh.name)}
                              className={`p-3.5 rounded-2xl border text-center flex flex-col items-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'border-[#E34F4D] bg-[#FFF7F8]'
                                  : 'border-[#F4C4CF] bg-white hover:border-[#E34F4D]'
                              }`}
                            >
                              <ShapeIcon name={sh.name} active={active} />
                              <span className="text-xs font-semibold text-[#303030] leading-tight">
                                {sh.name}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 2: FLAVOUR, TYPE, WEIGHT & FROSTING */}
                {step === 2 && (
                  <div className="space-y-7">
                    <div>
                      <p className="text-sm font-semibold text-[#303030] mb-3">
                        3. Choose your flavour
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 max-h-[360px] overflow-y-auto pr-1">
                        {options.flavours.map((fl) => {
                          const active = flavour === fl.name;
                          return (
                            <button
                              key={fl.name}
                              type="button"
                              onClick={() => setFlavour(fl.name)}
                              className={`rounded-2xl border overflow-hidden text-left cursor-pointer ${
                                active
                                  ? 'border-[#E34F4D] bg-[#FFF7F8]'
                                  : 'border-[#F4C4CF] bg-white hover:border-[#E34F4D]'
                              }`}
                            >
                              {fl.imageUrl && (
                                <div className="aspect-square bg-[#FFF7F8] overflow-hidden">
                                  <SafeImage
                                    src={fl.imageUrl}
                                    alt={fl.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              )}
                              <div className="p-2.5">
                                <p className="text-xs font-semibold text-[#303030] line-clamp-1">
                                  {fl.name}
                                </p>
                                <p className="font-mono text-[11px] text-[#E34F4D] mt-0.5 tabular-nums">
                                  From {formatCurrency(fl.basePriceHalfKg)}
                                </p>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      <div>
                        <p className="text-sm font-semibold text-[#303030] mb-3">4. Cake type</p>
                        <div className="grid grid-cols-2 gap-2.5">
                          {options.cakeTypes.map((ct) => (
                            <button
                              key={ct}
                              type="button"
                              onClick={() => setCakeType(ct)}
                              className={`px-4 py-3 text-xs font-semibold rounded-xl border cursor-pointer ${
                                cakeType === ct
                                  ? 'bg-[#303030] text-white border-[#303030]'
                                  : 'bg-white text-[#4A4A4A] border-[#F4C4CF] hover:border-[#E34F4D]'
                              }`}
                            >
                              {ct}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div>
                        <p className="text-sm font-semibold text-[#303030] mb-3">
                          5. Cream / frosting finish
                        </p>
                        <div className="flex flex-wrap gap-2">
                          {options.frostings.map((fr) => (
                            <button
                              key={fr}
                              type="button"
                              onClick={() => setFrosting(fr)}
                              className={`px-3 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                                frosting === fr
                                  ? 'bg-[#E34F4D] text-white border-[#E34F4D]'
                                  : 'bg-white text-[#4A4A4A] border-[#F4C4CF] hover:border-[#E34F4D]'
                              }`}
                            >
                              {fr}
                            </button>
                          ))}
                        </div>
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-[#303030] mb-3">
                        6. Weight &amp; guest size
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                        {options.sizes.map((s, idx) => {
                          const active = sizeIdx === idx;
                          return (
                            <button
                              key={s.label}
                              type="button"
                              onClick={() => setSizeIdx(idx)}
                              className={`px-4 py-3 rounded-xl border text-left cursor-pointer ${
                                active
                                  ? 'bg-[#FFF7F8] border-[#E34F4D]'
                                  : 'bg-white border-[#F4C4CF] hover:border-[#E34F4D]'
                              }`}
                            >
                              <p className="text-sm font-semibold text-[#303030]">{s.label}</p>
                              <p className="text-xs text-[#6E6E6E] mt-0.5">{s.serves}</p>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-[#303030] mb-3">
                        7. Preferred filling
                      </p>
                      <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                        {options.fillings.map((fill) => (
                          <button
                            key={fill}
                            type="button"
                            onClick={() => setFilling(fill)}
                            className={`px-3.5 py-2.5 text-xs font-semibold rounded-xl border text-left cursor-pointer ${
                              filling === fill
                                ? 'bg-[#303030] text-white border-[#303030]'
                                : 'bg-white text-[#4A4A4A] border-[#F4C4CF] hover:border-[#E34F4D]'
                            }`}
                          >
                            {fill}
                          </button>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 3: COLOURS, THEME & DECORATIONS */}
                {step === 3 && (
                  <div className="space-y-7">
                    <div>
                      <p className="text-sm font-semibold text-[#303030] mb-3">
                        8. Choose your colour palette
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        {options.colors.map((c) => {
                          const active = colorCombination === c.name;
                          return (
                            <button
                              key={c.name}
                              type="button"
                              onClick={() => setColorCombination(c.name)}
                              className={`p-3.5 rounded-2xl border flex items-center justify-between gap-3 cursor-pointer ${
                                active
                                  ? 'border-[#E34F4D] bg-[#FFF7F8]'
                                  : 'border-[#F4C4CF] bg-white hover:border-[#E34F4D]'
                              }`}
                            >
                              <span className="text-xs font-semibold text-[#303030] text-left">
                                {c.name}
                              </span>
                              <div className="flex items-center -space-x-1.5 shrink-0">
                                {c.swatches.map((hex, i) => (
                                  <span
                                    key={`${c.name}-${i}`}
                                    className="w-6 h-6 rounded-full border border-[#D8B8C0]"
                                    style={{ backgroundColor: hex }}
                                  />
                                ))}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-[#303030] mb-3">
                        9. Select a design theme
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {options.themes.map((t) => {
                          const active = designStyle === t.name;
                          return (
                            <button
                              key={t.name}
                              type="button"
                              onClick={() => setDesignStyle(t.name)}
                              className={`rounded-2xl border overflow-hidden text-left cursor-pointer ${
                                active
                                  ? 'border-[#E34F4D] bg-[#FFF7F8]'
                                  : 'border-[#F4C4CF] bg-white hover:border-[#E34F4D]'
                              }`}
                            >
                              {t.imageUrl && (
                                <div className="aspect-[4/3] bg-[#FFF7F8] overflow-hidden">
                                  <SafeImage
                                    src={t.imageUrl}
                                    alt={t.name}
                                    className="w-full h-full object-cover"
                                  />
                                </div>
                              )}
                              <div className="p-3">
                                <p className="text-xs font-semibold text-[#303030] flex items-center justify-between gap-1">
                                  <span>{t.name}</span>
                                  {active && <Check className="w-3.5 h-3.5 text-[#E34F4D] shrink-0" />}
                                </p>
                                {t.description && (
                                  <p className="text-[11px] text-[#6E6E6E] mt-0.5 line-clamp-2">
                                    {t.description}
                                  </p>
                                )}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    <div>
                      <p className="text-sm font-semibold text-[#303030] mb-1">
                        10. Additional decorations (optional, multi-select)
                      </p>
                      <p className="text-xs text-[#6E6E6E] mb-3">
                        Selected decorations will be quoted by our owner during review.
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {options.decorations.map((dec) => {
                          const active = selectedDecorations.includes(dec);
                          return (
                            <button
                              key={dec}
                              type="button"
                              onClick={() => toggleDecoration(dec)}
                              className={`px-3.5 py-2 text-xs font-semibold rounded-xl border inline-flex items-center gap-1.5 cursor-pointer ${
                                active
                                  ? 'bg-[#303030] text-white border-[#303030]'
                                  : 'bg-white text-[#4A4A4A] border-[#F4C4CF] hover:border-[#E34F4D]'
                              }`}
                            >
                              {active && <Check className="w-3 h-3" />}
                              {dec}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP 4: MESSAGE, DATE & REQUIREMENTS */}
                {step === 4 && (
                  <div className="space-y-5">
                    <p className="text-sm font-semibold text-[#303030]">
                      11. Message on cake, fulfillment &amp; celebration date
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                          Message written on the cake
                        </label>
                        <input
                          type="text"
                          maxLength={80}
                          value={messageOnCake}
                          onChange={(e) => setMessageOnCake(e.target.value)}
                          placeholder="e.g., Happy 1st Birthday Diya"
                          className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                          Dietary / allergy notes
                        </label>
                        <input
                          type="text"
                          value={dietaryNotes}
                          onChange={(e) => setDietaryNotes(e.target.value)}
                          placeholder="e.g., No nuts, less sugar"
                          className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                          Pickup or Delivery
                        </label>
                        <div className="grid grid-cols-2 gap-2">
                          {(['delivery', 'pickup'] as const).map((mode) => (
                            <button
                              key={mode}
                              type="button"
                              onClick={() => setFulfillmentType(mode)}
                              className={`py-2.5 text-xs font-semibold rounded-xl border capitalize cursor-pointer ${
                                fulfillmentType === mode
                                  ? 'bg-[#E34F4D] text-white border-[#E34F4D]'
                                  : 'bg-white text-[#4A4A4A] border-[#F4C4CF]'
                              }`}
                            >
                              {mode}
                            </button>
                          ))}
                        </div>
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                          Required Date *
                        </label>
                        <input
                          type="date"
                          value={deliveryDate}
                          onChange={(e) => setDeliveryDate(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl font-mono"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                          Preferred Time
                        </label>
                        <input
                          type="time"
                          value={deliveryTime}
                          onChange={(e) => setDeliveryTime(e.target.value)}
                          className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl font-mono"
                        />
                      </div>
                    </div>

                    {!userProfile && (
                      <div className="space-y-2.5 pt-2 border-t border-[#FFDBE2]">
                        <p className="text-xs text-[#6E6E6E]">
                          No account required — share your contact details and our bakery team will reply with your quote.
                        </p>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                          <div>
                            <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                              Your Full Name *
                            </label>
                            <input
                              type="text"
                              value={guestName}
                              onChange={(e) => setGuestName(e.target.value)}
                              placeholder="Enter your full name"
                              className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                              Email Address *
                            </label>
                            <input
                              type="email"
                              value={guestEmail}
                              onChange={(e) => setGuestEmail(e.target.value)}
                              placeholder="you@example.com"
                              className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                            />
                          </div>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {fulfillmentType === 'delivery' && (
                        <div>
                          <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                            Tiruppur Delivery Address *
                          </label>
                          <input
                            type="text"
                            value={deliveryAddress}
                            onChange={(e) => setDeliveryAddress(e.target.value)}
                            placeholder="Door no, street, landmark, Tiruppur"
                            className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                          {userProfile ? 'Contact Phone Number' : 'Contact Phone Number *'}
                        </label>
                        <input
                          type="tel"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="Mobile number for quote updates"
                          className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                        Additional design instructions
                      </label>
                      <textarea
                        rows={3}
                        value={additionalInstructions}
                        onChange={(e) => setAdditionalInstructions(e.target.value)}
                        placeholder="Share colour tones, topper text, tier requests, or anything else our bakers should know..."
                        className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                      />
                    </div>
                  </div>
                )}

                {/* STEP 5: FINAL SUMMARY */}
                {step === 5 && (
                  <div className="space-y-5">
                    <div className="flex items-center gap-2">
                      <ClipboardCheck className="w-5 h-5 text-[#E34F4D]" />
                      <h4 className="font-display text-xl text-[#303030]">
                        Final Summary Before Submission
                      </h4>
                    </div>

                    <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-2xl p-5 grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-3 text-xs">
                      <div>
                        <span className="text-[#6E6E6E] block">Occasion</span>
                        <span className="font-semibold text-[#303030]">{occasion}</span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Shape</span>
                        <span className="font-semibold text-[#303030]">{shape}</span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Flavour &amp; Cake Type</span>
                        <span className="font-semibold text-[#303030]">
                          {flavour} ({cakeType})
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Weight &amp; Serving Size</span>
                        <span className="font-semibold text-[#303030]">
                          {selectedSize.label} · {selectedSize.serves}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Frosting / Cream</span>
                        <span className="font-semibold text-[#303030]">{frosting}</span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Filling</span>
                        <span className="font-semibold text-[#303030]">{filling}</span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Colour Combination</span>
                        <span className="font-semibold text-[#303030]">{colorCombination}</span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Design Theme</span>
                        <span className="font-semibold text-[#303030]">{designStyle}</span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Additional Decorations</span>
                        <span className="font-semibold text-[#303030]">
                          {selectedDecorations.length > 0 ? selectedDecorations.join(', ') : 'None selected'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Message on Cake</span>
                        <span className="font-semibold text-[#303030] italic">
                          {messageOnCake ? `“${messageOnCake}”` : 'None'}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Fulfillment</span>
                        <span className="font-semibold text-[#303030] capitalize">
                          {fulfillmentType} · {deliveryDate} at {deliveryTime}
                        </span>
                      </div>
                      <div>
                        <span className="text-[#6E6E6E] block">Contact</span>
                        <span className="font-semibold text-[#303030]">
                          {userProfile
                            ? phone || userProfile.phone || 'On account'
                            : [guestName, guestEmail, phone].filter(Boolean).join(' · ') || 'Missing contact details'}
                        </span>
                      </div>
                      {fulfillmentType === 'delivery' && deliveryAddress && (
                        <div className="sm:col-span-2">
                          <span className="text-[#6E6E6E] block">Delivery Address</span>
                          <span className="font-semibold text-[#303030]">{deliveryAddress}</span>
                        </div>
                      )}
                      {dietaryNotes && (
                        <div className="sm:col-span-2">
                          <span className="text-[#6E6E6E] block">Dietary / Allergy Notes</span>
                          <span className="font-semibold text-[#B91C1C]">{dietaryNotes}</span>
                        </div>
                      )}
                      {additionalInstructions && (
                        <div className="sm:col-span-2">
                          <span className="text-[#6E6E6E] block">Additional Instructions</span>
                          <span className="font-semibold text-[#303030]">
                            {additionalInstructions}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="p-4 rounded-2xl bg-white border border-[#EAC76F] flex items-start gap-3 text-xs text-[#4A4A4A]">
                      <Info className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                      <div>
                        <p className="font-semibold text-[#303030] mb-0.5">
                          Price Confirmed by Cake+ Owner
                        </p>
                        <p>
                          Base plain-cake starting reference is around{' '}
                          <span className="font-mono font-semibold text-[#303030]">
                            {formatCurrency(baseStartingEstimate)}
                          </span>
                          . Custom shapes, toppers, fondant styling, and decorations may involve
                          additional charges. We will send you the exact final quote after reviewing
                          your request.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* STEP NAVIGATION */}
                <div className="pt-5 border-t border-[#FFDBE2] flex items-center justify-between gap-3">
                  <button
                    type="button"
                    disabled={step === 1}
                    onClick={() => setStep((s) => Math.max(1, s - 1))}
                    className="px-4 py-2.5 text-xs font-semibold text-[#4A4A4A] border border-[#F4C4CF] rounded-xl inline-flex items-center gap-1.5 disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </button>
                  {step < 5 ? (
                    <button
                      type="button"
                      onClick={() => setStep((s) => Math.min(5, s + 1))}
                      className="px-6 py-2.5 bg-[#E34F4D] hover:bg-[#cc413f] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                    >
                      Next Step
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      disabled={submitting}
                      onClick={() => handleSubmit()}
                      className="px-6 py-3 bg-[#E34F4D] hover:bg-[#cc413f] text-white text-xs sm:text-sm font-semibold rounded-xl cursor-pointer disabled:opacity-60 transition-colors"
                    >
                      {submitting ? 'Submitting Request...' : 'Submit Custom Quote Request'}
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* STICKY SUMMARY SIDEBAR */}
          <aside className="lg:col-span-4 bg-white border border-[#F4C4CF] rounded-3xl p-6 lg:sticky lg:top-28 space-y-5 shadow-xs">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-[#E34F4D] mb-1">
                Live Request Summary
              </p>
              <h3 className="font-display text-xl text-[#303030]">
                {method === 'upload' ? 'Inspiration Upload Brief' : `${occasion} · ${selectedSize.weight}`}
              </h3>
            </div>

            <dl className="space-y-2.5 text-xs border-t border-[#FFDBE2] pt-4">
              <div className="flex justify-between gap-3">
                <dt className="text-[#6E6E6E]">Method</dt>
                <dd className="font-semibold text-[#303030]">
                  {method === 'upload' ? 'Image Upload' : 'Guided Builder'}
                </dd>
              </div>
              {method === 'upload' && (
                <div className="flex justify-between gap-3">
                  <dt className="text-[#6E6E6E]">Reference Photos</dt>
                  <dd className="font-mono font-semibold text-[#303030]">
                    {uploadedImages.length} / 4
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-[#6E6E6E]">Occasion</dt>
                <dd className="font-semibold text-[#303030]">{occasion}</dd>
              </div>
              {method === 'guided' && (
                <div className="flex justify-between gap-3">
                  <dt className="text-[#6E6E6E]">Shape</dt>
                  <dd className="font-semibold text-[#303030]">{shape}</dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-[#6E6E6E]">Cake Type</dt>
                <dd className="font-semibold text-[#303030]">{cakeType}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#6E6E6E]">Flavour</dt>
                <dd className="font-semibold text-[#303030] text-right">{flavour}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#6E6E6E]">Weight</dt>
                <dd className="font-semibold text-[#303030] text-right">{selectedSize.label}</dd>
              </div>
              {method === 'guided' && (
                <>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#6E6E6E]">Frosting</dt>
                    <dd className="font-semibold text-[#303030] text-right">{frosting}</dd>
                  </div>
                  <div className="flex justify-between gap-3">
                    <dt className="text-[#6E6E6E]">Theme</dt>
                    <dd className="font-semibold text-[#303030] text-right">{designStyle}</dd>
                  </div>
                </>
              )}
              {messageOnCake && (
                <div className="flex justify-between gap-3">
                  <dt className="text-[#6E6E6E]">Message</dt>
                  <dd className="font-semibold text-[#303030] italic text-right">
                    “{messageOnCake}”
                  </dd>
                </div>
              )}
              <div className="flex justify-between gap-3">
                <dt className="text-[#6E6E6E]">Required Date</dt>
                <dd className="font-mono font-semibold text-[#303030]">{deliveryDate}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-[#6E6E6E]">Fulfillment</dt>
                <dd className="font-semibold text-[#303030] capitalize">{fulfillmentType}</dd>
              </div>
            </dl>

            <div className="border-t border-[#FFDBE2] pt-4 space-y-2">
              <div className="flex items-center justify-between text-xs text-[#4A4A4A]">
                <span>Plain Cake Starting Ref.</span>
                <span className="font-mono font-semibold text-[#303030] tabular-nums">
                  From {formatCurrency(baseStartingEstimate)}
                </span>
              </div>
              <div className="rounded-xl bg-[#FFF7F8] border border-[#F4C4CF] p-3 text-[11px] text-[#4A4A4A] leading-relaxed">
                <strong className="text-[#E34F4D] block mb-0.5">
                  Final Price Pending Owner Quote
                </strong>
                Customized designs, toppers, and multi-tier work are quoted individually after our
                owner reviews your brief.
              </div>
            </div>
          </aside>
        </div>
      </section>

      {/* 5. CAKE PRICING SECTION */}
      <section ref={pricingRef} className="bg-[#FFF7F8] border-y border-[#F4C4CF] scroll-mt-24">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-16 space-y-8">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E34F4D] mb-1">
                Base Starting Prices
              </p>
              <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
                Cake Flavour &amp; Weight Pricing Guide
              </h2>
              <p className="text-sm text-[#4A4A4A] mt-2 max-w-2xl">
                Below are authentic Cake+ starting prices for standard Eggless plain cakes (With Egg
                adds ₹50). Customized designs, fondant figures, fresh florals, and tiered cakes may
                require additional charges confirmed by our owner.
              </p>
            </div>
            <button
              onClick={() => jumpToStudio('guided')}
              className="px-6 py-3 bg-[#E34F4D] hover:bg-[#cc413f] text-white text-xs sm:text-sm font-semibold rounded-xl whitespace-nowrap self-start cursor-pointer transition-colors"
            >
              Request a Quote
            </button>
          </div>

          <div className="bg-white border border-[#F4C4CF] rounded-3xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left min-w-[680px]">
                <thead className="bg-[#FFF7F8] border-b border-[#F4C4CF] text-xs uppercase tracking-wider text-[#4A4A4A]">
                  <tr>
                    <th className="px-5 py-3.5 font-semibold">Flavour</th>
                    <th className="px-4 py-3.5 font-semibold">Range</th>
                    <th className="px-4 py-3.5 font-semibold text-right">0.5 Kg</th>
                    <th className="px-4 py-3.5 font-semibold text-right">1 Kg</th>
                    <th className="px-4 py-3.5 font-semibold text-right">1.5 Kg</th>
                    <th className="px-4 py-3.5 font-semibold text-right">2 Kg</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#FFDBE2]">
                  {pricingGroups.flatMap(([, items]) =>
                    items.map((fl) => (
                      <tr key={fl.name} className="hover:bg-[#FFF7F8] transition-colors">
                        <td className="px-5 py-3 font-semibold text-[#303030]">{fl.name}</td>
                        <td className="px-4 py-3 text-xs text-[#E34F4D] font-medium">
                          {fl.category}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[#4A4A4A] tabular-nums">
                          {formatCurrency(fl.basePriceHalfKg)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs font-semibold text-[#303030] tabular-nums">
                          {formatCurrency(fl.basePriceHalfKg * 2)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[#4A4A4A] tabular-nums">
                          {formatCurrency(fl.basePriceHalfKg * 3)}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs text-[#4A4A4A] tabular-nums">
                          {formatCurrency(fl.basePriceHalfKg * 4)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="px-5 py-3.5 bg-[#FFF7F8] border-t border-[#F4C4CF] flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#4A4A4A]">
              <span>
                Note: With Egg option adds ₹50. Larger sizes (up to 5 Kg &amp; multi-tier) are
                quoted individually.
              </span>
              <span className="font-semibold text-[#303030]">
                Final custom quote confirmed by owner before baking.
              </span>
            </div>
          </div>
        </div>
      </section>

      {/* 6. RECENT CAKE CREATIONS */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14 lg:py-18">
        <div className="text-center max-w-2xl mx-auto mb-10">
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E34F4D] mb-1">
            Straight From Our Kitchen
          </p>
          <h2 className="font-display text-3xl sm:text-4xl text-[#303030]">
            Recent Cake Creations
          </h2>
          <p className="text-sm text-[#4A4A4A] mt-2">
            A closer look at authentic Cake+ celebration cakes handcrafted in Tiruppur.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {recentCreations.map((cake) => (
            <figure
              key={cake.id}
              className="group bg-white border border-[#F4C4CF] rounded-3xl overflow-hidden"
            >
              <div className="aspect-[4/3] bg-[#FFF7F8] overflow-hidden">
                <SafeImage
                  src={cake.imageUrl}
                  imageId={cake.imageId}
                  alt={cake.name}
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
                />
              </div>
              <figcaption className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-display text-base text-[#303030] truncate">{cake.name}</p>
                  <p className="text-xs text-[#6E6E6E]">{cake.category}</p>
                </div>
                <button
                  onClick={() => handleCustomizeFromGallery(cake, mapGalleryFilter(cake))}
                  className="text-xs font-semibold text-[#E34F4D] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Request This →
                </button>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>

      {/* 7. IMPORTANT INFORMATION */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        <div className="bg-white border border-[#F4C4CF] rounded-3xl p-8 sm:p-10 space-y-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#E34F4D] mb-1">
              Good To Know
            </p>
            <h2 className="font-display text-3xl text-[#303030]">Important Information</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFDBE2] flex items-center justify-center">
                <CalendarClock className="w-5 h-5 text-[#E34F4D]" />
              </div>
              <h3 className="font-display text-lg text-[#303030]">When to Place Requests</h3>
              <p className="text-xs text-[#4A4A4A] leading-relaxed">
                We recommend submitting custom cake requests at least 2–3 days before your event
                date. Grand tiered or wedding cakes benefit from earlier enquiry so our team can
                reserve ingredients and toppers.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFDBE2] flex items-center justify-center">
                <MapPin className="w-5 h-5 text-[#E34F4D]" />
              </div>
              <h3 className="font-display text-lg text-[#303030]">Pickup &amp; Delivery</h3>
              <p className="text-xs text-[#4A4A4A] leading-relaxed">
                Free pickup at our Pooluvapatti bakery ({CAKEPLUS_BRAND.addressLines[1]}{' '}
                {CAKEPLUS_BRAND.addressLines[2]}). Local Tiruppur delivery is available — exact slot
                and fee confirmed with your quote.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFDBE2] flex items-center justify-center">
                <ShieldCheck className="w-5 h-5 text-[#E34F4D]" />
              </div>
              <h3 className="font-display text-lg text-[#303030]">Quote &amp; Payment</h3>
              <p className="text-xs text-[#4A4A4A] leading-relaxed">
                Submitting a request is free. Our owner confirms availability, final quoted price,
                and any advance payment instructions directly before your cake enters kitchen
                preparation.
              </p>
            </div>

            <div className="space-y-2">
              <div className="w-10 h-10 rounded-xl bg-[#FFDBE2] flex items-center justify-center">
                <Phone className="w-5 h-5 text-[#E34F4D]" />
              </div>
              <h3 className="font-display text-lg text-[#303030]">Talk to Cake+ Tiruppur</h3>
              <p className="text-xs text-[#4A4A4A] leading-relaxed">
                {CAKEPLUS_BRAND.hoursSummary}
                <br />
                Call: <strong className="text-[#303030]">{CAKEPLUS_BRAND.phoneDisplay}</strong>
                <br />
                Email: {CAKEPLUS_BRAND.email}
              </p>
              <a
                href={getWhatsAppUrl('Hello Cake+, I would like to enquire about a customized cake.')}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#E34F4D] hover:underline pt-1"
              >
                <WhatsAppLogo variant="brand" className="w-4 h-4 shrink-0" />
                Chat on WhatsApp
              </a>
            </div>
          </div>
        </div>
      </section>

      <BulkEnquiryModal
        open={bulkModalOpen}
        onClose={() => setBulkModalOpen(false)}
        userProfile={userProfile}
        onRequireLogin={onRequireLogin}
        onSubmitted={(enquiryNumber) =>
          onOrderCreated(`Bulk enquiry ${enquiryNumber} submitted! We will send a quote soon`)
        }
      />
    </div>
  );
}
