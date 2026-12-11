export const MAX_UPLOAD_BYTES = 20 * 1024 * 1024;
export const MAX_UPLOAD_LABEL = '20MB';

export type ImageResizePreset = 'standard' | 'avatar' | 'logo' | 'banner' | 'full';

const SKIP_CANVAS_MIME_TYPES = new Set([
  'image/gif',
  'image/x-icon',
  'image/vnd.microsoft.icon',
]);

const IMAGE_EXTENSIONS = new Set([
  'jpg',
  'jpeg',
  'png',
  'gif',
  'webp',
  'avif',
  'bmp',
  'ico',
  'tif',
  'tiff',
  'jfif',
  'heic',
  'heif',
  'apng',
]);

const AUDIO_EXTENSIONS = new Set([
  'mp3',
  'wav',
  'ogg',
  'webm',
  'm4a',
  'aac',
  'flac',
  'opus',
]);

function getExtension(filename: string): string {
  const parts = filename.toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function getBaseMimeType(mime: string): string {
  return (mime || '').split(';')[0].trim().toLowerCase();
}

export function isSupportedImageFile(file: File): boolean {
  const baseMime = getBaseMimeType(file.type);
  const ext = getExtension(file.name);
  if (baseMime === 'image/svg+xml' || ext === 'svg') {
    return false;
  }
  if (baseMime) {
    return baseMime.startsWith('image/');
  }
  return IMAGE_EXTENSIONS.has(ext);
}

export function isSupportedAudioFile(file: File): boolean {
  const baseMime = getBaseMimeType(file.type);
  const ext = getExtension(file.name);
  if (baseMime) {
    return baseMime.startsWith('audio/');
  }
  return AUDIO_EXTENSIONS.has(ext);
}

export function validateUploadFile(
  file: File,
  kind: 'image' | 'audio' = 'image',
): string | null {
  if (file.size <= 0) {
    return `"${file.name}" is empty and cannot be uploaded.`;
  }

  if (file.size > MAX_UPLOAD_BYTES) {
    return `"${file.name}" is larger than ${MAX_UPLOAD_LABEL} and was ignored. Please choose a file under ${MAX_UPLOAD_LABEL}.`;
  }

  if (kind === 'image' && !isSupportedImageFile(file)) {
    return `"${file.name}" is not a supported image format.`;
  }

  if (kind === 'audio' && !isSupportedAudioFile(file)) {
    return `"${file.name}" is not a supported audio format.`;
  }

  return null;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image.'));
    img.src = src;
  });
}

function canvasToBlob(
  canvas: HTMLCanvasElement,
  mimeType: string,
  quality?: number,
): Promise<Blob | null> {
  return new Promise((resolve) => {
    canvas.toBlob((blob) => resolve(blob), mimeType, quality);
  });
}

function replaceFileExtension(name: string, ext: string): string {
  const clean = name.replace(/\.[^/.]+$/, '') || 'image';
  return `${clean}.${ext}`;
}

export async function prepareImageForUpload(
  file: File,
  preset: ImageResizePreset = 'standard',
): Promise<File> {
  const err = validateUploadFile(file, 'image');
  if (err) {
    throw new Error(err);
  }

  const lowerType = getBaseMimeType(file.type);
  const ext = getExtension(file.name);
  if (
    SKIP_CANVAS_MIME_TYPES.has(lowerType) ||
    ext === 'gif' ||
    ext === 'ico'
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await loadImageElement(objectUrl);
    const width = img.naturalWidth || img.width;
    const height = img.naturalHeight || img.height;

    if (!width || !height) {
      throw new Error(`"${file.name}" is not a valid image.`);
    }

    if (preset === 'full') {
      return file;
    }

    let maxW = 1280;
    let maxH = 720;
    if (preset === 'banner') {
      maxW = 2560;
      maxH = 1080;
    } else if (preset === 'avatar' || preset === 'logo') {
      maxW = 256;
      maxH = 256;
    } else if (height > width) {
      maxW = 720;
      maxH = 1280;
    }

    if (width <= maxW && height <= maxH && file.size <= 300 * 1024) {
      return file;
    }

    const scale = Math.min(1, maxW / width, maxH / height);
    const targetW = Math.max(1, Math.round(width * scale));
    const targetH = Math.max(1, Math.round(height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = targetW;
    canvas.height = targetH;

    const ctx = canvas.getContext('2d');
    if (!ctx) return file;

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, 0, 0, targetW, targetH);

    const preferPng = lowerType === 'image/png' && file.size <= 500 * 1024;
    const targetMime = preferPng ? 'image/png' : 'image/webp';
    let blob = await canvasToBlob(canvas, targetMime, preferPng ? undefined : 0.86);

    if (!blob) {
      blob = await canvasToBlob(canvas, 'image/jpeg', 0.86);
    }
    if (!blob) return file;

    if (width <= maxW && height <= maxH && blob.size >= file.size) {
      return file;
    }

    const outExt =
      blob.type === 'image/png'
        ? 'png'
        : blob.type === 'image/webp'
          ? 'webp'
          : 'jpg';

    return new File([blob], replaceFileExtension(file.name, outExt), {
      type: blob.type,
      lastModified: Date.now(),
    });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
