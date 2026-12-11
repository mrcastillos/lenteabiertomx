import { Photo, DriveFolderItem } from '../types';

export function isVideoMedia(
  item?: Pick<Photo, 'mediaType' | 'videoPreviewUrl' | 'url'> | null
): boolean {
  if (!item) return false;
  if (item.mediaType === 'video') return true;
  if (item.videoPreviewUrl) return true;
  return /\.(mp4|mov|webm|m4v)(\?.*)?$/i.test(item.url || '');
}

export function formatShutterSpeed(raw?: number | string | null): string | undefined {
  if (raw === undefined || raw === null) return undefined;
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return undefined;
    if (trimmed.includes('/')) {
      return trimmed.endsWith('s') ? trimmed : `${trimmed}s`;
    }
    const parsed = parseFloat(trimmed.replace(/s$/i, ''));
    if (!Number.isFinite(parsed) || parsed <= 0) return trimmed;
    return formatShutterSpeed(parsed);
  }
  if (typeof raw !== 'number' || !Number.isFinite(raw) || raw <= 0) return undefined;

  if (raw >= 1) {
    return Math.abs(raw - Math.round(raw)) < 0.05
      ? `${Math.round(raw)}s`
      : `${Number(raw.toFixed(1))}s`;
  }

  const inverse = 1 / raw;
  const denom = Math.round(inverse);
  if (
    denom >= 2 &&
    Math.abs(inverse - denom) <= Math.max(0.05, denom * 0.03) &&
    !(raw >= 0.4 && Math.abs(inverse - denom) > 0.05)
  ) {
    return `1/${denom}s`;
  }
  return `${Number(raw.toFixed(1))}s`;
}

export function getDriveVideoPreviewUrl(
  item?: Pick<Photo, 'videoPreviewUrl' | 'driveFileId' | 'id' | 'url'> | null
): string | null {
  if (!item) return null;
  if (item.videoPreviewUrl && /^https:\/\//i.test(item.videoPreviewUrl)) {
    return item.videoPreviewUrl;
  }
  const driveId = item.driveFileId;
  if (driveId && /^[a-zA-Z0-9_-]{10,}$/.test(driveId)) {
    return `https://drive.google.com/file/d/${encodeURIComponent(driveId)}/preview`;
  }
  return null;
}

export function extractDriveFileIdFromMedia(
  item?: Pick<Photo, 'driveFileId' | 'videoPreviewUrl' | 'url' | 'thumbnailUrl' | 'id'> | null
): string | null {
  if (!item) return null;
  if (item.driveFileId && /^[a-zA-Z0-9_-]{15,}$/.test(item.driveFileId)) {
    return item.driveFileId;
  }
  for (const candidate of [item.videoPreviewUrl, item.url, item.thumbnailUrl]) {
    if (!candidate) continue;
    const dMatch = candidate.match(/\/(?:file\/d|d)\/([a-zA-Z0-9_-]{15,})/);
    if (dMatch?.[1]) return dMatch[1];
    const idMatch = candidate.match(/[?&]id=([a-zA-Z0-9_-]{15,})/);
    if (idMatch?.[1]) return idMatch[1];
  }
  if (item.id && /^[a-zA-Z0-9_-]{20,}$/.test(item.id) && !item.id.startsWith('drive-key-img-')) {
    return item.id;
  }
  return null;
}

function isEphemeralDriveThumbUrl(url?: string | null, driveId?: string | null): boolean {
  if (!url) return false;
  if (
    /googleusercontent\.com\/drive-storage\//i.test(url) ||
    /(?:docs|drive)\.google\.com\/vt\?/i.test(url) ||
    /[?&](?:authuser|Expires|Signature)=/i.test(url)
  ) {
    return true;
  }
  if (
    driveId &&
    /googleusercontent\.com\//i.test(url) &&
    !/googleusercontent\.com\/d\/[a-zA-Z0-9_-]+/i.test(url) &&
    !/googleusercontent\.com\/pw\//i.test(url)
  ) {
    return true;
  }
  return false;
}

/**
 * Returns an ordered list of image/poster URLs for a gallery item, automatically
 * bypassing short-lived signed Google Drive `thumbnailLink` URLs so previously
 * synced videos and photos stay visible without re-syncing.
 */
