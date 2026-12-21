import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { NEGOCIO, PRODUCTOS } from '../data/kreaData';
import { useDrivePhotos } from '../hooks/useDrivePhotos';
import { handleDriveImageError } from '../lib/driveImageFallback';
import { buildStrictAlternatingRow, type PhotoTone } from '../lib/photoTone';
import { EDITORIAL_EASE } from '../lib/utils';

const ROTATING_WORDS = ['real.', 'preciso.', 'tangible.', 'físico.'];
const WORD_SWAP_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const ORBIT_CARD_COUNT = 10;
const BASE_ANGULAR_VELOCITY = 0.22; // rad/s (~28.5s full revolution)

interface OrbitCardItem {
  id: string;
  image: string;
  fallbackUrl?: string;
  alt: string;
  tone: PhotoTone;
}

const LOCAL_ORBIT_FALLBACK: OrbitCardItem[] = PRODUCTOS.filter((p) => Boolean(p.imagen)).map(
  (p) => ({
    id: `local-${p.id}`,
    image: p.imagen,
    alt: p.nombre,
    tone: (p.tone ?? 'white') as PhotoTone,
  })
);

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const orbitStageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const angleRef = useRef(-Math.PI / 2);
  const speedRef = useRef(1);
  const targetSpeedRef = useRef(1);
  const stageSizeRef = useRef({ width: 1440, height: 900 });

  const prefersReduced = useReducedMotion();
  const [wordIndex, setWordIndex] = useState(0);
  const { photos: drivePhotos } = useDrivePhotos();

  // Build 10 orbital cards: prioritize live Google Drive photos, complemented/backed by local stock photos
  // Strictly alternate white <-> orange (#D8522E) backdrops around the ring
  const orbitItems = useMemo<OrbitCardItem[]>(() => {
    const driveItems: OrbitCardItem[] = drivePhotos.map((photo) => ({
      id: `drive-${photo.id}`,
      image: photo.url,
      fallbackUrl: photo.fallbackUrl,
      alt: photo.name,
      tone: photo.tone,
    }));

    const pool =
      driveItems.length >= ORBIT_CARD_COUNT
        ? driveItems
        : driveItems.length > 0
          ? [...driveItems, ...LOCAL_ORBIT_FALLBACK]
          : LOCAL_ORBIT_FALLBACK;

    return buildStrictAlternatingRow(pool, ORBIT_CARD_COUNT, 'white', 0).map((item, idx) => ({
      ...item,
      id: `orbit-${item.id}-${idx}`,
    }));
  }, [drivePhotos]);

  // Smooth word rotation timer
  useEffect(() => {
    if (prefersReduced) return;
    const interval = window.setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_WORDS.length);
    }, 2600);
    return () => window.clearInterval(interval);
  }, [prefersReduced]);

  // Track stage dimensions + run 60fps elliptical 3D orbit via requestAnimationFrame
  useEffect(() => {
    const stage = orbitStageRef.current;
    if (!stage) return;

    const updateDimensions = () => {
      const rect = stage.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        stageSizeRef.current = { width: rect.width, height: rect.height };
      }
    };

    updateDimensions();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(updateDimensions) : null;
    ro?.observe(stage);

    const layoutCards = (baseAngle: number) => {
      const { width, height } = stageSizeRef.current;
      const isMobile = width < 768;
      const isTablet = width >= 768 && width < 1024;

      // Elliptical radii tailored so top arc floats behind headline & bottom arc sweeps cleanly below CTAs
      const rx = isMobile
        ? Math.min(188, width * 0.495)
        : isTablet
          ? Math.min(360, width * 0.41)
          : Math.min(540, width * 0.39);

      const ry = isMobile
        ? Math.min(292, height * 0.375)
        : isTablet
          ? Math.min(250, height * 0.3)
          : Math.min(272, height * 0.315);

      const total = orbitItems.length;
      if (total === 0) return;

      for (let i = 0; i < total; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const theta = baseAngle + (i / total) * Math.PI * 2;
        const cosT = Math.cos(theta);
        const sinT = Math.sin(theta);

        // depth in [0, 1]: 0 = back/top arc (behind headline), 1 = front/bottom arc (foreground)
        const depth = (sinT + 1) * 0.5;

        const x = cosT * rx;
        const y = sinT * ry;

        // Spatial depth curves: back -> scale 0.65 / opacity 0.35 / blur 2px; front -> scale 1 / opacity 1 / blur 0px
        const scale = 0.65 + depth * 0.35;
        const opacity = 0.35 + depth * 0.65;
        const blur = (1 - depth) * 2;
        const tiltDeg = cosT * (isMobile ? 4 : 6);

        // Dynamic z-index: back arc stays behind central copy (z-20), front arc rises cleanly in front
        // On mobile (< 768px), keep side/mid cards behind copy so text & CTAs are never overlapped
        let zIndex: number;
        if (isMobile) {
          zIndex = sinT > 0.62 ? Math.round(21 + depth * 6) : Math.round(4 + depth * 12);
        } else {
          zIndex = sinT > 0.25 ? Math.round(21 + depth * 9) : Math.round(4 + depth * 14);
        }

        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotate(${tiltDeg.toFixed(2)}deg)`;
        el.style.opacity = opacity.toFixed(3);
        el.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : 'none';
        el.style.zIndex = String(zIndex);
      }
    };

    layoutCards(angleRef.current);

    if (prefersReduced) {
      return () => {
        ro?.disconnect();
      };
    }

    let rafId = 0;
    let lastTime = performance.now();

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      // Smoothly lerp speed when hovering over an orbital card
      speedRef.current += (targetSpeedRef.current - speedRef.current) * Math.min(1, dt * 5);
      angleRef.current = (angleRef.current + BASE_ANGULAR_VELOCITY * speedRef.current * dt) % (Math.PI * 2);

      layoutCards(angleRef.current);
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro?.disconnect();
    };
  }, [orbitItems, prefersReduced]);

  return (
    <section
      id="top"
      ref={sectionRef}
      className="relative flex min-h-[100svh] flex-col justify-center overflow-hidden bg-white pt-16 pb-6 sm:pt-20 sm:pb-8"
    >
      {/* Subtle studio ambient warmth */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(48% 42% at 50% 48%, rgba(216, 82, 46, 0.045) 0%, rgba(255, 255, 255, 0) 72%)',
        }}
      />

      {/* Orbital stage fills the viewport cleanly without horizontal overflow */}
      <div
        ref={orbitStageRef}
        className="relative mx-auto flex min-h-[calc(100svh-5.5rem)] w-full max-w-[1440px] items-center justify-center px-5 sm:px-8 lg:px-12"
      >
        {/* 3D Elliptical Orbital Ring (clean product cards, no titles, alternating white/orange) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          {orbitItems.map((item, idx) => {
            const isOrange = idx % 2 === 1;
            return (
              <div
                key={item.id}
                ref={(node) => {
                  cardRefs.current[idx] = node;
                }}
                onPointerEnter={() => {
                  targetSpeedRef.current = 0.35;
                }}
                onPointerLeave={() => {
                  targetSpeedRef.current = 1;
                }}
                style={{ willChange: 'transform, opacity, filter' }}
                className={`pointer-events-auto absolute h-[62px] w-[62px] sm:h-[108px] sm:w-[108px] lg:h-[126px] lg:w-[126px] overflow-hidden rounded-xl border-0 shadow-[0_14px_34px_rgba(17,17,19,0.14)] ${
                  isOrange ? 'bg-[#D8522E]' : 'bg-white'
                }`}
              >
                <img
                  src={item.image}
                  alt={item.alt}
                  loading={idx < 4 ? 'eager' : 'lazy'}
                  decoding="async"
                  referrerPolicy="no-referrer"
                  draggable={false}
                  onError={(e) =>
                    handleDriveImageError(e, {
                      fallbackUrl: item.fallbackUrl,
                      tone: isOrange ? 'orange' : 'white',
                    })
                  }
                  className="h-full w-full select-none object-cover"
                />
              </div>
            );
          })}
        </div>

        {/* Central Editorial Copy & CTAs */}
        <div className="relative z-20 mx-auto flex max-w-[272px] sm:max-w-[540px] lg:max-w-[660px] flex-col items-center text-center">
          <motion.h1
            initial={prefersReduced ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, ease: EDITORIAL_EASE }}
            className="font-display text-[clamp(2rem,7.2vw,2.65rem)] sm:text-[clamp(2.25rem,4.2vw,3.6rem)] font-light leading-[1.08] tracking-[-0.04em] text-krea-tinta text-balance"
          >
            Impresión 3D para llevar tus{' '}
            <span className="font-medium">ideas</span> a lo{' '}
            <span className="inline-grid align-baseline text-left">
              {/* All candidate words occupy col-start-1 row-start-1 invisibly to lock exact width & prevent any layout shift */}
              {ROTATING_WORDS.map((word) => (
                <span
                  key={`sizer-${word}`}
                  aria-hidden="true"
                  className="invisible col-start-1 row-start-1 whitespace-nowrap font-medium select-none pointer-events-none"
                >
                  {word}
                </span>
              ))}

              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={ROTATING_WORDS[wordIndex]}
                  initial={
                    prefersReduced
                      ? false
                      : { opacity: 0, filter: 'blur(8px)', y: 4 }
                  }
                  animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
                  exit={
                    prefersReduced
                      ? undefined
                      : { opacity: 0, filter: 'blur(8px)', y: -4 }
                  }
                  transition={{ duration: 0.45, ease: WORD_SWAP_EASE }}
                  className="col-start-1 row-start-1 justify-self-start whitespace-nowrap font-medium text-krea-accent underline decoration-krea-accent/35 decoration-2 underline-offset-[7px]"
                >
                  {ROTATING_WORDS[wordIndex]}
                </motion.span>
              </AnimatePresence>
            </span>
          </motion.h1>

          <motion.p
            initial={prefersReduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: EDITORIAL_EASE }}
            className="mt-5 max-w-[44ch] text-[15px] sm:text-[17px] font-light leading-[1.55] tracking-[-0.01em] text-krea-suave text-pretty"
          >
            Modelado digital, maquetas de arquitectura, prototipado funcional y objetos de diseño
            fabricados a medida en CABA.
          </motion.p>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.18, ease: EDITORIAL_EASE }}
            className="mt-7 sm:mt-8 flex flex-wrap items-center justify-center gap-3"
          >
            <a
              href="#catalogo"
              className="group inline-flex items-center justify-center gap-2 rounded-lg bg-krea-dark-surface px-5 sm:px-6 py-2.5 sm:py-3 text-[14px] sm:text-[14.5px] font-normal text-white shadow-contact transition-colors duration-200 hover:bg-krea-accent"
            >
              <span>Ver catálogo</span>
              <ArrowDownRight
                className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:translate-y-0.5"
                aria-hidden="true"
              />
            </a>

            <a
              href={NEGOCIO.link}
              target="_blank"
              rel="noopener noreferrer"
              className="group inline-flex items-center justify-center gap-2 rounded-lg border border-krea-tinta/15 bg-white/90 px-5 sm:px-6 py-2.5 sm:py-3 text-[14px] sm:text-[14.5px] font-normal text-krea-tinta backdrop-blur-sm transition-colors duration-200 hover:border-krea-tinta/35 hover:bg-krea-light-surface"
            >
              <span>Cotizar a medida</span>
              <ArrowUpRight
                className="h-4 w-4 text-krea-tinta/55 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </a>
          </motion.div>
        </div>
      </div>
    </section>
  );
}
