import type { MouseEvent } from 'react';
import { NEGOCIO } from '../data/kreaData';

export const DEFAULT_DM_MESSAGE =
  'Hola, vengo de la página y me gustaría hacer una consulta.';

export const INSTAGRAM_DM_URL = `https://ig.me/m/${NEGOCIO.handle.replace(/^@/, '')}`;

type ToastListener = (message: string) => void;
const toastListeners = new Set<ToastListener>();

export function subscribeDmToast(listener: ToastListener): () => void {
  toastListeners.add(listener);
  return () => {
    toastListeners.delete(listener);
  };
}

function notifyDmToast(text: string) {
  toastListeners.forEach((fn) => fn(text));
}

function copyTextBestEffort(text: string): void {
  try {
    if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(text).catch(() => {
        fallbackExecCommandCopy(text);
      });
      return;
    }
    fallbackExecCommandCopy(text);
  } catch {
    // Never block navigation to Instagram DM
  }
}

function fallbackExecCommandCopy(text: string): void {
  if (typeof document === 'undefined') return;
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
  } catch {
    // Ignore clipboard restrictions
  }
}

/**
 * Copies the default KREA inquiry message to the clipboard, shows a subtle toast,
 * and opens Instagram DM directly in a new tab within the user's click gesture.
 */
export function openInstagramDM(
  event?: MouseEvent<HTMLElement>,
  message: string = DEFAULT_DM_MESSAGE
): void {
  copyTextBestEffort(message);
  notifyDmToast('Mensaje copiado — pegalo en el chat');

  if (typeof window !== 'undefined') {
    const popup = window.open(INSTAGRAM_DM_URL, '_blank', 'noopener,noreferrer');
    if (popup && event) {
      event.preventDefault();
    }
  }
}
