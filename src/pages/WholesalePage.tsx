import { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { CheckCircle2 } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useStore } from '../context/StoreContext';

export function WholesalePage() {
  const { showToast, activeStoreName } = useStore();
  const [form, setForm] = useState({
    fullName: '',
    businessName: '',
    email: '',
    phone: '',
    country: '',
    businessType: 'Retail Boutique',
    productsOfInterest: '',
    estimatedQuantity: '',
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (
      !form.fullName.trim() ||
      !form.businessName.trim() ||
      !form.email.trim() ||
      !form.phone.trim() ||
      !form.country.trim() ||
      !form.productsOfInterest.trim() ||
      !form.estimatedQuantity.trim() ||
      form.message.trim().length < 5
    ) {
      setErrorMsg('Please complete all required wholesale enquiry fields.');
      return;
    }

    setSubmitting(true);
    const id = `whs-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    try {
      await setDoc(doc(db, 'wholesaleEnquiries', id), {
        fullName: form.fullName.trim(),
        businessName: form.businessName.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        country: form.country.trim(),
        businessType: form.businessType.trim(),
        productsOfInterest: form.productsOfInterest.trim(),
        estimatedQuantity: form.estimatedQuantity.trim(),
        message: form.message.trim(),
        status: 'new',
        createdAt: serverTimestamp(),
      });
      setSubmitted(true);
      showToast('Wholesale enquiry submitted');
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, 'wholesaleEnquiries');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white text-neutral-950 pt-28 pb-24 min-h-screen">
      <div className="max-w-[1160px] mx-auto px-6 sm:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16">
          <div className="lg:col-span-5 space-y-6">
            <p className="text-[11px] tracking-[0.24em] uppercase text-neutral-500">
              {activeStoreName} Business
            </p>
            <h1 className="font-editorial text-4xl sm:text-5xl text-neutral-950 leading-tight">
              Wholesale Enquiries
            </h1>
            <p className="text-base text-neutral-600 leading-relaxed">
              Are you a retailer, reseller or clothing business interested in purchasing clothing
              in larger quantities?
            </p>
            <p className="text-sm text-neutral-600 leading-relaxed">
              We welcome business enquiries and would be happy to discuss available products,
              quantities and purchasing arrangements.
            </p>

            <div className="pt-6 border-t border-neutral-200 space-y-3 text-sm text-neutral-700">
              <p className="text-xs tracking-[0.18em] uppercase text-neutral-500">
                Available Collections
              </p>
              <p>Women · Men · Girls · Boys</p>
            </div>
          </div>

          <div className="lg:col-span-7">
            {submitted ? (
              <div className="border border-neutral-200 bg-[#FAFAFA] p-8 sm:p-10 space-y-4">
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="w-6 h-6 text-neutral-950" strokeWidth={1.5} />
                  <h2 className="font-editorial text-3xl">Enquiry Received</h2>
                </div>
                <p className="text-sm text-neutral-600 leading-relaxed">
                  Thank you for contacting {activeStoreName} regarding wholesale opportunities for{' '}
                  <span className="font-medium text-neutral-950">{form.businessName}</span>. Our
                  team will review your enquiry and follow up at{' '}
                  <span className="font-medium text-neutral-950">{form.email}</span>.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubmitted(false);
                    setForm({
                      fullName: '',
                      businessName: '',
                      email: '',
                      phone: '',
                      country: '',
                      businessType: 'Retail Boutique',
                      productsOfInterest: '',
                      estimatedQuantity: '',
                      message: '',
                    });
                  }}
                  className="px-6 py-3 border border-neutral-950 text-xs tracking-[0.18em] uppercase hover:bg-neutral-950 hover:text-white transition-colors"
                >
                  Submit Another Enquiry
                </button>
              </div>
            ) : (
              <form
                onSubmit={handleSubmit}
                className="border border-neutral-200 p-6 sm:p-10 space-y-5"
              >
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="whs-fullname" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Full Name
                    </label>
                    <input
                      id="whs-fullname"
                      type="text"
                      required
                      value={form.fullName}
                      onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="whs-business" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Business Name
                    </label>
                    <input
                      id="whs-business"
                      type="text"
                      required
                      value={form.businessName}
                      onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="whs-email" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Email
                    </label>
                    <input
                      id="whs-email"
                      type="email"
                      required
                      value={form.email}
                      onChange={(e) => setForm({ ...form, email: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="whs-phone" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Phone Number
                    </label>
                    <input
                      id="whs-phone"
                      type="tel"
                      required
                      value={form.phone}
                      onChange={(e) => setForm({ ...form, phone: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="whs-country" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Country
                    </label>
                    <input
                      id="whs-country"
                      type="text"
                      required
                      value={form.country}
                      onChange={(e) => setForm({ ...form, country: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="whs-type" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Business Type
                    </label>
                    <select
                      id="whs-type"
                      value={form.businessType}
                      onChange={(e) => setForm({ ...form, businessType: e.target.value })}
                      className="w-full border border-neutral-300 bg-white px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    >
                      <option value="Retail Boutique">Retail Boutique</option>
                      <option value="Department Store">Department Store</option>
                      <option value="Online Retailer">Online Retailer</option>
                      <option value="Distributor">Distributor</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="whs-products" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Products of Interest
                    </label>
                    <input
                      id="whs-products"
                      type="text"
                      required
                      placeholder="e.g. Women Tailoring, Boys Outerwear"
                      value={form.productsOfInterest}
                      onChange={(e) => setForm({ ...form, productsOfInterest: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label htmlFor="whs-qty" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                      Estimated Quantity
                    </label>
                    <input
                      id="whs-qty"
                      type="text"
                      required
                      placeholder="e.g. 50–150 units"
                      value={form.estimatedQuantity}
                      onChange={(e) => setForm({ ...form, estimatedQuantity: e.target.value })}
                      className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                </div>

                <div>
                  <label htmlFor="whs-message" className="block text-xs tracking-[0.14em] uppercase text-neutral-600 mb-1.5">
                    Message
                  </label>
                  <textarea
                    id="whs-message"
                    rows={4}
                    required
                    value={form.message}
                    onChange={(e) => setForm({ ...form, message: e.target.value })}
                    className="w-full border border-neutral-300 px-3.5 py-3 text-sm outline-none focus:border-neutral-950"
                  />
                </div>

                {errorMsg && (
                  <p role="alert" className="text-sm text-red-700">
                    {errorMsg}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-4 bg-neutral-950 text-white text-xs font-medium tracking-[0.2em] uppercase hover:bg-neutral-800 transition-colors disabled:opacity-50"
                >
                  {submitting ? 'Submitting Enquiry...' : 'Submit Enquiry'}
                </button>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
