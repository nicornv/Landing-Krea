const DEFAULT_FOLDER_ID = '101NZ0K5mSBXgu8D-GvXdluffuS5Qit6c';
const DEFAULT_HERO_FOLDER_ID = '1DZ1N3sLSfDoqEDcGxJpUDIGKRtLPNNeh';
const SAFE_FOLDER_ID_REGEX = /^[a-zA-Z0-9_-]{10,80}$/;
const UPSTREAM_TIMEOUT_MS = 8000;

const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif|heic|heif)$/i;
const VIDEO_EXT_REGEX = /\.(mov|mp4|webm|m4v)$/i;
const HERO_MEDIA_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif|heic|heif|mov|mp4|webm|m4v)$/i;

interface VercelRequestLike {
  method?: string;
  url?: string;
  query?: Record<string, string | string[] | undefined>;
}

interface VercelResponseLike {
  status: (code: number) => VercelResponseLike;
  setHeader: (name: string, value: string) => void;
  json: (body: unknown) => void;
}

interface DriveFileItem {
  id: string;
  name: string;
  category: string;
  mediaType?: 'image' | 'video';
  thumbnailLink?: string;
  createdTime?: string;
  mimeType?: string;
}

interface RawDriveApiFile {
  id: string;
  name: string;
  thumbnailLink?: string;
  createdTime?: string;
  mimeType?: string;
}

interface DriveFilesResponse {
  files?: RawDriveApiFile[];
  error?: { message?: string };
}

function sanitizeFolderId(raw: string | undefined, fallback: string): string {
  const trimmed = raw?.trim() || '';
  return SAFE_FOLDER_ID_REGEX.test(trimmed) ? trimmed : fallback;
}

function getQueryParam(req: VercelRequestLike, key: string): string {
  const val = req.query?.[key];
  if (typeof val === 'string') return val.trim();
  if (Array.isArray(val) && typeof val[0] === 'string') return val[0].trim();
  if (req.url) {
    try {
      const parsed = new URL(req.url, 'http://localhost');
      return parsed.searchParams.get(key)?.trim() || '';
    } catch {
      return '';
    }
  }
  return '';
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

function buildHighResFallbackUrl(file: DriveFileItem): string {
  if (file.thumbnailLink) {
    return file.thumbnailLink.replace(/=s\d+[^&]*/i, '=s1200');
  }
  return `https://drive.google.com/thumbnail?id=${encodeURIComponent(file.id)}&sz=w1200`;
}

async function listDriveApiFiles(query: string, apiKey: string): Promise<RawDriveApiFile[] | null> {
  const params = new URLSearchParams({
    q: query,
    fields: 'files(id,name,thumbnailLink,createdTime,mimeType)',
    orderBy: 'createdTime desc,name asc',
    pageSize: '100',
    supportsAllDrives: 'true',
    includeItemsFromAllDrives: 'true',
    key: apiKey,
  });

  const driveRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
    {
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    }
  );

  if (!driveRes.ok) return null;
  const data = (await driveRes.json()) as DriveFilesResponse;
  return Array.isArray(data.files) ? data.files : [];
}

async function fetchCatalogViaDriveApi(
  folderId: string,
  heroFolderId: string,
  apiKey: string
): Promise<DriveFileItem[] | null> {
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

  if (rootImages === null) return null;

  const allItems: DriveFileItem[] = rootImages.map((f) => ({
    ...f,
    category: 'General',
    mediaType: 'image',
  }));

  if (subfolders && subfolders.length > 0) {
    const productSubfolders = subfolders.filter(
      (sub) => sub.id !== heroFolderId && SAFE_FOLDER_ID_REGEX.test(sub.id)
    );
    const subfolderResults = await Promise.all(
      productSubfolders.map(async (folder) => {
        const catName = cleanCategoryName(folder.name);
        const imgs = await listDriveApiFiles(
          `'${folder.id}' in parents and mimeType contains 'image/' and trashed = false`,
          apiKey
        );
        return (imgs ?? []).map((f) => ({
          ...f,
          category: catName,
          mediaType: 'image' as const,
        }));
      })
    );
    for (const batch of subfolderResults) {
      allItems.push(...batch);
    }
  }

  return allItems;
}

async function fetchHeroViaDriveApi(
  heroFolderId: string,
  apiKey: string
): Promise<DriveFileItem[] | null> {
  const media = await listDriveApiFiles(
    `'${heroFolderId}' in parents and (mimeType contains 'image/' or mimeType contains 'video/') and trashed = false`,
    apiKey
  );
  if (media === null) return null;

  return media.map((f) => ({
    ...f,
    category: 'Marca',
    mediaType: f.mimeType?.startsWith('video/') || VIDEO_EXT_REGEX.test(f.name) ? 'video' : 'image',
  }));
}

