import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const DEFAULT_FOLDER_ID = '101NZ0K5mSBXgu8D-GvXdluffuS5Qit6c';
const DEFAULT_HERO_FOLDER_ID = '1DZ1N3sLSfDoqEDcGxJpUDIGKRtLPNNeh';

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif|heic|heif)$/i;
const VIDEO_EXT_REGEX = /\.(mov|mp4|webm|m4v)$/i;
const HERO_MEDIA_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif|heic|heif|mov|mp4|webm|m4v)$/i;
const WEB_IMAGE_MIME_REGEX = /^image\/(jpeg|jpg|png|webp|avif|gif)/i;
const SAFE_FILE_ID_REGEX = /^[a-zA-Z0-9_-]{10,120}$/;

interface DevDriveItem {
  id: string;
  name: string;
  category: string;
  mediaType?: 'image' | 'video';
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
): Promise<Array<{ id: string; name: string; thumbnailLink?: string; createdTime?: string; mimeType?: string }> | null> {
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
    files?: Array<{ id: string; name: string; thumbnailLink?: string; createdTime?: string; mimeType?: string }>;
  };
  return Array.isArray(data.files) ? data.files : [];
}

async function parsePublicFolderEntries(
  folderId: string,
  allowVideos: boolean
): Promise<{
  files: Array<{ id: string; name: string; mediaType: 'image' | 'video' }>;
  folders: Array<{ id: string; name: string }>;
}> {
  const htmlRes = await fetch(
    `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveSync/1.0)',
        Accept: 'text/html',
      },
    }
  );
  if (!htmlRes.ok) return { files: [], folders: [] };

  const html = await htmlRes.text();
  const files: Array<{ id: string; name: string; mediaType: 'image' | 'video' }> = [];
  const folders: Array<{ id: string; name: string }> = [];
  const extRegex = allowVideos ? HERO_MEDIA_EXT_REGEX : IMAGE_EXT_REGEX;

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
    } else if (extRegex.test(rawName)) {
      files.push({
        id,
        name: rawName,
        mediaType: VIDEO_EXT_REGEX.test(rawName) ? 'video' : 'image',
      });
    }
  }

  return { files, folders };
}

function kreaDriveSyncPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'krea-drive-sync-dev-middleware',
    configureServer(server) {
      // 1) Same-origin image proxy middleware matching api/drive-image.ts
      server.middlewares.use('/api/drive-image', async (req, res) => {
        const parsed = new URL(req.url || '', 'http://localhost');
        const id = parsed.searchParams.get('id')?.trim() || '';
        if (!id || !SAFE_FILE_ID_REGEX.test(id)) {
          res.statusCode = 400;
          res.end('Invalid or missing Drive file id');
          return;
        }

        const apiKey = env.GOOGLE_DRIVE_API_KEY?.trim();
        const encodedId = encodeURIComponent(id);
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
            if (!WEB_IMAGE_MIME_REGEX.test(contentType)) continue;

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

      // 1b) Same-origin streaming video proxy middleware matching api/drive-video.ts
      server.middlewares.use('/api/drive-video', async (req, res) => {
        const parsed = new URL(req.url || '', 'http://localhost');
        const id = parsed.searchParams.get('id')?.trim() || '';
        if (!id || !SAFE_FILE_ID_REGEX.test(id)) {
          res.statusCode = 400;
          res.end('Invalid or missing Drive file id');
          return;
        }

        const MAX_CHUNK = 2 * 1024 * 1024;
        const incomingRange = typeof req.headers.range === 'string' ? req.headers.range : '';
        let rangeHeader = `bytes=0-${MAX_CHUNK - 1}`;
        const rangeMatch = incomingRange.match(/bytes=(\d+)-(\d*)/i);
        if (rangeMatch) {
          const start = parseInt(rangeMatch[1], 10);
          const requestedEnd = rangeMatch[2] ? parseInt(rangeMatch[2], 10) : start + MAX_CHUNK - 1;
          rangeHeader = `bytes=${start}-${Math.max(start, Math.min(requestedEnd, start + MAX_CHUNK - 1))}`;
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
          `https://drive.usercontent.google.com/download?id=${encodedId}&export=download&confirm=t`,
          `https://drive.google.com/uc?export=download&id=${encodedId}&confirm=t`
        );

        for (const upstreamUrl of candidates) {
          try {
            const upstream = await fetch(upstreamUrl, {
              redirect: 'follow',
              headers: {
                'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveVideoProxy/1.0)',
                Range: rangeHeader,
              },
            });
            if (upstream.status !== 200 && upstream.status !== 206) continue;

            const rawType = (upstream.headers.get('content-type') || '').toLowerCase();
            if (rawType.includes('text/html')) continue;

            const arrayBuf = await upstream.arrayBuffer();
            if (arrayBuf.byteLength === 0) continue;

            const contentRange = upstream.headers.get('content-range');
            res.statusCode = upstream.status === 206 || contentRange ? 206 : 200;
            res.setHeader('Content-Type', rawType.startsWith('video/webm') ? 'video/webm' : 'video/mp4');
            res.setHeader('Accept-Ranges', 'bytes');
            res.setHeader('Content-Length', String(arrayBuf.byteLength));
            if (contentRange) res.setHeader('Content-Range', contentRange);
            res.setHeader('Cache-Control', 'public, max-age=86400, immutable');
            res.end(Buffer.from(arrayBuf));
            return;
          } catch {
            // Try next candidate
          }
        }

        res.statusCode = 502;
        res.end('Unable to stream Drive video');
      });

      // 2) Live Drive folder + subfolder listing middleware matching api/drive-photos.ts
      server.middlewares.use('/api/drive-photos', async (req, res) => {
        const parsed = new URL(req.url || '', 'http://localhost');
        const scope = (parsed.searchParams.get('scope') || '').trim().toLowerCase();
        const isHeroScope = scope === 'hero';

        const folderId = env.GOOGLE_DRIVE_FOLDER_ID?.trim() || DEFAULT_FOLDER_ID;
        const heroFolderId = env.GOOGLE_DRIVE_HERO_FOLDER_ID?.trim() || DEFAULT_HERO_FOLDER_ID;
        const targetFolderId = isHeroScope ? heroFolderId : folderId;
        const apiKey = env.GOOGLE_DRIVE_API_KEY?.trim();

        try {
          let files: DevDriveItem[] | null = null;
          let source = 'google-drive-public';

          if (apiKey) {
            if (isHeroScope) {
              const media = await listDriveApiFiles(
                `'${heroFolderId}' in parents and (mimeType contains 'image/' or mimeType contains 'video/') and trashed = false`,
                apiKey
              );
              if (media !== null) {
                files = media.map((f) => ({
                  ...f,
                  category: 'Marca',
                  mediaType:
                    f.mimeType?.startsWith('video/') || VIDEO_EXT_REGEX.test(f.name)
                      ? 'video'
                      : 'image',
                }));
                source = 'google-drive-api';
              }
            } else {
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
                files = rootImages.map((f) => ({ ...f, category: 'General', mediaType: 'image' }));
                if (subfolders && subfolders.length > 0) {
                  const productSubfolders = subfolders.filter((sub) => sub.id !== heroFolderId);
                  const subBatches = await Promise.all(
                    productSubfolders.map(async (sub) => {
                      const catName = cleanCategoryName(sub.name);
                      const imgs = await listDriveApiFiles(
                        `'${sub.id}' in parents and mimeType contains 'image/' and trashed = false`,
                        apiKey
                      );
                      return (imgs ?? []).map((f) => ({
                        ...f,
                        category: catName,
                        mediaType: 'image' as const,
                      }));
                    })
                  );
                  for (const batch of subBatches) files.push(...batch);
                }
                source = 'google-drive-api';
              }
            }
          }

          if (files === null) {
            if (isHeroScope) {
              const { files: heroFiles } = await parsePublicFolderEntries(heroFolderId, true);
              files = heroFiles.map((item) => ({
                id: item.id,
                name: item.name,
                category: 'Marca',
                mediaType: item.mediaType,
                createdTime: '',
              }));
            } else {
              const { files: rootImages, folders } = await parsePublicFolderEntries(folderId, false);
              files = rootImages.map((img) => ({
                id: img.id,
                name: img.name,
                category: 'General',
                mediaType: 'image',
                createdTime: '',
              }));

              const productFolders = folders.filter((sub) => sub.id !== heroFolderId);
              if (productFolders.length > 0) {
                const subBatches = await Promise.all(
                  productFolders.map(async (sub) => {
                    const catName = cleanCategoryName(sub.name);
                    const { files: subFiles } = await parsePublicFolderEntries(sub.id, false);
                    return subFiles.map((img) => ({
                      id: img.id,
                      name: img.name,
                      category: catName,
                      mediaType: 'image' as const,
                      createdTime: '',
                    }));
                  })
                );
                for (const batch of subBatches) files.push(...batch);
              }
            }
          }

          const dedupedFiles = isHeroScope
            ? (() => {
                const mp4Names = new Set(
                  files
                    .filter((f) => /\.(mp4|webm)$/i.test(f.name))
                    .map((f) => cleanFileName(f.name).toLowerCase())
                );
                return files.filter(
                  (f) => !(/\.mov$/i.test(f.name) && mp4Names.has(cleanFileName(f.name).toLowerCase()))
                );
              })()
            : files;

          const photos = dedupedFiles.map((file) => ({
            id: file.id,
            name: cleanFileName(file.name),
            category: file.category || (isHeroScope ? 'Marca' : 'General'),
            mediaType: file.mediaType ?? 'image',
            url: `/api/drive-image?id=${encodeURIComponent(file.id)}`,
            videoUrl:
              file.mediaType === 'video'
                ? `/api/drive-video?id=${encodeURIComponent(file.id)}`
                : undefined,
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
              scope: isHeroScope ? 'hero' : 'catalog',
              folderId: targetFolderId,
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
              scope: isHeroScope ? 'hero' : 'catalog',
              folderId: targetFolderId,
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
