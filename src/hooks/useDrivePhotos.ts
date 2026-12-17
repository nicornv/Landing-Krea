import { useEffect, useState } from 'react';

export interface DrivePhoto {
  id: string;
  name: string;
  url: string;
  createdTime: string;
}

interface DriveApiPayload {
  source?: string;
  photos?: DrivePhoto[];
}

let cachedPhotosPromise: Promise<DrivePhoto[]> | null = null;

async function fetchDrivePhotosOnce(): Promise<DrivePhoto[]> {
  try {
    const res = await fetch('/.netlify/functions/drive-photos', {
      headers: { Accept: 'application/json' },
    });
    if (!res.ok) return [];
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) return [];

    const payload = (await res.json()) as DriveApiPayload;
    if (!Array.isArray(payload.photos)) return [];

    return payload.photos.filter(
      (item): item is DrivePhoto =>
        Boolean(item && typeof item.id === 'string' && typeof item.url === 'string')
    );
  } catch {
    return [];
  }
}

export function useDrivePhotos(): { photos: DrivePhoto[]; loaded: boolean } {
  const [photos, setPhotos] = useState<DrivePhoto[]>([]);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    let active = true;
    if (!cachedPhotosPromise) {
      cachedPhotosPromise = fetchDrivePhotosOnce();
    }

    cachedPhotosPromise.then((items) => {
      if (!active) return;
      setPhotos(items);
      setLoaded(true);
    });

    return () => {
      active = false;
    };
  }, []);

  return { photos, loaded };
}
