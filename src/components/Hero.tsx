import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import { ArrowDownRight, ArrowUpRight } from 'lucide-react';
import { NEGOCIO } from '../data/kreaData';
import { EDITORIAL_EASE } from '../lib/utils';

const ROTATING_WORDS = ['real.', 'preciso.', 'tangible.', 'físico.'];

const HERO_PIECES = [
  {
    src: './img/soporte-auricular-escritorio.jpg',
    alt: 'Soporte minimalista de auriculares impreso en 3D',
    className:
      'hidden lg:block left-[2%] xl:left-[4%] top-[10%] w-[160px] xl:w-[184px] aspect-[4/5] -rotate-[6deg]',
    yRange: [0, -64] as [number, number],
    rotateRange: [-6, -11] as [number, number],
  },
  {
    src: './img/medalla-campamento.jpg',
    alt: 'Medalla personalizada en relieve impresa en 3D',
    className:
      'hidden lg:block left-[7%] xl:left-[10%] bottom-[8%] w-[142px] xl:w-[162px] aspect-square rotate-[5deg]',
    yRange: [0, -36] as [number, number],
    rotateRange: [5, 9] as [number, number],
  },
  {
    src: './img/soporte-joystick-ps5.jpg',
    alt: 'Soporte orgánico para joystick PS5 impreso en 3D',
    className:
      'hidden lg:block right-[2%] xl:right-[4%] top-[8%] w-[164px] xl:w-[190px] aspect-[4/5] rotate-[5deg]',
    yRange: [0, -72] as [number, number],
    rotateRange: [5, 11] as [number, number],
  },
  {
    src: './img/arbol-navideno-nuevo.jpg',
    alt: 'Pieza geométrica en espiral impresa en 3D',
    className:
      'hidden lg:block right-[7%] xl:right-[10%] bottom-[8%] w-[140px] xl:w-[160px] aspect-square -rotate-[5deg]',
    yRange: [0, -44] as [number, number],
    rotateRange: [-5, -9] as [number, number],
  },
];

function FloatingPiece({
  piece,
  index,
  scrollYProgress,
  prefersReduced,
}: {
  piece: (typeof HERO_PIECES)[number];
  index: number;
  scrollYProgress: ReturnType<typeof useScroll>['scrollYProgress'];
  prefersReduced: boolean | null;
}) {
  const y = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReduced ? [0, 0] : piece.yRange
  );
  const rotate = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReduced ? [0, 0] : piece.rotateRange
  );

  return (
    <motion.div
      style={{ y, rotate }}
      initial={prefersReduced ? false : { opacity: 0, scale: 0.92, y: 24 }}
      animate={{ opacity: 1, scale: 1, y: 0 }}
      transition={{
        duration: 0.85,
        delay: 0.14 + index * 0.07,
        ease: EDITORIAL_EASE,
      }}
      whileHover={prefersReduced ? undefined : { scale: 1.04, zIndex: 20 }}
      className={`absolute z-10 overflow-hidden rounded-xl bg-krea-hueso p-1 shadow-contact ring-1 ring-black/[0.05] ${piece.className}`}
    >
      <img
        src={piece.src}
        alt={piece.alt}
        className="h-full w-full rounded-lg object-cover"
      />
    </motion.div>
  );
}

