import { useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useSpring,
  useTransform,
} from 'framer-motion';
import { EDITORIAL_EASE } from '../lib/utils';

const CAPABILITIES = ['Impresión 3D', 'Modelado 3D', 'Prototipado', 'Maquetas'];

interface InlineRenderProps {
  src: string;
  alt: string;
  scrollYProgress: ReturnType<typeof useScroll>['scrollYProgress'];
  rotateFrom: number;
  rotateTo: number;
  prefersReduced: boolean | null;
}

function InlineRender({
  src,
  alt,
  scrollYProgress,
  rotateFrom,
  rotateTo,
  prefersReduced,
}: InlineRenderProps) {
  const rawRotate = useTransform(
    scrollYProgress,
    [0, 1],
    prefersReduced ? [0, 0] : [rotateFrom, rotateTo]
  );
  const rawScale = useTransform(
    scrollYProgress,
    [0, 0.5, 1],
    prefersReduced ? [1, 1, 1] : [0.94, 1.06, 0.96]
  );
  const rotate = useSpring(rawRotate, { stiffness: 120, damping: 20 });
  const scale = useSpring(rawScale, { stiffness: 120, damping: 20 });

  return (
    <motion.span
      style={{ rotate, scale }}
      whileHover={prefersReduced ? undefined : { scale: 1.12, rotate: 0 }}
      className="mx-1.5 sm:mx-2.5 inline-flex h-[0.92em] w-[0.92em] align-[-0.14em] overflow-hidden rounded-lg bg-krea-hueso p-[2px] shadow-contact ring-1 ring-black/[0.06]"
    >
      <img
        src={src}
        alt={alt}
        className="h-full w-full rounded-[6px] object-cover"
        loading="lazy"
      />
    </motion.span>
  );
}

export function EditorialStatement() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  return (
    <section
      id="servicios"
      ref={sectionRef}
      className="bg-white py-20 sm:py-36 lg:py-40"
    >
      <div className="mx-auto max-w-[1140px] px-5 sm:px-8 lg:px-12">
        <motion.h2
          initial={prefersReduced ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.65, ease: EDITORIAL_EASE }}
          className="font-display text-[clamp(2rem,5vw,4.15rem)] font-light leading-[1.12] tracking-[-0.035em] text-krea-tinta"
        >
          Convertimos
          <InlineRender
            src="./img/soporte-joystick-ps5.jpg"
            alt="Pieza orgánica PS5 impresa en 3D"
            scrollYProgress={scrollYProgress}
            rotateFrom={-9}
            rotateTo={8}
            prefersReduced={prefersReduced}
          />
          <span className="font-medium">archivos digitales</span> en piezas
          <InlineRender
            src="./img/gnomo-navideno.jpg"
            alt="Figura crema mate impresa en 3D"
            scrollYProgress={scrollYProgress}
            rotateFrom={8}
            rotateTo={-9}
            prefersReduced={prefersReduced}
          />
          físicas con{' '}
          <span className="font-medium">tolerancias exactas</span>
          <InlineRender
            src="./img/soporte-auricular-escritorio.jpg"
            alt="Soporte negro mate impreso en 3D"
            scrollYProgress={scrollYProgress}
            rotateFrom={-7}
            rotateTo={9}
            prefersReduced={prefersReduced}
          />
          y acabados
          <InlineRender
            src="./img/medalla-campamento.jpg"
            alt="Medalla personalizada en relieve"
            scrollYProgress={scrollYProgress}
            rotateFrom={10}
            rotateTo={-7}
            prefersReduced={prefersReduced}
          />
          <span className="font-medium">de estudio.</span>
        </motion.h2>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.6, delay: 0.08, ease: EDITORIAL_EASE }}
          className="mt-12 sm:mt-14 flex flex-col items-start sm:flex-row sm:items-center sm:justify-between gap-5"
        >
          <p className="text-[14.5px] font-light text-krea-suave max-w-[38ch]">
            Trabajamos desde tu archivo <span className="font-normal text-krea-tinta">.STL</span> o{' '}
            <span className="font-normal text-krea-tinta">.3MF</span>, o diseñamos la pieza desde cero.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {CAPABILITIES.map((item) => (
              <span
                key={item}
                className="rounded-lg border border-krea-tinta/10 bg-krea-light-surface px-3.5 py-1.5 text-[13px] font-light text-krea-tinta"
              >
                {item}
              </span>
            ))}
          </div>
        </motion.div>
      </div>
    </section>
  );
}
