import { useMemo, useRef } from 'react';
import {
  motion,
  useReducedMotion,
  useScroll,
  useTransform,
} from 'framer-motion';
import { PRODUCTOS } from '../data/kreaData';
import { useDrivePhotos } from '../hooks/useDrivePhotos';
import { handleDriveImageError } from '../lib/driveImageFallback';
import { buildVariedAlternatingRow, type PhotoTone } from '../lib/photoTone';

interface StockPhoto {
  id: string;
  image: string;
  fallbackUrl?: string;
  alt: string;
  tone: PhotoTone;
  category: string;
}

const LOCAL_STOCK_PHOTOS: StockPhoto[] = PRODUCTOS.filter((p) => Boolean(p.imagen)).map((p) => ({
  id: `local-${p.id}`,
  image: p.imagen,
  alt: p.nombre,
  tone: p.tone ?? 'white',
  category: p.categoria || 'General',
}));

export function GalleryWall() {
  const sectionRef = useRef<HTMLElement>(null);
  const prefersReduced = useReducedMotion();
  const { photos: drivePhotos } = useDrivePhotos();

  const { row1Items, row2Items } = useMemo(() => {
    const driveStock: StockPhoto[] = drivePhotos.map((photo) => ({
      id: `drive-${photo.id}`,
      image: photo.url,
      fallbackUrl: photo.fallbackUrl,
      alt: photo.name,
      tone: photo.tone,
      category: photo.category || 'General',
    }));

    // Always combine live Google Drive stock photos + local stock photos (never replace local)
    const combinedStock = [...driveStock, ...LOCAL_STOCK_PHOTOS];

    // Even length (>= 8) guarantees unbroken white <-> orange alternation & rich variety across rows
    const rowCount = Math.max(8, Math.ceil(combinedStock.length / 2) * 2);

    const row1Photos = buildVariedAlternatingRow(combinedStock, rowCount, 'white', 0);
    const row2Photos = buildVariedAlternatingRow(
      combinedStock,
      rowCount,
      'orange',
      Math.max(1, Math.floor(combinedStock.length / 2))
    );

    const row1 = row1Photos.map((photo, idx) => ({
      ...photo,
      id: `r1-${photo.id}-${idx}`,
    }));

    const row2 = row2Photos.map((photo, idx) => ({
      ...photo,
      id: `r2-${photo.id}-${idx}`,
    }));

    return { row1Items: row1, row2Items: row2 };
  }, [drivePhotos]);

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start end', 'end start'],
  });

  // Desktop (>= md): opposite horizontal drift linked to vertical scroll
  const row1X = useTransform(scrollYProgress, [0, 1], prefersReduced ? [0, 0] : [16, -200]);
  const row2X = useTransform(scrollYProgress, [0, 1], prefersReduced ? [0, 0] : [-180, 30]);

  const renderDesktopPhoto = (item: StockPhoto) => (
    <div
      key={item.id}
      className={`group shrink-0 w-[250px] lg:w-[290px] aspect-square overflow-hidden rounded-xl ${
        item.tone === 'orange' ? 'bg-[#D8522E]' : 'bg-white'
      }`}
    >
      <img
        src={item.image}
        alt={item.alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={(e) =>
          handleDriveImageError(e, {
            fallbackUrl: item.fallbackUrl,
            tone: item.tone,
          })
        }
        className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-[1.03]"
      />
    </div>
  );

  const renderMobilePhoto = (item: StockPhoto, keyPrefix: string, idx: number) => (
    <div
      key={`${keyPrefix}-${item.id}-${idx}`}
      className={`shrink-0 w-[196px] aspect-square overflow-hidden rounded-xl ${
        item.tone === 'orange' ? 'bg-[#D8522E]' : 'bg-white'
      }`}
    >
      <img
        src={item.image}
        alt={item.alt}
        loading="lazy"
        referrerPolicy="no-referrer"
        onError={(e) =>
          handleDriveImageError(e, {
            fallbackUrl: item.fallbackUrl,
            tone: item.tone,
          })
        }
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
      {/* Mobile (< md): smooth GPU continuous opposite-direction infinite marquee (1:1 square cards) */}
      <div
        className="flex flex-col gap-3.5 md:hidden"
        style={{
          maskImage:
            'linear-gradient(to right, transparent 0%, black 5%, black 95%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0%, black 5%, black 95%, transparent 100%)',
        }}
      >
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

      {/* Desktop (>= md): scroll-linked opposite horizontal drift (1:1 square cards) */}
      <div
        className="hidden md:flex flex-col gap-5"
        style={{
          maskImage:
            'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)',
          WebkitMaskImage:
            'linear-gradient(to right, transparent 0%, black 7%, black 93%, transparent 100%)',
        }}
      >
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
