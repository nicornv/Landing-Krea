import type { SyntheticEvent } from 'react';
import type { PhotoTone } from './photoTone';

const LOCAL_WHITE_FALLBACK = './img/soporte-joystick-ps5.jpg';
const LOCAL_ORANGE_FALLBACK = './img/medalla-campamento.jpg';

function extractDriveFileId(src: string): string | null {
  if (!src) return null;

  const queryMatch = src.match(/[?&]id=([a-zA-Z0-9_-]{10,120})/);
  if (queryMatch) return queryMatch[1];

  const lh3Match = src.match(/googleusercontent\.com\/d\/([a-zA-Z0-9_-]{10,120})/);
  if (lh3Match) return lh3Match[1];

  return null;
}

export function handleDriveImageError(
  event: SyntheticEvent<HTMLImageElement>,
  options?: {
    fallbackUrl?: string;
    tone?: PhotoTone;
    localFallback?: string;
  }
) {
  const img = event.currentTarget;
  const stage = Number(img.dataset.fallbackStage || '0');

  if (stage === 0) {
    img.dataset.fallbackStage = '1';
    const driveId = extractDriveFileId(img.currentSrc || img.src);
    const nextUrl =
      options?.fallbackUrl ||
      (driveId ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(driveId)}&sz=w1200` : '');

    if (nextUrl && nextUrl !== img.src) {
      img.referrerPolicy = 'no-referrer';
      img.src = nextUrl;
      return;
    }
  }

  if (stage <= 1) {
    img.dataset.fallbackStage = '2';
    const localUrl =
      options?.localFallback ||
      (options?.tone === 'orange' ? LOCAL_ORANGE_FALLBACK : LOCAL_WHITE_FALLBACK);
    if (localUrl && img.src !== localUrl) {
      img.src = localUrl;
    }
  }
}
