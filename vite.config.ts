import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const DEFAULT_FOLDER_ID = '101NZ0K5mSBXgu8D-GvXdluffuS5Qit6c';
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif)$/i;
const SAFE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

interface DevDriveItem {
  id: string;
  name: string;
  category: string;
  thumbnailLink?: string;
  createdTime?: string;
}

function decodeHtmlEntities(input: string): string {
  return input
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

function cleanFileName(rawName: string): string {
  const decoded = decodeHtmlEntities(rawName);
  const withoutExt = decoded.replace(/\.[^/.]+$/, '');
  const spaced = withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!spaced) return 'Pieza KREA 3D';

  if (spaced === spaced.toUpperCase()) {
    return spaced
      .toLowerCase()
      .split(' ')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
  }
  return spaced;
}

function cleanCategoryName(rawName: string): string {
  const decoded = decodeHtmlEntities(rawName).replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (!decoded) return 'General';
  if (decoded === decoded.toUpperCase()) {
    return decoded
      .toLowerCase()
      .split(' ')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ''))
      .join(' ');
  }
  return decoded;
}

async function listDriveApiFiles(
  query: string,
  apiKey: string
): Promise<Array<{ id: string; name: string; thumbnailLink?: string; createdTime?: string }> | null> {
  const params = new URLSearchParams({
    q: query,
    fields: 'files(id,name,thumbnailLink,createdTime,mimeType)',
    orderBy: 'createdTime desc,name asc',
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    key: apiKey,
  });
  const apiRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    { headers: { Accept: 'application/json' } }
  );
  if (!apiRes.ok) return null;
  const data = (await apiRes.json()) as {
    files?: Array<{ id: string; name: string; thumbnailLink?: string; createdTime?: string }>;
  };
  return Array.isArray(data.files) ? data.files : [];
}

