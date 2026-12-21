const SAFE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

function getEnv(key: string): string | undefined {
  const netlifyGlobal = (
    globalThis as { Netlify?: { env?: { get: (k: string) => string | undefined } } }
  ).Netlify;
  return netlifyGlobal?.env?.get(key) ?? process.env[key];
}

async function fetchImageFromCandidates(candidates: string[]): Promise<Response | null> {
  for (const url of candidates) {
    try {
      const upstream = await fetch(url, {
        redirect: 'follow',
        headers: {
          'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveProxy/1.0)',
          Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        },
      });

      if (!upstream.ok) continue;

      const contentType = upstream.headers.get('content-type') || '';
      if (!contentType.toLowerCase().startsWith('image/')) continue;

      const buffer = await upstream.arrayBuffer();
      if (buffer.byteLength === 0) continue;

      return new Response(buffer, {
        status: 200,
        headers: {
          'Content-Type': contentType,
          'Cache-Control': 'public, max-age=86400, immutable',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    } catch {
      // Try next candidate
    }
  }
  return null;
}

export default async (req: Request) => {
  const reqUrl = new URL(req.url);
  const id = reqUrl.searchParams.get('id')?.trim() || '';

  if (!id || !SAFE_FILE_ID_REGEX.test(id)) {
    return new Response('Invalid or missing Drive file id', { status: 400 });
  }

  const apiKey = getEnv('GOOGLE_DRIVE_API_KEY')?.trim();
  const encodedId = encodeURIComponent(id);

  const candidates: string[] = [];
  if (apiKey) {
    candidates.push(
      `https://www.googleapis.com/drive/v3/files/${encodedId}?alt=media&key=${encodeURIComponent(apiKey)}`
    );
  }
  candidates.push(
    `https://drive.google.com/thumbnail?id=${encodedId}&sz=w1200`,
    `https://lh3.googleusercontent.com/d/${encodedId}=w1200`,
    `https://drive.google.com/uc?export=view&id=${encodedId}`
  );

  const imageRes = await fetchImageFromCandidates(candidates);
  if (imageRes) {
    return imageRes;
  }

  return new Response('Unable to fetch Drive image', {
    status: 502,
    headers: { 'Cache-Control': 'no-store' },
  });
};
