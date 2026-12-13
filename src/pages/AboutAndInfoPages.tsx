import { motion } from 'motion/react';
import { useStore } from '../context/StoreContext';
import { ResilientImage } from '../components/ResilientImage';
import { SocialLinksBar } from '../components/SocialLinksBar';

export function AboutPage() {
  const { siteSettings, navigate, activeStoreName } = useStore();

  return (
    <div className="bg-white text-neutral-950 pt-28 pb-24 min-h-screen">
      <div className="max-w-[1280px] mx-auto px-6 sm:px-10">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 lg:gap-16 items-center">
          <motion.div
            initial={false}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.5 }}
            className="lg:col-span-6 space-y-6"
          >
            <p className="text-[11px] tracking-[0.26em] uppercase text-neutral-500">
              {activeStoreName}
            </p>
            <h1 className="font-editorial text-4xl sm:text-5xl text-neutral-950 leading-tight">
              Get to Know {activeStoreName}
            </h1>
            <p className="text-base sm:text-lg text-neutral-800 leading-relaxed">
              {activeStoreName} is a clothing brand offering styles for women, men, girls and boys.
            </p>
            <p className="text-base text-neutral-600 leading-relaxed">
              We believe clothing is an important part of everyday expression. Our aim is to bring
              together different styles and clothing options that customers can explore, enjoy and
              make their own.
            </p>
            <p className="text-base text-neutral-600 leading-relaxed">
              Discover our collections and find clothing for different occasions, preferences and
              everyday needs.
            </p>

            <div className="pt-4 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('/shop')}
                className="px-7 py-3.5 bg-neutral-950 text-white text-xs tracking-[0.2em] uppercase hover:bg-neutral-800 transition-colors"
              >
                Explore Shop
              </button>
              <button
                type="button"
                onClick={() => navigate('/collections')}
                className="px-7 py-3.5 border border-neutral-300 text-xs tracking-[0.2em] uppercase hover:border-neutral-950 transition-colors"
              >
                View Collections
              </button>
            </div>
          </motion.div>

          <motion.div
            initial={false}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.55 }}
            className="lg:col-span-6"
          >
            <div className="aspect-[3/4] bg-neutral-100 overflow-hidden">
              <ResilientImage
                src={siteSettings.womenBannerImage}
                alt={`${activeStoreName} clothing lookbook`}
                loading="eager"
                fallbackLabel={activeStoreName}
                className="w-full h-full object-cover object-top"
              />
            </div>
          </motion.div>
        </div>
      </div>
    </div>
  );
}

