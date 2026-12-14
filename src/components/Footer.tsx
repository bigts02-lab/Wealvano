import { useState } from 'react';
import { doc, serverTimestamp, setDoc } from 'firebase/firestore';
import { ArrowRight } from 'lucide-react';
import { db, handleFirestoreError, OperationType } from '../firebase';
import { useStore } from '../context/StoreContext';
import { BrandMark } from './BrandMark';
import { SocialLinksBar } from './SocialLinksBar';
import { StoreRegionPicker } from './StoreRegionPicker';

export function Footer() {
  const { navigate, showToast, isAdmin, activeStoreName, activeCategories, consent, route } = useStore();
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [subscribedMessage, setSubscribedMessage] = useState<string | null>(null);

  const hasDockedConsent = consent === 'pending' && !route.startsWith('/admin');

  const handleSubscribe = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = email.trim().toLowerCase();
    if (!cleaned || !cleaned.includes('@') || !cleaned.includes('.')) {
      showToast('Please enter a valid email address');
      return;
    }

    setSubmitting(true);
    const subscriberId = cleaned.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120);
    try {
      await setDoc(doc(db, 'newsletterSubscribers', subscriberId), {
        email: cleaned,
        status: 'subscribed',
        createdAt: serverTimestamp(),
      });
      setSubscribedMessage(`Thank you for subscribing to ${activeStoreName}.`);
      setEmail('');
      showToast(`Subscribed to ${activeStoreName} updates`);
    } catch (err) {
      handleFirestoreError(err, OperationType.WRITE, 'newsletterSubscribers');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <footer className="bg-neutral-950 text-neutral-100 border-t border-neutral-800">
      <div
        className={`max-w-[1440px] mx-auto px-6 sm:px-10 pt-16 sm:pt-20 ${
          hasDockedConsent ? 'pb-36 sm:pb-28' : 'pb-16 sm:pb-20'
        }`}
      >
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 pb-14 border-b border-neutral-800">
          {/* Brand & Newsletter */}
          <div className="lg:col-span-4 space-y-6">
            <BrandMark inverted showEmblem />
            <p className="text-sm text-neutral-400 leading-relaxed max-w-sm">
              Contemporary fashion and clothing for every wardrobe and daily occasion.
            </p>

            <div className="pt-2">
              <p className="text-[11px] tracking-[0.2em] uppercase text-neutral-300 mb-3">
                Newsletter
              </p>
              <form onSubmit={handleSubscribe} className="flex border-b border-neutral-700 focus-within:border-white transition-colors">
                <label htmlFor="footer-newsletter-email" className="sr-only">
                  Email address for newsletter
                </label>
                <input
                  id="footer-newsletter-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Enter your email address"
                  className="w-full bg-transparent py-2.5 text-sm text-white placeholder:text-neutral-500 outline-none"
                />
                <button
                  type="submit"
                  disabled={submitting}
                  aria-label="Subscribe to newsletter"
                  className="px-3 text-neutral-300 hover:text-white transition-colors disabled:opacity-50"
                >
                  <ArrowRight className="w-4 h-4" strokeWidth={1.5} />
                </button>
              </form>
              {subscribedMessage && (
                <p className="text-xs text-neutral-300 mt-2">{subscribedMessage}</p>
              )}
            </div>
          </div>

          {/* 4 Navigation Columns */}
          <div className="lg:col-span-8 grid grid-cols-2 sm:grid-cols-4 gap-8">
            <div>
              <h3 className="font-sans text-[11px] font-semibold tracking-[0.2em] uppercase text-neutral-400 mb-4">
                Shop
              </h3>
              <ul className="space-y-2.5 text-sm text-neutral-300">
                {[
                  { label: 'Shop All', to: '/shop' },
                  ...activeCategories.slice(0, 6).map((cat) => ({
                    label: cat.label,
                    to: `/shop?category=${encodeURIComponent(cat.key)}`,
                  })),
                  { label: 'New Arrivals', to: '/shop?category=new' },
                ].map((item) => (
                  <li key={item.to}>
                    <button
                      type="button"
                      onClick={() => navigate(item.to)}
                      className="hover:text-white transition-colors text-left"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-[11px] font-semibold tracking-[0.2em] uppercase text-neutral-400 mb-4">
                {activeStoreName}
              </h3>
              <ul className="space-y-2.5 text-sm text-neutral-300">
                {[
                  { label: 'About Us', to: '/about' },
                  { label: 'Our Collections', to: '/collections' },
                  { label: 'Contact Us', to: '/contact' },
                ].map((item) => (
                  <li key={item.label}>
                    <button
                      type="button"
                      onClick={() => navigate(item.to)}
                      className="hover:text-white transition-colors text-left"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-[11px] font-semibold tracking-[0.2em] uppercase text-neutral-400 mb-4">
                Customer Service
              </h3>
              <ul className="space-y-2.5 text-sm text-neutral-300">
                {[
                  { label: 'FAQs', to: '/faq' },
                  { label: 'Shipping', to: '/shipping' },
                  { label: 'Returns', to: '/returns' },
                  { label: 'Terms & Conditions', to: '/terms' },
                  { label: 'Privacy Policy', to: '/privacy' },
                ].map((item) => (
                  <li key={item.label}>
                    <button
                      type="button"
                      onClick={() => navigate(item.to)}
                      className="hover:text-white transition-colors text-left"
                    >
                      {item.label}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="font-sans text-[11px] font-semibold tracking-[0.2em] uppercase text-neutral-400 mb-4">
                Business
              </h3>
              <ul className="space-y-2.5 text-sm text-neutral-300">
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/wholesale')}
                    className="hover:text-white transition-colors text-left"
                  >
                    Wholesale
                  </button>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => navigate('/wholesale')}
                    className="hover:text-white transition-colors text-left"
                  >
                    Business Enquiries
                  </button>
                </li>
                {isAdmin && (
                  <li>
                    <button
                      type="button"
                      onClick={() => navigate('/admin')}
                      className="hover:text-white transition-colors text-left text-neutral-400"
                    >
                      Admin Dashboard
                    </button>
                  </li>
                )}
              </ul>
            </div>
          </div>
        </div>

        {/* Bottom Copyright, Store Selector & Dynamic Social Links */}
        <div className="pt-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-5 text-xs text-neutral-500">
          <div className="flex flex-col sm:flex-row sm:items-center gap-4">
            <p>© {new Date().getFullYear()} {activeStoreName}. All rights reserved.</p>
            <StoreRegionPicker variant="dark" compact />
          </div>
          <SocialLinksBar variant="dark" />
        </div>
      </div>
    </footer>
  );
}
