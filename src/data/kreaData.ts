import type { PhotoTone } from '../lib/photoTone';

export interface Product {
  id: string;
  nombre: string;
  categoria: string;
  material: string;
  medidas: string;
  descripcion: string;
  imagen: string;
  fallbackImagen?: string;
  tone?: PhotoTone;
  destacado: boolean;
}

export interface StudioPartner {
  id: string;
  label: string;
  sublabel: string;
  handle: string;
  url: string;
  logo: string;
  isLightBg: boolean;
}

export const DEFAULT_INQUIRY_MESSAGE =
  'Hola, vengo de la página, me gustaría consultar sobre un producto';

export const NEGOCIO = {
  nombre: 'KREA 3D Estudio',
  handle: 'krea3d.estudio',
  slogan: 'ideas que toman forma.',
  subtitulo: 'impresión 3d · diseño, arquitectura y más · CABA',
  instagram: '@krea3d.estudio',
  instagramUrl: 'https://www.instagram.com/krea3d.estudio/',
  email: 'krea3d.estudio@gmail.com',
  igDmBase: 'https://ig.me/m/krea3d.estudio',
  link: `https://ig.me/m/krea3d.estudio?text=${encodeURIComponent(DEFAULT_INQUIRY_MESSAGE)}`,
} as const;

export function buildInquiryUrl(message: string): string {
  return `${NEGOCIO.igDmBase}?text=${encodeURIComponent(message)}`;
}

export function copyInquiryMessage(message: string = DEFAULT_INQUIRY_MESSAGE): void {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    void navigator.clipboard.writeText(message).catch(() => {});
  }
}

export const FILAMENT_COLORS = [
  { name: 'Terracota', hex: '#D8522E' },
  { name: 'Negro Mate', hex: '#1A1A1A' },
  { name: 'Crema / Hueso', hex: '#E8E2D5' },
  { name: 'Gris Hormigón', hex: '#8C8C88' },
  { name: 'Blanco Puro', hex: '#F7F7F5' },
] as const;

export const CATEGORIAS = [
  'todo',
  'funcionales y accesorios',
  'especial navidad',
  'decoración y diseño',
  'maquetas',
  'elementos arquitectónicos',
  'prototipos a medida',
] as const;

export const CATEGORIA_LABELS: Record<string, string> = {
  todo: 'Todo',
  'funcionales y accesorios': 'Funcionales',
  'especial navidad': 'Especial Fiestas',
  'decoración y diseño': 'Decoración',
  maquetas: 'Maquetas',
  'elementos arquitectónicos': 'Arquitectura',
  'prototipos a medida': 'A medida',
};

/**
 * Productos reales extraídos de github.com/krea3destudio/CATALOGO-KREA
 * Sin precios visibles en catálogo y sin menciones a términos prohibidos.
 */
