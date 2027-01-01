import { useEffect, useState, type ChangeEvent, type FormEvent } from 'react';
import { Building2, ImagePlus, X } from 'lucide-react';
import { submitBulkEnquiry } from '../lib/broadcastService';
import { addDaysISO } from '../lib/dateUtils';
import { uploadCompressedImage } from '../lib/firestoreService';
import { compressImageToDataUrl } from '../lib/imageUtils';
import { BAKERY_BRANCHES, type BakeryBranch, type UserProfile } from '../types/bakery';

interface BulkEnquiryModalProps {
  open: boolean;
  onClose: () => void;
  userProfile: UserProfile | null;
  onRequireLogin: () => void;
  onSubmitted: (enquiryNumber: string) => void;
}

export function BulkEnquiryModal({
  open,
  onClose,
  userProfile,
  onRequireLogin,
  onSubmitted,
}: BulkEnquiryModalProps) {
  const [customerName, setCustomerName] = useState(userProfile?.name ?? '');
  const [organisationName, setOrganisationName] = useState('');
  const [contactEmail, setContactEmail] = useState(userProfile?.email ?? '');
  const [contactPhone, setContactPhone] = useState(userProfile?.phone ?? '');
  const [occasion, setOccasion] = useState('Christmas Celebration');
  const [requiredWeight, setRequiredWeight] = useState('10 KG');
  const [quantity, setQuantity] = useState('1');
  const [flavour, setFlavour] = useState('Chocolate Truffle');
  const [shape, setShape] = useState('Rectangular');
  const [designRequirements, setDesignRequirements] = useState('');
  const [brandingMessage, setBrandingMessage] = useState('');
  const [requiredDate, setRequiredDate] = useState(addDaysISO(5));
  const [requiredTime, setRequiredTime] = useState('11:00 AM');
  const [fulfillmentType, setFulfillmentType] = useState<'pickup' | 'delivery'>('delivery');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [branch, setBranch] = useState<BakeryBranch>('Pooluvapatti');
  const [additionalInstructions, setAdditionalInstructions] = useState('');
  const [refPreview, setRefPreview] = useState<string | null>(null);
  const [refFileName, setRefFileName] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open || !userProfile) return;
    setCustomerName((prev) => prev || userProfile.name || '');
    setContactEmail((prev) => prev || userProfile.email || '');
    setContactPhone((prev) => prev || userProfile.phone || '');
  }, [open, userProfile]);

  if (!open) return null;

  const handleImagePick = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError(null);
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Please upload a PNG, JPG, or WebP reference image.');
      return;
    }
    try {
      const compressed = await compressImageToDataUrl(file, 960, 0.75);
      setRefPreview(compressed);
      setRefFileName(file.name);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to process image.');
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    const resolvedName = customerName.trim() || userProfile?.name || '';
    const resolvedEmail = contactEmail.trim() || userProfile?.email || '';
    const resolvedPhone = contactPhone.trim() || userProfile?.phone || '';

    if (resolvedName.length < 2) {
      setError('Please enter your full name.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resolvedEmail)) {
      setError('Please enter a valid contact email address.');
      return;
    }
    if (resolvedPhone.length < 7) {
      setError('Please enter a valid contact phone number.');
      return;
    }
    if (!designRequirements.trim()) {
      setError('Please describe your custom design or decoration requirements.');
      return;
    }
    if (fulfillmentType === 'delivery' && !deliveryAddress.trim()) {
      setError('Please provide a delivery address.');
      return;
    }

    const actorId = userProfile?.uid ?? 'guest';
    setSubmitting(true);
    try {
      let referenceImageId = '';
      let referenceImageUrl = '';
      if (refPreview) {
        referenceImageId = await uploadCompressedImage(
          actorId,
          'bulk_enquiry',
          refPreview,
          refFileName || 'bulk-reference.jpg'
        );
        referenceImageUrl = `imgref:${referenceImageId}`;
      }

      const res = await submitBulkEnquiry({
        customerId: actorId,
        customerName: resolvedName,
        organisationName,
        contactEmail: resolvedEmail,
        contactPhone: resolvedPhone,
        occasion,
        requiredWeight,
        quantity: Number(quantity) || 1,
        flavour,
        shape,
        designRequirements,
        brandingMessage,
        referenceImageId,
        referenceImageUrl,
        requiredDate,
        requiredTime,
        fulfillmentType,
        deliveryAddress,
        branch,
        additionalInstructions,
      });

      setDesignRequirements('');
      setBrandingMessage('');
      setAdditionalInstructions('');
      setRefPreview(null);
      setRefFileName('');
      onSubmitted(res.enquiryNumber);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not submit bulk enquiry.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/50 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <form
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="bg-white border border-[#F4C4CF] rounded-3xl max-w-2xl w-full max-h-[92vh] overflow-y-auto p-6 sm:p-8 space-y-4"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-[#E34F4D] flex items-center gap-1.5">
              <Building2 className="w-3.5 h-3.5" />
              Bulk &amp; Institutional Orders
            </p>
            <h2 className="font-display text-2xl text-[#303030]">Request a Bulk Cake Quote</h2>
            <p className="text-xs text-[#6E6E6E] mt-1">
              Ideal for corporate events, schools, churches, weddings, and festival cakes (e.g., 10–50 KG).
              Submitted separately from confirmed orders until we send a quotation and confirm.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close bulk enquiry form"
            className="p-1.5 rounded-lg hover:bg-[#FFF7F8] cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!userProfile && (
          <div className="bg-[#FFF7F8] border border-[#F4C4CF] rounded-xl p-3 text-xs text-[#4A4A4A] flex flex-wrap items-center justify-between gap-3">
            <span>
              No account needed — share your contact details and our bakery team will reply with your quote.
            </span>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequireLogin();
              }}
              className="px-3 py-1.5 bg-white border border-[#F4C4CF] text-[#E34F4D] font-semibold rounded-lg shrink-0 hover:border-[#E34F4D] cursor-pointer"
            >
              Sign In (Optional)
            </button>
          </div>
        )}

        {error && (
          <div className="bg-[#FEF2F2] border border-[#FECACA] text-[#B91C1C] text-xs rounded-xl px-3.5 py-2.5">
            {error}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <input
            type="text"
            required
            value={customerName}
            onChange={(e) => setCustomerName(e.target.value)}
            placeholder="Your Name *"
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="text"
            value={organisationName}
            onChange={(e) => setOrganisationName(e.target.value)}
            placeholder="Organisation / Company (Optional)"
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="email"
            required
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            placeholder="Contact Email *"
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="tel"
            required
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            placeholder="Contact Phone *"
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="text"
            required
            value={occasion}
            onChange={(e) => setOccasion(e.target.value)}
            placeholder="Occasion (e.g., Christmas, Annual Day) *"
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              required
              value={requiredWeight}
              onChange={(e) => setRequiredWeight(e.target.value)}
              placeholder="Weight (e.g. 25 KG) *"
              className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
            />
            <input
              type="number"
              min={1}
              max={1000}
              required
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              placeholder="Qty *"
              className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
            />
          </div>
          <input
            type="text"
            required
            value={flavour}
            onChange={(e) => setFlavour(e.target.value)}
            placeholder="Cake Flavour *"
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="text"
            required
            value={shape}
            onChange={(e) => setShape(e.target.value)}
            placeholder="Shape (e.g. Rectangular, Tiered) *"
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="date"
            required
            min={addDaysISO(1)}
            value={requiredDate}
            onChange={(e) => setRequiredDate(e.target.value)}
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <input
            type="text"
            required
            value={requiredTime}
            onChange={(e) => setRequiredTime(e.target.value)}
            placeholder="Required Time (e.g., 11:00 AM) *"
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
          <select
            value={fulfillmentType}
            onChange={(e) => setFulfillmentType(e.target.value as 'pickup' | 'delivery')}
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
          >
            <option value="delivery">Delivery</option>
            <option value="pickup">Branch Pickup</option>
          </select>
          <select
            value={branch}
            onChange={(e) => setBranch(e.target.value as BakeryBranch)}
            className="px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl bg-white"
          >
            {BAKERY_BRANCHES.map((b) => (
              <option key={b} value={b}>
                {b} Branch
              </option>
            ))}
          </select>
        </div>

        {fulfillmentType === 'delivery' && (
          <input
            type="text"
            required
            value={deliveryAddress}
            onChange={(e) => setDeliveryAddress(e.target.value)}
            placeholder="Delivery Venue / Address *"
            className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
          />
        )}

        <textarea
          rows={3}
          required
          maxLength={1000}
          value={designRequirements}
          onChange={(e) => setDesignRequirements(e.target.value)}
          placeholder="Custom design & decoration requirements (e.g., festive artwork, colour theme, icing style) *"
          className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
        />

        <input
          type="text"
          maxLength={300}
          value={brandingMessage}
          onChange={(e) => setBrandingMessage(e.target.value)}
          placeholder="Custom message or organisation branding on cake (Optional)"
          className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
        />

        <textarea
          rows={2}
          maxLength={800}
          value={additionalInstructions}
          onChange={(e) => setAdditionalInstructions(e.target.value)}
          placeholder="Additional instructions (allergens, eggless requirement, slicing, stand, etc.)"
          className="w-full px-3.5 py-2 text-sm border border-[#F4C4CF] rounded-xl"
        />

        <div className="bg-[#FFF7F8] border border-dashed border-[#F4C4CF] rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            {refPreview ? (
              <img
                src={refPreview}
                alt="Reference preview"
                className="w-16 h-16 rounded-xl object-cover border border-[#F4C4CF]"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-white border border-[#F4C4CF] flex items-center justify-center text-[#E34F4D]">
                <ImagePlus className="w-5 h-5" />
              </div>
            )}
            <div className="text-xs">
              <p className="font-semibold text-[#303030]">Reference Image (Optional)</p>
              <p className="text-[#6E6E6E]">{refFileName || 'PNG, JPG, or WebP'}</p>
            </div>
          </div>
          <label className="px-3.5 py-2 text-xs font-semibold bg-white border border-[#F4C4CF] rounded-xl hover:border-[#E34F4D] cursor-pointer">
            Upload Image
            <input type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={handleImagePick} />
          </label>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 text-xs font-semibold border border-[#F4C4CF] rounded-xl text-[#4A4A4A] cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="px-5 py-2 text-xs font-semibold bg-[#E34F4D] text-white rounded-xl hover:bg-[#c83e3c] disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit Bulk Enquiry'}
          </button>
        </div>
      </form>
    </div>
  );
}
