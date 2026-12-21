export type PhotoTone = 'white' | 'orange';

const toneCache = new Map<string, PhotoTone>();

function toSmallSampleUrl(url: string): string {
  if (url.includes('lh3.googleusercontent.com/d/') && !url.includes('=w')) {
    return `${url}=w64`;
  }
  return url;
}

/**
 * Samples the 4 outer corner pixels of a studio product photo to classify
 * whether its backdrop is KREA terracotta/orange or white/cream.
 */
export function detectImageTone(url: string, fallback: PhotoTone = 'white'): Promise<PhotoTone> {
  const cached = toneCache.get(url);
  if (cached) return Promise.resolve(cached);

  return new Promise((resolve) => {
    if (typeof window === 'undefined' || typeof document === 'undefined') {
      resolve(fallback);
      return;
    }

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';

    const finish = (tone: PhotoTone) => {
      toneCache.set(url, tone);
      resolve(tone);
    };

    img.onload = () => {
      try {
        const size = 16;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (!ctx) {
          finish(fallback);
          return;
        }
        ctx.drawImage(img, 0, 0, size, size);

        const coords = [
          [1, 1],
          [size - 2, 1],
          [1, size - 2],
          [size - 2, size - 2],
        ];

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        for (const [x, y] of coords) {
          const data = ctx.getImageData(x, y, 1, 1).data;
          rSum += data[0];
          gSum += data[1];
          bSum += data[2];
        }

        const r = rSum / coords.length;
        const g = gSum / coords.length;
        const b = bSum / coords.length;

        // Terracotta / orange studio backdrop has strong warm red dominance over blue
        const isOrange = r - b > 42 && r > 125 && g < 180;
        finish(isOrange ? 'orange' : 'white');
      } catch {
        finish(fallback);
      }
    };

    img.onerror = () => finish(fallback);
    img.src = toSmallSampleUrl(url);
  });
}

/**
 * Interleaves items strictly alternating white -> orange -> white -> orange
 * (or orange -> white when startWith === 'orange').
 */
export function interleaveByTone<T extends { tone: PhotoTone }>(
  items: T[],
  startWith: PhotoTone = 'white'
): T[] {
  const whites = items.filter((item) => item.tone === 'white');
  const oranges = items.filter((item) => item.tone === 'orange');

  if (whites.length === 0 || oranges.length === 0) {
    return items;
  }

  const result: T[] = [];
  let wi = 0;
  let oi = 0;
  let nextTone: PhotoTone = startWith;

  while (wi < whites.length || oi < oranges.length) {
    if (nextTone === 'white') {
      if (wi < whites.length) {
        result.push(whites[wi++]);
      } else if (oi < oranges.length) {
        result.push(oranges[oi++]);
      }
      nextTone = 'orange';
    } else {
      if (oi < oranges.length) {
        result.push(oranges[oi++]);
      } else if (wi < whites.length) {
        result.push(whites[wi++]);
      }
      nextTone = 'white';
    }
  }

  return result;
}

/**
 * Builds a fixed-length row that ALWAYS alternates white/orange at every step,
 * cycling through each tone's pool cleanly so two identical backdrops never touch.
 */
export function buildStrictAlternatingRow<T extends { tone: PhotoTone }>(
  items: T[],
  count: number,
  startWith: PhotoTone = 'white',
  offset = 0
): T[] {
  const whites = items.filter((item) => item.tone === 'white');
  const oranges = items.filter((item) => item.tone === 'orange');
  if (whites.length === 0 || oranges.length === 0) {
    return Array.from({ length: count }, (_, i) => items[(i + offset) % items.length]);
  }

  const row: T[] = [];
  let wIdx = offset % whites.length;
  let oIdx = offset % oranges.length;

  for (let i = 0; i < count; i++) {
    const wantWhite = startWith === 'white' ? i % 2 === 0 : i % 2 === 1;
    if (wantWhite) {
      row.push(whites[wIdx % whites.length]);
      wIdx++;
    } else {
      row.push(oranges[oIdx % oranges.length]);
      oIdx++;
    }
  }

  return row;
}

/**
 * Interleaves items across categories in round-robin order (1 per category per round)
 * so similar items from the same category are never clustered consecutively.
 */
export function interleaveByCategoryRoundRobin<T extends { category?: string }>(items: T[]): T[] {
  if (items.length <= 2) return items;

  const groups = new Map<string, T[]>();
  for (const item of items) {
    const key = (item.category || 'general').trim().toLowerCase();
    const bucket = groups.get(key);
    if (bucket) {
      bucket.push(item);
    } else {
      groups.set(key, [item]);
    }
  }

  const buckets = Array.from(groups.values());
  const result: T[] = [];
  let remaining = items.length;

  while (remaining > 0) {
    for (const bucket of buckets) {
      if (bucket.length > 0) {
        result.push(bucket.shift()!);
        remaining--;
      }
    }
  }

  return result;
}

/**
 * Builds a fixed-length row that BOTH strictly alternates white/orange backdrops
 * AND interleaves categories round-robin to prevent consecutive same-category items.
 */
export function buildVariedAlternatingRow<T extends { tone: PhotoTone; category?: string }>(
  items: T[],
  count: number,
  startWith: PhotoTone = 'white',
  offset = 0
): T[] {
  if (items.length === 0 || count <= 0) return [];

  const whites = interleaveByCategoryRoundRobin(items.filter((item) => item.tone === 'white'));
  const oranges = interleaveByCategoryRoundRobin(items.filter((item) => item.tone === 'orange'));

  if (whites.length === 0 || oranges.length === 0) {
    const varied = interleaveByCategoryRoundRobin(items);
    return Array.from({ length: count }, (_, i) => varied[(i + offset) % varied.length]);
  }

  const row: T[] = [];
  let wIdx = offset % whites.length;
  let oIdx = offset % oranges.length;

  const pickNext = (pool: T[], startIdx: number, prevCategory: string | null): { item: T; nextIdx: number } => {
    // Prefer an item whose category differs from the previous card when available
    const maxLookahead = Math.min(pool.length, 4);
    for (let step = 0; step < maxLookahead; step++) {
      const candidate = pool[(startIdx + step) % pool.length];
      const cat = (candidate.category || 'general').trim().toLowerCase();
      if (!prevCategory || cat !== prevCategory) {
        return { item: candidate, nextIdx: startIdx + step + 1 };
      }
    }
    return { item: pool[startIdx % pool.length], nextIdx: startIdx + 1 };
  };

  for (let i = 0; i < count; i++) {
    const wantWhite = startWith === 'white' ? i % 2 === 0 : i % 2 === 1;
    const prevCat =
      row.length > 0 ? (row[row.length - 1].category || 'general').trim().toLowerCase() : null;

    if (wantWhite) {
      const picked = pickNext(whites, wIdx, prevCat);
      row.push(picked.item);
      wIdx = picked.nextIdx;
    } else {
      const picked = pickNext(oranges, oIdx, prevCat);
      row.push(picked.item);
      oIdx = picked.nextIdx;
    }
  }

  return row;
}