export const PRODUCTOS: Product[] = [
  {
    id: 'soporte-joystick-ps5',
    nombre: 'Soporte Joystick PS5',
    categoria: 'funcionales y accesorios',
    material: 'PLA',
    medidas: 'A medida PS5',
    descripcion:
      'Base soporte orgánica diseñada a medida para joystick de PS5, impresa en 3D en PLA con calce firme y preciso.',
    imagen: './img/soporte-joystick-ps5.jpg',
    tone: 'white',
    destacado: true,
  },
  {
    id: 'medalla-campamento',
    nombre: 'Medalla personalizada',
    categoria: 'prototipos a medida',
    material: 'PLA',
    medidas: 'A pedido',
    descripcion:
      'Medalla en relieve impresa en 3D para grupos, colegios y eventos. Se adapta con nombre, logo o diseño propio.',
    imagen: './img/medalla-campamento.jpg',
    tone: 'orange',
    destacado: true,
  },
  {
    id: 'soporte-auricular-escritorio',
    nombre: 'Soporte de auricular',
    categoria: 'funcionales y accesorios',
    material: 'PLA Mate',
    medidas: 'Estándar',
    descripcion:
      'Soporte minimalista de escritorio para auriculares impreso en 3D en PLA negro mate.',
    imagen: './img/soporte-auricular-escritorio.jpg',
    tone: 'white',
    destacado: true,
  },
  {
    id: 'gnomo-navideno',
    nombre: 'Gnomo Crema Mate',
    categoria: 'especial navidad',
    material: 'PLA Mate',
    medidas: 'Estándar',
    descripcion:
      'Figura minimalista impresa en 3D en PLA color crema mate, ideal para repisas o centros de mesa.',
    imagen: './img/gnomo-navideno.jpg',
    tone: 'orange',
    destacado: true,
  },
  {
    id: 'arbol-navideno-espiral',
    nombre: 'Árbol Espiral',
    categoria: 'especial navidad',
    material: 'PLA',
    medidas: 'Estándar',
    descripcion:
      'Árbol geométrico con textura acanalada en espiral, base plegada y estrella superior en PLA de alta definición.',
    imagen: './img/arbol-navideno-nuevo.jpg',
    tone: 'white',
    destacado: true,
  },
  {
    id: 'snoopy-navideno',
    nombre: 'Snoopy Navideño',
    categoria: 'especial navidad',
    material: 'PLA Multicolor',
    medidas: '11 cm de alto aprox.',
    descripcion:
      'Figura decorativa impresa en 3D en PLA multicolor con terminación limpia y detallada.',
    imagen: './img/snoopy-navideno.jpg',
    tone: 'orange',
    destacado: true,
  },
  {
    id: 'grinch-navideno',
    nombre: 'Grinch Navideño',
    categoria: 'especial navidad',
    material: 'PLA',
    medidas: 'Estándar',
    descripcion:
      'Figura decorativa impresa en 3D en PLA con textura superficial de alta definición.',
    imagen: './img/grinch-navideno.jpg',
    tone: 'white',
    destacado: true,
  },
  {
    id: 'lampara-parametrica',
    nombre: 'Lámpara paramétrica',
    categoria: 'decoración y diseño',
    material: 'PLA Translúcido',
    medidas: 'Ø 18 × 25 cm',
    descripcion:
      'Pantalla de diseño paramétrico con difusión suave de luz LED cálida fabricada capa por capa.',
    imagen: '',
    destacado: true,
  },
  {
    id: 'maqueta-volumen',
    nombre: 'Maqueta de volumen',
    categoria: 'maquetas',
    material: 'PLA Blanco',
    medidas: 'Escala 1:200 / 1:500',
    descripcion:
      'Volumetría arquitectónica para representación de proyectos urbanos, concursos y entregas.',
    imagen: '',
    destacado: true,
  },
  {
    id: 'maqueta-vivienda',
    nombre: 'Maqueta de vivienda',
    categoria: 'maquetas',
    material: 'PLA / PETG',
    medidas: 'Escala 1:100',
    descripcion:
      'Maqueta de alta precisión con aberturas, escaleras y detalles de fachada listos para exhibición.',
    imagen: '',
    destacado: true,
  },
  {
    id: 'maceta-geometrica',
    nombre: 'Maceta geométrica',
    categoria: 'decoración y diseño',
    material: 'PLA',
    medidas: '12 × 12 × 11 cm',
    descripcion:
      'Maceta facetada con plato de drenaje integrado en terminación mate o crema hueso.',
    imagen: '',
    destacado: true,
  },
  {
    id: 'jarron-espiral',
    nombre: 'Jarrón espiral',
    categoria: 'decoración y diseño',
    material: 'PLA',
    medidas: '10 × 10 × 22 cm',
    descripcion:
      'Jarrón decorativo de superficie torsionada continua con acabado acanalado.',
    imagen: '',
    destacado: false,
  },
  {
    id: 'organizador-escritorio',
    nombre: 'Organizador de escritorio',
    categoria: 'funcionales y accesorios',
    material: 'PETG',
    medidas: '20 × 10 × 9 cm',
    descripcion:
      'Compartimentos modulares para lápices, escalímetro, tarjetas y accesorios de estudio.',
    imagen: '',
    destacado: false,
  },
  {
    id: 'soporte-celular',
    nombre: 'Soporte para celular',
    categoria: 'funcionales y accesorios',
    material: 'PLA',
    medidas: '8 × 10 cm',
    descripcion:
      'Soporte estable con ángulo de lectura ergonómico y pasacables limpio.',
    imagen: '',
    destacado: false,
  },
  {
    id: 'celosia-modular',
    nombre: 'Celosía modular',
    categoria: 'elementos arquitectónicos',
    material: 'PETG',
    medidas: '15 × 15 cm por módulo',
    descripcion:
      'Módulo encastrable para armar separadores y celosías decorativas a medida.',
    imagen: '',
    destacado: false,
  },
  {
    id: 'moldura-a-medida',
    nombre: 'Moldura a medida',
    categoria: 'elementos arquitectónicos',
    material: 'PETG',
    medidas: 'Según proyecto',
    descripcion:
      'Reproducción exacta de molduras, ornamentos y piezas de restauración arquitectónica.',
    imagen: '',
    destacado: false,
  },
  {
    id: 'arboles-maqueta',
    nombre: 'Equipamiento para maqueta',
    categoria: 'maquetas',
    material: 'PLA',
    medidas: 'Pack x10',
    descripcion:
      'Vegetación, mobiliario y figuras humanas minimalistas impresas a escala exacta.',
    imagen: '',
    destacado: false,
  },
  {
    id: 'prototipo-producto',
    nombre: 'Prototipo de producto',
    categoria: 'prototipos a medida',
    material: 'PLA / PETG',
    medidas: 'Según diseño',
    descripcion:
      'Desarrollo de piezas funcionales a medida, desde una iteración única hasta series cortas.',
    imagen: '',
    destacado: true,
  },
  {
    id: 'repuesto-a-medida',
    nombre: 'Repuesto a medida',
    categoria: 'prototipos a medida',
    material: 'PETG',
    medidas: 'Según pieza',
    descripcion:
      'Relevamiento y reproducción de piezas rotas o discontinuadas con alta resistencia mecánica.',
    imagen: '',
    destacado: false,
  },
];

export const EQUIPO_ESTUDIOS: StudioPartner[] = [
  {
    id: 'ilt',
    label: 'ILT',
    sublabel: 'ARQ',
    handle: '@ilt_arq',
    url: 'https://www.instagram.com/ilt_arq/',
    logo: './img/logo-ilt.png',
    isLightBg: true,
  },
  {
    id: 'jcu',
    label: 'JCU',
    sublabel: 'ARQ',
    handle: '@jcu_arq',
    url: 'https://www.instagram.com/jcu_arq/',
    logo: './img/logo-jcu.png',
    isLightBg: false,
  },
  {
    id: 'vasu',
    label: 'VASU',
    sublabel: 'ARQUITECTURA',
    handle: '@vasu.arquitectura',
    url: 'https://www.instagram.com/vasu.arquitectura/',
    logo: './img/logo-vasu.png',
    isLightBg: false,
  },
  {
    id: 'jg',
    label: 'JG',
    sublabel: 'ARQ',
    handle: '@jg__arq',
    url: 'https://www.instagram.com/jg__arq/',
    logo: './img/logo-jg.png',
    isLightBg: true,
  },
];
