import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../../components/ProductCard';
import {
  ProductGridSkeleton,
  Skeleton,
  SkeletonImage,
} from '../../components/Skeleton';
import bannerFreeDeliveryImg from '../../assets/banners/kova-banner-freedelivery.jpg';

export function FreeDeliveryPage() {
  const { bootstrapping, products, categories, promotions, applyCoupon } =
    useStore();
  const [activeCategory, setActiveCategory] = useState<string>('all');

  const freeShipPromo = promotions.find(
    (p) => p.discount_type === 'free_shipping',
  );

  const freeDeliveryProducts = useMemo(
    () =>
      products.filter((p) => Boolean(p.has_free_delivery || p.free_shipping)),
    [products],
  );

  const filteredProducts = useMemo(() => {
    if (activeCategory === 'all') return freeDeliveryProducts;
    if (activeCategory === 'under15')
      return freeDeliveryProducts.filter((p) => p.price < 15);
    if (activeCategory === 'verified')
      return freeDeliveryProducts.filter((p) => p.store_verified);
    return freeDeliveryProducts.filter(
      (p) => p.category_slug === activeCategory,
    );
  }, [freeDeliveryProducts, activeCategory]);

  return (
    <div className="min-h-screen w-full">
      <div className="kova-container px-2.5 lg:px-[10px] pt-[12px] pb-12 flex flex-col gap-[14px]">
        {bootstrapping ? (
          <Skeleton className="w-full aspect-[16/8] sm:aspect-[16/6] max-h-[420px] rounded-[24px]" />
        ) : (
          <Link
            to="/products"
            className="relative block w-full aspect-[16/8] sm:aspect-[16/6] max-h-[420px] rounded-[24px] overflow-hidden group"
          >
            <SkeletonImage
              src={bannerFreeDeliveryImg}
              alt="Free Delivery Across All 25 Provinces"
              wrapperClassName="absolute inset-0"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
            />
          </Link>
        )}

        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar sm:flex-wrap pb-0.5 -mx-2.5 px-2.5 sm:mx-0 sm:px-0">
            {[
              { id: 'all', label: 'All Products' },
              { id: 'under15', label: 'Under $15' },
              { id: 'verified', label: 'Official Stores' },
              ...categories.map((c) => ({ id: c.slug, label: c.name })),
            ].map((pill) => (
              <button
                key={pill.id}
                type="button"
                onClick={() => setActiveCategory(pill.id)}
                className={`px-3.5 sm:px-4 py-1.5 sm:py-2 rounded-full text-[12.5px] sm:text-[13px] whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  activeCategory === pill.id
                    ? 'bg-[#ff6e20] text-white font-semibold'
                    : 'bg-[#ffefe6] text-black font-medium hover:bg-[#ffdfcd]'
                }`}
              >
                {pill.label}
              </button>
            ))}
          </div>

          {freeShipPromo && (
            <button
              type="button"
              onClick={() => void applyCoupon(freeShipPromo.code)}
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-4 py-2 rounded-full transition-colors shrink-0 cursor-pointer"
            >
              Apply {freeShipPromo.code}
            </button>
          )}
        </div>

        {bootstrapping && filteredProducts.length === 0 ? (
          <ProductGridSkeleton count={10} />
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#ececec] py-14 px-6 flex flex-col items-center text-center gap-3 rounded-[24px]">
            <FigmaIcon name="truck" className="w-8 h-8 text-[#979797]" />
            <p className="text-[16px] font-semibold text-black">
              No free delivery products available yet
            </p>
            <p className="text-[13.5px] text-[#767676]">
              Only products with Free Delivery enabled or eligible for free
              store delivery appear here.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-[10px]">
            {filteredProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
