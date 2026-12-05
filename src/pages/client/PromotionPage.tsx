import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../../components/ProductCard';
import { VoucherCard } from '../../components/VoucherCard';
import {
  ProductGridSkeleton,
  Skeleton,
  SkeletonImage,
} from '../../components/Skeleton';
import bannerPromotionsImg from '../../assets/banners/kova-banner-promotions.jpg';
import promoFlashImg from '../../assets/banners/kova-promo-flash.jpg';
import promoVouchersImg from '../../assets/banners/kova-promo-vouchers.jpg';
import promoFreeDeliveryImg from '../../assets/banners/kova-promo-freedelivery.jpg';

export function PromotionPage() {
  const {
    bootstrapping,
    products,
    promotions,
    applyCoupon,
    removeCoupon,
    appliedCoupon,
  } = useStore();

  const promoProducts = useMemo(
    () => products.filter((p) => p.discount_percent > 0),
    [products],
  );

  return (
    <div className="min-h-screen w-full">
      <div className="kova-container px-2.5 lg:px-[10px] pt-[12px] pb-12 flex flex-col gap-[14px]">
        {bootstrapping ? (
          <>
            <Skeleton className="w-full aspect-[16/8] sm:aspect-[16/6.6] max-h-[420px] rounded-[24px]" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <Skeleton className="w-full aspect-[16/9] rounded-[24px]" />
              <Skeleton className="w-full aspect-[16/9] rounded-[24px]" />
              <Skeleton className="w-full aspect-[16/9] rounded-[24px]" />
            </div>
          </>
        ) : (
          <>
            <Link
              to="/products"
              className="relative block w-full aspect-[16/8] sm:aspect-[16/6.6] max-h-[420px] rounded-[24px] overflow-hidden group"
            >
              <SkeletonImage
                src={bannerPromotionsImg}
                alt="Kova Mega Sale — Vouchers & Flash Deals"
                wrapperClassName="absolute inset-0"
                className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
              />
            </Link>

            <section className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-3">
              <Link
                to="/products?sort=price_low_to_high"
                className="relative block w-full aspect-[16/9] rounded-[24px] overflow-hidden group"
              >
                <SkeletonImage
                  src={promoFlashImg}
                  alt="Flash Sale — Up to 70% Off"
                  wrapperClassName="absolute inset-0"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </Link>
              <Link
                to="/stores"
                className="relative block w-full aspect-[16/9] rounded-[24px] overflow-hidden group"
              >
                <SkeletonImage
                  src={promoVouchersImg}
                  alt="Store Vouchers — Extra Savings"
                  wrapperClassName="absolute inset-0"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </Link>
              <Link
                to="/free-delivery"
                className="relative block w-full aspect-[16/9] rounded-[24px] overflow-hidden group"
              >
                <SkeletonImage
                  src={promoFreeDeliveryImg}
                  alt="Free Delivery — 25 Provinces"
                  wrapperClassName="absolute inset-0"
                  className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </Link>
            </section>
          </>
        )}

        <section className="flex flex-col gap-3">
          <h2 className="text-[18px] font-bold text-black">Active Vouchers</h2>
          {promotions.length === 0 ? (
            <div className="bg-white border border-[#ececec] p-2.5 sm:p-3 text-center text-[13.5px] text-[#767676] rounded-[24px]">
              No active promotion codes right now. Vouchers published by stores
              or admins will appear here.
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {promotions.map((promo) => (
                <VoucherCard
                  key={promo.id}
                  promo={promo}
                  isApplied={appliedCoupon?.code === promo.code}
                  onApply={(code) => void applyCoupon(code)}
                  onRemove={removeCoupon}
                  showStoreHeader
                />
              ))}
            </div>
          )}
        </section>

        <section className="flex flex-col gap-3">
          <h2 className="text-[18px] font-bold text-black">
            Discounted Products ({promoProducts.length})
          </h2>
          {bootstrapping && promoProducts.length === 0 ? (
            <ProductGridSkeleton count={10} />
          ) : promoProducts.length === 0 ? (
            <div className="bg-white border border-[#ececec] py-14 px-6 flex flex-col items-center text-center gap-3 rounded-[24px]">
              <FigmaIcon name="tag" className="w-8 h-8 text-[#979797]" />
              <p className="text-[16px] font-semibold text-black">
                No discounted products yet
              </p>
              <p className="text-[13.5px] text-[#767676]">
                Products with active discount prices in the database will appear
                here automatically.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-[10px]">
              {promoProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
