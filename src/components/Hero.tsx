import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { NEGOCIO, PRODUCTOS } from '../data/kreaData';
import { useDrivePhotos } from '../hooks/useDrivePhotos';
import { useHeroDriveMedia } from '../hooks/useHeroDriveMedia';
import { handleDriveImageError } from '../lib/driveImageFallback';
import { openInstagramDM } from '../lib/instagramDm';
import { interleaveByCategoryRoundRobin, type PhotoTone } from '../lib/photoTone';
import { EDITORIAL_EASE } from '../lib/utils';

const ROTATING_WORDS = ['real.', 'preciso.', 'tangible.', 'físico.'];
const WORD_SWAP_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];
const ORBIT_CARD_COUNT = 10;
const BASE_ANGULAR_VELOCITY = 0.21; // rad/s (~30s full revolution)
const HOVER_ZOOM_SCALE = 1.12; // Subtle editorial zoom-in on hover

interface OrbitCardItem {
  id: string;
  image: string;
  videoUrl?: string;
  mediaType: 'image' | 'video';
  fallbackUrl?: string;
  alt: string;
  tone: PhotoTone;
  category: string;
}

const LOCAL_ORBIT_FALLBACK: OrbitCardItem[] = PRODUCTOS.filter((p) => Boolean(p.imagen)).map(
  (p) => ({
    id: `local-${p.id}`,
    image: p.imagen,
    mediaType: 'image',
    alt: p.nombre,
    tone: (p.tone ?? 'white') as PhotoTone,
    category: p.categoria || 'General',
  })
);

function distributeEvenly<T>(primary: T[], fillers: T[]): T[] {
  if (primary.length === 0) return fillers;
  if (fillers.length === 0) return primary;

  const total = primary.length + fillers.length;
  const result: T[] = new Array(total);
  const usedSlots = new Set<number>();

  // Place brand media evenly around the orbital ring so videos/photos are balanced
  primary.forEach((item, idx) => {
    let slot = Math.round((idx * total) / primary.length) % total;
    while (usedSlots.has(slot)) {
      slot = (slot + 1) % total;
    }
    result[slot] = item;
    usedSlots.add(slot);
  });

  let fillerIdx = 0;
  for (let i = 0; i < total; i++) {
    if (!usedSlots.has(i) && fillerIdx < fillers.length) {
      result[i] = fillers[fillerIdx++];
    }
  }

  return result;
}

function OrbitLoopVideo({
  src,
  poster,
  prefersReduced,
  onError,
}: {
  src: string;
  poster: string;
  prefersReduced: boolean | null;
  onError: () => void;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const el = videoRef.current;
    if (!el) return;

    // Set DOM properties directly to avoid React's muted attribute quirk that blocks autoplay
    el.muted = true;
    el.defaultMuted = true;
    el.loop = true;
    el.playsInline = true;

    const tryPlay = () => {
      if (prefersReduced) return;
      if (document.visibilityState !== 'visible') return;
      if (el.paused) {
        void el.play().catch(() => {});
      }
    };

    const handleEnded = () => {
      if (prefersReduced) return;
      el.currentTime = 0;
      void el.play().catch(() => {});
    };

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tryPlay();
      }
    };

    el.addEventListener('loadeddata', tryPlay);
    el.addEventListener('canplay', tryPlay);
    el.addEventListener('ended', handleEnded);
    document.addEventListener('visibilitychange', handleVisibility);

    tryPlay();

    return () => {
      el.removeEventListener('loadeddata', tryPlay);
      el.removeEventListener('canplay', tryPlay);
      el.removeEventListener('ended', handleEnded);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [src, prefersReduced]);

  return (
    <video
      ref={videoRef}
      src={src}
      poster={poster}
      autoPlay={!prefersReduced}
      loop
      muted
      playsInline
      preload="auto"
      onError={onError}
      className="block h-auto w-auto max-h-[82px] max-w-[82px] sm:max-h-[126px] sm:max-w-[126px] lg:max-h-[148px] lg:max-w-[148px] select-none rounded-xl object-contain"
    />
  );
}

