import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Menu, X } from 'lucide-react';
import { NEGOCIO } from '../data/kreaData';
import { openInstagramDM } from '../lib/instagramDm';
import { cn, EDITORIAL_EASE } from '../lib/utils';

const NAV_LINKS = [
  { label: 'Catálogo', href: '#catalogo' },
  { label: 'Proceso', href: '#proceso' },
  { label: 'Prototipo 3D', href: '#prototipo-3d' },
  { label: 'Nosotros', href: '#nosotros' },
];

export function Navbar() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 24);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  return (
    <header
      className={cn(
        'fixed inset-x-0 top-0 z-50 transition-all duration-300',
        scrolled
          ? 'bg-white/90 backdrop-blur-md shadow-[0_1px_0_rgba(14,14,14,0.06)]'
          : 'bg-transparent'
      )}
    >
      <div className="mx-auto flex h-[74px] max-w-[1320px] items-center justify-between px-5 sm:px-8 lg:px-12">
        <a
          href="#top"
          className="group inline-flex items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-krea-accent rounded-md"
          aria-label="KREA 3D Estudio — Inicio"
        >
          <img
            src="./img/logo-krea.png"
            alt="KREA 3D Estudio"
            className="h-6 w-auto object-contain transition-opacity duration-200 group-hover:opacity-85"
          />
        </a>

        <nav aria-label="Navegación principal" className="hidden md:flex items-center gap-8">
          {NAV_LINKS.map((link) => (
            <a
              key={link.href}
              href={link.href}
              className="text-[14px] font-light tracking-[-0.01em] text-krea-tinta/65 transition-colors duration-200 hover:text-krea-tinta"
            >
              {link.label}
            </a>
          ))}
        </nav>

        <div className="flex items-center gap-3">
          <a
            href="#contacto"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-krea-dark-surface px-4 py-2 text-[13.5px] font-normal text-white transition-colors duration-200 hover:bg-krea-accent"
          >
            <span>Contacto</span>
            <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
          </a>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Cerrar menú' : 'Abrir menú'}
            aria-expanded={mobileOpen}
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-krea-tinta/12 bg-white/90 text-krea-tinta md:hidden transition-colors hover:bg-krea-light-surface"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.24, ease: EDITORIAL_EASE }}
            className="border-t border-krea-tinta/8 bg-white/95 backdrop-blur-xl px-6 pb-6 pt-3 shadow-contact md:hidden"
          >
            <nav className="flex flex-col gap-0.5" aria-label="Navegación móvil">
              {NAV_LINKS.map((link) => (
                <a
                  key={link.href}
                  href={link.href}
                  onClick={() => setMobileOpen(false)}
                  className="flex items-center justify-between rounded-lg px-3 py-3 text-[16px] font-light text-krea-tinta transition-colors hover:bg-krea-light-surface"
                >
                  <span>{link.label}</span>
                  <ArrowUpRight className="h-4 w-4 text-krea-tinta/35" />
                </a>
              ))}
            </nav>

            <div className="mt-4 pt-4 border-t border-krea-tinta/8">
              <a
                href={NEGOCIO.link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  setMobileOpen(false);
                  openInstagramDM(e);
                }}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-krea-accent px-5 py-3 text-[14.5px] font-normal text-white transition-colors hover:bg-krea-accent-dark"
              >
                <span>Cotizar por Instagram</span>
                <ArrowUpRight className="h-4 w-4" />
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