export function getMediaThumbnailCandidates(
  item?: Pick<Photo, 'driveFileId' | 'videoPreviewUrl' | 'url' | 'thumbnailUrl' | 'id' | 'mediaType'> | null,
  size: number = 800
): string[] {
  if (!item) return [];
  const driveId = extractDriveFileIdFromMedia(item);
  const rawList: string[] = [];
  const pushUnique = (u?: string | null) => {
    const clean = (u || '').trim();
    if (clean && !rawList.includes(clean)) {
      rawList.push(clean);
    }
  };

  if (driveId) {
    const safeId = encodeURIComponent(driveId);
    const permanentDriveThumb = `https://drive.google.com/thumbnail?id=${safeId}&sz=w${size}`;
    const permanentLh3 = `https://lh3.googleusercontent.com/d/${safeId}=s${size}`;

    if (isVideoMedia(item)) {
      pushUnique(permanentDriveThumb);
      pushUnique(permanentLh3);
    } else if (size >= 1600) {
      if (item.url && !isEphemeralDriveThumbUrl(item.url, driveId)) {
        pushUnique(item.url);
      }
      pushUnique(permanentLh3);
      pushUnique(permanentDriveThumb);
    } else {
      if (item.thumbnailUrl && !isEphemeralDriveThumbUrl(item.thumbnailUrl, driveId)) {
        pushUnique(item.thumbnailUrl);
      }
      pushUnique(permanentLh3);
      pushUnique(permanentDriveThumb);
    }
    return rawList;
  }

  if (size >= 1600) {
    pushUnique(item.url);
    pushUnique(item.thumbnailUrl);
  } else {
    pushUnique(item.thumbnailUrl);
    pushUnique(item.url);
  }
  return rawList;
}

/**
 * Fetch folders inside user's Google Drive
 */
export async function listDriveFolders(accessToken: string): Promise<DriveFolderItem[]> {
  const query = encodeURIComponent("mimeType = 'application/vnd.google-apps.folder' and trashed = false");
  const fields = encodeURIComponent("files(id, name, mimeType, iconLink, webViewLink, createdTime)");
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&pageSize=50&orderBy=name`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Error al obtener carpetas de Google Drive');
  }

  const data = await res.json();
  return (data.files || []).map((f: any) => ({
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
  }));
}

/**
 * List all images and videos inside a Google Drive folder
 */
export async function listPhotosInDriveFolder(
  accessToken: string,
  folderId: string,
  brandName: string = 'Lente Abierto MX'
): Promise<Photo[]> {
  const query = encodeURIComponent(
    `'${folderId}' in parents and (mimeType contains 'image/' or mimeType contains 'video/') and trashed = false`
  );
  const fields = encodeURIComponent(
    'files(id, name, mimeType, thumbnailLink, webContentLink, imageMediaMetadata, videoMediaMetadata, size, createdTime)'
  );
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&pageSize=100&orderBy=name`;

  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error?.message || 'Error al leer archivos de la carpeta en Google Drive');
  }

  const data = await res.json();
  const files = data.files || [];

  return files.map((file: any, index: number) => {
    const isVideo = String(file.mimeType || '').startsWith('video/');
    const safeFileId = encodeURIComponent(file.id);
    // Use permanent Drive image/thumbnail endpoints instead of expiring signed `file.thumbnailLink` URLs
    const highResUrl = isVideo
      ? `https://drive.google.com/thumbnail?id=${safeFileId}&sz=w1280`
      : `https://lh3.googleusercontent.com/d/${safeFileId}=s2048`;
    const cleanThumb = isVideo
      ? `https://drive.google.com/thumbnail?id=${safeFileId}&sz=w800`
      : `https://lh3.googleusercontent.com/d/${safeFileId}=s800`;

    const rawMake = String(file.imageMediaMetadata?.cameraMake || '').trim();
    const rawModel = String(file.imageMediaMetadata?.cameraModel || '').trim();
    const combinedCamera =
      rawMake && rawModel
        ? rawModel.toLowerCase().includes(rawMake.toLowerCase())
          ? rawModel
          : `${rawMake} ${rawModel}`
        : rawModel || rawMake || undefined;
    const formattedShutter = formatShutterSpeed(file.imageMediaMetadata?.exposureTime);

    const oauthExifCandidate =
      !isVideo && file.imageMediaMetadata
        ? {
            ...(combinedCamera ? { camera: combinedCamera } : {}),
            ...(file.imageMediaMetadata.lens ? { lens: String(file.imageMediaMetadata.lens).trim() } : {}),
            ...(file.imageMediaMetadata.aperture ? { aperture: `f/${file.imageMediaMetadata.aperture}` } : {}),
            ...(formattedShutter ? { shutterSpeed: formattedShutter } : {}),
            ...(file.imageMediaMetadata.isoSpeed ? { iso: `ISO ${file.imageMediaMetadata.isoSpeed}` } : {}),
          }
        : undefined;
    const exifData =
      oauthExifCandidate && Object.keys(oauthExifCandidate).length > 0 ? oauthExifCandidate : undefined;

    const width = isVideo
      ? file.videoMediaMetadata?.width || 1920
      : file.imageMediaMetadata?.width || 1920;
    const height = isVideo
      ? file.videoMediaMetadata?.height || 1080
      : file.imageMediaMetadata?.height || 1080;
    const aspectRatio: 'square' | 'portrait' | 'landscape' =
      height > width * 1.1 ? 'portrait' : width > height * 1.1 ? 'landscape' : 'square';

    return {
      id: file.id,
      url: highResUrl,
      thumbnailUrl: cleanThumb,
      title: file.name
        ? file.name.replace(/\.[^/.]+$/, '')
        : `${isVideo ? 'Video' : 'Fotografía'} #${index + 1}`,
      caption: isVideo ? `Video streaming · ${brandName}` : `Toma exclusiva ${brandName}`,
      width,
      height,
      aspectRatio,
      exif: exifData,
      driveFileId: file.id,
      mediaType: isVideo ? 'video' : 'image',
      ...(isVideo ? { videoPreviewUrl: `https://drive.google.com/file/d/${file.id}/preview` } : {}),
      dateAdded: file.createdTime || new Date().toISOString(),
    };
  });
}

