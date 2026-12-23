import { useState, type ChangeEvent, type FormEvent } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, ImagePlus, Sparkles } from 'lucide-react';
import { CAKEPLUS_BRAND } from '../lib/cakeplusBrand';
import { CUSTOM_CAKE_OPTIONS } from '../lib/seedData';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { addDaysISO, formatCurrency } from '../lib/dateUtils';
import { createOrder, uploadCompressedImage } from '../lib/firestoreService';
import type { Address, CustomCakeSpec, UserProfile } from '../types/bakery';

interface CustomCakeStudioProps {
  userProfile: UserProfile | null;
  addresses: Address[];
  onRequireLogin: () => void;
  onOrderCreated: (orderNumber: string) => void;
}

export function CustomCakeStudio({
  userProfile,
  addresses,
  onRequireLogin,
  onOrderCreated,
}: CustomCakeStudioProps) {
  const [method, setMethod] = useState<'upload' | 'guided'>('upload');
  const [step, setStep] = useState(1);

  const [occasion, setOccasion] = useState('Birthday');
  const [cakeType, setCakeType] = useState<'Eggless' | 'With Egg'>('Eggless');
  const [flavour, setFlavour] = useState(CUSTOM_CAKE_OPTIONS.flavours[0]);
  const [filling, setFilling] = useState(CUSTOM_CAKE_OPTIONS.fillings[0]);
  const [sizeIdx, setSizeIdx] = useState(1);
  const [designStyle, setDesignStyle] = useState(CUSTOM_CAKE_OPTIONS.designs[0]);
  const [colorCombination, setColorCombination] = useState(CUSTOM_CAKE_OPTIONS.colors[0]);
  const [messageOnCake, setMessageOnCake] = useState('');
  const [dietaryNotes, setDietaryNotes] = useState('');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [deliveryDate, setDeliveryDate] = useState(addDaysISO(3));
  const [deliveryTime, setDeliveryTime] = useState('14:00');
  const [fulfillmentType, setFulfillmentType] = useState<'delivery' | 'pickup'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState(() => {
    const def = addresses.find((a) => a.isDefault) ?? addresses[0];
    return def ? `${def.street}, ${def.city} ${def.postalCode ?? ''}`.trim() : '';
  });
  const [phone, setPhone] = useState(userProfile?.phone ?? '');

  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [imageFileName, setImageFileName] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [customDesignDesc, setCustomDesignDesc] = useState('');
  const [customColorDesc, setCustomColorDesc] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<string | null>(null);

  const selectedSize = CUSTOM_CAKE_OPTIONS.sizes[sizeIdx];
  const eggCharge = cakeType === 'With Egg' ? 50 : 0;
  const cakeEstimate = selectedSize.price + eggCharge;
  const deliveryFee = fulfillmentType === 'delivery' ? 60 : 0;
  const totalEstimate = cakeEstimate + deliveryFee;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setUploadError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageToDataUrl(file, 720, 0.72);
      setImagePreview(dataUrl);
      setImageFileName(file.name);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSubmit = async (e?: FormEvent) => {
    if (e) e.preventDefault();
    setError(null);
    if (!userProfile) {
      onRequireLogin();
      return;
    }
    if (method === 'upload' && !imagePreview) {
      setError('Please upload a reference photo of the cake design you would like.');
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
      let referenceImageId = '';
      if (method === 'upload' && imagePreview) {
        referenceImageId = await uploadCompressedImage(
          userProfile.uid,
          'custom_cake',
          imagePreview,
          imageFileName || 'cake-reference.jpg'
        );
      }

      const customCake: CustomCakeSpec = {
        method,
        occasion,
        cakeType,
        flavour,
        filling,
        size: selectedSize.label,
        weight: selectedSize.weight,
        designStyle:
          method === 'upload' ? customDesignDesc || 'Match uploaded reference photo' : designStyle,
        colorCombination:
          method === 'upload' ? customColorDesc || 'Match uploaded reference photo' : colorCombination,
        messageOnCake: messageOnCake.trim(),
        dietaryNotes: dietaryNotes.trim(),
        additionalInstructions: additionalInstructions.trim(),
        referenceImageId,
        referenceImageUrl: referenceImageId ? `imgref:${referenceImageId}` : '',
        estimatedPrice: cakeEstimate,
      };

      const { orderNumber } = await createOrder({
        customerId: userProfile.uid,
        customerName: userProfile.name,
        customerEmail: userProfile.email,
        customerPhone: phone.trim() || userProfile.phone || '',
        orderType: method === 'upload' ? 'custom_upload' : 'custom_guided',
        items: [
          {
            productId: `custom_${method}`,
            name: `Custom Cake (${flavour})`,
            price: cakeEstimate,
            quantity: 1,
            imageUrl: 'https://cakeplus.in/wp-content/uploads/2026/02/Birthday-Cake.png',
            weight: selectedSize.weight,
            cakeType,
          },
        ],
        customCake,
        fulfillmentType,
        deliveryAddress:
          fulfillmentType === 'delivery'
            ? deliveryAddress.trim()
            : `Cake Plus Pickup — ${CAKEPLUS_BRAND.address}`,
        deliveryDate,
        deliveryTime,
        prepDeadline: deliveryDate,
        subtotal: cakeEstimate,
        deliveryFee,
        total: totalEstimate,
        paymentMethod: fulfillmentType === 'delivery' ? 'cash_on_delivery' : 'pay_on_pickup',
        paymentStatus: 'pending',
      });

      setConfirmedOrder(orderNumber);
      onOrderCreated(orderNumber);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to submit custom cake request.');
    } finally {
      setSubmitting(false);
    }
  };

  if (confirmedOrder) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center">
        <div className="bg-white border border-[#F4C4CF] rounded-3xl p-10">
          <CheckCircle2 className="w-12 h-12 text-[#E34F4D] mx-auto mb-4" />
          <h1 className="font-display text-3xl text-[#303030] mb-2">
            Custom cake request received
          </h1>
          <p className="font-mono text-sm text-[#4A4A4A] mb-4">Reference #{confirmedOrder}</p>
          <p className="text-sm text-[#4A4A4A] leading-relaxed mb-8">
            Your complete requirements {method === 'upload' ? 'and reference image ' : ''}have been
            sent to the Cake Plus owner and kitchen team. Track status updates anytime from Orders.
          </p>
          <button
            onClick={() => {
              setConfirmedOrder(null);
              setImagePreview(null);
              setStep(1);
            }}
            className="px-6 py-2.5 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl cursor-pointer"
          >
            Request Another Custom Cake
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <div className="mb-8">
        <p className="text-xs font-semibold tracking-wider uppercase text-[#E34F4D] mb-1">
          Cake Plus Custom Studio
        </p>
        <h1 className="font-display text-3xl sm:text-4xl text-[#303030] mb-2">
          Customize Your Cake
        </h1>
        <p className="text-sm text-[#4A4A4A] max-w-2xl leading-relaxed">
          Choose either reference photo upload or our guided step-by-step builder. Complete
          requirements go straight to our Tiruppur bakery owner and pastry chefs.
        </p>
      </div>

      <div className="inline-flex p-1 bg-white border border-[#F4C4CF] rounded-xl mb-8">
        <button
          onClick={() => setMethod('upload')}
          className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            method === 'upload' ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A]'
          }`}
        >
          <ImagePlus className="w-4 h-4" />
          Method 1: Image Upload
        </button>
        <button
          onClick={() => setMethod('guided')}
          className={`px-4 py-2.5 text-xs sm:text-sm font-semibold rounded-lg inline-flex items-center gap-2 transition-colors whitespace-nowrap cursor-pointer ${
            method === 'guided' ? 'bg-[#E34F4D] text-white' : 'text-[#4A4A4A]'
          }`}
        >
          <Sparkles className="w-4 h-4" />
          Method 2: Guided Form
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        <div className="lg:col-span-8 bg-white border border-[#F4C4CF] rounded-3xl p-6 sm:p-8">
          {error && (
            <div className="mb-6 p-3.5 rounded-xl bg-[#FEF2F2] border border-[#FECACA] text-xs text-[#991B1B]">
              {error}
            </div>
          )}

          {method === 'upload' ? (
            <form onSubmit={handleSubmit} className="space-y-6">
              <div>
                <h2 className="font-display text-2xl text-[#303030] mb-1">
                  Upload reference image &amp; requirements
                </h2>
                <p className="text-xs text-[#4A4A4A]">
                  Upload the cake design you want and enter your flavour, weight, and message notes.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-[#303030] mb-2">
                  Reference Cake Photo *
                </label>
                <div className="border-2 border-dashed border-[#F4C4CF] rounded-2xl p-6 text-center bg-[#FFF7F8]">
                  {imagePreview ? (
                    <div className="space-y-3">
                      <img
                        src={imagePreview}
                        alt="Uploaded cake reference preview"
                        className="max-h-60 mx-auto rounded-xl object-contain"
                      />
                      <p className="text-xs text-[#4A4A4A]">{imageFileName}</p>
                      <label className="inline-block px-4 py-2 text-xs font-semibold text-[#303030] bg-white border border-[#F4C4CF] rounded-xl cursor-pointer">
                        Change Image
                        <input
                          type="file"
                          accept="image/*"
                          onChange={handleFileChange}
                          className="sr-only"
                        />
                      </label>
                    </div>
                  ) : (
                    <label className="cursor-pointer block py-4">
                      <ImagePlus className="w-8 h-8 text-[#E34F4D] mx-auto mb-2" />
                      <p className="text-sm font-semibold text-[#303030]">
                        Click to upload a reference image
                      </p>
                      <p className="text-xs text-[#4A4A4A] mt-1">PNG, JPG, or WebP</p>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleFileChange}
                        className="sr-only"
                      />
                    </label>
                  )}
                </div>
                {uploadError && <p className="mt-2 text-xs text-[#B91C1C]">{uploadError}</p>}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Cake Type
                  </label>
                  <select
                    value={cakeType}
                    onChange={(e) => setCakeType(e.target.value as 'Eggless' | 'With Egg')}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                  >
                    <option value="Eggless">Eggless</option>
                    <option value="With Egg">With Egg (+₹50)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Flavour
                  </label>
                  <select
                    value={flavour}
                    onChange={(e) => setFlavour(e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                  >
                    {CUSTOM_CAKE_OPTIONS.flavours.map((f) => (
                      <option key={f} value={f}>
                        {f}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#303030] mb-1.5">
                    Weight / Size
                  </label>
                  <select
                    value={sizeIdx}
                    onChange={(e) => setSizeIdx(Number(e.target.value))}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                  >
                    {CUSTOM_CAKE_OPTIONS.sizes.map((s, idx) => (
                      <option key={s.label} value={idx}>
                        {s.label} ({formatCurrency(s.price)})
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <input
                  type="text"
                  value={customDesignDesc}
                  onChange={(e) => setCustomDesignDesc(e.target.value)}
                  placeholder="Design notes / finish preferences"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                />
                <input
                  type="text"
                  value={customColorDesc}
                  onChange={(e) => setCustomColorDesc(e.target.value)}
                  placeholder="Preferred colour combination"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                />
                <input
                  type="text"
                  maxLength={80}
                  value={messageOnCake}
                  onChange={(e) => setMessageOnCake(e.target.value)}
                  placeholder="Message on cake (e.g., Happy Birthday)"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                />
                <input
                  type="text"
                  value={dietaryNotes}
                  onChange={(e) => setDietaryNotes(e.target.value)}
                  placeholder="Allergy / dietary notes"
                  className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                />
              </div>

              <textarea
                rows={3}
                value={additionalInstructions}
                onChange={(e) => setAdditionalInstructions(e.target.value)}
                placeholder="Additional instructions for Cake Plus kitchen..."
                className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
              />

              <div className="pt-5 border-t border-[#FFDBE2] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                  <select
                    value={fulfillmentType}
                    onChange={(e) => setFulfillmentType(e.target.value as 'delivery' | 'pickup')}
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                  >
                    <option value="delivery">Delivery (+₹60)</option>
                    <option value="pickup">Shop Pickup (Free)</option>
                  </select>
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
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {fulfillmentType === 'delivery' && (
                    <input
                      type="text"
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Full delivery address in Tiruppur"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                  )}
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Mobile number"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3 bg-[#E34F4D] text-white text-sm font-semibold rounded-xl hover:bg-[#c93e3c] cursor-pointer disabled:opacity-60"
              >
                {submitting
                  ? 'Submitting...'
                  : `Submit Custom Cake Request · ${formatCurrency(totalEstimate)}`}
              </button>
            </form>
          ) : (
            <div className="space-y-6">
              <div className="flex items-center justify-between pb-5 border-b border-[#FFDBE2]">
                <div>
                  <h2 className="font-display text-2xl text-[#303030]">Guided Cake Builder</h2>
                  <p className="text-xs text-[#4A4A4A] font-mono mt-0.5">Step {step} of 4</p>
                </div>
                <div className="flex gap-1.5">
                  {[1, 2, 3, 4].map((s) => (
                    <span
                      key={s}
                      className={`h-1.5 w-8 rounded-full ${
                        s <= step ? 'bg-[#E34F4D]' : 'bg-[#FFDBE2]'
                      }`}
                    />
                  ))}
                </div>
              </div>

              {step === 1 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-sm font-semibold text-[#303030] mb-3">
                      1. What is the occasion?
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                      {CUSTOM_CAKE_OPTIONS.occasions.map((occ) => (
                        <button
                          key={occ}
                          type="button"
                          onClick={() => setOccasion(occ)}
                          className={`px-3 py-2.5 text-xs font-semibold rounded-xl border cursor-pointer ${
                            occasion === occ
                              ? 'bg-[#E34F4D] text-white border-[#E34F4D]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF]'
                          }`}
                        >
                          {occ}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#303030] mb-3">
                      2. Select Cake Type &amp; Weight
                    </p>
                    <div className="flex gap-2 mb-4">
                      {(['Eggless', 'With Egg'] as const).map((ct) => (
                        <button
                          key={ct}
                          type="button"
                          onClick={() => setCakeType(ct)}
                          className={`px-4 py-2 text-xs font-semibold rounded-xl border cursor-pointer ${
                            cakeType === ct
                              ? 'bg-[#303030] text-white border-[#303030]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF]'
                          }`}
                        >
                          {ct} {ct === 'With Egg' ? '(+₹50)' : ''}
                        </button>
                      ))}
                    </div>
                    <div className="space-y-2">
                      {CUSTOM_CAKE_OPTIONS.sizes.map((s, idx) => (
                        <button
                          key={s.label}
                          type="button"
                          onClick={() => setSizeIdx(idx)}
                          className={`w-full px-4 py-3 text-left rounded-xl border flex items-center justify-between cursor-pointer ${
                            sizeIdx === idx
                              ? 'bg-[#FFF7F8] border-[#E34F4D]'
                              : 'bg-white border-[#F4C4CF]'
                          }`}
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#303030]">{s.label}</p>
                            <p className="text-xs text-[#4A4A4A]">{s.serves}</p>
                          </div>
                          <span className="font-mono text-sm font-semibold text-[#E34F4D] tabular-nums">
                            {formatCurrency(s.price + eggCharge)}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 2 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-sm font-semibold text-[#303030] mb-3">
                      3. Which cake flavour do you prefer?
                    </p>
                    <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                      {CUSTOM_CAKE_OPTIONS.flavours.map((f) => (
                        <button
                          key={f}
                          type="button"
                          onClick={() => setFlavour(f)}
                          className={`px-3.5 py-3 text-left text-xs font-semibold rounded-xl border cursor-pointer ${
                            flavour === f
                              ? 'bg-[#E34F4D] text-white border-[#E34F4D]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF]'
                          }`}
                        >
                          {f}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#303030] mb-3">4. Filling choice</p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CUSTOM_CAKE_OPTIONS.fillings.map((fill) => (
                        <button
                          key={fill}
                          type="button"
                          onClick={() => setFilling(fill)}
                          className={`px-4 py-3 text-left text-xs font-semibold rounded-xl border cursor-pointer ${
                            filling === fill
                              ? 'bg-[#303030] text-white border-[#303030]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF]'
                          }`}
                        >
                          {fill}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 3 && (
                <div className="space-y-6">
                  <div>
                    <p className="text-sm font-semibold text-[#303030] mb-3">
                      5. Which design style do you prefer?
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CUSTOM_CAKE_OPTIONS.designs.map((d) => (
                        <button
                          key={d}
                          type="button"
                          onClick={() => setDesignStyle(d)}
                          className={`px-4 py-3 text-left text-xs font-semibold rounded-xl border cursor-pointer ${
                            designStyle === d
                              ? 'bg-[#E34F4D] text-white border-[#E34F4D]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF]'
                          }`}
                        >
                          {d}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#303030] mb-3">
                      6. Colour combination
                    </p>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {CUSTOM_CAKE_OPTIONS.colors.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setColorCombination(c)}
                          className={`px-4 py-3 text-left text-xs font-semibold rounded-xl border cursor-pointer ${
                            colorCombination === c
                              ? 'bg-[#303030] text-white border-[#303030]'
                              : 'bg-white text-[#4A4A4A] border-[#F4C4CF]'
                          }`}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              {step === 4 && (
                <div className="space-y-4">
                  <p className="text-sm font-semibold text-[#303030]">
                    7. Cake message, delivery date &amp; additional requirements
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <input
                      type="text"
                      maxLength={80}
                      value={messageOnCake}
                      onChange={(e) => setMessageOnCake(e.target.value)}
                      placeholder="Message written on the cake"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                    <input
                      type="text"
                      value={dietaryNotes}
                      onChange={(e) => setDietaryNotes(e.target.value)}
                      placeholder="Dietary / allergy notes"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                    <select
                      value={fulfillmentType}
                      onChange={(e) => setFulfillmentType(e.target.value as 'delivery' | 'pickup')}
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl bg-white"
                    >
                      <option value="delivery">Delivery (+₹60)</option>
                      <option value="pickup">Shop Pickup (Free)</option>
                    </select>
                    <input
                      type="date"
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
                  {fulfillmentType === 'delivery' && (
                    <input
                      type="text"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Delivery address in Tiruppur"
                      className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                    />
                  )}
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="Mobile number"
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                  <textarea
                    rows={3}
                    value={additionalInstructions}
                    onChange={(e) => setAdditionalInstructions(e.target.value)}
                    placeholder="Additional requirements not covered above..."
                    className="w-full px-3.5 py-2.5 text-sm border border-[#F4C4CF] rounded-xl"
                  />
                </div>
              )}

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
                {step < 4 ? (
                  <button
                    type="button"
                    onClick={() => setStep((s) => Math.min(4, s + 1))}
                    className="px-5 py-2.5 bg-[#E34F4D] text-white text-xs font-semibold rounded-xl inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    Next Step
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => handleSubmit()}
                    className="px-6 py-2.5 bg-[#E34F4D] text-white text-xs font-semibold rounded-xl cursor-pointer disabled:opacity-60"
                  >
                    {submitting
                      ? 'Submitting...'
                      : `Place Custom Order · ${formatCurrency(totalEstimate)}`}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        <aside className="lg:col-span-4 bg-white border border-[#F4C4CF] rounded-3xl p-6 lg:sticky lg:top-28 space-y-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E34F4D] mb-1">
              Specification Summary
            </p>
            <h3 className="font-display text-xl text-[#303030]">{selectedSize.label}</h3>
          </div>
          <dl className="space-y-2 text-xs border-t border-[#FFDBE2] pt-4">
            <div className="flex justify-between gap-3">
              <dt className="text-[#4A4A4A]">Type</dt>
              <dd className="font-semibold text-[#303030]">{cakeType}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-[#4A4A4A]">Flavour</dt>
              <dd className="font-semibold text-[#303030] text-right">{flavour}</dd>
            </div>
            {method === 'guided' && (
              <>
                <div className="flex justify-between gap-3">
                  <dt className="text-[#4A4A4A]">Occasion</dt>
                  <dd className="font-semibold text-[#303030]">{occasion}</dd>
                </div>
                <div className="flex justify-between gap-3">
                  <dt className="text-[#4A4A4A]">Filling</dt>
                  <dd className="font-semibold text-[#303030] text-right">{filling}</dd>
                </div>
              </>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-[#4A4A4A]">Design</dt>
              <dd className="font-semibold text-[#303030] text-right">
                {method === 'upload' ? customDesignDesc || 'Match uploaded photo' : designStyle}
              </dd>
            </div>
            {messageOnCake && (
              <div className="flex justify-between gap-3">
                <dt className="text-[#4A4A4A]">Message</dt>
                <dd className="font-semibold text-[#303030] italic text-right">“{messageOnCake}”</dd>
              </div>
            )}
            <div className="flex justify-between gap-3">
              <dt className="text-[#4A4A4A]">Delivery Date</dt>
              <dd className="font-mono font-semibold text-[#303030]">{deliveryDate}</dd>
            </div>
          </dl>
          <div className="border-t border-[#FFDBE2] pt-4 space-y-2 text-sm">
            <div className="flex justify-between text-[#4A4A4A]">
              <span>Estimated Cake Price</span>
              <span className="font-mono tabular-nums">{formatCurrency(cakeEstimate)}</span>
            </div>
            <div className="flex justify-between text-[#4A4A4A]">
              <span>{fulfillmentType === 'delivery' ? 'Delivery' : 'Shop Pickup'}</span>
              <span className="font-mono tabular-nums">{formatCurrency(deliveryFee)}</span>
            </div>
            <div className="flex justify-between font-semibold text-[#303030] pt-2 border-t border-[#FFDBE2]">
              <span>Total Estimate</span>
              <span className="font-mono text-[#E34F4D] tabular-nums">
                {formatCurrency(totalEstimate)}
              </span>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
