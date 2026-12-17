import { useEffect, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import Lenis from 'lenis';
import { Navbar } from './components/Navbar';
import { Hero } from './components/Hero';
import { EditorialStatement } from './components/EditorialStatement';
import { GalleryWall } from './components/GalleryWall';
import { CatalogSection } from './components/CatalogSection';
import { ManifestoSection } from './components/ManifestoSection';
import { Prototype3DSection } from './components/Prototype3DSection';
import { ContactCTA } from './components/ContactCTA';
import { TraditionalFooter } from './components/TraditionalFooter';
import { ProductModal } from './components/ProductModal';
import type { Product } from './data/kreaData';

export function App() {
  const [selectedProduct, setSelectedProduct] = useState<Product | null>(null);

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
          <CatalogSection onSelectProduct={setSelectedProduct} />
          <ManifestoSection />
          <Prototype3DSection />
          <ContactCTA />
        </main>

        <TraditionalFooter />

        <ProductModal
          product={selectedProduct}
          onClose={() => setSelectedProduct(null)}
        />
      </div>
    </MotionConfig>
  );
}

export default App;
