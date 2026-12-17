const DEFAULT_FOLDER_ID = '101NZ0K5mSBXgu8D-GvXdluffuS5Qit6c';

interface DriveFileItem {
  id: string;
  name: string;
  createdTime: string;
  mimeType?: string;
}

interface DriveFilesResponse {
  files?: DriveFileItem[];
  error?: { message?: string };
}

function cleanFileName(rawName: string): string {
  const withoutExt = rawName.replace(/\.[^/.]+$/, '');
  return withoutExt.replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim() || 'Pieza KREA 3D';
}

export default async (_req: Request) => {
  const getEnv = (key: string): string | undefined => {
    const netlifyGlobal = (globalThis as { Netlify?: { env?: { get: (k: string) => string | undefined } } }).Netlify;
    return netlifyGlobal?.env?.get(key) ?? process.env[key];
  };

  const apiKey = getEnv('GOOGLE_DRIVE_API_KEY')?.trim();
  const folderId = getEnv('GOOGLE_DRIVE_FOLDER_ID')?.trim() || DEFAULT_FOLDER_ID;

  // Fallback-friendly response when API key is not configured yet
  if (!apiKey) {
    return Response.json(
      {
        source: 'fallback',
        configured: false,
        folderId,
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

  try {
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

    const driveRes = await fetch(
      `https://www.googleapis.com/drive/v3/files?${params.toString()}`,
      {
        headers: {
          Accept: 'application/json',
        },
      }
    );

    if (!driveRes.ok) {
      return Response.json(
        {
          source: 'fallback',
          configured: true,
          error: `Google Drive API responded with status ${driveRes.status}`,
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

    const data = (await driveRes.json()) as DriveFilesResponse;
    const files = Array.isArray(data.files) ? data.files : [];

    const photos = files.map((file) => ({
      id: file.id,
      name: cleanFileName(file.name),
      url: `https://lh3.googleusercontent.com/d/${file.id}`,
      createdTime: file.createdTime,
    }));

    return Response.json(
      {
        source: 'google-drive',
        configured: true,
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
        configured: true,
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
