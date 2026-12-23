import { lazy, Suspense, useEffect } from 'react';
import { MotionConfig } from 'framer-motion';
import Lenis from 'lenis';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { EditorialStatement } from './components/EditorialStatement';
import { GalleryWall } from './components/GalleryWall';
import { CatalogSection } from './components/CatalogSection';
import { ManifestoSection } from './components/ManifestoSection';
import { ContactCTA } from './components/ContactCTA';
import { TraditionalFooter } from './components/TraditionalFooter';
import { InstagramDmToast } from './components/InstagramDmToast';

const Prototype3DSection = lazy(() =>
  import('./components/Prototype3DSection').then((m) => ({ default: m.Prototype3DSection }))
);

export function App() {

  // Smooth editorial Lenis scroll synchronized with RAF (respects prefers-reduced-motion)
  useEffect(() => {
    const prefersReduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced) return;

    const lenis = new Lenis({
      duration: 1.1,
      easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
      smoothWheel: true,
      touchMultiplier: 1.4,
    });

    let rafId = 0;
    const raf = (time: number) => {
      lenis.raf(time);
      rafId = requestAnimationFrame(raf);
    };
    rafId = requestAnimationFrame(raf);

    const handleAnchorClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest('a[href^="#"]');
      if (!target) return;
      const href = target.getAttribute('href');
      if (!href || href === '#') return;
      const dest = document.querySelector(href);
      if (dest instanceof HTMLElement) {
        e.preventDefault();
        lenis.scrollTo(dest, { offset: -64 });
      }
    };
    document.addEventListener('click', handleAnchorClick);

    return () => {
      document.removeEventListener('click', handleAnchorClick);
      cancelAnimationFrame(rafId);
      lenis.destroy();
    };
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <div className="min-h-screen flex flex-col bg-krea-light-bg text-krea-tinta">
        <Navbar />

        <main className="flex-1">
          <Hero />
          <EditorialStatement />
          <GalleryWall />
          <CatalogSection />
          <ManifestoSection />
          <Suspense
            fallback={
              <section id="prototipo-3d" className="bg-white pt-24 pb-24 sm:pt-32">
                <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-12">
                  <div className="h-[520px] w-full rounded-xl bg-[#111113]/95" />
                </div>
              </section>
            }
          >
            <Prototype3DSection />
          </Suspense>
          <ContactCTA />
        </main>

        <TraditionalFooter />
        <InstagramDmToast />
      </div>
    </MotionConfig>
  );
}

export default App;