export const APPS_SCRIPT_DRIVE_API_URL =
  'https://script.google.com/macros/s/AKfycbwRA3SZNrujhB_E1jlKUpTelN12JIgORt4lLZgSPVpqaGQxJ3b9d9m6PS0GFPfk6JH-Vw/exec';

export interface DriveFetchOptions {
  scriptUrl?: string;
  apiKey?: string;
  brandName?: string;
  allowDefaultScript?: boolean;
}

/**
 * Fetch photos from a public/shared-by-link Google Drive folder using a Google Drive API Key (v3)
 */
export async function fetchPhotosViaDriveApiKey(
  folderId: string,
  apiKey: string,
  brandName: string = 'Lente Abierto MX'
): Promise<Photo[]> {
  const cleanFolderId = extractFolderId(folderId);
  if (!cleanFolderId || cleanFolderId === 'root') {
    throw new Error(
      'Al usar API Key de Google Drive debes especificar el ID o enlace exacto de la carpeta compartida (no "root").'
    );
  }
  const cleanKey = apiKey.trim();
  if (!cleanKey) {
    throw new Error('Falta la API Key de Google Drive configurada para este fotógrafo.');
  }

  const query = encodeURIComponent(
    `'${cleanFolderId}' in parents and (mimeType contains 'image/' or mimeType contains 'video/') and trashed = false`
  );
  const fields = encodeURIComponent(
    'nextPageToken,files(id,name,mimeType,thumbnailLink,imageMediaMetadata,videoMediaMetadata,createdTime)'
  );

  const allFiles: any[] = [];
  let pageToken = '';
  for (let page = 0; page < 10; page++) {
    const tokenPart = pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : '';
    const url = `https://www.googleapis.com/drive/v3/files?q=${query}&fields=${fields}&pageSize=100&orderBy=name&key=${encodeURIComponent(
      cleanKey
    )}${tokenPart}`;

    const res = await fetch(url);
    if (!res.ok) {
      const err = await res.json().catch(() => ({}));
      const msg = err?.error?.message || `HTTP ${res.status}`;
      throw new Error(
        `Error con Google Drive API Key (${msg}). Verifica que la API Key tenga habilitada "Google Drive API" y la carpeta sea visible con enlace.`
      );
    }

    const data = await res.json();
    if (Array.isArray(data.files)) {
      allFiles.push(...data.files);
    }
    if (!data.nextPageToken) break;
    pageToken = data.nextPageToken;
  }

  return allFiles.map((file: any, index: number) => {
    const isVideo = String(file.mimeType || '').startsWith('video/');
    const safeFileId = encodeURIComponent(file.id);
    const directBase = `https://lh3.googleusercontent.com/d/${safeFileId}`;
    // Always use permanent Drive thumbnail URLs for videos (raw `file.thumbnailLink` tokens expire in hours)
    const posterHigh = `https://drive.google.com/thumbnail?id=${safeFileId}&sz=w1280`;
    const posterThumb = `https://drive.google.com/thumbnail?id=${safeFileId}&sz=w800`;

    const width = isVideo
      ? file.videoMediaMetadata?.width || 1920
      : file.imageMediaMetadata?.width || 1920;
    const height = isVideo
      ? file.videoMediaMetadata?.height || 1080
      : file.imageMediaMetadata?.height || 1280;
    const aspectRatio: 'square' | 'portrait' | 'landscape' =
      height > width * 1.1 ? 'portrait' : width > height * 1.1 ? 'landscape' : 'square';

    const rawMake = String(file.imageMediaMetadata?.cameraMake || '').trim();
    const rawModel = String(file.imageMediaMetadata?.cameraModel || '').trim();
    const combinedCamera =
      rawMake && rawModel
        ? rawModel.toLowerCase().includes(rawMake.toLowerCase())
          ? rawModel
          : `${rawMake} ${rawModel}`
        : rawModel || rawMake || undefined;
    const formattedShutter = formatShutterSpeed(file.imageMediaMetadata?.exposureTime);

    const apiKeyExifCandidate =
      !isVideo && file.imageMediaMetadata
        ? {
            ...(combinedCamera ? { camera: combinedCamera } : {}),
            ...(file.imageMediaMetadata.lens ? { lens: String(file.imageMediaMetadata.lens).trim() } : {}),
            ...(file.imageMediaMetadata.aperture ? { aperture: `f/${file.imageMediaMetadata.aperture}` } : {}),
            ...(formattedShutter ? { shutterSpeed: formattedShutter } : {}),
            ...(file.imageMediaMetadata.isoSpeed ? { iso: `ISO ${file.imageMediaMetadata.isoSpeed}` } : {}),
          }
        : undefined;
    const exifData =
      apiKeyExifCandidate && Object.keys(apiKeyExifCandidate).length > 0
        ? apiKeyExifCandidate
        : undefined;

    return {
      id: file.id || `drive-key-img-${index}-${Date.now()}`,
      url: isVideo ? posterHigh : `${directBase}=s2048`,
      thumbnailUrl: isVideo ? posterThumb : `${directBase}=s800`,
      title: file.name
        ? file.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ')
        : `${isVideo ? 'Video' : 'Fotografía'} #${index + 1}`,
      caption: isVideo ? `Video streaming · ${brandName}` : `Toma exclusiva ${brandName}`,
      width,
      height,
      aspectRatio,
      exif: exifData,
      driveFileId: file.id,
      mediaType: isVideo ? 'video' : 'image',
      ...(isVideo ? { videoPreviewUrl: `https://drive.google.com/file/d/${file.id}/preview` } : {}),
      dateAdded: file.createdTime || new Date().toISOString(),
    };
  });
}