async function parsePublicFolderEntries(
  folderId: string
): Promise<{ images: Array<{ id: string; name: string }>; folders: Array<{ id: string; name: string }> }> {
  const htmlRes = await fetch(
    `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveSync/1.0)',
        Accept: 'text/html',
      },
    }
  );
  if (!htmlRes.ok) return { images: [], folders: [] };

  const html = await htmlRes.text();
  const images: Array<{ id: string; name: string }> = [];
  const folders: Array<{ id: string; name: string }> = [];

  const chunks = html.split('id="entry-').slice(1);
  for (const chunk of chunks) {
    const idMatch = chunk.match(/^([^"]+)"/);
    const titleMatch = chunk.match(/flip-entry-title">([^<]+)</);
    if (!idMatch || !titleMatch) continue;

    const id = idMatch[1].trim();
    const rawName = decodeHtmlEntities(titleMatch[1].trim());
    const hrefMatch = chunk.match(/href="([^"]+)"/);
    const href = hrefMatch ? hrefMatch[1] : '';

    if (href.includes('/folders/') || chunk.includes('aria-label="Folder"')) {
      folders.push({ id, name: rawName });
    } else if (IMAGE_EXT_REGEX.test(rawName)) {
      images.push({ id, name: rawName });
    }
  }

  return { images, folders };
}

function kreaDriveSyncPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'krea-drive-sync-dev-middleware',
    configureServer(server) {
      // 1) Same-origin image proxy middleware matching netlify/functions/drive-image.mts
      server.middlewares.use('/.netlify/functions/drive-image', async (req, res) => {
        const parsed = new URL(req.url || '', 'http://localhost');
        const id = parsed.searchParams.get('id')?.trim() || '';
        if (!id || !SAFE_FILE_ID_REGEX.test(id)) {
          res.statusCode = 400;
          res.end('Invalid or missing Drive file id');
          return;
        }

        const apiKey = env.GOOGLE_DRIVE_API_KEY?.trim();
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

        for (const upstreamUrl of candidates) {
          try {
            const upstream = await fetch(upstreamUrl, {
              redirect: 'follow',
              headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveProxy/1.0)',
                Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
              },
            });
            if (!upstream.ok) continue;

            const contentType = upstream.headers.get('content-type') || '';
            if (!contentType.toLowerCase().startsWith('image/')) continue;

            const arrayBuf = await upstream.arrayBuffer();
            if (arrayBuf.byteLength === 0) continue;

            res.statusCode = 200;
            res.setHeader('Content-Type', contentType);
            res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
            res.setHeader('X-Content-Type-Options', 'nosniff');
            res.end(Buffer.from(arrayBuf));
            return;
          } catch {
            // Try next candidate
          }
        }

        res.statusCode = 502;
        res.setHeader('Cache-Control', 'no-store');
        res.end('Unable to fetch Drive image');
      });

      // 2) Live Drive folder + subfolder listing middleware matching netlify/functions/drive-photos.mts
      server.middlewares.use('/.netlify/functions/drive-photos', async (_req, res) => {
        const folderId = env.GOOGLE_DRIVE_FOLDER_ID?.trim() || DEFAULT_FOLDER_ID;
        const apiKey = env.GOOGLE_DRIVE_API_KEY?.trim();

        try {
          let files: DevDriveItem[] | null = null;
          let source = 'google-drive-public';

          if (apiKey) {
            const [rootImages, subfolders] = await Promise.all([
              listDriveApiFiles(
                `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`,
                apiKey
              ),
              listDriveApiFiles(
                `'${folderId}' in parents and mimeType = 'application/vnd.google-apps.folder' and trashed = false`,
                apiKey
              ),
            ]);

            if (rootImages !== null) {
              files = rootImages.map((f) => ({ ...f, category: 'General' }));
              if (subfolders && subfolders.length > 0) {
                const subBatches = await Promise.all(
                  subfolders.map(async (sub) => {
                    const catName = cleanCategoryName(sub.name);
                    const imgs = await listDriveApiFiles(
                      `'${sub.id}' in parents and mimeType contains 'image/' and trashed = false`,
                      apiKey
                    );
                    return (imgs ?? []).map((f) => ({ ...f, category: catName }));
                  })
                );
                for (const batch of subBatches) files.push(...batch);
              }
              source = 'google-drive-api';
            }
          }

          if (files === null) {
            const { images: rootImages, folders } = await parsePublicFolderEntries(folderId);
            files = rootImages.map((img) => ({
              id: img.id,
              name: img.name,
              category: 'General',
              createdTime: '',
            }));

            if (folders.length > 0) {
              const subBatches = await Promise.all(
                folders.map(async (sub) => {
                  const catName = cleanCategoryName(sub.name);
                  const { images } = await parsePublicFolderEntries(sub.id);
                  return images.map((img) => ({
                    id: img.id,
                    name: img.name,
                    category: catName,
                    createdTime: '',
                  }));
                })
              );
              for (const batch of subBatches) files.push(...batch);
            }
          }

          const photos = files.map((file) => ({
            id: file.id,
            name: cleanFileName(file.name),
            category: file.category || 'General',
            url: `/.netlify/functions/drive-image?id=${encodeURIComponent(file.id)}`,
            fallbackUrl: file.thumbnailLink
              ? file.thumbnailLink.replace(/=s\d+[^&]*/i, '=s1200')
              : `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=w1200`,
            createdTime: file.createdTime ?? '',
          }));

          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            JSON.stringify({
              source,
              folderId,
              count: photos.length,
              photos,
            })
          );
        } catch (err) {
          res.statusCode = 200;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.setHeader('Cache-Control', 'no-store');
          res.end(
            JSON.stringify({
              source: 'fallback',
              folderId,
              error: err instanceof Error ? err.message : 'Drive sync error',
              photos: [],
            })
          );
        }
      });
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    base: './',
    plugins: [react(), kreaDriveSyncPlugin(env)],
    server: {
      port: 5173,
      host: true,
    },
  };
});
