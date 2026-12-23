const SAFE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,80}$/;
// Cap each streamed chunk at 2 MB so Vercel Serverless 4.5 MB payload limit is never exceeded
const MAX_CHUNK_BYTES = 2 * 1024 * 1024;
const MAX_RESPONSE_BYTES = 2.5 * 1024 * 1024;
const UPSTREAM_TIMEOUT_MS = 8000;

interface VercelRequestLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
  headers?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  setHeader: (name: string, value: string) => void;
  send: (body: Buffer | string) => void;
}

function getFileId(req: VercelRequestLike): string {
  const qId = req.query?.id;
  if (typeof qId === 'string' && qId.trim()) return qId.trim();
  if (Array.isArray(qId) && typeof qId[0] === 'string' && qId[0].trim()) return qId[0].trim();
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

function buildCappedRangeHeader(incomingRange: string | string[] | undefined): string {
  const raw = Array.isArray(incomingRange) ? incomingRange[0] : incomingRange;
  if (raw) {
    const match = raw.match(/bytes=(\d+)-(\d*)/i);
    if (match) {
      const start = parseInt(match[1], 10);
      const requestedEnd = match[2] ? parseInt(match[2], 10) : start + MAX_CHUNK_BYTES - 1;
      const end = Math.min(requestedEnd, start + MAX_CHUNK_BYTES - 1);
      return `bytes=${start}-${Math.max(start, end)}`;
    }
  }
  return `bytes=0-${MAX_CHUNK_BYTES - 1}`;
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
  const rangeHeader = buildCappedRangeHeader(req.headers?.range);

  const candidates: string[] = [];
  if (apiKey) {
    candidates.push(
      `https://www.googleapis.com/drive/v3/files/${encodedId}?alt=media&key=${encodeURIComponent(apiKey)}`
    );
  }
  candidates.push(
    `https://drive.usercontent.google.com/download?id=${encodedId}&export=download&confirm=t`,
    `https://drive.google.com/uc?export=download&id=${encodedId}&confirm=t`
  );

  for (const url of candidates) {
    try {
      const upstream = await fetch(url, {
        redirect: 'follow',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveVideoProxy/1.0)',
          Range: rangeHeader,
        },
      });

      if (upstream.status !== 200 && upstream.status !== 206) continue;

      const rawContentType = (upstream.headers.get('content-type') || '').toLowerCase();
      // Reject HTML warning/login pages or SVG
      if (rawContentType.includes('text/html') || rawContentType.includes('svg')) continue;

      const declaredLength = Number(upstream.headers.get('content-length') || '0');
      if (declaredLength > MAX_RESPONSE_BYTES) continue;

      const arrayBuffer = await upstream.arrayBuffer();
      if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_RESPONSE_BYTES) continue;

      const contentRange = upstream.headers.get('content-range');
      const statusCode = upstream.status === 206 || contentRange ? 206 : 200;

      res.setHeader('Content-Type', rawContentType.startsWith('video/webm') ? 'video/webm' : 'video/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
      res.setHeader('Content-Length', String(arrayBuffer.byteLength));
      if (contentRange) {
        res.setHeader('Content-Range', contentRange);
      }
      res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
      res.setHeader('X-Content-Type-Options', 'nosniff');

      return res.status(statusCode).send(Buffer.from(arrayBuffer));
    } catch {
      // Try next candidate
    }
  }

  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  return res.status(502).send('Unable to stream Drive video');
}
