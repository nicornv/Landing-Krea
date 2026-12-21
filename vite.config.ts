import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';

const DEFAULT_FOLDER_ID = '101NZ0K5mSBXgu8D-GvXdluffuS5Qit6c';
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif)$/i;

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

function kreaDriveSyncPlugin(env: Record<string, string>): Plugin {
  return {
    name: 'krea-drive-sync-dev-middleware',
    configureServer(server) {
      server.middlewares.use('/.netlify/functions/drive-photos', async (_req, res) => {
        const folderId = env.GOOGLE_DRIVE_FOLDER_ID?.trim() || DEFAULT_FOLDER_ID;
        const apiKey = env.GOOGLE_DRIVE_API_KEY?.trim();

        try {
          let files: Array<{ id: string; name: string; createdTime?: string }> | null = null;
          let source = 'google-drive-public';

          if (apiKey) {
            const query = `'${folderId}' in parents and mimeType contains 'image/' and trashed = false`;
            const params = new URLSearchParams({
              q: query,
              fields: 'files(id,name,createdTime,mimeType)',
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
            if (apiRes.ok) {
              const data = (await apiRes.json()) as {
                files?: Array<{ id: string; name: string; createdTime?: string }>;
              };
              files = Array.isArray(data.files) ? data.files : [];
              source = 'google-drive-api';
            }
          }

          if (files === null) {
            const htmlRes = await fetch(
              `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`,
              {
                headers: {
                  'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveSync/1.0)',
                  Accept: 'text/html',
                },
              }
            );
            files = [];
            if (htmlRes.ok) {
              const html = await htmlRes.text();
              const entryRegex = /id="entry-([^"]+)"[\s\S]*?flip-entry-title">([^<]+)</g;
              let match: RegExpExecArray | null;
              while ((match = entryRegex.exec(html)) !== null) {
                const id = match[1].trim();
                const rawName = decodeHtmlEntities(match[2].trim());
                if (id && IMAGE_EXT_REGEX.test(rawName)) {
                  files.push({ id, name: rawName, createdTime: '' });
                }
              }
            }
          }

          const photos = files.map((file) => ({
            id: file.id,
            name: cleanFileName(file.name),
            url: `https://lh3.googleusercontent.com/d/${file.id}=w1200`,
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
