import { useEffect, useMemo, useRef, useState } from 'react';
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

function inferDriveCategory(name: string): string {
  const lower = name.toLowerCase();
  if (lower.includes('maqueta') || lower.includes('volumetr')) return 'maquetas';
  if (lower.includes('navid') || lower.includes('snoopy') || lower.includes('grinch') || lower.includes('gnomo') || lower.includes('árbol') || lower.includes('arbol')) {
    return 'especial navidad';
  }
  if (lower.includes('soporte') || lower.includes('organizador') || lower.includes('joystick') || lower.includes('auricular')) {
    return 'funcionales y accesorios';
  }
  if (lower.includes('maceta') || lower.includes('lámpara') || lower.includes('lampara') || lower.includes('jarrón') || lower.includes('jarron')) {
    return 'decoración y diseño';
  }
  if (lower.includes('celos') || lower.includes('moldura')) return 'elementos arquitectónicos';
  return 'prototipos a medida';
}

interface CatalogSectionProps {
  onSelectProduct: (product: Product) => void;
}

const BASE_SPEED_PX_PER_SEC = 54;
const HOVER_SPEED_RATIO = 0.27; // Smoothly slows to ~27% on hover without stopping

function useIsMobileViewport(): boolean {
  const [isMobile, setIsMobile] = useState<boolean>(() =>
    typeof window !== 'undefined'
      ? window.matchMedia('(max-width: 767px)').matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia('(max-width: 767px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  return isMobile;
}

function MinimalGeometryPlaceholder({ isOrange }: { isOrange: boolean }) {
  return (
    <div className="flex h-full w-full items-center justify-center p-8">
      <svg
        viewBox="0 0 120 120"
        fill="none"
        aria-hidden="true"
        className={cn(
          'h-24 w-24 transition-transform duration-500 ease-out group-hover:-rotate-6 group-hover:scale-105',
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
  const [isDragging, setIsDragging] = useState(false);
  const { photos: drivePhotos } = useDrivePhotos();
  const isMobile = useIsMobileViewport();

  const trackRef = useRef<HTMLDivElement>(null);
  const mobileTrackRef = useRef<HTMLDivElement>(null);
  const firstHalfRef = useRef<HTMLDivElement>(null);
  const isHoveredRef = useRef(false);
  const prefersReduced = useReducedMotion();

  const motionStateRef = useRef({
    pos: 0,
    currentSpeed: BASE_SPEED_PX_PER_SEC,
    inertiaVel: 0,
    isDragging: false,
    startX: 0,
    startPos: 0,
    lastX: 0,
    lastTime: 0,
    moved: false,
  });

  // Merge live Google Drive stock photos + local stock, strictly alternating white <-> orange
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
      tone: photo.tone,
      destacado: true,
    }));

    const withPhoto = [...driveProducts, ...PRODUCTOS.filter((p) => Boolean(p.imagen))].map(
      (p) => ({
        ...p,
        tone: (p.tone ?? 'white') as PhotoTone,
      })
    );

    const interleavedPhotos = interleaveByTone(withPhoto, 'white');
    const withoutPhoto = PRODUCTOS.filter((p) => !p.imagen);

    return [...interleavedPhotos, ...withoutPhoto];
  }, [drivePhotos]);

  const filteredProducts = useMemo(() => {
    const list =
      activeCategory === 'todo'
        ? allProducts
        : allProducts.filter((p) => p.categoria === activeCategory);

    // Maintain strict white <-> orange photo alternation inside every filtered tab too
    const photos = list
      .filter((p) => Boolean(p.imagen))
      .map((p) => ({ ...p, tone: (p.tone ?? 'white') as PhotoTone }));
    const blueprints = list.filter((p) => !p.imagen);

    return [...interleaveByTone(photos, 'white'), ...blueprints];
  }, [activeCategory, allProducts]);

  // Reset mobile horizontal scroll to start instantaneously when category changes
  useEffect(() => {
    if (!isMobile) return;
    const el = mobileTrackRef.current;
    if (!el) return;
    el.scrollLeft = 0;
    const raf = requestAnimationFrame(() => {
      if (mobileTrackRef.current) {
        mobileTrackRef.current.scrollLeft = 0;
      }
    });
    return () => cancelAnimationFrame(raf);
  }, [activeCategory, isMobile]);

  // Desktop-only seamless half-loop (even length so white/orange alternation never breaks)
  const halfLoopItems = useMemo(() => {
    if (filteredProducts.length === 0) return [];
    let copies = Math.max(1, Math.ceil(8 / filteredProducts.length));
    if ((filteredProducts.length * copies) % 2 !== 0) {
      copies *= 2;
    }
    const items: Product[] = [];
    for (let c = 0; c < copies; c++) {
      items.push(...filteredProducts);
    }
    return items;
  }, [filteredProducts]);

  // Desktop-only continuous RAF auto-scroll + smooth hover slowdown + seamless infinite wrap
  useEffect(() => {
    if (isMobile) return;
    const track = trackRef.current;
    if (!track) return;

    const state = motionStateRef.current;
    state.pos = 0;
    state.inertiaVel = 0;
    state.currentSpeed = prefersReduced ? 0 : BASE_SPEED_PX_PER_SEC;
    track.scrollLeft = 0;

    let rafId = 0;
    let lastFrameTime = performance.now();

    const step = (now: number) => {
      rafId = requestAnimationFrame(step);
      const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
      lastFrameTime = now;

      const halfWidth = firstHalfRef.current?.offsetWidth ?? 0;
      if (halfWidth <= 0) return;

      if (!state.isDragging) {
        const targetSpeed = prefersReduced
          ? 0
          : isHoveredRef.current
            ? BASE_SPEED_PX_PER_SEC * HOVER_SPEED_RATIO
            : BASE_SPEED_PX_PER_SEC;

        const lerpFactor = 1 - Math.exp(-5.5 * dt);
        state.currentSpeed += (targetSpeed - state.currentSpeed) * lerpFactor;

        state.pos += state.currentSpeed * dt + state.inertiaVel;
        state.inertiaVel *= Math.pow(0.92, dt * 60);
        if (Math.abs(state.inertiaVel) < 0.08) {
          state.inertiaVel = 0;
        }

        if (state.pos >= halfWidth) {
          state.pos -= halfWidth;
        } else if (state.pos < 0) {
          state.pos += halfWidth;
        }

        track.scrollLeft = state.pos;
      }
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [halfLoopItems, prefersReduced, isMobile]);

  // Desktop-only mouse drag-to-scroll (never intercepts mobile touch gestures)
  const onPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (isMobile || e.pointerType === 'touch') return;
    const track = trackRef.current;
    if (!track) return;

    const state = motionStateRef.current;
    state.isDragging = true;
    state.moved = false;
    state.inertiaVel = 0;
    state.startX = e.clientX;
    state.startPos = state.pos;
    state.lastX = e.clientX;
    state.lastTime = performance.now();

    setIsDragging(true);
    try {
      track.setPointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const onPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = motionStateRef.current;
    if (isMobile || !state.isDragging || e.pointerType === 'touch') return;
    const track = trackRef.current;
    const halfWidth = firstHalfRef.current?.offsetWidth ?? 0;
    if (!track || halfWidth <= 0) return;

    const dx = e.clientX - state.startX;
    if (Math.abs(dx) > 5) {
      state.moved = true;
    }

    const now = performance.now();
    const dtMs = Math.max(1, now - state.lastTime);
    const instantVel = ((state.lastX - e.clientX) / dtMs) * 16;
    state.inertiaVel = state.inertiaVel * 0.6 + instantVel * 0.4;
    state.lastX = e.clientX;
    state.lastTime = now;

    let nextPos = state.startPos - dx;
    while (nextPos >= halfWidth) nextPos -= halfWidth;
    while (nextPos < 0) nextPos += halfWidth;

    state.pos = nextPos;
    track.scrollLeft = nextPos;
  };

  const endDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = motionStateRef.current;
    if (isMobile || e.pointerType === 'touch' || !state.isDragging) return;
    state.isDragging = false;
    setIsDragging(false);

    try {
      trackRef.current?.releasePointerCapture(e.pointerId);
    } catch {
      // ignore
    }
  };

  const renderCard = (product: Product, idx: number, keyPrefix: string, isMobileCard = false) => {
    const isOrange = idx % 2 === 1;
    return (
      <article
        key={`${keyPrefix}-${product.id}-${idx}`}
        onMouseEnter={
          isMobileCard
            ? undefined
            : () => {
                isHoveredRef.current = true;
              }
        }
        onMouseLeave={
          isMobileCard
            ? undefined
            : () => {
                isHoveredRef.current = false;
              }
        }
        onClick={() => {
          if (isMobileCard || !motionStateRef.current.moved) {
            onSelectProduct(product);
          }
        }}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectProduct(product);
          }
        }}
        className={cn(
          'group shrink-0 text-left focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-krea-accent rounded-xl',
          isMobileCard ? 'w-[204px] snap-start' : 'w-[238px] lg:w-[252px]'
        )}
      >
        <div
          className={cn(
            'aspect-square w-full overflow-hidden rounded-xl transition-transform duration-300 ease-out group-hover:-translate-y-1',
            isOrange ? 'bg-[#D8522E]' : 'bg-white'
          )}
        >
          {product.imagen ? (
            <img
              src={product.imagen}
              alt={product.nombre}
              loading="lazy"
              draggable={false}
              className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-[1.04]"
            />
          ) : (
            <MinimalGeometryPlaceholder isOrange={isOrange} />
          )}
        </div>

        <div className="mt-3 px-0.5">
          <h3 className="text-[15px] font-normal leading-snug tracking-[-0.015em] text-white/95 transition-colors group-hover:text-white">
            {product.nombre}
          </h3>
          <p className="mt-0.5 text-[12.5px] font-light text-white/45">
            {product.material} · {CATEGORIA_LABELS[product.categoria] ?? product.categoria}
          </p>
        </div>
      </article>
    );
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
            className="font-display text-[clamp(2rem,4.4vw,3.5rem)] font-light leading-[1.05] tracking-[-0.035em] text-white"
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

      {/* Mobile (< md): pure native touch horizontal scroller (zero RAF / pointer conflicts) */}
      {isMobile ? (
        <div className="relative mt-8">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-5 bg-gradient-to-r from-[#0A0A0A] to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-20 w-7 bg-gradient-to-l from-[#0A0A0A] to-transparent"
          />

          <div
            ref={mobileTrackRef}
            className="mobile-touch-scroll no-scrollbar flex snap-x snap-proximity gap-4 overflow-x-auto px-5 pb-4 pt-1"
          >
            {filteredProducts.map((product, idx) => renderCard(product, idx, 'm', true))}
          </div>
        </div>
      ) : (
        /* Desktop (>= md): untouched continuous auto-scrolling carousel with hover slowdown & drag */
        <div className="relative mt-10">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 left-0 z-20 w-16 lg:w-24 bg-gradient-to-r from-[#0A0A0A] to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-y-0 right-0 z-20 w-16 lg:w-24 bg-gradient-to-l from-[#0A0A0A] to-transparent"
          />

          <div
            ref={trackRef}
            onPointerDown={onPointerDown}
            onPointerMove={onPointerMove}
            onPointerUp={endDrag}
            onPointerCancel={endDrag}
            onMouseLeave={() => {
              isHoveredRef.current = false;
            }}
            data-lenis-prevent
            className={cn(
              'carousel-edge-mask no-scrollbar flex overflow-x-auto pb-4 pt-1 select-none',
              isDragging ? 'cursor-grabbing' : 'cursor-grab'
            )}
          >
            <div ref={firstHalfRef} className="flex shrink-0 gap-5 pr-5">
              {halfLoopItems.map((product, idx) => renderCard(product, idx, 'a', false))}
            </div>

            <div className="flex shrink-0 gap-5 pr-5" aria-hidden="true">
              {halfLoopItems.map((product, idx) => renderCard(product, idx, 'b', false))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