async function parsePublicFolderEntries(
  folderId: string,
  allowVideos: boolean
): Promise<{
  files: Array<{ id: string; name: string; mediaType: 'image' | 'video' }>;
  folders: Array<{ id: string; name: string }>;
}> {
  const res = await fetch(
    `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveSync/1.0)',
        Accept: 'text/html',
      },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    }
  );
  if (!res.ok) return { files: [], folders: [] };

  const html = await res.text();
  const files: Array<{ id: string; name: string; mediaType: 'image' | 'video' }> = [];
  const folders: Array<{ id: string; name: string }> = [];
  const extRegex = allowVideos ? HERO_MEDIA_EXT_REGEX : IMAGE_EXT_REGEX;

  const chunks = html.split('id="entry-').slice(1);
  for (const chunk of chunks) {
    const idMatch = chunk.match(/^([^"]+)"/);
    const titleMatch = chunk.match(/flip-entry-title">([^<]+)</);
    if (!idMatch || !titleMatch) continue;

    const id = idMatch[1].trim();
    if (!SAFE_FOLDER_ID_REGEX.test(id)) continue;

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

async function fetchCatalogViaPublicFolderView(
  folderId: string,
  heroFolderId: string
): Promise<DriveFileItem[]> {
  const { files: rootImages, folders } = await parsePublicFolderEntries(folderId, false);
  const allItems: DriveFileItem[] = rootImages.map((img) => ({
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
        const { files } = await parsePublicFolderEntries(sub.id, false);
        return files.map((img) => ({
          id: img.id,
          name: img.name,
          category: catName,
          mediaType: 'image' as const,
          createdTime: '',
        }));
      })
    );
    for (const batch of subBatches) {
      allItems.push(...batch);
    }
  }

  return allItems;
}

async function fetchHeroViaPublicFolderView(heroFolderId: string): Promise<DriveFileItem[]> {
  const { files } = await parsePublicFolderEntries(heroFolderId, true);
  return files.map((item) => ({
    id: item.id,
    name: item.name,
    category: 'Marca',
    mediaType: item.mediaType,
    createdTime: '',
  }));
}

export default async function handler(req: VercelRequestLike, res: VercelResponseLike) {
  const method = (req.method || 'GET').toUpperCase();
  if (method !== 'GET' && method !== 'HEAD') {
    res.setHeader('Allow', 'GET, HEAD');
    res.setHeader('Cache-Control', 'no-store');
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const apiKey = process.env.GOOGLE_DRIVE_API_KEY?.trim();
  const folderId = sanitizeFolderId(process.env.GOOGLE_DRIVE_FOLDER_ID, DEFAULT_FOLDER_ID);
  const heroFolderId = sanitizeFolderId(
    process.env.GOOGLE_DRIVE_HERO_FOLDER_ID,
    DEFAULT_HERO_FOLDER_ID
  );
  const scope = getQueryParam(req, 'scope').toLowerCase();
  const isHeroScope = scope === 'hero';
  const targetFolderId = isHeroScope ? heroFolderId : folderId;

  try {
    let files: DriveFileItem[] | null = null;
    let source = 'google-drive-public';

    if (apiKey) {
      files = isHeroScope
        ? await fetchHeroViaDriveApi(heroFolderId, apiKey)
        : await fetchCatalogViaDriveApi(folderId, heroFolderId, apiKey);
      if (files !== null) {
        source = 'google-drive-api';
      }
    }

    if (files === null) {
      files = isHeroScope
        ? await fetchHeroViaPublicFolderView(heroFolderId)
        : await fetchCatalogViaPublicFolderView(folderId, heroFolderId);
    }

    // When both .mp4/.webm and .mov exist with the same base name, prefer the web-optimized .mp4/.webm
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
      fallbackUrl: buildHighResFallbackUrl(file),
      createdTime: file.createdTime ?? '',
    }));

    res.setHeader('Cache-Control', 'public, max-age=0, s-maxage=30, stale-while-revalidate=60');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).json({
      source,
      scope: isHeroScope ? 'hero' : 'catalog',
      folderId: targetFolderId,
      count: photos.length,
      photos,
    });
  } catch {
    res.setHeader('Cache-Control', 'public, max-age=30');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.status(200).json({
      source: 'fallback',
      scope: isHeroScope ? 'hero' : 'catalog',
      folderId: targetFolderId,
      error: 'Unable to load Drive photos',
      photos: [],
    });
  }
}
