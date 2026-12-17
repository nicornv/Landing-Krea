import { clsx, type ClassValue } from 'clsx';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const EDITORIAL_EASE = [0.22, 1, 0.36, 1] as const;

export function formatARS(precio: number): string {
  if (!precio || precio <= 0) return 'A cotizar';
  return `$ ${precio.toLocaleString('es-AR')}`;
}
