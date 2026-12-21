import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowUpRight, Layers, Ruler, X } from 'lucide-react';
import {
  buildInquiryUrl,
  CATEGORIA_LABELS,
  FILAMENT_COLORS,
  type Product,
} from '../data/kreaData';
import { handleDriveImageError } from '../lib/driveImageFallback';
import { cn, EDITORIAL_EASE } from '../lib/utils';

interface ProductModalProps {
  product: Product | null;
  onClose: () => void;
}

export function ProductModal({ product, onClose }: ProductModalProps) {
  const [selectedColor, setSelectedColor] = useState<string>(FILAMENT_COLORS[0].name);

  useEffect(() => {
    if (!product) return;
    setSelectedColor(FILAMENT_COLORS[0].name);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [product, onClose]);

  const inquiryHref = product
    ? buildInquiryUrl(
        `Hola KREA! Quiero consultar por "${product.nombre}" (${product.material}, color ${selectedColor}).`
      )
    : '#';

  return (
    <AnimatePresence>
      {product && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22 }}
          onClick={onClose}
          className="fixed inset-0 z-[70] flex items-center justify-center bg-black/75 p-4 sm:p-6 backdrop-blur-md"
          role="dialog"
          aria-modal="true"
          aria-labelledby="modal-product-title"
        >
          <motion.div
            initial={{ opacity: 0, y: 18, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.97 }}
            transition={{ duration: 0.3, ease: EDITORIAL_EASE }}
            onClick={(e) => e.stopPropagation()}
            className="relative grid w-full max-w-[780px] grid-cols-1 overflow-hidden rounded-xl border border-white/10 bg-[#121212] text-white shadow-2xl md:grid-cols-12"
          >
            <button
              type="button"
              onClick={onClose}
              aria-label="Cerrar detalle"
              className="absolute right-3.5 top-3.5 z-20 inline-flex h-9 w-9 items-center justify-center rounded-lg bg-black/60 text-white/80 backdrop-blur-md transition-colors hover:bg-krea-accent hover:text-white"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="relative aspect-square md:aspect-auto md:col-span-6 bg-[#0C0C0C] overflow-hidden">
              {product.imagen ? (
                <img
                  src={product.imagen}
                  alt={product.nombre}
                  referrerPolicy="no-referrer"
                  onError={(e) =>
                    handleDriveImageError(e, {
                      fallbackUrl: product.fallbackImagen,
                      tone: product.tone,
                    })
                  }
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[260px] flex-col items-center justify-center p-8 text-center">
                  <svg
                    viewBox="0 0 120 120"
                    fill="none"
                    aria-hidden="true"
                    className="mb-4 h-28 w-28 text-white/80"
                  >
                    <polygon
                      points="60,14 102,38 102,84 60,108 18,84 18,38"
                      stroke="currentColor"
                      strokeWidth="1.2"
                      strokeOpacity="0.45"
                    />
                    <polygon
                      points="60,26 90,44 90,78 60,96 30,78 30,44"
                      stroke="#D8522E"
                      strokeWidth="1.4"
                      fill="rgba(216,82,46,0.1)"
                    />
                  </svg>
                  <p className="text-[13px] font-light text-white/55 max-w-[26ch]">
                    Fabricado bajo pedido según plano, archivo 3D o escala solicitada.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-col justify-between p-6 sm:p-8 md:col-span-6">
              <div>
                <span className="text-[12.5px] font-light text-krea-accent">
                  {CATEGORIA_LABELS[product.categoria] ?? product.categoria}
                </span>
                <h3
                  id="modal-product-title"
                  className="mt-1.5 font-display text-[24px] sm:text-[28px] font-normal leading-[1.12] tracking-[-0.03em] text-white"
                >
                  {product.nombre}
                </h3>

                <p className="mt-4 text-[14.5px] font-light leading-[1.6] text-white/65">
                  {product.descripcion}
                </p>

                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-3">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-light text-white/50">
                      <Layers className="h-3.5 w-3.5 text-krea-accent" />
                      Material
                    </span>
                    <p className="mt-1 text-[14px] font-normal text-white">{product.material}</p>
                  </div>
                  <div className="rounded-lg border border-white/[0.08] bg-white/[0.03] p-3">
                    <span className="inline-flex items-center gap-1.5 text-[11.5px] font-light text-white/50">
                      <Ruler className="h-3.5 w-3.5 text-krea-accent" />
                      Medidas
                    </span>
                    <p className="mt-1 text-[14px] font-normal text-white">{product.medidas}</p>
                  </div>
                </div>

                <div className="mt-5">
                  <span className="text-[12px] font-light text-white/55">
                    Color de filamento · <span className="font-normal text-white">{selectedColor}</span>
                  </span>
                  <div className="mt-2.5 flex items-center gap-2.5">
                    {FILAMENT_COLORS.map((color) => {
                      const active = selectedColor === color.name;
                      return (
                        <button
                          key={color.name}
                          type="button"
                          onClick={() => setSelectedColor(color.name)}
                          aria-label={color.name}
                          title={color.name}
                          className={cn(
                            'h-7 w-7 rounded-full p-0.5 transition-transform duration-150',
                            active
                              ? 'ring-2 ring-krea-accent scale-110'
                              : 'ring-1 ring-white/20 hover:scale-105'
                          )}
                        >
                          <span
                            className="block h-full w-full rounded-full"
                            style={{ backgroundColor: color.hex }}
                          />
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <div className="mt-7">
                <a
                  href={inquiryHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-krea-accent px-5 py-3 text-[14.5px] font-normal text-white transition-colors duration-200 hover:bg-krea-accent-dark"
                >
                  <span>Consultar por Instagram</span>
                  <ArrowUpRight className="h-4 w-4" />
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