/**
 * Fetch photos from Google Drive folder via per-photographer Apps Script Web App or Google Drive API Key
 */
export async function fetchPhotosFromScriptApi(
  folderId: string = 'root',
  options?: DriveFetchOptions
): Promise<Photo[]> {
  const cleanFolderId = extractFolderId(folderId);
  const brandName = options?.brandName?.trim() || 'Lente Abierto MX';
  const customScriptUrl = (options?.scriptUrl || '').trim();
  const customApiKey = (options?.apiKey || '').trim();
  const allowDefault = options?.allowDefaultScript !== false;

  const effectiveScriptUrl = customScriptUrl || (allowDefault && !customApiKey ? APPS_SCRIPT_DRIVE_API_URL : '');

  // Prefer official Google Drive API v3 whenever an API Key is available for a specific folder:
  // unlike Apps Script, Drive API v3 fetches real EXIF metadata (camera, lens, aperture, shutter, ISO) and paginates large folders.
  if (customApiKey && cleanFolderId && cleanFolderId !== 'root') {
    try {
      const apiKeyPhotos = await fetchPhotosViaDriveApiKey(cleanFolderId, customApiKey, brandName);
      if (apiKeyPhotos.length > 0 || !effectiveScriptUrl) {
        return apiKeyPhotos;
      }
    } catch (apiKeyErr) {
      if (!effectiveScriptUrl) {
        throw apiKeyErr;
      }
    }
  }

  if (effectiveScriptUrl) {
    try {
      const separator = effectiveScriptUrl.includes('?') ? '&' : '?';
      const targetUrl = `${effectiveScriptUrl}${separator}folderId=${encodeURIComponent(cleanFolderId)}`;

      const res = await fetch(targetUrl);
      if (!res.ok) {
        throw new Error(`Error al consultar la API de Google Drive (Código: ${res.status})`);
      }

      const items = await res.json();
      if (Array.isArray(items) && items.length > 0) {
        return items.map((item: any, index: number) => {
          const isVideo =
            String(item.type || item.mimeType || '').startsWith('video/') ||
            /\.(mp4|mov|webm|m4v|avi)$/i.test(String(item.name || ''));
          const originalUrl = item.url || `https://lh3.googleusercontent.com/d/${item.id}`;
          const highResUrl = isVideo ? `${originalUrl}=s1280` : `${originalUrl}=s2048`;
          const thumbnailUrl = `${originalUrl}=s800`;

          return {
            id: item.id || `script-img-${index}-${Date.now()}`,
            url: highResUrl,
            thumbnailUrl,
            title: item.name
              ? item.name.replace(/\.[^/.]+$/, '').replace(/_/g, ' ')
              : `${isVideo ? 'Video' : 'Fotografía'} #${index + 1}`,
            caption: isVideo ? `Video streaming · ${brandName}` : `Toma exclusiva ${brandName}`,
            width: 1920,
            height: isVideo ? 1080 : 1280,
            aspectRatio: 'landscape',
            driveFileId: item.id,
            mediaType: isVideo ? 'video' : 'image',
            ...(isVideo && item.id
              ? { videoPreviewUrl: `https://drive.google.com/file/d/${item.id}/preview` }
              : {}),
            dateAdded: new Date().toISOString(),
          };
        });
      }
      if (!customApiKey) {
        return [];
      }
    } catch (scriptErr) {
      if (!customApiKey) {
        throw scriptErr;
      }
    }
  }

  if (customApiKey) {
    return fetchPhotosViaDriveApiKey(cleanFolderId, customApiKey, brandName);
  }

  throw new Error(
    'Este fotógrafo aún no tiene configurada una API Key de Google Drive ni URL de Apps Script. Configúrala en Google Drive o en Fotógrafos y Sitios.'
  );
}

