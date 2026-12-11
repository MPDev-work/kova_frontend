export function optimizeImageUrl(
  src?: string | null,
  maxWidth?: number,
): string {
  const url = (src || '').trim();
  if (!url) return '';

  if (
    url.includes('res.cloudinary.com/') &&
    url.includes('/image/upload/') &&
    !url.includes('f_auto') &&
    !url.includes('q_auto')
  ) {
    const transform = maxWidth
      ? `f_auto,q_auto,c_limit,w_${maxWidth}`
      : 'f_auto,q_auto';
    return url.replace('/image/upload/', `/image/upload/${transform}/`);
  }

  return url;
}
