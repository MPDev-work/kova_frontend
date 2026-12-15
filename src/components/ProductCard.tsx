import { memo } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from './FigmaIcon';
import { LikeHeartButton } from './TransitionPrimitives';
import { useStore } from '../context/StoreContext';
import { formatKhr } from '../utils/currency';
import { optimizeImageUrl } from '../utils/imageOptimization';
// import { VerifiedBadge } from './VerifiedBadge';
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
  const { wishlistIds, toggleWishlist, khrRate } = useStore();
  const isSaved = wishlistIds.includes(product.id);
  const optimizedImage = optimizeImageUrl(product.image, 640);

  return (
    <div
      onClick={previewOnly ? () => onPreviewClick?.(product) : undefined}
      className={`group bg-white border border-transparent hover:border-[#ff6e20]/60 hover:shadow-md transition-[border-color,box-shadow,transform] duration-[var(--duration-fast)] ease-[var(--ease-out)] rounded-[20px] flex flex-col gap-2.5 overflow-hidden ${
        previewOnly ? 'cursor-pointer' : ''
      }`}
    >
      <div className="relative aspect-square w-full overflow-hidden bg-[#f7f7f7] rounded-b-[20px]">
        {previewOnly ? (
          <div className="block w-full h-full">
            {optimizedImage ? (
              <img
                src={optimizedImage}
                alt={product.name}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#979797]">
                <FigmaIcon name="package" className="w-10 h-10" />
              </div>
            )}
          </div>
        ) : (
          <Link
            to={`/product/${product.slug}`}
            onClick={onNavigate}
            className="block w-full h-full"
          >
            {optimizedImage ? (
              <img
                src={optimizedImage}
                alt={product.name}
                loading="lazy"
                decoding="async"
                className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
              />
            ) : (
              <div className="w-full h-full flex items-center justify-center text-[#979797]">
                <FigmaIcon name="package" className="w-10 h-10" />
              </div>
            )}
          </Link>
        )}

        {!previewOnly && (
          <LikeHeartButton
            liked={isSaved}
            onClick={(e) => {
              e.preventDefault();
              void toggleWishlist(product.id);
            }}
            ariaLabel={isSaved ? 'Remove from wishlist' : 'Save to wishlist'}
            className={`absolute top-2.5 left-2.5 w-8 h-8 rounded-full flex items-center justify-center backdrop-blur-sm transition-[opacity,background-color,color] duration-150 cursor-pointer ${
              isSaved
                ? 'bg-white/95 shadow-sm text-[#ff6e20] opacity-100'
                : 'bg-white/85 text-[#767676] opacity-0 group-hover:opacity-100 hover:text-[#ff6e20]'
            }`}
          />
        )}

        {product.discount_percent > 0 && (
          <div className="absolute top-0 right-0 bg-[#e5322d] text-white text-[11px] font-bold leading-[1.35] px-2.5 py-[3px] rounded-bl-2xl">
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
          <div className="absolute bottom-2 right-2 bg-black/75 text-white text-[10.5px] font-semibold px-2.5 py-0.5 rounded-full">
            Out of stock
          </div>
        )}
      </div>

      {previewOnly ? (
        <div className="px-2.5 pb-2.5 flex flex-col gap-[5px] flex-1">
          <p className="text-[14px] font-medium leading-[1.35] text-black line-clamp-1 md:line-clamp-2 min-h-[38px] group-hover:text-[#ff6e20] transition-colors">
            {product.name}
          </p>

          {/* <div className="flex items-center gap-1.5 flex-wrap">
            <span className="bg-[#ffefe6] text-[#ff6e20] text-[10px] font-semibold leading-[1.35] px-1.5 py-[2px] rounded-[6px] inline-flex items-center gap-1 max-w-[140px]">
              <span className="truncate">{product.store_name}</span>
              {product.store_verified && <VerifiedBadge size="xs" />}
            </span>
            {product.reviews_count > 0 && (
              <span className="text-[11px] text-[#979797] leading-[1.35]">
                ★ {product.rating.toFixed(1)} ({product.reviews_count})
              </span>
            )}
          </div> */}

          <div className="flex items-baseline gap-1.5 mt-auto pt-0.5">
            <span className="text-[21px] font-bold leading-[1.2] text-[#ff6e20]">
              ${product.price.toFixed(2)}
            </span>
            <span className="text-[11px] font-semibold text-[#ff6e20]">
              USD
            </span>
            {product.regular_price > product.price && (
              <span className="text-[11px] text-[#979797] line-through">
                ${product.regular_price.toFixed(2)}
              </span>
            )}
          </div>

          <p className="text-[11px] text-[#767676] leading-[1.35]">
            {formatKhr(product.price, product.price >= 300, khrRate)}
          </p>
        </div>
      ) : (
        <Link
          to={`/product/${product.slug}`}
          onClick={onNavigate}
          className="px-2.5 pb-2.5 flex flex-col gap-[5px] flex-1"
        >
          <p
            className={`${
              compact ? 'text-[12.5px]' : 'text-[14px]'
            } font-medium leading-[1.35] text-black line-clamp-1 md:line-clamp-2 group-hover:text-[#ff6e20] transition-colors`}
          >
            {product.name}
          </p>

          {/* <div className="flex items-center gap-1.5 flex-wrap">
            <span className="bg-[#ffefe6] text-[#ff6e20] text-[10px] font-semibold leading-[1.35] px-1.5 py-[2px] rounded-full inline-flex items-center gap-1 max-w-[140px]">
              <span className="truncate">{product.store_name}</span>
              {product.store_verified && <VerifiedBadge size="xs" />}
            </span>
            {product.reviews_count > 0 && (
              <span className="text-[11px] text-[#979797] leading-[1.35]">
                ★ {product.rating.toFixed(1)} ({product.reviews_count})
              </span>
            )}
          </div> */}

          <div className="flex items-baseline gap-1.5 mt-auto pt-0.5">
            <span
              className={`${
                compact ? 'text-[16px]' : 'text-[21px]'
              } font-bold leading-[1.2] text-[#ff6e20]`}
            >
              ${product.price.toFixed(2)}
            </span>
            <span className="text-[11px] font-semibold text-[#ff6e20]">
              USD
            </span>
            {product.regular_price > product.price && (
              <span className="text-[11px] text-[#979797] line-through">
                ${product.regular_price.toFixed(2)}
              </span>
            )}
          </div>

          <p className="text-[11px] text-[#767676] leading-[1.35]">
            {formatKhr(product.price, product.price >= 300, khrRate)}
          </p>
        </Link>
      )}
    </div>
  );
});