export function Hero() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const [wordIndex, setWordIndex] = useState(0);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start start', 'end start'],
  });

  useEffect(() => {
    if (prefersReduced) return;
    const interval = window.setInterval(() => {
      setWordIndex((prev) => (prev + 1) % ROTATING_WORDS.length);
    }, 2400);
    return () => window.clearInterval(interval);
  }, [prefersReduced]);

  return (
    <section
      id="top"
      ref={sectionRef}
      className="relative flex min-h-[100svh] flex-col justify-center overflow-hidden bg-white pt-24 pb-12 sm:pt-32 sm:pb-20 lg:pt-28 lg:pb-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0"
        style={{
          backgroundImage:
            'radial-gradient(50% 42% at 50% 24%, rgba(216, 82, 46, 0.05) 0%, rgba(255, 255, 255, 0) 70%)',
        }}
      />

      <div className="relative mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-12">
        {HERO_PIECES.map((piece, idx) => (
          <FloatingPiece
            key={piece.src}
            piece={piece}
            index={idx}
            scrollYProgress={scrollYProgress}
            prefersReduced={prefersReduced}
          />
        ))}

        <div className="relative z-20 mx-auto flex max-w-[760px] flex-col items-center text-center">
          <motion.h1
            initial={prefersReduced ? false : { opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, ease: EDITORIAL_EASE }}
            className="font-display text-[clamp(2.2rem,8.4vw,4.9rem)] sm:text-[clamp(2.55rem,5.8vw,4.9rem)] font-light leading-[1.08] tracking-[-0.04em] text-krea-tinta text-balance"
          >
            Impresión 3D para llevar tus{' '}
            <span className="font-medium">ideas</span> a lo{' '}
            <span className="inline-grid align-baseline">
              {/* Invisible baseline & height sizer prevents any vertical jump during swap */}
              <span
                aria-hidden="true"
                className="invisible col-start-1 row-start-1 font-medium select-none pointer-events-none"
              >
                {ROTATING_WORDS[wordIndex]}
              </span>
              <AnimatePresence mode="wait">
                <motion.span
                  key={ROTATING_WORDS[wordIndex]}
                  initial={prefersReduced ? false : { y: 10, opacity: 0, filter: 'blur(3px)' }}
                  animate={{ y: 0, opacity: 1, filter: 'blur(0px)' }}
                  exit={prefersReduced ? undefined : { y: -10, opacity: 0, filter: 'blur(3px)' }}
                  transition={{ duration: 0.34, ease: EDITORIAL_EASE }}
                  className="col-start-1 row-start-1 font-medium text-krea-accent underline decoration-krea-accent/35 decoration-2 underline-offset-[8px]"
                >
                  {ROTATING_WORDS[wordIndex]}
                </motion.span>
              </AnimatePresence>
            </span>
          </motion.h1>

          <motion.p
            initial={prefersReduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.1, ease: EDITORIAL_EASE }}
            className="mt-6 max-w-[48ch] text-[16px] sm:text-[18px] font-light leading-[1.55] tracking-[-0.01em] text-krea-suave text-pretty"
          >
            Modelado digital, maquetas de arquitectura, prototipado funcional y objetos de diseño
            fabricados a medida en CABA.
          </motion.p>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.7, delay: 0.18, ease: EDITORIAL_EASE }}
            className="mt-9 flex flex-wrap items-center justify-center gap-3"
          >
            <a
              href="#catalogo"
              className="group inline-flex items-center justify-center gap-2 rounded-lg bg-krea-dark-surface px-6 py-3 text-[14.5px] font-normal text-white shadow-contact transition-colors duration-200 hover:bg-krea-accent"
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
              className="group inline-flex items-center justify-center gap-2 rounded-lg border border-krea-tinta/15 bg-white px-6 py-3 text-[14.5px] font-normal text-krea-tinta transition-colors duration-200 hover:border-krea-tinta/35 hover:bg-krea-light-surface"
            >
              <span>Cotizar a medida</span>
              <ArrowUpRight
                className="h-4 w-4 text-krea-tinta/55 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                aria-hidden="true"
              />
            </a>
          </motion.div>

          {/* Clean mobile visual strip */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.75, delay: 0.24, ease: EDITORIAL_EASE }}
            className="mt-12 grid w-full max-w-md grid-cols-4 gap-2.5 lg:hidden"
          >
            {HERO_PIECES.map((piece, idx) => (
              <div
                key={piece.src}
                className={`overflow-hidden rounded-xl bg-krea-hueso p-1 shadow-contact ring-1 ring-black/[0.05] ${
                  idx % 2 === 0 ? '-rotate-2' : 'rotate-2 translate-y-2'
                }`}
              >
                <img
                  src={piece.src}
                  alt={piece.alt}
                  className="aspect-square w-full rounded-lg object-cover"
                />
              </div>
            ))}
          </motion.div>
        </div>
      </div>
    </section>
  );
}
