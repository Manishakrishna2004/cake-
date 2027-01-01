import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { CAKEPLUS_CATEGORIES, type Product } from '../types/bakery';
import {
  calculateCakePlusVariantPrice,
  isNonCakeCategory,
  PRODUCTS_PAGE_CATEGORIES,
} from '../lib/cakeplusBrand';
import { formatCurrency } from '../lib/dateUtils';
import { SafeImage } from './SafeImage';

export type CatalogMode = 'cakes' | 'products' | 'all';
export type SortOption = 'default' | 'popularity' | 'latest' | 'price-asc' | 'price-desc';

interface CatalogViewProps {
  mode: CatalogMode;
  products: Product[];
  initialCategory?: string;
  selectedProduct: Product | null;
  onSelectProduct: (product: Product | null) => void;
  onAddToCart: (
    product: Product,
    quantity: number,
    options?: { cakeType?: string; weight?: string; unitPrice?: number }
  ) => void;
}

const CAKE_CATEGORY_LIST = CAKEPLUS_CATEGORIES.map((c) => c.name).filter(
  (name) => !isNonCakeCategory(name)
);

export function CatalogView({
  mode,
  products,
  initialCategory,
  selectedProduct,
  onSelectProduct,
  onAddToCart,
}: CatalogViewProps) {
  const defaultAllLabel =
    mode === 'cakes' ? 'All Cakes' : mode === 'products' ? 'All Products' : 'All';

  const availableCategories = useMemo(() => {
    if (mode === 'cakes') return [defaultAllLabel, ...CAKE_CATEGORY_LIST];
    if (mode === 'products') return [defaultAllLabel, ...PRODUCTS_PAGE_CATEGORIES];
    return ['All', 'All Cakes', ...CAKEPLUS_CATEGORIES.map((c) => c.name)];
  }, [mode, defaultAllLabel]);

  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<string>(defaultAllLabel);
  const [sortBy, setSortBy] = useState<SortOption>('default');
  const [eggFilter, setEggFilter] = useState<'all' | 'Eggless' | 'With Egg'>('all');
  const [maxPriceLimit, setMaxPriceLimit] = useState<number | null>(null);
  const [onlyAvailable, setOnlyAvailable] = useState(false);

  // Modal variation state
  const [detailQty, setDetailQty] = useState(1);
  const [detailCakeType, setDetailCakeType] = useState<string>('');
  const [detailWeight, setDetailWeight] = useState<string>('');
  const [detailImage, setDetailImage] = useState<string>('');

  const categoryScrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (initialCategory && availableCategories.includes(initialCategory)) {
      setCategory(initialCategory);
    } else {
      setCategory(defaultAllLabel);
    }
    setSearch('');
    setEggFilter('all');
    setMaxPriceLimit(null);
    setOnlyAvailable(false);
  }, [mode, initialCategory, defaultAllLabel, availableCategories]);

  useEffect(() => {
    if (selectedProduct) {
      setDetailQty(1);
      setDetailCakeType(selectedProduct.cakeTypes?.[0] ?? '');
      setDetailWeight(selectedProduct.weights?.[0] ?? '');
      setDetailImage(selectedProduct.imageUrl);
    }
  }, [selectedProduct]);

  const scrollCategories = (dir: 'left' | 'right') => {
    categoryScrollRef.current?.scrollBy({
      left: dir === 'left' ? -280 : 280,
      behavior: 'smooth',
    });
  };

  const publishedProducts = useMemo(
    () => products.filter((p) => p.isPublished),
    [products]
  );

  const scopedProducts = useMemo(() => {
    if (mode === 'all') return publishedProducts;
    if (mode === 'products') {
      return publishedProducts.filter(
        (p) =>
          isNonCakeCategory(p.category) ||
          (p.categories ?? []).some((c) => isNonCakeCategory(c))
      );
    }
    return publishedProducts.filter(
      (p) =>
        !isNonCakeCategory(p.category) ||
        (p.categories ?? []).some((c) => !isNonCakeCategory(c))
    );
  }, [publishedProducts, mode]);

  const priceCeiling = useMemo(() => {
    const highest = scopedProducts.reduce(
      (max, p) => Math.max(max, Number(p.price) || 0),
      0
    );
    const rounded = Math.ceil(highest / 100) * 100;
    return Math.max(1500, rounded);
  }, [scopedProducts]);

  const effectiveMaxPrice =
    maxPriceLimit === null ? priceCeiling : Math.min(maxPriceLimit, priceCeiling);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = scopedProducts.filter((p) => {
      if (
        category !== 'All' &&
        category !== 'All Cakes' &&
        category !== 'All Products'
      ) {
        const inPrimary = p.category.toLowerCase() === category.toLowerCase();
        const inAll = (p.categories ?? []).some(
          (c) => c.toLowerCase() === category.toLowerCase()
        );
        if (!inPrimary && !inAll) return false;
      }

      if (mode !== 'products' && eggFilter !== 'all') {
        const types = (p.cakeTypes ?? []).map((t) => t.toLowerCase());
        if (types.length > 0 && !types.some((t) => t === eggFilter.toLowerCase())) return false;
      }

      if (maxPriceLimit !== null && p.price > effectiveMaxPrice) return false;
      if (onlyAvailable && !p.isAvailable) return false;

      if (
        q &&
        !p.name.toLowerCase().includes(q) &&
        !(p.flavour ?? '').toLowerCase().includes(q) &&
        !p.description.toLowerCase().includes(q) &&
        !p.category.toLowerCase().includes(q) &&
        !(p.categories ?? []).some((c) => c.toLowerCase().includes(q))
      ) {
        return false;
      }
      return true;
    });

    const sorted = [...list];
    switch (sortBy) {
      case 'price-asc':
        sorted.sort((a, b) => a.price - b.price);
        break;
      case 'price-desc':
        sorted.sort((a, b) => b.price - a.price);
        break;
      case 'popularity':
        sorted.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured));
        break;
      case 'latest':
        sorted.sort((a, b) => {
          const ta = a.createdAt?.toMillis?.() ?? Number(a.id) ?? 0;
          const tb = b.createdAt?.toMillis?.() ?? Number(b.id) ?? 0;
          return tb - ta;
        });
        break;
      case 'default':
      default:
        break;
    }
    return sorted;
  }, [
    scopedProducts,
    search,
    category,
    mode,
    eggFilter,
    maxPriceLimit,
    effectiveMaxPrice,
    onlyAvailable,
    sortBy,
  ]);

  const activeDetailPrice = selectedProduct
    ? calculateCakePlusVariantPrice(
        selectedProduct,
        detailCakeType || undefined,
        detailWeight || undefined
      )
    : 0;

  const pageKicker =
    mode === 'cakes'
      ? 'Cake Plus · Cakes'
      : mode === 'products'
        ? 'Cake Plus · Shop Online'
        : 'Cake Plus Catalogue';

  const isCatalogBoost = mode === 'cakes' || mode === 'products';

  return (
    <div>
      {/* Page Title */}
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 lg:pt-10 pb-5 flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <p
            className={`${
              isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
            } font-semibold tracking-wider uppercase text-[#E34F4D] mb-1`}
          >
            {pageKicker}
          </p>
          <h1
            className={`font-display ${
              isCatalogBoost ? 'text-[28px] sm:text-[34px]' : 'text-3xl sm:text-4xl'
            } text-[#303030]`}
          >
            {category}
          </h1>
        </div>
        <p
          className={`${
            isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
          } text-[#4A4A4A] font-mono tabular-nums`}
        >
          Showing {filtered.length} result{filtered.length === 1 ? '' : 's'}
        </p>
      </div>

      {/* Sticky Horizontal Category Navigation */}
      <div className="sticky top-[100px] z-30 bg-[#FFDBE2] border-y border-[#F4C4CF] py-3 mb-6 shadow-xs">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center gap-2">
          <button
            type="button"
            onClick={() => scrollCategories('left')}
            aria-label="Scroll categories left"
            className="hidden md:flex w-8 h-8 rounded-lg bg-white border border-[#F4C4CF] hover:border-[#E34F4D] text-[#303030] items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>

          <div
            ref={categoryScrollRef}
            className="flex-1 flex items-center gap-2 overflow-x-auto cp-no-scrollbar scroll-smooth"
          >
            {availableCategories.map((cat) => {
              const active = category === cat;
              return (
                <button
                  key={cat}
                  onClick={() => setCategory(cat)}
                  className={`px-4 py-2 ${
                    isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
                  } font-semibold rounded-xl transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#E34F4D] text-white'
                      : 'bg-white border border-[#F4C4CF] text-[#4A4A4A] hover:border-[#E34F4D] hover:text-[#E34F4D]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => scrollCategories('right')}
            aria-label="Scroll categories right"
            className="hidden md:flex w-8 h-8 rounded-lg bg-white border border-[#F4C4CF] hover:border-[#E34F4D] text-[#303030] items-center justify-center shrink-0 cursor-pointer transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
        {/* Search, Sorting & Filter Bar */}
        <div className="bg-white border border-[#F4C4CF] rounded-2xl p-4 mb-8 grid grid-cols-1 md:grid-cols-12 gap-4 items-center shadow-xs">
          <div className={mode === 'products' ? 'md:col-span-5 relative' : 'md:col-span-4 relative'}>
            <Search className="w-4 h-4 text-[#E34F4D] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={
                mode === 'products'
                  ? 'Search ice cream, juice, milkshake, cookies, chat...'
                  : 'Search black forest, pineapple, birthday cake...'
              }
              className={`w-full pl-10 pr-4 py-2 ${
                isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
              } bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]`}
            />
          </div>

          <div className="md:col-span-3 flex items-center gap-2">
            <ArrowUpDown className="w-4 h-4 text-[#E34F4D] shrink-0" />
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              aria-label="Sort products"
              className={`w-full px-3 py-2 ${
                isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
              } bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:outline-none focus:border-[#E34F4D]`}
            >
              <option value="default">Default sorting</option>
              <option value="popularity">Sort by popularity</option>
              <option value="latest">Sort by latest</option>
              <option value="price-asc">Sort by price: low to high</option>
              <option value="price-desc">Sort by price: high to low</option>
            </select>
          </div>

          {mode !== 'products' && (
            <div className="md:col-span-2 flex items-center gap-2">
              <SlidersHorizontal className="w-4 h-4 text-[#4A4A4A] shrink-0" />
              <select
                value={eggFilter}
                onChange={(e) => setEggFilter(e.target.value as 'all' | 'Eggless' | 'With Egg')}
                aria-label="Filter by cake type"
                className={`w-full px-3 py-2 ${
                  isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
                } bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl focus:outline-none`}
              >
                <option value="all">All Types</option>
                <option value="Eggless">Eggless</option>
                <option value="With Egg">With Egg</option>
              </select>
            </div>
          )}

          <div className="md:col-span-2 flex flex-col gap-1">
            <label
              className={`${
                isCatalogBoost ? 'text-[10.5px]' : 'text-[11px]'
              } font-medium text-[#4A4A4A] flex justify-between`}
            >
              <span>Max Price</span>
              <span className="font-mono tabular-nums">₹{effectiveMaxPrice}</span>
            </label>
            <input
              type="range"
              min={50}
              max={priceCeiling}
              step={50}
              value={effectiveMaxPrice}
              onChange={(e) => {
                const next = Number(e.target.value);
                setMaxPriceLimit(next >= priceCeiling ? null : next);
              }}
              className="accent-[#E34F4D]"
            />
          </div>

          <div
            className={
              mode === 'products'
                ? 'md:col-span-2 flex items-center md:justify-end'
                : 'md:col-span-1 flex items-center md:justify-end'
            }
          >
            <label
              className={`inline-flex items-center gap-2 ${
                isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
              } font-medium text-[#4A4A4A] cursor-pointer select-none whitespace-nowrap`}
            >
              <input
                type="checkbox"
                checked={onlyAvailable}
                onChange={(e) => setOnlyAvailable(e.target.checked)}
                className="rounded accent-[#E34F4D]"
              />
              In stock
            </label>
          </div>
        </div>

        {/* Product Grid */}
        {filtered.length === 0 ? (
          <div className="bg-white border border-[#F4C4CF] rounded-2xl p-12 text-center">
            <p
              className={`font-display ${
                isCatalogBoost ? 'text-[22px]' : 'text-2xl'
              } text-[#303030] mb-2`}
            >
              No products found
            </p>
            <p className={`${isCatalogBoost ? 'text-[13.5px]' : 'text-sm'} text-[#4A4A4A] mb-5`}>
              Try resetting your category, sort, or price filter.
            </p>
            <button
              onClick={() => {
                setSearch('');
                setCategory(defaultAllLabel);
                setSortBy('default');
                setEggFilter('all');
                setMaxPriceLimit(null);
                setOnlyAvailable(false);
              }}
              className={`px-5 py-2.5 ${
                isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
              } font-semibold bg-[#E34F4D] text-white rounded-xl cursor-pointer`}
            >
              Reset Filters
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {filtered.map((product) => {
              const hasVariants =
                (product.cakeTypes?.length ?? 0) > 0 || (product.weights?.length ?? 0) > 0;
              return (
                <article
                  key={product.id}
                  className="group bg-white border border-[#F4C4CF] rounded-2xl overflow-hidden flex flex-col hover:border-[#E34F4D] shadow-xs transition-colors"
                >
                  <button
                    onClick={() => onSelectProduct(product)}
                    className="aspect-square w-full overflow-hidden bg-[#FFF7F8] cursor-pointer block"
                  >
                    <SafeImage
                      src={product.imageUrl}
                      imageId={product.imageId}
                      alt={product.name}
                      className="w-full h-full object-cover"
                    />
                  </button>
                  <div className="p-4 flex-1 flex flex-col">
                    <div
                      className={`flex items-center justify-between gap-2 ${
                        isCatalogBoost ? 'text-[11px]' : 'text-[11px]'
                      } mb-1.5`}
                    >
                      <span className="text-[#E34F4D] font-medium truncate">
                        {product.category}
                      </span>
                      <span className="text-[#4A4A4A] shrink-0">
                        {product.isAvailable ? 'In Stock' : 'Out of Stock'}
                      </span>
                    </div>
                    <button
                      onClick={() => onSelectProduct(product)}
                      className={`text-left font-semibold ${
                        isCatalogBoost ? 'text-[16px] leading-snug' : 'text-base'
                      } text-[#303030] ${
                        isCatalogBoost ? 'mb-4' : 'mb-1'
                      } line-clamp-1 group-hover:text-[#E34F4D] cursor-pointer transition-colors`}
                    >
                      {product.name}
                    </button>
                    {!isCatalogBoost && hasVariants && (
                      <p className="text-[11px] text-[#4A4A4A] mb-1.5 truncate">
                        {(product.cakeTypes ?? []).join(' / ')}
                        {product.weights && product.weights.length > 0
                          ? ` · ${product.weights[0]}–${product.weights[product.weights.length - 1]}`
                          : ''}
                      </p>
                    )}
                    {!isCatalogBoost && (
                      <p className="text-xs text-[#4A4A4A] line-clamp-2 mb-4 flex-1">
                        {product.description}
                      </p>
                    )}
                    <div className="mt-auto flex items-center justify-between pt-3 border-t border-[#FFDBE2] gap-2">
                      <span
                        className={`font-mono ${
                          isCatalogBoost ? 'text-[14px]' : 'text-sm'
                        } font-semibold text-[#303030] tabular-nums`}
                      >
                        {product.maxPrice && product.maxPrice > product.price
                          ? `${formatCurrency(product.price)}–${formatCurrency(product.maxPrice)}`
                          : formatCurrency(product.price)}
                      </span>
                      <button
                        disabled={!product.isAvailable}
                        onClick={() =>
                          hasVariants
                            ? onSelectProduct(product)
                            : onAddToCart(product, 1, { unitPrice: product.price })
                        }
                        className={`px-3.5 py-1.5 ${
                          isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
                        } font-semibold bg-[#E34F4D] text-white rounded-lg hover:bg-[#c93e3c] disabled:opacity-40 whitespace-nowrap cursor-pointer transition-colors`}
                      >
                        {hasVariants ? 'Select Options' : 'Add to Cart'}
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Product Detail Modal */}
      {selectedProduct && (
        <div
          className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
          onClick={() => onSelectProduct(null)}
        >
          <div
            className="bg-white border border-[#F4C4CF] rounded-3xl max-w-4xl w-full max-h-[90vh] overflow-y-auto grid grid-cols-1 md:grid-cols-2 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="p-5 bg-[#FFF7F8] flex flex-col gap-3">
              <div className="aspect-square rounded-2xl overflow-hidden bg-white border border-[#F4C4CF]">
                <SafeImage
                  src={detailImage || selectedProduct.imageUrl}
                  imageId={selectedProduct.imageId}
                  alt={selectedProduct.name}
                  className="w-full h-full object-cover"
                />
              </div>
              {selectedProduct.gallery && selectedProduct.gallery.length > 1 && (
                <div className="flex gap-2 overflow-x-auto">
                  {selectedProduct.gallery.map((imgUrl) => (
                    <button
                      key={imgUrl}
                      onClick={() => setDetailImage(imgUrl)}
                      className={`w-16 h-16 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                        detailImage === imgUrl ? 'border-[#E34F4D]' : 'border-transparent'
                      }`}
                    >
                      <SafeImage
                        src={imgUrl}
                        alt={selectedProduct.name}
                        className="w-full h-full object-cover"
                      />
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="p-6 sm:p-8 flex flex-col justify-between gap-5">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-4">
                  <div className="flex flex-wrap items-center gap-2 min-w-0">
                    <p
                      className={`${
                        isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
                      } font-semibold text-[#E34F4D]`}
                    >
                      {selectedProduct.category}
                    </p>
                    <span
                      className={`px-2 py-0.5 rounded-md border font-semibold whitespace-nowrap ${
                        isCatalogBoost ? 'text-[10.5px]' : 'text-[11px]'
                      } ${
                        selectedProduct.isAvailable
                          ? 'bg-[#F0FDF4] border-[#BBF7D0] text-[#166534]'
                          : 'bg-[#FEF2F2] border-[#FECACA] text-[#991B1B]'
                      }`}
                    >
                      {selectedProduct.isAvailable ? 'In Stock' : 'Out of Stock'}
                    </span>
                  </div>
                  <button
                    onClick={() => onSelectProduct(null)}
                    aria-label="Close product details"
                    className="p-1 text-[#4A4A4A] hover:text-[#E34F4D] cursor-pointer transition-colors shrink-0"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>
                <h2
                  className={`font-display ${
                    isCatalogBoost ? 'text-[24px] sm:text-[30px]' : 'text-2xl sm:text-3xl'
                  } text-[#303030]`}
                >
                  {selectedProduct.name}
                </h2>
                <p
                  className={`font-mono ${
                    isCatalogBoost ? 'text-[24px]' : 'text-2xl'
                  } font-semibold text-[#E34F4D] tabular-nums`}
                >
                  {formatCurrency(activeDetailPrice)}
                </p>
                {selectedProduct.flavour?.trim() && (
                  <p
                    className={`${
                      isCatalogBoost ? 'text-[12px]' : 'text-xs'
                    } text-[#4A4A4A]`}
                  >
                    <span className="font-semibold text-[#303030]">Flavour:</span>{' '}
                    {selectedProduct.flavour}
                  </p>
                )}
                <p
                  className={`${
                    isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
                  } text-[#4A4A4A] leading-relaxed`}
                >
                  {selectedProduct.description}
                </p>

                {selectedProduct.cakeTypes && selectedProduct.cakeTypes.length > 0 && (
                  <div>
                    <p
                      className={`${
                        isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
                      } font-semibold text-[#303030] mb-2`}
                    >
                      Cake Type
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedProduct.cakeTypes.map((ct) => (
                        <button
                          key={ct}
                          onClick={() => setDetailCakeType(ct)}
                          className={`px-4 py-2 ${
                            isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
                          } font-semibold rounded-xl border cursor-pointer ${
                            detailCakeType === ct
                              ? 'bg-[#E34F4D] text-white border-[#E34F4D]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF] hover:border-[#E34F4D]'
                          }`}
                        >
                          {ct}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedProduct.weights && selectedProduct.weights.length > 0 && (
                  <div>
                    <p
                      className={`${
                        isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
                      } font-semibold text-[#303030] mb-2`}
                    >
                      Select Weight
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {selectedProduct.weights.map((w) => (
                        <button
                          key={w}
                          onClick={() => setDetailWeight(w)}
                          className={`px-3.5 py-2 ${
                            isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
                          } font-semibold rounded-xl border cursor-pointer ${
                            detailWeight === w
                              ? 'bg-[#303030] text-white border-[#303030]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF] hover:border-[#303030]'
                          }`}
                        >
                          {w}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {selectedProduct.nutrition && (
                  <div className="pt-3 border-t border-[#FFDBE2]">
                    <p
                      className={`${
                        isCatalogBoost ? 'text-[11.5px]' : 'text-xs'
                      } font-semibold text-[#303030] mb-1`}
                    >
                      Nutrition Details
                    </p>
                    <p
                      className={`${
                        isCatalogBoost ? 'text-[11px]' : 'text-[11px]'
                      } text-[#4A4A4A] leading-relaxed`}
                    >
                      {selectedProduct.nutrition}
                    </p>
                  </div>
                )}
              </div>

              <div className="flex items-center gap-3 pt-4 border-t border-[#FFDBE2]">
                <div className="inline-flex items-center border border-[#F4C4CF] rounded-xl bg-[#FFF7F8]">
                  <button
                    onClick={() => setDetailQty((q) => Math.max(1, q - 1))}
                    className={`px-3.5 py-2.5 ${
                      isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
                    } font-semibold text-[#303030] cursor-pointer`}
                  >
                    −
                  </button>
                  <span
                    className={`px-3 font-mono ${
                      isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
                    } tabular-nums`}
                  >
                    {detailQty}
                  </span>
                  <button
                    onClick={() => setDetailQty((q) => q + 1)}
                    className={`px-3.5 py-2.5 ${
                      isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
                    } font-semibold text-[#303030] cursor-pointer`}
                  >
                    +
                  </button>
                </div>
                <button
                  disabled={!selectedProduct.isAvailable}
                  onClick={() => {
                    onAddToCart(selectedProduct, detailQty, {
                      cakeType: detailCakeType || undefined,
                      weight: detailWeight || undefined,
                      unitPrice: activeDetailPrice,
                    });
                    onSelectProduct(null);
                  }}
                  className={`flex-1 py-3 px-5 bg-[#E34F4D] text-white ${
                    isCatalogBoost ? 'text-[13.5px]' : 'text-sm'
                  } font-semibold rounded-xl hover:bg-[#c93e3c] disabled:opacity-40 cursor-pointer transition-colors`}
                >
                  Add to Cart · {formatCurrency(activeDetailPrice * detailQty)}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
