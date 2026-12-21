import { useEffect, useState } from 'react';
import { detectImageTone, type PhotoTone } from '../lib/photoTone';

export interface DrivePhoto {
  id: string;
  name: string;
  category: string;
  url: string;
  fallbackUrl?: string;
  createdTime: string;
  tone: PhotoTone;
}

interface RawDrivePhoto {
  id: string;
  name: string;
  category?: string;
  url: string;
  fallbackUrl?: string;
  createdTime?: string;
}

interface DriveApiPayload {
  source?: string;
  photos?: RawDrivePhoto[];
}

type Listener = (photos: DrivePhoto[]) => void;

const listeners = new Set<Listener>();
let latestPhotos: DrivePhoto[] = [];
let inFlight: Promise<DrivePhoto[]> | null = null;
let pollTimerStarted = false;

function broadcast(photos: DrivePhoto[]) {
  latestPhotos = photos;
  listeners.forEach((fn) => fn(photos));
}

async function fetchDrivePhotosFresh(): Promise<DrivePhoto[]> {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const res = await fetch('/.netlify/functions/drive-photos', {
        headers: { Accept: 'application/json' },
        cache: import.meta.env.DEV ? 'no-store' : 'default',
      });
      if (!res.ok) return latestPhotos;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return latestPhotos;

      const payload = (await res.json()) as DriveApiPayload;
      if (!Array.isArray(payload.photos)) return latestPhotos;

      const valid = payload.photos.filter(
        (item): item is RawDrivePhoto =>
          Boolean(item && typeof item.id === 'string' && typeof item.url === 'string')
      );

      // Classify each Drive stock photo's studio backdrop (white vs orange) automatically
      const enriched = await Promise.all(
        valid.map(async (item, idx): Promise<DrivePhoto> => {
          const fallbackTone: PhotoTone = idx % 2 === 0 ? 'white' : 'orange';
          const tone = await detectImageTone(item.url, fallbackTone);
          return {
            id: item.id,
            name: item.name,
            category: item.category?.trim() || 'General',
            url: item.url,
            fallbackUrl: item.fallbackUrl,
            createdTime: item.createdTime ?? '',
            tone,
          };
        })
      );

      // Only broadcast if list changed so we don't needlessly re-render carousels
      const prevSig = latestPhotos.map((p) => `${p.id}:${p.tone}:${p.name}:${p.category}`).join('|');
      const nextSig = enriched.map((p) => `${p.id}:${p.tone}:${p.name}:${p.category}`).join('|');
      if (prevSig !== nextSig || latestPhotos.length === 0) {
        broadcast(enriched);
      }

      return enriched;
    } catch {
      return latestPhotos;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

function ensureAutoSyncListeners() {
  if (pollTimerStarted || typeof window === 'undefined') return;
  pollTimerStarted = true;

  // Refresh whenever the user returns to the tab after uploading a photo to Drive
  const onFocusOrVisible = () => {
    if (document.visibilityState === 'visible') {
      void fetchDrivePhotosFresh();
    }
  };

  window.addEventListener('focus', onFocusOrVisible);
  document.addEventListener('visibilitychange', onFocusOrVisible);

  // In localhost dev, poll every 30s so newly uploaded Drive photos appear live automatically
  if (import.meta.env.DEV) {
    window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchDrivePhotosFresh();
      }
    }, 30_000);
  }
}

export function useDrivePhotos(): { photos: DrivePhoto[]; loaded: boolean } {
  const [photos, setPhotos] = useState<DrivePhoto[]>(latestPhotos);
  const [loaded, setLoaded] = useState(latestPhotos.length > 0);

  useEffect(() => {
    let active = true;
    const onUpdate: Listener = (next) => {
      if (!active) return;
      setPhotos(next);
      setLoaded(true);
    };

    listeners.add(onUpdate);
    ensureAutoSyncListeners();

    void fetchDrivePhotosFresh().then((items) => {
      if (!active) return;
      setPhotos(items);
      setLoaded(true);
    });

    return () => {
      active = false;
      listeners.delete(onUpdate);
    };
  }, []);

  return { photos, loaded };
}
