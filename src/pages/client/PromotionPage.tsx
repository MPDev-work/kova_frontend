import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../../components/ProductCard';
import { VoucherCard } from '../../components/VoucherCard';
import { KovaPageHeroBanner } from '../../components/KovaBanners';
import { ProductGridSkeleton, Skeleton } from '../../components/Skeleton';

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
          <Skeleton className="w-full h-[180px] sm:h-[220px] rounded-[24px]" />
        ) : (
          <KovaPageHeroBanner
            eyebrow="Kova Promotions"
            title="Exclusive Vouchers & Flash Deals"
            subtitle="Apply official store coupons directly at checkout and save on Cambodia's top brands."
            ctaLabel="Shop All Products"
            ctaTo="/products"
            tone="orange"
          />
        )}

        {!bootstrapping && (
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <Link
              to="/products?sort=price_low_to_high"
              className="rounded-[20px] bg-gradient-to-br from-[#1f1f23] to-[#111113] text-white p-5 flex flex-col justify-between min-h-[124px] group"
            >
              <span className="self-start bg-[#ff6e20] text-white text-[10.5px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full">
                Flash Deals
              </span>
              <div>
                <p className="text-[18px] font-bold group-hover:text-[#ff851f] transition-colors">
                  Lowest Price Drops
                </p>
                <p className="text-[12.5px] text-white/75 mt-0.5">
                  Browse active discounted items sorted by sale price.
                </p>
              </div>
            </Link>
            <Link
              to="/stores"
              className="rounded-[20px] bg-gradient-to-br from-[#ff851f] to-[#ff4f00] text-white p-5 flex flex-col justify-between min-h-[124px] group"
            >
              <span className="self-start bg-white/20 text-white text-[10.5px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full">
                Official Stores
              </span>
              <div>
                <p className="text-[18px] font-bold">Official Brand Offers</p>
                <p className="text-[12.5px] text-white/90 mt-0.5">
                  Shop directly from Kova-approved Cambodian merchants.
                </p>
              </div>
            </Link>
            <Link
              to="/free-delivery"
              className="rounded-[20px] bg-gradient-to-br from-[#0f5132] to-[#198754] text-white p-5 flex flex-col justify-between min-h-[124px] group"
            >
              <span className="self-start bg-white/20 text-white text-[10.5px] font-bold uppercase tracking-wide px-2.5 py-0.5 rounded-full">
                Shipping Perks
              </span>
              <div>
                <p className="text-[18px] font-bold">Free Delivery Zone</p>
                <p className="text-[12.5px] text-white/90 mt-0.5">
                  Explore items with free shipping across Cambodia.
                </p>
              </div>
            </Link>
          </section>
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