function HandDrawnUnderline({ prefersReduced }: { prefersReduced: boolean | null }) {
  return (
    <svg
      viewBox="0 0 200 18"
      preserveAspectRatio="none"
      fill="none"
      aria-hidden="true"
      className="pointer-events-none absolute -bottom-[0.16em] left-[-2%] h-[0.26em] w-[104%] overflow-visible"
    >
      <motion.path
        d="M 3 12.5 C 42 6.2, 108 4.4, 158 7.8 C 176 9.1, 189 10.6, 197 9.4"
        stroke="#D8522E"
        strokeWidth="3.6"
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={prefersReduced ? { pathLength: 1, opacity: 1 } : { pathLength: 0, opacity: 0.7 }}
        animate={{ pathLength: 1, opacity: 1 }}
        exit={prefersReduced ? undefined : { opacity: 0 }}
        transition={{
          pathLength: { duration: 0.5, delay: 0.08, ease: WORD_SWAP_EASE },
          opacity: { duration: 0.25, ease: 'easeOut' },
        }}
      />
    </svg>
  );
}

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const orbitStageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const angleRef = useRef(-Math.PI / 2);
  const speedRef = useRef(1);
  const targetSpeedRef = useRef(1);
  const hoveredIndexRef = useRef<number | null>(null);
  const hoverScalesRef = useRef<number[]>([]);
  const stageSizeRef = useRef({ width: 1440, height: 900 });

  const prefersReduced = useReducedMotion();
  const [wordIndex, setWordIndex] = useState(0);
  const [failedVideos, setFailedVideos] = useState<Record<string, boolean>>({});
  const { media: heroDriveMedia } = useHeroDriveMedia();
  const { photos: driveProductPhotos } = useDrivePhotos();

  // Combine unique brand media (photos + MP4/MOV videos) from "Fotos / Videos de la marca"
  // and complement with unique product photos (Drive products -> local stock) so NO item ever repeats
  const orbitItems = useMemo<OrbitCardItem[]>(() => {
    const seenUrls = new Set<string>();

    const brandItems: OrbitCardItem[] = [];
    for (const item of heroDriveMedia) {
      if (seenUrls.has(item.url)) continue;
      seenUrls.add(item.url);
      brandItems.push({
        id: `hero-brand-${item.id}`,
        image: item.url,
        videoUrl: item.mediaType === 'video' ? item.videoUrl : undefined,
        mediaType: item.mediaType,
        fallbackUrl: item.fallbackUrl,
        alt: item.name,
        tone: 'white',
        category: 'Marca',
      });
    }

    const driveProductsVaried = interleaveByCategoryRoundRobin(
      driveProductPhotos.map((p) => ({
        id: `hero-prod-${p.id}`,
        image: p.url,
        mediaType: 'image' as const,
        fallbackUrl: p.fallbackUrl,
        alt: p.name,
        tone: p.tone,
        category: p.category || 'General',
      }))
    );

    const productCandidates: OrbitCardItem[] = [...driveProductsVaried, ...LOCAL_ORBIT_FALLBACK];
    const neededFillers = Math.max(0, ORBIT_CARD_COUNT - brandItems.length);
    const uniqueFillers: OrbitCardItem[] = [];

    for (const prod of productCandidates) {
      if (uniqueFillers.length >= neededFillers) break;
      if (seenUrls.has(prod.image)) continue;
      seenUrls.add(prod.image);
      uniqueFillers.push(prod);
    }

    const primarySlice = brandItems.slice(0, ORBIT_CARD_COUNT);
    return distributeEvenly(primarySlice, uniqueFillers);
  }, [heroDriveMedia, driveProductPhotos]);

  // Smooth word rotation timer
  useEffect(() => {
    if (prefersReduced) return;
    const interval = window.setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_WORDS.length);
    }, 2700);
    return () => window.clearInterval(interval);
  }, [prefersReduced]);

  // Track stage dimensions + run 60fps elliptical 3D orbit with smooth per-card hover zoom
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

    const total = orbitItems.length;
    if (hoverScalesRef.current.length !== total) {
      hoverScalesRef.current = new Array(total).fill(1);
    }

    const layoutCards = (baseAngle: number, dt: number) => {
      const { width, height } = stageSizeRef.current;
      const isMobile = width < 768;
      const isTablet = width >= 768 && width < 1024;

      const rx = isMobile
        ? Math.min(194, width * 0.505)
        : isTablet
          ? Math.min(430, width * 0.455)
          : Math.min(648, width * 0.455);

      const ry = isMobile
        ? Math.min(308, height * 0.39)
        : isTablet
          ? Math.min(305, height * 0.37)
          : Math.min(338, height * 0.395);

      if (total === 0) return;

      const zoomLerp = Math.min(1, dt * 10);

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

        const isHovered = hoveredIndexRef.current === i;
        const targetHoverScale = isHovered ? HOVER_ZOOM_SCALE : 1;
        const currentHoverScale =
          (hoverScalesRef.current[i] ?? 1) +
          (targetHoverScale - (hoverScalesRef.current[i] ?? 1)) * zoomLerp;
        hoverScalesRef.current[i] = currentHoverScale;

        const baseScale = 0.65 + depth * 0.35;
        const scale = baseScale * currentHoverScale;
        const opacity = isHovered ? Math.min(1, 0.35 + depth * 0.65 + 0.25) : 0.35 + depth * 0.65;
        const blur = isHovered ? 0 : (1 - depth) * 2;
        const tiltDeg = cosT * (isMobile ? 4 : 6);

        let zIndex: number;
        if (isMobile) {
          zIndex = sinT > 0.62 ? Math.round(21 + depth * 6) : Math.round(4 + depth * 12);
        } else {
          zIndex = sinT > 0.3 ? Math.round(21 + depth * 9) : Math.round(4 + depth * 14);
        }
        if (isHovered && !isMobile) {
          zIndex = Math.max(zIndex, 19);
        }

        el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${scale.toFixed(4)}) rotate(${tiltDeg.toFixed(2)}deg)`;
        el.style.opacity = opacity.toFixed(3);
        el.style.filter = blur > 0.08 ? `blur(${blur.toFixed(2)}px)` : 'none';
        el.style.zIndex = String(zIndex);
      }
    };

    layoutCards(angleRef.current, 0.016);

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

      speedRef.current += (targetSpeedRef.current - speedRef.current) * Math.min(1, dt * 5);
      angleRef.current =
        (angleRef.current + BASE_ANGULAR_VELOCITY * speedRef.current * dt) % (Math.PI * 2);

      layoutCards(angleRef.current, dt);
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
        {/* 3D Elliptical Orbital Ring (brand videos + photos + unique products, original aspect ratios, hover zoom-in) */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center"
        >
          {orbitItems.map((item, idx) => {
            const isVideoActive =
              item.mediaType === 'video' && Boolean(item.videoUrl) && !failedVideos[item.id];

            return (
              <div
                key={item.id}
                ref={(node) => {
                  cardRefs.current[idx] = node;
                }}
                onPointerEnter={(e) => {
                  if (e.pointerType === 'mouse') {
                    hoveredIndexRef.current = idx;
                    targetSpeedRef.current = 0.35;
                  }
                }}
                onPointerLeave={(e) => {
                  if (e.pointerType === 'mouse') {
                    if (hoveredIndexRef.current === idx) {
                      hoveredIndexRef.current = null;
                    }
                    targetSpeedRef.current = 1;
                  }
                }}
                style={{ willChange: 'transform, opacity, filter' }}
                className="pointer-events-auto absolute inline-flex items-center justify-center overflow-hidden rounded-xl border-0 shadow-[0_14px_34px_rgba(17,17,19,0.16)]"
              >
                {isVideoActive && item.videoUrl ? (
                  <OrbitLoopVideo
                    src={item.videoUrl}
                    poster={item.image}
                    prefersReduced={prefersReduced}
                    onError={() =>
                      setFailedVideos((prev) => ({
                        ...prev,
                        [item.id]: true,
                      }))
                    }
                  />
                ) : (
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
                        tone: item.tone,
                      })
                    }
                    className="block h-auto w-auto max-h-[82px] max-w-[82px] sm:max-h-[126px] sm:max-w-[126px] lg:max-h-[148px] lg:max-w-[148px] select-none rounded-xl"
                  />
                )}
              </div>
            );
          })}
        </div>

        {/* Central Editorial Copy & CTAs — generous clearance inside expanded orbit */}
        <div className="relative z-20 mx-auto flex max-w-[272px] sm:max-w-[540px] lg:max-w-[650px] flex-col items-center px-2 py-4 text-center">
          <motion.h1
            initial={prefersReduced ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, ease: EDITORIAL_EASE }}
            className="font-display text-[clamp(2rem,7.2vw,2.65rem)] sm:text-[clamp(2.25rem,4.2vw,3.6rem)] font-light leading-[1.08] tracking-[-0.04em] text-krea-tinta text-balance"
          >
            Impresión 3D para llevar tus{' '}
            <span className="font-medium">ideas</span> a lo{' '}
            <motion.span
              layout
              transition={{ duration: 0.4, ease: WORD_SWAP_EASE }}
              className="relative inline-flex items-baseline align-baseline"
            >
              <AnimatePresence mode="popLayout" initial={false}>
                <motion.span
                  key={ROTATING_WORDS[wordIndex]}
                  layout
                  initial={
                    prefersReduced
                      ? false
                      : { opacity: 0, filter: 'blur(6px)', y: 6 }
                  }
                  animate={{ opacity: 1, filter: 'blur(0px)', y: 0 }}
                  exit={
                    prefersReduced
                      ? undefined
                      : { opacity: 0, filter: 'blur(6px)', y: -6 }
                  }
                  transition={{ duration: 0.4, ease: WORD_SWAP_EASE }}
                  className="relative inline-block whitespace-nowrap font-medium text-krea-accent"
                >
                  {ROTATING_WORDS[wordIndex]}
                  <HandDrawnUnderline prefersReduced={prefersReduced} />
                </motion.span>
              </AnimatePresence>
            </motion.span>
          </motion.h1>

          <motion.p
            initial={prefersReduced ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: EDITORIAL_EASE }}
            className="mt-5 max-w-[44ch] text-[15px] sm:text-[17px] font-light leading-[1.55] tracking-[-0.01em] text-krea-suave text-pretty"
          >
            Modelado digital, maquetas de arquitectura y objetos de diseño fabricados a medida en
            CABA.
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
              onClick={(e) => openInstagramDM(e)}
              className="group inline-flex items-center justify-center gap-2 rounded-lg border border-krea-tinta/15 bg-white/95 px-5 sm:px-6 py-2.5 sm:py-3 text-[14px] sm:text-[14.5px] font-normal text-krea-tinta backdrop-blur-sm transition-colors duration-200 hover:border-krea-tinta/35 hover:bg-krea-light-surface"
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
