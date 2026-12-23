import { useEffect, useState } from 'react';

export interface HeroDriveMedia {
  id: string;
  name: string;
  url: string;
  videoUrl?: string;
  fallbackUrl?: string;
  mediaType: 'image' | 'video';
  createdTime: string;
}

interface RawHeroDriveMedia {
  id: string;
  name: string;
  url: string;
  videoUrl?: string;
  fallbackUrl?: string;
  mediaType?: 'image' | 'video';
  createdTime?: string;
}

interface HeroDriveApiPayload {
  photos?: RawHeroDriveMedia[];
}

type Listener = (items: HeroDriveMedia[]) => void;

const listeners = new Set<Listener>();
let latestHeroMedia: HeroDriveMedia[] = [];
let inFlight: Promise<HeroDriveMedia[]> | null = null;
let syncStarted = false;

function broadcast(items: HeroDriveMedia[]) {
  latestHeroMedia = items;
  listeners.forEach((fn) => fn(items));
}

async function fetchHeroMediaFresh(): Promise<HeroDriveMedia[]> {
  if (inFlight) return inFlight;

  inFlight = (async () => {
    try {
      const res = await fetch('/api/drive-photos?scope=hero', {
        headers: { Accept: 'application/json' },
        cache: import.meta.env.DEV ? 'no-store' : 'no-cache',
      });
      if (!res.ok) return latestHeroMedia;
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) return latestHeroMedia;

      const payload = (await res.json()) as HeroDriveApiPayload;
      if (!Array.isArray(payload.photos)) return latestHeroMedia;

      const valid: HeroDriveMedia[] = payload.photos
        .filter(
          (item): item is RawHeroDriveMedia =>
            Boolean(item && typeof item.id === 'string' && typeof item.url === 'string')
        )
        .map((item) => ({
          id: item.id,
          name: item.name,
          url: item.url,
          videoUrl: item.videoUrl,
          fallbackUrl: item.fallbackUrl,
          mediaType: item.mediaType === 'video' ? 'video' : 'image',
          createdTime: item.createdTime ?? '',
        }));

      const prevSig = latestHeroMedia.map((p) => `${p.id}:${p.name}`).join('|');
      const nextSig = valid.map((p) => `${p.id}:${p.name}`).join('|');
      if (prevSig !== nextSig || latestHeroMedia.length === 0) {
        broadcast(valid);
      }

      return valid;
    } catch {
      return latestHeroMedia;
    } finally {
      inFlight = null;
    }
  })();

  return inFlight;
}

function ensureHeroSyncListeners() {
  if (syncStarted || typeof window === 'undefined') return;
  syncStarted = true;

  const onFocusOrVisible = () => {
    if (document.visibilityState === 'visible') {
      void fetchHeroMediaFresh();
    }
  };

  window.addEventListener('focus', onFocusOrVisible);
  document.addEventListener('visibilitychange', onFocusOrVisible);

  if (import.meta.env.DEV) {
    window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchHeroMediaFresh();
      }
    }, 30_000);
  }
}

export function useHeroDriveMedia(): { media: HeroDriveMedia[]; loaded: boolean } {
  const [media, setMedia] = useState<HeroDriveMedia[]>(latestHeroMedia);
  const [loaded, setLoaded] = useState(latestHeroMedia.length > 0);

  useEffect(() => {
    let active = true;
    const onUpdate: Listener = (next) => {
      if (!active) return;
      setMedia(next);
      setLoaded(true);
    };

    listeners.add(onUpdate);
    ensureHeroSyncListeners();

    void fetchHeroMediaFresh().then((items) => {
      if (!active) return;
      setMedia(items);
      setLoaded(true);
    });

    return () => {
      active = false;
      listeners.delete(onUpdate);
    };
  }, []);

  return { media, loaded };
}
