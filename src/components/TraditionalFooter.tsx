import { Instagram, Mail, MessageCircle } from 'lucide-react';
import { NEGOCIO } from '../data/kreaData';
import { openInstagramDM } from '../lib/instagramDm';

export function TraditionalFooter() {
  return (
    <footer className="bg-krea-dark-bg text-white border-t border-white/[0.06]">
      <div className="mx-auto max-w-[1320px] px-5 py-16 sm:px-8 sm:py-20 lg:px-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          {/* Left Column: Official KREA logo (top) + light copyright (bottom) */}
          <div className="flex flex-col justify-between gap-10 lg:col-span-5">
            <a
              href="#top"
              className="inline-flex w-fit items-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-krea-accent rounded-md"
              aria-label="KREA 3D Estudio — Volver arriba"
            >
              <img
                src="./img/logo-krea.png"
                alt="KREA 3D Estudio"
                className="h-7 w-auto object-contain"
              />
            </a>

            <p className="text-[12.5px] font-light text-white/40">
              © 2026 KREA 3D Estudio
            </p>
          </div>

          {/* Right Side: 3 Clean Columns (Reference: Wannathis traditional dark footer) */}
          <div className="grid grid-cols-1 gap-10 sm:grid-cols-3 lg:col-span-7">
            {/* Column 1: Catálogo / Secciones */}
            <div>
              <h3 className="text-[13.5px] font-normal text-white">Catálogo</h3>
              <ul className="mt-5 flex flex-col gap-3 text-[13.5px] font-light text-white/55">
                <li>
                  <a href="#catalogo" className="transition-colors hover:text-white">
                    Piezas destacadas
                  </a>
                </li>
                <li>
                  <a href="#servicios" className="transition-colors hover:text-white">
                    Servicios
                  </a>
                </li>
                <li>
                  <a href="#proceso" className="transition-colors hover:text-white">
                    Proceso y galería
                  </a>
                </li>
                <li>
                  <a href="#prototipo-3d" className="transition-colors hover:text-white">
                    Prototipo 3D
                  </a>
                </li>
                <li>
                  <a href="#nosotros" className="transition-colors hover:text-white">
                    Nosotros
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 2: Info */}
            <div>
              <h3 className="text-[13.5px] font-normal text-white">Info</h3>
              <ul className="mt-5 flex flex-col gap-3 text-[13.5px] font-light text-white/55">
                <li>
                  <a href="#contacto" className="transition-colors hover:text-white">
                    Contacto
                  </a>
                </li>
                <li>
                  <a href="#prototipo-3d" className="transition-colors hover:text-white">
                    Pedidos a medida
                  </a>
                </li>
                <li>
                  <a
                    href={NEGOCIO.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    onClick={(e) => openInstagramDM(e)}
                    className="transition-colors hover:text-white"
                  >
                    Envíos a todo CABA
                  </a>
                </li>
                <li>
                  <a
                    href={`mailto:${NEGOCIO.email}`}
                    className="transition-colors hover:text-white whitespace-nowrap"
                  >
                    {NEGOCIO.email}
                  </a>
                </li>
              </ul>
            </div>

            {/* Column 3: Seguinos */}
            <div>
              <h3 className="text-[13.5px] font-normal text-white">Seguinos</h3>
              <div className="mt-5 flex items-center gap-3">
                <a
                  href={NEGOCIO.instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label="Instagram de KREA 3D Estudio"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-white/70 transition-colors hover:border-krea-accent hover:text-white"
                >
                  <Instagram className="h-4 w-4" />
                </a>
                <a
                  href={NEGOCIO.link}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => openInstagramDM(e)}
                  aria-label="Mensaje directo por Instagram"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-white/70 transition-colors hover:border-krea-accent hover:text-white"
                >
                  <MessageCircle className="h-4 w-4" />
                </a>
                <a
                  href={`mailto:${NEGOCIO.email}`}
                  aria-label="Enviar correo a KREA 3D Estudio"
                  className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/12 text-white/70 transition-colors hover:border-krea-accent hover:text-white"
                >
                  <Mail className="h-4 w-4" />
                </a>
              </div>
              <p className="mt-4 text-[12.5px] font-light text-white/40">
                {NEGOCIO.instagram} · CABA
              </p>
            </div>
          </div>
        </div>
      </div>
    </footer>
  );
}
