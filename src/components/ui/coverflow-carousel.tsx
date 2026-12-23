import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { handleDriveImageError } from '../../lib/driveImageFallback';
import { cn } from '../../lib/utils';

export interface CoverflowSlide {
  id: string;
  title: string;
  subtitle?: string;
  image?: string;
  fallbackImage?: string;
  alt?: string;
  renderFallback?: (isOrange: boolean) => ReactNode;
}

export interface CoverflowCarouselProps {
  slides: CoverflowSlide[];
  cardWidth?: string;
  rotate?: number;
  depth?: number;
  perspective?: number;
  loop?: boolean;
  autoPlayMs?: number;
  showCaption?: boolean;
  showNavigation?: boolean;
  showPagination?: boolean;
  className?: string;
}

interface RingSlot {
  key: string;
  slide: CoverflowSlide;
  originalIndex: number;
  slotIndex: number;
}

const SETTLE_LERP = 0.26; // Snappy 60fps settle factor
const INTERACTION_COOLDOWN_MS = 3800; // Wait ~3.8s after touch/drag/scroll before resuming auto-advance

function positiveMod(n: number, m: number): number {
  if (m <= 0) return 0;
  return ((n % m) + m) % m;
}

function circularSignedOffset(slotIndex: number, currentPos: number, ringCount: number): number {
  const raw = positiveMod(slotIndex - currentPos, ringCount);
  return raw > ringCount / 2 ? raw - ringCount : raw;
}

