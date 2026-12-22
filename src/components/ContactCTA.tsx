import { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight } from 'lucide-react';
import { NEGOCIO } from '../data/kreaData';
import { openInstagramDM } from '../lib/instagramDm';
import { EDITORIAL_EASE } from '../lib/utils';
import { ActionSwapCascadeButton } from './ui/be-ui-action-swap';

export function ContactCTA() {
  const [hovered, setHovered] = useState(false);
  const prefersReduced = useReducedMotion();

  return (
    <section
      id="contacto"
      className="relative overflow-x-clip bg-white pt-6 pb-32 sm:pt-10 sm:pb-36"
    >
      <div className="mx-auto flex max-w-[820px] flex-col items-center px-5 text-center sm:px-8">
        {/* 3 Fanned Real KREA Cards */}
        <motion.div
          onHoverStart={() => setHovered(true)}
          onHoverEnd={() => setHovered(false)}
          initial={prefersReduced ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.5, ease: EDITORIAL_EASE }}
          className="relative mb-10 flex h-36 sm:h-40 w-full max-w-[340px] items-center justify-center cursor-pointer"
        >
          <motion.div
            animate={
              prefersReduced
                ? undefined
                : hovered
                  ? { x: -80, y: 6, rotate: -15, scale: 1.03 }
                  : { x: -62, y: 10, rotate: -10, scale: 1 }
            }
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            className="absolute h-28 w-28 sm:h-32 sm:w-32 overflow-hidden rounded-xl bg-krea-hueso p-1 shadow-contact ring-1 ring-black/[0.06]"
          >
            <img
              src="./img/soporte-auricular-escritorio.jpg"
              alt="Soporte de escritorio negro mate"
              loading="lazy"
              className="h-full w-full rounded-lg object-cover"
            />
          </motion.div>

          <motion.div
            animate={
              prefersReduced
                ? undefined
                : hovered
                  ? { x: 80, y: 6, rotate: 15, scale: 1.03 }
                  : { x: 62, y: 10, rotate: 10, scale: 1 }
            }
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            className="absolute h-28 w-28 sm:h-32 sm:w-32 overflow-hidden rounded-xl bg-krea-hueso p-1 shadow-contact ring-1 ring-black/[0.06]"
          >
            <img
              src="./img/soporte-joystick-ps5.jpg"
              alt="Soporte orgánico para joystick PS5"
              loading="lazy"
              className="h-full w-full rounded-lg object-cover"
            />
          </motion.div>

          <motion.div
            animate={
              prefersReduced
                ? undefined
                : hovered
                  ? { y: -8, scale: 1.05 }
                  : { y: 0, scale: 1 }
            }
            transition={{ type: 'spring', stiffness: 260, damping: 24 }}
            className="relative z-10 h-32 w-32 sm:h-36 sm:w-36 overflow-hidden rounded-xl bg-white p-1 shadow-contact-lg ring-1 ring-black/[0.08]"
          >
            <img
              src="./img/medalla-campamento.jpg"
              alt="Medalla personalizada impresa en 3D"
              loading="lazy"
              className="h-full w-full rounded-lg object-cover"
            />
          </motion.div>
        </motion.div>

        <motion.h2
          initial={prefersReduced ? false : { opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.5, delay: 0.04, ease: EDITORIAL_EASE }}
          className="font-display text-[clamp(2.15rem,5vw,3.9rem)] font-light leading-[1.06] tracking-[-0.04em] text-black text-balance"
        >
          ¿Tenés una idea en mente?{' '}
          <span className="font-medium text-black">La hacemos real.</span>
        </motion.h2>

        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 14 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.5, delay: 0.08, ease: EDITORIAL_EASE }}
          className="mt-8 flex flex-wrap items-center justify-center gap-3"
        >
          <a
            href={NEGOCIO.link}
            target="_blank"
            rel="noopener noreferrer"
            onClick={(e) => openInstagramDM(e)}
            className="group inline-flex h-12 min-w-[168px] items-center justify-center gap-2 rounded-lg bg-krea-dark-surface px-7 text-[14.5px] font-normal text-white shadow-contact transition-colors duration-200 hover:bg-krea-accent"
          >
            <span>Contacto</span>
            <ArrowUpRight
              className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
              aria-hidden="true"
            />
          </a>

          <ActionSwapCascadeButton
            valueToCopy={NEGOCIO.email}
            idleLabel={NEGOCIO.email}
            copiedLabel="Mail copiado"
            className="h-12"
          />
        </motion.div>

        <motion.p
          initial={prefersReduced ? false : { opacity: 0, y: 10 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 'some' }}
          transition={{ duration: 0.45, delay: 0.12, ease: EDITORIAL_EASE }}
          className="mt-5 text-[13.5px] font-light text-krea-suave"
        >
          Cotizaciones rápidas · Envíos a todo CABA · Archivos .STL, .3MF o diseño desde cero
        </motion.p>
      </div>
    </section>
  );
}
