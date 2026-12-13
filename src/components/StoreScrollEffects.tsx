import { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';
import { AnimatePresence, motion, useScroll, useSpring } from 'motion/react';

export function StoreScrollEffects({
  isAdminRoute,
  consentPending = false,
}: {
  isAdminRoute: boolean;
  consentPending?: boolean;
}) {
  const { scrollYProgress } = useScroll();
  const scaleX = useSpring(scrollYProgress, {
    stiffness: 220,
    damping: 34,
    restDelta: 0.001,
  });

  const [showBackTop, setShowBackTop] = useState(false);

  useEffect(() => {
    const onScroll = () => {
      setShowBackTop(window.scrollY > 520);
    };
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (isAdminRoute) return null;

  return (
    <>
      <motion.div
        aria-hidden="true"
        data-testid="scroll-progress-bar"
        style={{ scaleX }}
        className="fixed top-0 left-0 right-0 h-[2px] bg-neutral-950 dark:bg-white origin-left z-50 pointer-events-none"
      />

      <AnimatePresence>
        {showBackTop && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 10 }}
            transition={{ duration: 0.22 }}
            onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
            aria-label="Scroll back to top"
            className={`fixed right-5 z-40 w-10 h-10 bg-neutral-950 text-white border border-white/20 flex items-center justify-center shadow-lg hover:bg-neutral-800 transition-colors ${
              consentPending ? 'bottom-44 sm:bottom-48' : 'bottom-5'
            }`}
          >
            <ArrowUp className="w-4 h-4" strokeWidth={1.5} />
          </motion.button>
        )}
      </AnimatePresence>
    </>
  );
}
