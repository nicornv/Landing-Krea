import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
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
  onSelectActive?: (slide: CoverflowSlide, index: number) => void;
  className?: string;
}

function wrapIndex(index: number, length: number): number {
  if (length <= 0) return 0;
  return ((index % length) + length) % length;
}

function shortestSignedOffset(
  index: number,
  active: number,
  length: number,
  loop: boolean
): number {
  let diff = index - active;
  if (loop && length > 1) {
    const half = length / 2;
    if (diff > half) diff -= length;
    if (diff < -half) diff += length;
  }
  return diff;
}

export function CoverflowCarousel({
  slides,
  cardWidth = 'clamp(220px, 22vw, 300px)',
  rotate = 38,
  depth = 0.55,
  perspective = 3.2,
  loop = true,
  autoPlayMs = 3600,
  showCaption = true,
  showNavigation = false,
  showPagination = false,
  onSelectActive,
  className,
}: CoverflowCarouselProps) {
  const count = slides.length;
  const effectiveLoop = loop && count > 3;

  const [activeIndex, setActiveIndex] = useState(0);
  const [dragOffsetPx, setDragOffsetPx] = useState(0);
  const [isDragging, setIsDragging] = useState(false);
  const [isPaused, setIsPaused] = useState(false);

  const stageRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef({
    active: false,
    pointerId: -1,
    startX: 0,
    startY: 0,
    lastX: 0,
    lastTime: 0,
    velocityX: 0,
    moved: false,
  });

  // Reset cleanly to index 0 whenever the slides collection changes (e.g. category filter switch)
  const slidesSig = slides.map((s) => s.id).join('|');
  useEffect(() => {
    setActiveIndex(0);
    setDragOffsetPx(0);
    setIsDragging(false);
  }, [slidesSig]);

  const safeActive = count > 0 ? Math.min(activeIndex, count - 1) : 0;

  const goTo = useCallback(
    (nextIndex: number) => {
      if (count <= 0) return;
      if (effectiveLoop) {
        setActiveIndex(wrapIndex(nextIndex, count));
      } else {
        setActiveIndex(Math.max(0, Math.min(count - 1, nextIndex)));
      }
    },
    [count, effectiveLoop]
  );

  const goNext = useCallback(() => {
    if (count <= 1) return;
    if (effectiveLoop) {
      setActiveIndex((prev) => wrapIndex(prev + 1, count));
    } else {
      setActiveIndex((prev) => (prev + 1 < count ? prev + 1 : 0));
    }
  }, [count, effectiveLoop]);

  const goPrev = useCallback(() => {
    if (count <= 1) return;
    if (effectiveLoop) {
      setActiveIndex((prev) => wrapIndex(prev - 1, count));
    } else {
      setActiveIndex((prev) => (prev - 1 >= 0 ? prev - 1 : count - 1));
    }
  }, [count, effectiveLoop]);

  // Gentle auto-advance that pauses on hover or pointer drag and respects prefers-reduced-motion
  useEffect(() => {
    if (!autoPlayMs || autoPlayMs <= 0 || count <= 1 || isPaused || isDragging) return;
    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced) return;

    const timer = window.setInterval(() => {
      goNext();
    }, autoPlayMs);

    return () => window.clearInterval(timer);
  }, [autoPlayMs, count, isPaused, isDragging, goNext]);

  // Pointer drag / mobile swipe with touchAction: 'pan-y' so vertical page scroll stays native
  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (count <= 1) return;
    dragRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      lastX: e.clientX,
      lastTime: performance.now(),
      velocityX: 0,
      moved: false,
    };
    setIsDragging(true);
    setIsPaused(true);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    const dx = e.clientX - state.startX;
    if (Math.abs(dx) > 6) {
      state.moved = true;
    }

    const now = performance.now();
    const dt = Math.max(1, now - state.lastTime);
    const instantVel = (e.clientX - state.lastX) / dt;
    state.velocityX = state.velocityX * 0.6 + instantVel * 0.4;
    state.lastX = e.clientX;
    state.lastTime = now;

    // Gentle resistance when dragging past ends in non-loop mode
    let clampedDx = dx;
    if (!effectiveLoop) {
      if ((safeActive === 0 && dx > 0) || (safeActive === count - 1 && dx < 0)) {
        clampedDx = dx * 0.32;
      }
    }

    setDragOffsetPx(clampedDx);
  };

  const finishPointerDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const state = dragRef.current;
    if (!state.active || state.pointerId !== e.pointerId) return;

    state.active = false;
    setIsDragging(false);

    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) {
        e.currentTarget.releasePointerCapture(e.pointerId);
      }
    } catch {
      // ignore
    }

    const dx = e.clientX - state.startX;
    const projected = dx + state.velocityX * 140;
    const cardStep = 190;

    if (Math.abs(projected) > 42) {
      const steps = Math.max(1, Math.min(2, Math.round(Math.abs(projected) / cardStep)));
      if (projected < 0) {
        goTo(safeActive + steps);
      } else {
        goTo(safeActive - steps);
      }
    }

    setDragOffsetPx(0);
    if (e.pointerType === 'touch') {
      setIsPaused(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    }
  };

  if (count === 0) return null;

  const activeSlide = slides[safeActive];
  const dragNormalized = dragOffsetPx / 210;

  return (
    <div
      className={cn('relative w-full select-none', className)}
      onPointerEnter={() => setIsPaused(true)}
      onPointerLeave={() => {
        if (!dragRef.current.active) setIsPaused(false);
      }}
    >
      {/* Subtle lateral edge fades integrating with the #0A0A0A dark section */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 z-30 w-10 sm:w-20 lg:w-28 bg-gradient-to-r from-[#0A0A0A] to-transparent"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 right-0 z-30 w-10 sm:w-20 lg:w-28 bg-gradient-to-l from-[#0A0A0A] to-transparent"
      />

      {/* 3D Perspective Coverflow Stage */}
      <div
        ref={stageRef}
        role="region"
        aria-roledescription="carousel"
        aria-label="Piezas destacadas"
        tabIndex={0}
        onKeyDown={handleKeyDown}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={finishPointerDrag}
        onPointerCancel={finishPointerDrag}
        style={{
          touchAction: 'pan-y',
          perspective: `calc(${cardWidth} * ${perspective})`,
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
          {slides.map((slide, index) => {
            const rawOffset = shortestSignedOffset(index, safeActive, count, effectiveLoop);
            const offset = rawOffset + dragNormalized;
            const absOffset = Math.abs(offset);

            // Cull far-off cards cleanly
            if (absOffset > 3.6) return null;

            const isOrange = index % 2 === 1;
            const translateXPercent = offset * 68;
            const translateZPx = -absOffset * depth * 220;
            const rotateYDeg = Math.max(-rotate * 1.35, Math.min(rotate * 1.35, -offset * rotate));
            const scale = Math.max(0.74, 1 - absOffset * 0.11);
            const opacity = Math.max(0, 1 - Math.max(0, absOffset - 0.15) * 0.3);
            const zIndex = Math.round(50 - absOffset * 10);
            const isCenter = index === safeActive;

            return (
              <div
                key={slide.id}
                onClick={() => {
                  if (dragRef.current.moved) return;
                  if (isCenter) {
                    onSelectActive?.(slide, index);
                  } else {
                    goTo(index);
                  }
                }}
                role="button"
                tabIndex={isCenter ? 0 : -1}
                aria-label={slide.title}
                aria-current={isCenter ? 'true' : undefined}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    if (isCenter) {
                      onSelectActive?.(slide, index);
                    } else {
                      goTo(index);
                    }
                  }
                }}
                style={{
                  zIndex,
                  opacity,
                  transform: `translate3d(${translateXPercent}%, 0, ${translateZPx}px) rotateY(${rotateYDeg}deg) scale(${scale})`,
                  transition: isDragging
                    ? 'none'
                    : 'transform 520ms cubic-bezier(0.22, 1, 0.36, 1), opacity 420ms ease',
                  willChange: 'transform, opacity',
                }}
                className={cn(
                  'absolute inset-0 overflow-hidden rounded-xl border-0 shadow-[0_24px_48px_-14px_rgba(0,0,0,0.65)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-krea-accent',
                  isOrange ? 'bg-[#D8522E]' : 'bg-white',
                  isCenter ? 'cursor-pointer' : 'cursor-pointer'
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
              onClick={goPrev}
              aria-label="Anterior"
              className="absolute left-4 z-40 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-krea-accent"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={goNext}
              aria-label="Siguiente"
              className="absolute right-4 z-40 inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/15 bg-black/60 text-white backdrop-blur-md transition-colors hover:bg-krea-accent"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}
      </div>

      {/* Clean Caption below active center piece (title + category/material, no prices/meta) */}
      {showCaption && activeSlide && (
        <div
          key={activeSlide.id}
          className="mt-2 flex flex-col items-center px-5 text-center"
        >
          <button
            type="button"
            onClick={() => onSelectActive?.(activeSlide, safeActive)}
            className="text-[18px] sm:text-[20px] font-normal leading-snug tracking-[-0.02em] text-white transition-colors hover:text-krea-accent focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-krea-accent rounded-md"
          >
            {activeSlide.title}
          </button>
          {activeSlide.subtitle && (
            <p className="mt-1 text-[13.5px] font-light text-white/55">
              {activeSlide.subtitle}
            </p>
          )}
        </div>
      )}

      {/* Optional pagination dots (disabled by default) */}
      {showPagination && count > 1 && (
        <div className="mt-5 flex items-center justify-center gap-1.5">
          {slides.map((slide, idx) => (
            <button
              key={slide.id}
              type="button"
              onClick={() => goTo(idx)}
              aria-label={`Ir a ${slide.title}`}
              className={cn(
                'h-1.5 rounded-full transition-all duration-300',
                idx === safeActive ? 'w-6 bg-krea-accent' : 'w-1.5 bg-white/25 hover:bg-white/50'
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