export function CustomerInfoPage({
  section,
}: {
  section: 'contact' | 'faq' | 'shipping' | 'returns' | 'terms' | 'privacy';
}) {
  const { siteSettings, navigate, activeStoreName, formatFromGbp } = useStore();

  const contentMap: Record<
    typeof section,
    { kicker: string; title: string; blocks: Array<{ heading: string; body: string }> }
  > = {
    contact: {
      kicker: `${activeStoreName} Client Care`,
      title: 'Contact Us',
      blocks: [
        {
          heading: 'Retail & Order Assistance',
          body: 'For assistance with sizing, orders, or returns, sign in to your account to view live order updates or reach out through our client care channels.',
        },
        {
          heading: 'Wholesale & Trade',
          body: `Retailers and resellers looking to purchase ${activeStoreName} clothing in larger quantities can submit an enquiry directly via our dedicated Wholesale page.`,
        },
      ],
    },
    faq: {
      kicker: 'Customer Service',
      title: 'Frequently Asked Questions',
      blocks: [
        {
          heading: 'Do I need an account to place an order?',
          body: 'No. You may check out quickly as a guest or sign in with your account to access saved delivery preferences, wishlists, and order history.',
        },
        {
          heading: 'How do I select the right size?',
          body: 'Each product page includes a Size Guide covering Women, Men, Girls, and Boys garment measurements.',
        },
        {
          heading: 'Which payment methods are accepted?',
          body: 'Available payment methods are displayed transparently during checkout based on active store payment configuration.',
        },
      ],
    },
    shipping: {
      kicker: 'Customer Service',
      title: 'Shipping & Delivery',
      blocks: [
        {
          heading: 'Standard Delivery',
          body: `Standard delivery is ${formatFromGbp(siteSettings.standardShippingRate)} and complimentary on orders of ${formatFromGbp(siteSettings.freeShippingThreshold)} or more.`,
        },
        {
          heading: 'Express Courier',
          body: `Express courier delivery is available at ${formatFromGbp(siteSettings.expressShippingRate)} for priority dispatch.`,
        },
      ],
    },
    returns: {
      kicker: 'Customer Service',
      title: 'Returns & Exchanges',
      blocks: [
        {
          heading: 'Return Eligibility',
          body: 'Unworn items in their original condition with tags attached may be returned within 14 days of delivery.',
        },
        {
          heading: 'Order Reference',
          body: `Please have your ${activeStoreName} order number ready when requesting a return or size exchange.`,
        },
      ],
    },
    terms: {
      kicker: 'Legal',
      title: 'Terms & Conditions',
      blocks: [
        {
          heading: 'Orders & Availability',
          body: 'All orders are subject to item availability and payment verification. Prices are displayed clearly at checkout prior to order confirmation.',
        },
        {
          heading: 'Wholesale Arrangements',
          body: 'Wholesale purchasing arrangements are handled separately through our Business Enquiries process.',
        },
      ],
    },
    privacy: {
      kicker: 'Legal',
      title: 'Privacy Policy',
      blocks: [
        {
          heading: 'Customer Information',
          body: 'Delivery details and contact information are used solely to process orders, provide customer service, and send updates if you choose to subscribe.',
        },
        {
          heading: 'Account Security',
          body: 'Customer profile details are isolated and accessible only to your authenticated account and authorized store administration.',
        },
      ],
    },
  };

  const docData = contentMap[section];

  return (
    <div className="bg-white text-neutral-950 pt-28 pb-24 min-h-screen">
      <div className="max-w-[820px] mx-auto px-6 sm:px-10">
        <p className="text-[11px] tracking-[0.24em] uppercase text-neutral-500 mb-3">
          {docData.kicker}
        </p>
        <h1 className="font-editorial text-4xl sm:text-5xl text-neutral-950 pb-6 border-b border-neutral-200 mb-10">
          {docData.title}
        </h1>

        <div className="space-y-8">
          {docData.blocks.map((block, idx) => (
            <motion.section
              key={block.heading}
              initial={{ opacity: 0.92, y: 14 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 'some' }}
              transition={{ duration: 0.42, delay: idx * 0.05 }}
              className="space-y-2"
            >
              <h2 className="font-editorial text-2xl text-neutral-950">{block.heading}</h2>
              <p className="text-sm sm:text-base text-neutral-600 leading-relaxed">{block.body}</p>
            </motion.section>
          ))}
        </div>

        {section === 'contact' && (
          <motion.section
            initial={{ opacity: 0.92, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.45 }}
            className="mt-12 pt-10 border-t border-neutral-200 space-y-5"
          >
            <div>
              <p className="text-[11px] tracking-[0.22em] uppercase text-neutral-500 mb-1.5">
                Social Media &amp; Community
              </p>
              <h2 className="font-editorial text-3xl text-neutral-950">Connect With {activeStoreName}</h2>
            </div>
            <SocialLinksBar variant="grid" />
          </motion.section>
        )}

        <div className="mt-12 pt-8 border-t border-neutral-200 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={() => navigate('/shop')}
            className="px-6 py-3 bg-neutral-950 text-white text-xs tracking-[0.18em] uppercase"
          >
            Continue Shopping
          </button>
          {section === 'contact' && (
            <button
              type="button"
              onClick={() => navigate('/wholesale')}
              className="px-6 py-3 border border-neutral-300 text-xs tracking-[0.18em] uppercase hover:border-neutral-950"
            >
              Wholesale Enquiries
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