export function CoverflowCarousel({
  slides,
  cardWidth = 'clamp(220px, 22vw, 300px)',
  rotate = 38,
  depth = 0.82,
  perspective = 3.2,
  loop = true,
  autoPlayMs = 3800,
  showCaption = true,
  showNavigation = false,
  showPagination = false,
  className,
}: CoverflowCarouselProps) {
  const count = slides.length;
  const effectiveLoop = loop && count > 1;

  // Build virtual ring slots: when looping with fewer than 7 slides, repeat cleanly so fast continuous spinning never shows empty edges
  const ringSlots = useMemo<RingSlot[]>(() => {
    if (count === 0) return [];
    const repeatFactor = effectiveLoop ? Math.max(1, Math.ceil(7 / count)) : 1;
    const total = count * repeatFactor;
    const slots: RingSlot[] = [];
    for (let s = 0; s < total; s++) {
      const originalIndex = s % count;
      slots.push({
        key: `${slides[originalIndex].id}-slot-${s}`,
        slide: slides[originalIndex],
        originalIndex,
        slotIndex: s,
      });
    }
    return slots;
  }, [slides, count, effectiveLoop]);

  const ringCount = ringSlots.length;

  const [activeIndex, setActiveIndex] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const posRef = useRef(0);
  const targetRef = useRef(0);
  const activeIndexRef = useRef(0);
  const isHoveringRef = useRef(false);
  const isTouchingRef = useRef(false);
  const resumeAtRef = useRef(0);
  const lastAdvanceAtRef = useRef(Date.now());
  const wheelAccumRef = useRef(0);
  const wheelResetTimerRef = useRef<number | null>(null);

  const bumpInteractionCooldown = useCallback((ms: number = INTERACTION_COOLDOWN_MS) => {
    const now = Date.now();
    resumeAtRef.current = Math.max(resumeAtRef.current, now + ms);
    lastAdvanceAtRef.current = now;
  }, []);

  const dragRef = useRef<{
    active: boolean;
    pointerId: number | null;
    startX: number;
    startY: number;
    lastX: number;
    lastTime: number;
    velocityPxPerMs: number;
    startPos: number;
    axisLocked: 'none' | 'x' | 'y';
    moved: boolean;
  }>({
    active: false,
    pointerId: null,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityPxPerMs: 0,
    startPos: 0,
    axisLocked: 'none',
    moved: false,
  });

  // Reset cleanly to index 0 whenever the slides array changes (e.g. category tab switch)
  const slidesSignature = slides.map((s) => s.id).join('|');
  useEffect(() => {
    posRef.current = 0;
    targetRef.current = 0;
    activeIndexRef.current = 0;
    setActiveIndex(0);
  }, [slidesSignature]);

  const stepBy = useCallback(
    (delta: number) => {
      if (count <= 1) return;
      if (effectiveLoop) {
        targetRef.current = Math.round(targetRef.current) + delta;
      } else {
        targetRef.current = Math.max(0, Math.min(count - 1, Math.round(targetRef.current) + delta));
      }
    },
    [count, effectiveLoop]
  );

  const goToOriginal = useCallback(
    (originalIdx: number) => {
      if (count <= 1) return;
      bumpInteractionCooldown();
      if (effectiveLoop) {
        const currentRounded = Math.round(targetRef.current);
        const currentMod = positiveMod(currentRounded, count);
        let diff = originalIdx - currentMod;
        if (diff > count / 2) diff -= count;
        if (diff < -count / 2) diff += count;
        targetRef.current = currentRounded + diff;
      } else {
        targetRef.current = Math.max(0, Math.min(count - 1, originalIdx));
      }
    },
    [count, effectiveLoop, bumpInteractionCooldown]
  );

  const goToSlot = useCallback(
    (slotIndex: number) => {
      if (count <= 1) return;
      bumpInteractionCooldown();
      if (effectiveLoop) {
        const offset = circularSignedOffset(slotIndex, posRef.current, ringCount);
        targetRef.current = Math.round(posRef.current + offset);
      } else {
        targetRef.current = Math.max(0, Math.min(count - 1, slotIndex));
      }
    },
    [count, effectiveLoop, ringCount, bumpInteractionCooldown]
  );

  // Gentle auto-advance pausing immediately on mouse hover, touch, drag, vertical scroll cancel, or tab hidden
  // Resumes smoothly ONLY after INTERACTION_COOLDOWN_MS (~3.8s) of inactivity
  useEffect(() => {
    if (!autoPlayMs || autoPlayMs <= 0 || count <= 1) return;
    if (
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    ) {
      return;
    }

    lastAdvanceAtRef.current = Date.now();

    const timer = window.setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState !== 'visible') return;
      if (isHoveringRef.current || isTouchingRef.current || dragRef.current.active) return;

      const now = Date.now();
      if (now < resumeAtRef.current) return;
      if (now - lastAdvanceAtRef.current < autoPlayMs) return;

      lastAdvanceAtRef.current = now;
      stepBy(1);
    }, 350);

    return () => window.clearInterval(timer);
  }, [autoPlayMs, count, stepBy]);

  // Continuous 60fps RAF loop for silky, solid, infinite modular 3D Coverflow transforms
  useEffect(() => {
    if (ringCount === 0) return;

    let rafId = 0;
    let lastTime = performance.now();

    const applyTransforms = (currentPos: number) => {
      for (let i = 0; i < ringCount; i++) {
        const el = cardRefs.current[i];
        if (!el) continue;

        const offset = effectiveLoop
          ? circularSignedOffset(i, currentPos, ringCount)
          : i - currentPos;
        const absOffset = Math.abs(offset);

        // Hide far-off cards cleanly after smooth outer-edge fade completes
        const maxVisible = effectiveLoop ? Math.min(3.55, ringCount / 2) : 3.55;
        const fadeStart = Math.max(2.15, maxVisible - 1.25);

        if (absOffset >= maxVisible) {
          el.style.visibility = 'hidden';
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        // Keep center & mid cards 100% solid (opacity: 1); smoothly fade ONLY the outermost card before ring wrap
        let edgeOpacity = 1;
        if (absOffset > fadeStart) {
          const t = Math.max(
            0,
            Math.min(1, (maxVisible - absOffset) / Math.max(0.01, maxVisible - fadeStart))
          );
          edgeOpacity = t * t * (3 - 2 * t); // smoothstep
        }

        if (edgeOpacity <= 0.005) {
          el.style.visibility = 'hidden';
          el.style.opacity = '0';
          el.style.pointerEvents = 'none';
          continue;
        }

        // Wide center separation + front-loaded Z falloff so rotated wings NEVER intersect in 3D at offset ~0.5
        const sign = offset < 0 ? -1 : 1;
        const translateXPercent =
          offset === 0
            ? 0
            : sign * (Math.min(absOffset, 1) * 104 + Math.max(0, absOffset - 1) * 66);
        const translateZPx = -(
          Math.pow(Math.min(absOffset, 1), 0.72) * 130 +
          absOffset * depth * 175
        );
        const rotateYDeg = Math.max(
          -rotate * 1.35,
          Math.min(rotate * 1.35, -offset * rotate)
        );
        const scale = Math.max(0.74, 1 - absOffset * 0.105);
        const zIndex = Math.round(100 - absOffset * 20);

        // Solid inner cards with subtle progressive blur & brightness matching Hero depth
        const blurPx =
          absOffset <= 0.15
            ? 0
            : absOffset < 1.15
              ? (absOffset - 0.15) * 0.8
              : Math.min(0.8 + (absOffset - 1.15) * 1.55, 4.5);
        const brightness =
          absOffset <= 0.15 ? 1 : Math.max(0.54, 1 - absOffset * 0.135);

        el.style.visibility = 'visible';
        el.style.pointerEvents = absOffset <= 2.6 ? 'auto' : 'none';
        el.style.zIndex = String(zIndex);
        el.style.opacity = edgeOpacity.toFixed(3);
        el.style.transform = `translate3d(${translateXPercent.toFixed(2)}%, 0, ${translateZPx.toFixed(1)}px) rotateY(${rotateYDeg.toFixed(2)}deg) scale(${scale.toFixed(4)})`;
        el.style.filter =
          blurPx > 0.04 || brightness < 0.995
            ? `blur(${blurPx.toFixed(2)}px) brightness(${brightness.toFixed(3)})`
            : 'none';
      }
    };

    applyTransforms(posRef.current);

    const tick = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;

      if (!dragRef.current.active) {
        const diff = targetRef.current - posRef.current;
        if (Math.abs(diff) > 0.0006) {
          const factor = 1 - Math.pow(1 - SETTLE_LERP, dt * 60);
          posRef.current += diff * factor;
        } else {
          posRef.current = targetRef.current;
        }
      }

      applyTransforms(posRef.current);

      const nearestOriginal = effectiveLoop
        ? positiveMod(Math.round(posRef.current), count)
        : Math.max(0, Math.min(count - 1, Math.round(posRef.current)));

      if (nearestOriginal !== activeIndexRef.current) {
        activeIndexRef.current = nearestOriginal;
        setActiveIndex(nearestOriginal);
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
    };
  }, [ringCount, count, effectiveLoop, depth, rotate]);

  // Support smooth horizontal trackpad / wheel scrolling with true infinite wrap
  useEffect(() => {
    const stage = stageRef.current;
    if (!stage || count <= 1) return;

    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaX) <= Math.abs(e.deltaY) || Math.abs(e.deltaX) < 4) return;
      e.preventDefault();
      bumpInteractionCooldown();

      wheelAccumRef.current += e.deltaX;
      const stepPx = 115;
      while (Math.abs(wheelAccumRef.current) >= stepPx) {
        const dir = wheelAccumRef.current > 0 ? 1 : -1;
        stepBy(dir);
        wheelAccumRef.current -= dir * stepPx;
      }

      if (wheelResetTimerRef.current) window.clearTimeout(wheelResetTimerRef.current);
      wheelResetTimerRef.current = window.setTimeout(() => {
        wheelAccumRef.current = 0;
      }, 180);
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      stage.removeEventListener('wheel', onWheel);
      if (wheelResetTimerRef.current) window.clearTimeout(wheelResetTimerRef.current);
    };
  }, [count, stepBy]);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    if (e.pointerType !== 'mouse') {
      isTouchingRef.current = true;
    }
    bumpInteractionCooldown();

    const now = performance.now();
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: now,
      velocityPxPerMs: 0,
      startPos: posRef.current,
      axisLocked: 'none',
      moved: false,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse') {
      isTouchingRef.current = true;
      bumpInteractionCooldown();
    }

    const drag = dragRef.current;
    if (!drag.active || drag.pointerId !== e.pointerId) return;

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;

    if (drag.axisLocked === 'none') {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      if (Math.abs(dy) > Math.abs(dx) * 1.15) {
        drag.axisLocked = 'y';
        drag.active = false;
        bumpInteractionCooldown();
        return;
      }
      drag.axisLocked = 'x';
      drag.moved = true;
      setIsDragging(true);
      try {
        stageRef.current?.setPointerCapture(e.pointerId);
      } catch {
        // Ignore capture failures on synthetic pointer events
      }
    }

    if (drag.axisLocked === 'x') {
      bumpInteractionCooldown();
      const now = performance.now();
      const dt = Math.max(1, now - drag.lastTime);
      const instantVel = (e.clientX - drag.lastX) / dt;
      drag.velocityPxPerMs = drag.velocityPxPerMs * 0.55 + instantVel * 0.45;
      drag.lastX = e.clientX;
      drag.lastTime = now;

      // Responsive 185px per card drag ratio; continuous unbounded posRef for infinite loop
      const nextPos = drag.startPos - dx / 185;
      posRef.current = effectiveLoop
        ? nextPos
        : Math.max(-0.45, Math.min(count - 0.55, nextPos));
      targetRef.current = posRef.current;
    }
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    // Always treat pointerup & pointercancel (e.g. vertical scroll takeover) as an interaction -> reset cooldown
    if (e.pointerType !== 'mouse') {
      isTouchingRef.current = false;
    }
    bumpInteractionCooldown();

    const drag = dragRef.current;
    if (drag.pointerId !== e.pointerId) return;

    if (drag.axisLocked === 'x') {
      try {
        if (stageRef.current?.hasPointerCapture(e.pointerId)) {
          stageRef.current.releasePointerCapture(e.pointerId);
        }
      } catch {
        // Ignore
      }

      // Project flick momentum smoothly onto unbounded target (never hits an end wall when looping)
      const momentumSlides = -drag.velocityPxPerMs * 1.35;
      const projected = Math.round(posRef.current + momentumSlides);
      targetRef.current = effectiveLoop
        ? projected
        : Math.max(0, Math.min(count - 1, projected));
    }

    drag.active = false;
    drag.pointerId = null;
    drag.axisLocked = 'none';
    setIsDragging(false);
  };

  const handleTouchStart = () => {
    isTouchingRef.current = true;
    bumpInteractionCooldown();
  };

  const handleTouchMove = () => {
    isTouchingRef.current = true;
    bumpInteractionCooldown();
  };

  const handleTouchEndOrCancel = () => {
    isTouchingRef.current = false;
    bumpInteractionCooldown();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      bumpInteractionCooldown();
      stepBy(1);
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      bumpInteractionCooldown();
      stepBy(-1);
    }
  };

  if (count === 0) return null;

  const safeActive = positiveMod(activeIndex, count);
  const activeSlide = slides[safeActive];

  return (
    <div
      className={cn('relative w-full select-none', className)}
      onPointerEnter={(e) => {
        if (e.pointerType === 'mouse') {
          isHoveringRef.current = true;
        }
      }}
      onPointerLeave={(e) => {
        if (e.pointerType === 'mouse') {
          isHoveringRef.current = false;
        }
      }}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
      onTouchEnd={handleTouchEndOrCancel}
      onTouchCancel={handleTouchEndOrCancel}
    >
      {/* 3D Perspective Coverflow Stage with smooth horizontal edge mask */}
      <div
        ref={stageRef}
        role="region"
        aria-roledescription="carousel"
        aria-label="Nuestras piezas"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerDrag}
        onPointerCancel={finishPointerDrag}
        style={{
          touchAction: 'pan-y',
          perspective: `calc(${cardWidth} * ${perspective})`,
          maskImage:
            'linear-gradient(to right, transparent 0%, black 14%, black 86%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0%, black 14%, black 86%, transparent 100%)',
        }}
        className={cn(
          'relative mx-auto flex w-full items-center justify-center overflow-hidden py-10 outline-none',
          isDragging ? 'cursor-grabbing' : 'cursor-grab'
        )}
      >
        {/* Height reservation matching cardWidth square */}
        <div
          style={{ width: cardWidth }}
          className="relative aspect-square shrink-0 [transform-style:preserve-3d]"
        >
          {ringSlots.map((slot) => {
            const { slide, originalIndex, slotIndex } = slot;
            const isOrange = originalIndex % 2 === 1;
            const isCenter = originalIndex === safeActive;

            return (
              <div
                key={slot.key}
                ref={(node) => {
                  cardRefs.current[slotIndex] = node;
                }}
                onClick={() => {
                  if (dragRef.current.moved) return;
                  const currentOffset = effectiveLoop
                    ? circularSignedOffset(slotIndex, posRef.current, ringCount)
                    : slotIndex - posRef.current;

                  if (Math.abs(currentOffset) >= 0.35) {
                    goToSlot(slotIndex);
                  }
                }}
                role="button"
                tabIndex={isCenter ? 0 : -1}
                aria-label={slide.title}
                aria-current={isCenter ? 'true' : undefined}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (!isCenter) {
                      goToSlot(slotIndex);
                    }
                  }
                }}
                style={{ willChange: 'transform, filter' }}
                className={cn(
                  'absolute inset-0 overflow-hidden rounded-xl border-0 shadow-[0_24px_48px_-14px_rgba(0,0,0,0.68)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-krea-accent',
                  isCenter ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
                  isOrange ? 'bg-[#D8522E]' : 'bg-white'
                )}
              >
                {slide.image ? (
                  <img
                    src={slide.image}
                    alt={slide.alt ?? slide.title}
                    loading="lazy"
                    referrerPolicy="no-referrer"
                    draggable={false}
                    onError={(e) =>
                      handleDriveImageError(e, {
                        fallbackUrl: slide.fallbackImage,
                        tone: isOrange ? 'orange' : 'white',
                      })
                    }
                    className="h-full w-full object-cover pointer-events-none"
                  />
                ) : slide.renderFallback ? (
                  slide.renderFallback(isOrange)
                ) : null}
              </div>
            );
          })}
        </div>

        {/* Optional navigation buttons (disabled by default for KREA minimal layout) */}
        {showNavigation && count > 1 && (
          <>
            <button
              type="button"
              onClick={() => stepBy(-1)}
              aria-label="Anterior"
              className="absolute left-4 top-1/2 z-[130] -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => stepBy(1)}
              aria-label="Siguiente"
              className="absolute right-4 top-1/2 z-[130] -translate-y-1/2 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-white/10 text-white backdrop-blur-md transition-colors hover:bg-white/20"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Clean KREA Caption (title + material/category subtitle only, non-interactive) */}
      {showCaption && activeSlide && (
        <div className="mt-1 flex flex-col items-center px-5 text-center">
          <h3 className="text-[17px] sm:text-[18.5px] font-normal tracking-[-0.015em] text-white">
            {activeSlide.title}
          </h3>
          {activeSlide.subtitle && (
            <p className="mt-1 text-[13px] sm:text-[13.5px] font-light text-white/55">
              {activeSlide.subtitle}
            </p>
          )}
        </div>
      )}

      {/* Optional pagination dots (disabled by default for KREA minimal layout) */}
      {showPagination && count > 1 && (
        <div className="mt-5 flex items-center justify-center gap-2">
          {slides.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => goToOriginal(idx)}
              aria-label={`Ir a ${slide.title}`}
              aria-current={idx === safeActive ? 'true' : undefined}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                idx === safeActive ? 'w-6 bg-krea-accent' : 'w-1.5 bg-white/25 hover:bg-white/45'
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
