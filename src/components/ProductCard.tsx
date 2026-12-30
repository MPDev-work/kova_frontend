import { memo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from './FigmaIcon';
import { LikeHeartButton } from './TransitionPrimitives';
import { useStore } from '../context/StoreContext';
import { buildImageSrcSet, optimizeImageUrl } from '../utils/imageOptimization';
import type { Product } from '../types/marketplace';

interface ProductCardProps {
  product: Product;
  previewOnly?: boolean;
  compact?: boolean;
  onPreviewClick?: (product: Product) => void;
  onNavigate?: () => void;
}

export const ProductCard = memo(function ProductCard({
  product,
  previewOnly = false,
  compact = false,
  onPreviewClick,
  onNavigate,
}: ProductCardProps) {
  const { isSignedIn, wishlistIds, toggleWishlist } = useStore();
  const [failedSecondaryUrl, setFailedSecondaryUrl] = useState<string | null>(
    null,
  );
  const isSaved = wishlistIds.includes(product.id);
  const imgWidth = compact ? 200 : 400;
  const optimizedImage = optimizeImageUrl(product.image, imgWidth);
  const imageSrcSet = buildImageSrcSet(product.image, [200, 400, 640]);

  const secondaryRaw =
    product.gallery?.find((url) => Boolean(url) && url !== product.image) ??
    product.variants?.find(
      (v) =>
        v.is_active !== false &&
        Boolean(v.image_url) &&
        v.image_url !== product.image,
    )?.image_url ??
    null;
  const optimizedSecondary =
    secondaryRaw && failedSecondaryUrl !== secondaryRaw
      ? optimizeImageUrl(secondaryRaw, imgWidth)
      : null;
  const secondarySrcSet =
    optimizedSecondary && secondaryRaw
      ? buildImageSrcSet(secondaryRaw, [200, 400, 640])
      : undefined;

  const imageSizes = compact
    ? '(min-width: 768px) 200px, 45vw'
    : '(min-width: 1280px) 260px, (min-width: 1024px) 20vw, (min-width: 768px) 32vw, 48vw';

  const mediaInner = optimizedImage ? (
    <>
      <img
        src={optimizedImage}
        srcSet={imageSrcSet}
        sizes={imageSizes}
        width={400}
        height={400}
        alt={product.name}
        loading="lazy"
        decoding="async"
        className="w-full h-full object-cover"
      />
      {optimizedSecondary && (
        <img
          src={optimizedSecondary}
          srcSet={secondarySrcSet}
          sizes={imageSizes}
          width={400}
          height={400}
          alt=""
          aria-hidden="true"
          loading="lazy"
          decoding="async"
          onError={() => setFailedSecondaryUrl(secondaryRaw)}
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-0 transition-opacity duration-200 ease-out group-hover:opacity-100"
        />
      )}
    </>
  ) : (
    <div className="w-full h-full flex items-center justify-center text-[#979797]">
      <FigmaIcon name="package" className="w-10 h-10" />
    </div>
  );

  const infoInner = (
    <>
      <p
        title={product.name}
        className={`${
          compact ? 'text-[12.5px]' : 'text-[13px] md:text-[13.5px]'
        } font-medium leading-[1.35] text-[#111111] line-clamp-1 group-hover:text-[#ff6e20] transition-colors`}
      >
        {product.name}
      </p>

      <div className="flex items-baseline gap-1.5 mt-auto">
        <span
          className={`${
            compact ? 'text-[15px]' : 'text-[16px] md:text-[17.5px]'
          } font-bold tracking-[-0.02em] leading-[1.2] text-[#ff6e20] tabular-nums`}
        >
          ${product.price.toFixed(2)}
        </span>
        {product.regular_price > product.price && (
          <span className="text-[11.5px] text-[#979797] line-through tabular-nums">
            ${product.regular_price.toFixed(2)}
          </span>
        )}
      </div>
    </>
  );

  return (
    <div
      onClick={previewOnly ? () => onPreviewClick?.(product) : undefined}
      className={`group bg-white rounded-[14px] md:rounded-[20px] flex flex-col overflow-hidden ${
        previewOnly ? 'cursor-pointer' : ''
      }`}
    >
      <div className="relative aspect-square w-full overflow-hidden bg-[#f5f5f5] rounded-b-[14px] md:rounded-b-[20px]">
        {previewOnly ? (
          <div className="relative block w-full h-full">{mediaInner}</div>
        ) : (
          <Link
            to={`/product/${product.slug}`}
            onClick={onNavigate}
            className="relative block w-full h-full"
          >
            {mediaInner}
          </Link>
        )}

        {!previewOnly && (
          <LikeHeartButton
            liked={isSaved}
            suppressBurst={!isSignedIn}
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              void toggleWishlist(product.id, product);
            }}
            ariaLabel={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`absolute top-2 left-2 z-10 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-md transition-[opacity,background-color,color] duration-150 cursor-pointer ${
              isSaved
                ? 'bg-white/85 text-[#ff6e20] opacity-100'
                : 'bg-white/85 text-[#ff6e20] opacity-0 group-hover:opacity-100 focus-visible:opacity-100'
            }`}
          />
        )}

        {product.discount_percent > 0 && (
          <div className="absolute top-0 right-0 z-10 bg-[#e5322d] text-white text-[11px] font-bold leading-[1.35] px-2.5 py-[3px] rounded-bl-2xl">
            -{product.discount_percent}%
          </div>
        )}

        {(product.has_free_delivery || product.free_shipping) && (
          <div className="absolute bottom-0 left-0 z-10 bg-green-600 rounded-tr-[14px] px-2.5 py-1 flex items-center gap-1 leading-none shadow-sm">
            <span className="text-[11.5px] text-[#ffe169]">Free</span>
            <span className="text-[11.5px] text-white">Delivery</span>
          </div>
        )}

        {!product.in_stock && (
          <div className="absolute bottom-2 right-2 z-10 bg-black/75 text-white text-[10.5px] font-medium leading-none px-2 py-1 rounded-full">
            Out of stock
          </div>
        )}
      </div>

      {previewOnly ? (
        <div className="px-2.5 pt-2.5 pb-3 md:px-3 md:pt-2.5 md:pb-3 flex flex-col gap-1 flex-1">
          {infoInner}
        </div>
      ) : (
        <Link
          to={`/product/${product.slug}`}
          onClick={onNavigate}
          className="px-2.5 pt-2.5 pb-3 md:px-3 md:pt-2.5 md:pb-3 flex flex-col gap-1 flex-1"
        >
          {infoInner}
        </Link>
      )}
    </div>
  );
});
