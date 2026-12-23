const SAFE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,80}$/;
// Only pass browser-renderable image MIME types (never HTML/SVG/HEIC/video)
const WEB_IMAGE_MIME_REGEX = /^image\/(jpeg|jpg|png|webp|avif|gif)(?:\s*;|$)/i;
const UPSTREAM_TIMEOUT_MS = 8000;
const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB cap (below Vercel's 4.5 MB serverless limit)

interface VercelRequestLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  setHeader: (name: string, value: string) => void;
  send: (body: Buffer | string) => void;
}

function getFileId(req: VercelRequestLike): string {
  const qId = req.query?.id;
  if (typeof qId === 'string' && qId.trim()) {
    return qId.trim();
  }
  if (Array.isArray(qId) && typeof qId[0] === 'string' && qId[0].trim()) {
    return qId[0].trim();
  }
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get('id')?.trim() || '';
    } catch {
      return '';
    }
  }
  return '';
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).send('Method not allowed');
  }

  const id = getFileId(req);

  if (!id || !SAFE_FILE_ID_REGEX.test(id)) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(400).send('Invalid or missing Drive file id');
  }

  const apiKey = process.env.GOOGLE_DRIVE_API_KEY?.trim();
  const encodedId = encodeURIComponent(id);

  // Prefer high-res Drive thumbnail (auto-converts .HEIC and .MOV/.MP4 into web JPEG preserving aspect ratio)
  const candidates: string[] = [
    `https://drive.google.com/thumbnail?id=${encodedId}&sz=w1200`,
    `https://lh3.googleusercontent.com/d/${encodedId}=w1200`,
  ];
  if (apiKey) {
    candidates.push(
      `https://www.googleapis.com/drive/v3/files/${encodedId}?alt=media&key=${encodeURIComponent(apiKey)}`
    );
  }
  candidates.push(`https://drive.google.com/uc?export=view&id=${encodedId}`);

  for (const url of candidates) {
    try {
      const upstream = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveProxy/1.0)',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
      });

      if (!upstream.ok) continue;

      const contentType = upstream.headers.get('content-type') || '';
      if (!WEB_IMAGE_MIME_REGEX.test(contentType)) continue;

      const declaredLength = Number(upstream.headers.get('content-length') || '0');
      if (declaredLength > MAX_IMAGE_BYTES) continue;

      const buffer = await upstream.arrayBuffer();
      if (buffer.byteLength === 0 || buffer.byteLength > MAX_IMAGE_BYTES) continue;

      res.setHeader('Content-Type', contentType);
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      return res.status(200).send(Buffer.from(buffer));
    } catch {
      // Try next candidate
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(502).send('Unable to fetch Drive image');
}
