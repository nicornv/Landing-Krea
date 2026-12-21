import { useMemo, useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import {
  CATEGORIAS,
  CATEGORIA_LABELS,
  PRODUCTOS,
  type Product,
} from '../data/kreaData';
import { useDrivePhotos } from '../hooks/useDrivePhotos';
import { interleaveByTone, type PhotoTone } from '../lib/photoTone';
import { cn, EDITORIAL_EASE } from '../lib/utils';
import { CoverflowCarousel, type CoverflowSlide } from './ui/coverflow-carousel';

interface CatalogSectionProps {
  onSelectProduct: (product: Product) => void;
}

function inferDriveCategory(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('maqueta') || lower.includes('volumetr')) return 'maquetas';
  if (
    lower.includes('navid') ||
    lower.includes('snoopy') ||
    lower.includes('grinch') ||
    lower.includes('gnomo') ||
    lower.includes('árbol') ||
    lower.includes('arbol')
  ) {
    return 'especial navidad';
  }
  if (
    lower.includes('soporte') ||
    lower.includes('organizador') ||
    lower.includes('joystick') ||
    lower.includes('auricular')
  ) {
    return 'funcionales y accesorios';
  }
  if (
    lower.includes('maceta') ||
    lower.includes('lámpara') ||
    lower.includes('lampara') ||
    lower.includes('jarrón') ||
    lower.includes('jarron')
  ) {
    return 'decoración y diseño';
  }
  if (lower.includes('celos') || lower.includes('moldura')) return 'elementos arquitectónicos';
  return 'prototipos a medida';
}

function MinimalGeometryFallback({ isOrange }: { isOrange: boolean }) {
  return (
    <div className="flex h-full w-full items-center justify-center p-8">
      <svg
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
        className={cn(
          'h-24 w-24',
          isOrange ? 'text-white/90' : 'text-krea-tinta/80'
        )}
      >
        <polygon
          points="60,14 102,38 102,84 60,108 18,84 18,38"
          stroke="currentColor"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />
        <polygon
          points="60,28 88,44 88,76 60,92 32,76 32,44"
          stroke={isOrange ? '#FFFFFF' : '#D8522E'}
          strokeWidth="1.5"
          fill={isOrange ? 'rgba(255,255,255,0.12)' : 'rgba(216,82,46,0.08)'}
        />
        <path
          d="M60 14V61M60 61L102 38M60 61L18 38M60 61V108"
          stroke="currentColor"
          strokeWidth="1"
          strokeOpacity="0.3"
          strokeDasharray="3 3"
        />
      </svg>
    </div>
  );
}

export function CatalogSection({ onSelectProduct }: CatalogSectionProps) {
  const [activeCategory, setActiveCategory] = useState<string>('todo');
  const { photos: drivePhotos } = useDrivePhotos();
  const prefersReduced = useReducedMotion();

  // Combine live Google Drive stock photos + local studio stock photos, strictly alternating white <-> orange
  const allProducts = useMemo<Product[]>(() => {
    const driveProducts: Product[] = drivePhotos.map((photo) => ({
      id: `drive-${photo.id}`,
      nombre: photo.name,
      categoria: inferDriveCategory(photo.name),
      material: 'PLA',
      medidas: 'A medida',
      descripcion:
        'Pieza del stock de KREA 3D Estudio. Consultanos para personalizar material, color y escala.',
      imagen: photo.url,
      fallbackImagen: photo.fallbackUrl,
      tone: photo.tone,
      destacado: true,
    }));

    const photographed = [...driveProducts, ...PRODUCTOS.filter((p) => Boolean(p.imagen))].map(
      (p) => ({
        ...p,
        tone: (p.tone ?? 'white') as PhotoTone,
      })
    );

    const interleavedPhotos = interleaveByTone(photographed, 'white');
    const withoutPhoto = PRODUCTOS.filter((p) => !p.imagen);

    return [...interleavedPhotos, ...withoutPhoto];
  }, [drivePhotos]);

  // Prioritize real photographed items; only fall back to non-photo items if a filtered category has 0 photos yet
  const filteredProducts = useMemo(() => {
    const inCategory =
      activeCategory === 'todo'
        ? allProducts
        : allProducts.filter((p) => p.categoria === activeCategory);

    const photographed = inCategory
      .filter((p) => Boolean(p.imagen))
      .map((p) => ({ ...p, tone: (p.tone ?? 'white') as PhotoTone }));

    if (photographed.length > 0) {
      return interleaveByTone(photographed, 'white');
    }

    return inCategory;
  }, [activeCategory, allProducts]);

  const slides = useMemo<CoverflowSlide[]>(() => {
    return filteredProducts.map((product) => ({
      id: product.id,
      title: product.nombre,
      subtitle: `${product.material} · ${CATEGORIA_LABELS[product.categoria] ?? product.categoria}`,
      image: product.imagen || undefined,
      fallbackImage: product.fallbackImagen,
      alt: product.nombre,
      renderFallback: product.imagen
        ? undefined
        : (isOrange) => <MinimalGeometryFallback isOrange={isOrange} />,
    }));
  }, [filteredProducts]);

  const handleSelectActive = (_slide: CoverflowSlide, index: number) => {
    const product = filteredProducts[index];
    if (product) {
      onSelectProduct(product);
    }
  };

  return (
    <section
      id="catalogo"
      className="relative overflow-x-hidden bg-krea-dark-bg dark-ambient-glow py-20 sm:py-32 text-white"
    >
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-12">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <motion.h2
            initial={prefersReduced ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.6, ease: EDITORIAL_EASE }}
            className="font-display text-[clamp(2rem,4.4vw,3.5rem)] font-light leading-[1.05] tracking-[-0.04em] text-white"
          >
            Piezas <span className="font-medium">destacadas</span>
          </motion.h2>

          <div
            role="tablist"
            aria-label="Categorías de catálogo"
            className="mobile-touch-scroll no-scrollbar flex items-center gap-1 overflow-x-auto pb-1"
          >
            {CATEGORIAS.map((cat) => {
              const isActive = activeCategory === cat;
              return (
                <button
                  key={cat}
                  role="tab"
                  type="button"
                  aria-selected={isActive}
                  onClick={() => setActiveCategory(cat)}
                  className={cn(
                    'relative shrink-0 rounded-lg px-3.5 py-1.5 text-[13.5px] font-light transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-krea-accent',
                    isActive ? 'text-white font-normal' : 'text-white/55 hover:text-white'
                  )}
                >
                  {isActive && (
                    <motion.span
                      layoutId="activeCatalogTab"
                      transition={{ type: 'spring', stiffness: 360, damping: 32 }}
                      className="absolute inset-0 rounded-lg bg-krea-accent"
                    />
                  )}
                  <span className="relative z-10">{CATEGORIA_LABELS[cat] ?? cat}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* 3D Perspective Coverflow Carousel */}
      <div className="mt-6 sm:mt-8">
        <CoverflowCarousel
          slides={slides}
          cardWidth="clamp(220px, 22vw, 300px)"
          rotate={38}
          depth={0.55}
          perspective={3.2}
          loop={slides.length > 3}
          autoPlayMs={3800}
          showCaption={true}
          showNavigation={false}
          showPagination={false}
          onSelectActive={handleSelectActive}
        />
      </div>
    </section>
  );
}
