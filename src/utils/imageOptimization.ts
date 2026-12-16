function isTransformableCloudinaryUrl(url: string): boolean {
  return (
    url.includes('res.cloudinary.com/') &&
    url.includes('/image/upload/') &&
    !url.includes('f_auto') &&
    !url.includes('q_auto')
  );
}

export function optimizeImageUrl(
  src?: string | null,
  maxWidth?: number,
): string {
  const url = (src || '').trim();
  if (!url) return '';

  if (isTransformableCloudinaryUrl(url)) {
    const transform = maxWidth
      ? `f_auto,q_auto,c_limit,w_${maxWidth}`
      : 'f_auto,q_auto';
    return url.replace('/image/upload/', `/image/upload/${transform}/`);
  }

  return url;
}

export function buildImageSrcSet(
  src?: string | null,
  widths: readonly number[] = [200, 400, 640],
): string | undefined {
  const url = (src || '').trim();
  if (!url || !isTransformableCloudinaryUrl(url)) return undefined;
  return widths.map((w) => `${optimizeImageUrl(url, w)} ${w}w`).join(', ');
}
