import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { Check } from 'lucide-react';
import { subscribeDmToast } from '../lib/instagramDm';
import { EDITORIAL_EASE } from '../lib/utils';

export function InstagramDmToast() {
  const [message, setMessage] = useState<string | null>(null);
  const timerRef = useRef<number | null>(null);
  const prefersReduced = useReducedMotion();

  useEffect(() => {
    const unsubscribe = subscribeDmToast((text) => {
      setMessage(text);
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
      timerRef.current = window.setTimeout(() => {
        setMessage(null);
        timerRef.current = null;
      }, 2500);
    });

    return () => {
      unsubscribe();
      if (timerRef.current) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-0 bottom-6 z-[100] flex justify-center px-4"
    >
      <AnimatePresence>
        {message && (
          <motion.div
            key="dm-toast"
            role="status"
            initial={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={prefersReduced ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
            className="inline-flex items-center gap-2.5 rounded-lg border border-white/12 bg-[#111113]/95 px-4 py-2.5 text-[13.5px] font-light text-white shadow-[0_18px_42px_-12px_rgba(0,0,0,0.45)] backdrop-blur-md"
          >
            <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-krea-accent/20 text-krea-accent">
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>{message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
