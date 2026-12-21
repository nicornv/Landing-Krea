const DEFAULT_FOLDER_ID = '101NZ0K5mSBXgu8D-GvXdluffuS5Qit6c';
const IMAGE_EXT_REGEX = /\.(jpe?g|png|webp|avif|gif)$/i;

interface DriveFileItem {
  id: string;
  name: string;
  category: string;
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
    { headers: { Accept: 'application/json' } }
  );

  if (!driveRes.ok) return null;
  const data = (await driveRes.json()) as DriveFilesResponse;
  return Array.isArray(data.files) ? data.files : [];
}

async function fetchViaDriveApi(folderId: string, apiKey: string): Promise<DriveFileItem[] | null> {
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
  }));

  if (subfolders && subfolders.length > 0) {
    const subfolderResults = await Promise.all(
      subfolders.map(async (folder) => {
        const catName = cleanCategoryName(folder.name);
        const imgs = await listDriveApiFiles(
          `'${folder.id}' in parents and mimeType contains 'image/' and trashed = false`,
          apiKey
        );
        return (imgs ?? []).map((f) => ({
          ...f,
          category: catName,
        }));
      })
    );
    for (const batch of subfolderResults) {
      allItems.push(...batch);
    }
  }

  return allItems;
}

async function parsePublicFolderEntries(
  folderId: string
): Promise<{ images: Array<{ id: string; name: string }>; folders: Array<{ id: string; name: string }> }> {
  const res = await fetch(
    `https://drive.google.com/embeddedfolderview?id=${encodeURIComponent(folderId)}`,
    {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; KreaDriveSync/1.0)',
        Accept: 'text/html',
      },
    }
  );
  if (!res.ok) return { images: [], folders: [] };

  const html = await res.text();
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

async function fetchViaPublicFolderView(folderId: string): Promise<DriveFileItem[]> {
  const { images: rootImages, folders } = await parsePublicFolderEntries(folderId);
  const allItems: DriveFileItem[] = rootImages.map((img) => ({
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
    for (const batch of subBatches) {
      allItems.push(...batch);
    }
  }

  return allItems;
}

export default async (_req: Request) => {
  const getEnv = (key: string): string | undefined => {
    const netlifyGlobal = (
      globalThis as { Netlify?: { env?: { get: (k: string) => string | undefined } } }
    ).Netlify;
    return netlifyGlobal?.env?.get(key) ?? process.env[key];
  };

  const apiKey = getEnv('GOOGLE_DRIVE_API_KEY')?.trim();
  const folderId = getEnv('GOOGLE_DRIVE_FOLDER_ID')?.trim() || DEFAULT_FOLDER_ID;

  try {
    let files: DriveFileItem[] | null = null;
    let source = 'google-drive-public';

    if (apiKey) {
      files = await fetchViaDriveApi(folderId, apiKey);
      if (files !== null) {
        source = 'google-drive-api';
      }
    }

    if (files === null) {
      files = await fetchViaPublicFolderView(folderId);
    }

    const photos = files.map((file) => ({
      id: file.id,
      name: cleanFileName(file.name),
      category: file.category || 'General',
      // Same-origin proxy URL eliminates Google hotlinking / 403 / CORS errors
      url: `/.netlify/functions/drive-image?id=${encodeURIComponent(file.id)}`,
      fallbackUrl: buildHighResFallbackUrl(file),
      createdTime: file.createdTime ?? '',
    }));

    return Response.json(
      {
        source,
        folderId,
        count: photos.length,
        photos,
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=300, stale-while-revalidate=600',
        },
      }
    );
  } catch (err) {
    return Response.json(
      {
        source: 'fallback',
        folderId,
        error: err instanceof Error ? err.message : 'Unexpected Drive fetch error',
        photos: [],
      },
      {
        status: 200,
        headers: {
          'Cache-Control': 'public, max-age=60',
        },
      }
    );
  }
};