/**
 * Helper to extract raw folder ID from various Google Drive URL formats or raw strings
 */
export function extractFolderId(input: string): string {
  if (!input) return 'root';
  const trimmed = input.trim();
  // e.g. https://drive.google.com/drive/folders/18Fi-iTjoSRHzOSj7l5AJ0J3O8pywImbY
  const match = trimmed.match(/folders\/([a-zA-Z0-9_-]+)/);
  if (match && match[1]) {
    return match[1];
  }
  // e.g. id=18Fi-iTjoSRHzOSj7l5AJ0J3O8pywImbY
  const idMatch = trimmed.match(/id=([a-zA-Z0-9_-]+)/);
  if (idMatch && idMatch[1]) {
    return idMatch[1];
  }
  return trimmed;
}

/**
 * Fetch image blob directly from Google Drive for original clean download without watermark
 */
export async function downloadDriveFileBlob(accessToken: string, fileId: string): Promise<Blob> {
  const url = `https://www.googleapis.com/drive/v3/files/${fileId}?alt=media`;
  const res = await fetch(url, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!res.ok) {
    // If accessToken is not provided or fails, try direct download link
    const directUrl = `https://lh3.googleusercontent.com/d/${fileId}=s0`;
    const fallbackRes = await fetch(directUrl);
    if (fallbackRes.ok) {
      return await fallbackRes.blob();
    }
    throw new Error('Error al descargar archivo desde Google Drive');
  }

  return await res.blob();
}

