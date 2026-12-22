import { motion, useReducedMotion } from 'framer-motion';
import { EQUIPO_ESTUDIOS, NEGOCIO, type StudioPartner } from '../data/kreaData';
import { openInstagramDM } from '../lib/instagramDm';
import { EDITORIAL_EASE } from '../lib/utils';

function StudioMonochromeMark({ studio }: { studio: StudioPartner }) {
  return (
    <a
      href={studio.url}
      target="_blank"
      rel="noopener noreferrer"
      className="group inline-flex shrink-0 items-center gap-3.5 px-8 sm:px-12 text-[#9A9AA0] transition-colors duration-300 hover:text-white"
    >
      {/* Crisp monochrome architectural emblem per real studio */}
      {studio.id === 'ilt' && (
        <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <rect x="2" y="2" width="24" height="24" rx="2" stroke="currentColor" strokeWidth="1.5" />
          <path d="M8 7V21M12 7V21H20M16 10V17" stroke="currentColor" strokeWidth="1.8" strokeLinecap="square" />
        </svg>
      )}
      {studio.id === 'jcu' && (
        <svg width="26" height="26" viewBox="0 0 28 28" fill="none" aria-hidden="true">
          <path d="M23 11V4H4V24H13" stroke="currentColor" strokeWidth="1.5" />
          <text
            x="11"
            y="21"
            fill="currentColor"
            style={{ fontSize: '9px', fontWeight: 500, letterSpacing: '0.04em' }}
          >
            JCU
          </text>
        </svg>
      )}
      {studio.id === 'vasu' && (
        <svg width="28" height="24" viewBox="0 0 32 24" fill="none" aria-hidden="true">
          <path
            d="M3 4L9 20V4L17 20H23V4H16L22 20H29V4"
            stroke="currentColor"
            strokeWidth="1.7"
            strokeLinejoin="miter"
          />
        </svg>
      )}
      {studio.id === 'jg' && (
        <svg width="24" height="26" viewBox="0 0 24 28" fill="none" aria-hidden="true">
          <path
            d="M11 3V19C11 22.5 8.5 24 5.5 24C4 24 3 23.5 3 23.5"
            stroke="currentColor"
            strokeWidth="1.8"
          />
          <path
            d="M20 13C20 9.8 17.6 8 15 8C12.2 8 10.5 10.2 10.5 14V18C10.5 21.8 12.6 24 15.5 24C18.4 24 20 22 20 19V16.5H15.5"
            stroke="currentColor"
            strokeWidth="1.8"
          />
        </svg>
      )}

      <span className="flex items-baseline gap-1.5 whitespace-nowrap">
        <span className="text-[19px] sm:text-[21px] font-medium tracking-[-0.02em]">
          {studio.label}
        </span>
        <span className="text-[13px] sm:text-[14px] font-light tracking-[0.06em] opacity-75">
          {studio.sublabel}
        </span>
      </span>
    </a>
  );
}

export function ManifestoSection() {
  const prefersReduced = useReducedMotion();

  // Duplicate cleanly so -50% translate creates a seamless infinite marquee at any viewport width
  const marqueeHalf = [...EQUIPO_ESTUDIOS, ...EQUIPO_ESTUDIOS, ...EQUIPO_ESTUDIOS];
  const marqueeFull = [...marqueeHalf, ...marqueeHalf];

  return (
    <section
      id="nosotros"
      className="relative overflow-hidden bg-krea-dark-surface pt-24 pb-0 sm:pt-32 lg:pt-36 text-white"
    >
      <div className="mx-auto max-w-[1320px] px-5 sm:px-8 lg:px-12">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12 items-start">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 16 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
            className="md:col-span-3"
          >
            <span className="text-[14px] font-light tracking-[0.02em] text-krea-accent">
              Sobre el estudio
            </span>
          </motion.div>

          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 18 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, amount: 'some' }}
            transition={{ duration: 0.55, delay: 0.05, ease: EDITORIAL_EASE }}
            className="md:col-span-9"
          >
            <h2 className="font-display text-[clamp(1.85rem,4vw,3.45rem)] font-light leading-[1.14] tracking-[-0.04em] text-white text-pretty">
              ¿Querés hacer realidad una{' '}
              <span className="font-medium">maqueta</span>, un prototipo o algún otro proyecto?{' '}
              <a
                href={NEGOCIO.link}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => openInstagramDM(e)}
                className="font-medium text-krea-accent underline decoration-krea-accent decoration-[1.5px] underline-offset-[8px] transition-colors duration-200 hover:text-white hover:decoration-white"
              >
                Escribinos aquí
              </a>
              .
            </h2>
          </motion.div>
        </div>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.55, delay: 0.08, ease: EDITORIAL_EASE }}
          className="mt-16 sm:mt-24 grid grid-cols-1 gap-8 md:grid-cols-12"
        >
          <div className="md:col-span-6" />
          <div className="md:col-span-3">
            <p className="text-[14.5px] font-light leading-[1.65] text-krea-dark-muted">
              En Krea3D.Estudio combinamos arquitectura, modelado paramétrico e impresión 3D para
              estudios, marcas y creadores desde CABA.
            </p>
          </div>
          <div className="md:col-span-3">
            <p className="text-[14.5px] font-light leading-[1.65] text-krea-dark-muted">
              Trabajamos con PLA y PETG alta definición, con entregas cuidadas y envíos a todo CABA.
            </p>
          </div>
        </motion.div>
      </div>

      {/* Infinite Monochrome Horizontal Marquee of the 4 Founding Studios — exact symmetric vertical padding & clear title separation */}
      <div className="mt-20 sm:mt-24 border-t border-white/[0.06] py-20 sm:py-24 flex flex-col gap-12">
        <div className="mx-auto w-full max-w-[1320px] px-5 sm:px-8 lg:px-12">
          <p className="text-[13px] font-light text-white/45 text-center">
            Estudios de arquitectura que conforman KREA
          </p>
        </div>

        <div className="studios-marquee-wrap marquee-edge-mask relative overflow-hidden">
          <div className="animate-studios-marquee flex w-max items-center">
            {marqueeFull.map((studio, index) => (
              <StudioMonochromeMark key={`${studio.id}-${index}`} studio={studio} />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
