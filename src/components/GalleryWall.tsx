import { useMemo, useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import { useDrivePhotos } from '../hooks/useDrivePhotos';

interface WallPhoto {
  id: string;
  image: string;
  alt: string;
  widthClass: string;
}

const ROW_1: WallPhoto[] = [
  {
    id: 'w1',
    image: './img/soporte-joystick-ps5.jpg',
    alt: 'Soporte Joystick PS5 impreso en 3D',
    widthClass: 'w-[220px] sm:w-[360px] lg:w-[410px]',
  },
  {
    id: 'w2',
    image: './img/medalla-campamento.jpg',
    alt: 'Medalla personalizada en relieve',
    widthClass: 'w-[200px] sm:w-[300px] lg:w-[330px]',
  },
  {
    id: 'w3',
    image: './img/arbol-navideno-nuevo.jpg',
    alt: 'Árbol geométrico en espiral',
    widthClass: 'w-[210px] sm:w-[320px] lg:w-[350px]',
  },
  {
    id: 'w4',
    image: './img/snoopy-navideno.jpg',
    alt: 'Figura multicolor impresa en 3D',
    widthClass: 'w-[220px] sm:w-[340px] lg:w-[380px]',
  },
  {
    id: 'w5',
    image: './img/soporte-auricular-escritorio.jpg',
    alt: 'Soporte de auricular negro mate',
    widthClass: 'w-[210px] sm:w-[330px] lg:w-[360px]',
  },
];

const ROW_2: WallPhoto[] = [
  {
    id: 'w6',
    image: './img/gnomo-navideno.jpg',
    alt: 'Figura crema mate impresa en 3D',
    widthClass: 'w-[210px] sm:w-[320px] lg:w-[350px]',
  },
  {
    id: 'w7',
    image: './img/soporte-auricular-escritorio.jpg',
    alt: 'Soporte de escritorio negro mate',
    widthClass: 'w-[230px] sm:w-[390px] lg:w-[440px]',
  },
  {
    id: 'w8',
    image: './img/grinch-navideno.jpg',
    alt: 'Figura detallada impresa en 3D',
    widthClass: 'w-[210px] sm:w-[330px] lg:w-[360px]',
  },
  {
    id: 'w9',
    image: './img/medalla-campamento.jpg',
    alt: 'Relieve personalizado en PLA blanco',
    widthClass: 'w-[200px] sm:w-[310px] lg:w-[340px]',
  },
  {
    id: 'w10',
    image: './img/soporte-joystick-ps5.jpg',
    alt: 'Base orgánica impresa en 3D',
    widthClass: 'w-[220px] sm:w-[350px] lg:w-[390px]',
  },
];

export function GalleryWall() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const { photos: drivePhotos } = useDrivePhotos();

  const { row1Items, row2Items } = useMemo(() => {
    if (drivePhotos.length < 2) {
      return { row1Items: ROW_1, row2Items: ROW_2 };
    }

    const row1 = ROW_1.map((slot, idx) => {
      const photo = drivePhotos[idx % drivePhotos.length];
      return {
        ...slot,
        id: `drive-r1-${photo.id}-${idx}`,
        image: photo.url,
        alt: photo.name,
      };
    });

    const offset = Math.max(1, Math.floor(drivePhotos.length / 2));
    const row2 = ROW_2.map((slot, idx) => {
      const photo = drivePhotos[(idx + offset) % drivePhotos.length];
      return {
        ...slot,
        id: `drive-r2-${photo.id}-${idx}`,
        image: photo.url,
        alt: photo.name,
      };
    });

    return { row1Items: row1, row2Items: row2 };
  }, [drivePhotos]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  // Desktop (>= md): opposite horizontal drift linked to vertical scroll
  const row1X = useTransform(scrollYProgress, [0, 1], prefersReduced ? [0, 0] : [16, -200]);
  const row2X = useTransform(scrollYProgress, [0, 1], prefersReduced ? [0, 0] : [-180, 30]);

  const renderDesktopPhoto = (item: WallPhoto) => (
    <div
      key={item.id}
      className={`group shrink-0 ${item.widthClass} h-[240px] sm:h-[300px] lg:h-[330px] overflow-hidden rounded-xl bg-krea-hueso`}
    >
      <img
        src={item.image}
        alt={item.alt}
        loading="lazy"
        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
      />
    </div>
  );

  const renderMobilePhoto = (item: WallPhoto, keyPrefix: string, idx: number) => (
    <div
      key={`${keyPrefix}-${item.id}-${idx}`}
      className={`shrink-0 ${item.widthClass} h-[196px] overflow-hidden rounded-xl bg-krea-hueso`}
    >
      <img
        src={item.image}
        alt={item.alt}
        loading="lazy"
        className="h-full w-full object-cover"
      />
    </div>
  );

  return (
    <section
      id="proceso"
      ref={sectionRef}
      className="overflow-x-hidden bg-white pt-0 pb-20 sm:pb-28"
    >
      {/* Mobile (< md): smooth GPU continuous opposite-direction infinite marquee */}
      <div className="flex flex-col gap-3.5 md:hidden">
        <div className="overflow-hidden">
          <div className="animate-gallery-marquee-left flex w-max items-stretch">
            <div className="flex shrink-0 gap-3.5 pr-3.5">
              {row1Items.map((item, idx) => renderMobilePhoto(item, 'm1a', idx))}
            </div>
            <div className="flex shrink-0 gap-3.5 pr-3.5" aria-hidden="true">
              {row1Items.map((item, idx) => renderMobilePhoto(item, 'm1b', idx))}
            </div>
          </div>
        </div>

        <div className="overflow-hidden">
          <div className="animate-gallery-marquee-right flex w-max items-stretch">
            <div className="flex shrink-0 gap-3.5 pr-3.5">
              {row2Items.map((item, idx) => renderMobilePhoto(item, 'm2a', idx))}
            </div>
            <div className="flex shrink-0 gap-3.5 pr-3.5" aria-hidden="true">
              {row2Items.map((item, idx) => renderMobilePhoto(item, 'm2b', idx))}
            </div>
          </div>
        </div>
      </div>

      {/* Desktop (>= md): untouched scroll-linked opposite horizontal drift */}
      <div className="hidden md:flex flex-col gap-5">
        <motion.div
          style={{ x: row1X }}
          className="flex items-stretch gap-5 pl-12 will-change-transform"
        >
          {row1Items.map(renderDesktopPhoto)}
        </motion.div>

        <motion.div
          style={{ x: row2X }}
          className="flex items-stretch gap-5 pl-24 will-change-transform"
        >
          {row2Items.map(renderDesktopPhoto)}
        </motion.div>
      </div>
    </section>
  );
}
