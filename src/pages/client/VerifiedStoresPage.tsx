import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../../components/ProductCard';
import {
  Skeleton,
  SkeletonImage,
  VerifiedStoreShowcaseSkeleton,
} from '../../components/Skeleton';
import { StoreTagCard } from '../../components/StoreTagCard';
import bannerStoresImg from '../../assets/banners/kova-banner-stores.jpg';

export function VerifiedStoresPage() {
  const { bootstrapping, stores, products } = useStore();

  const verifiedStores = useMemo(() => {
    const v = stores.filter((s) => s.is_verified);
    return v.length > 0 ? v : stores;
  }, [stores]);

  const storeChips = useMemo(() => {
    const seen = new Set<number>();
    return verifiedStores
      .filter((s) => {
        if (seen.has(s.id)) return false;
        seen.add(s.id);
        return true;
      })
      .map((s) => ({
        id: s.id,
        name: s.name,
        logo:
          typeof s.logo === 'string' && s.logo.trim() ? s.logo.trim() : null,
        target: `/store/${s.slug}`,
      }));
  }, [verifiedStores]);

  return (
    <div className="min-h-screen w-full">
      <div className="kova-container px-2.5 lg:px-[10px] pt-[10px] pb-12 flex flex-col gap-[12px]">
        {bootstrapping ? (
          <Skeleton className="w-full aspect-[16/8] sm:aspect-[16/6] max-h-[420px] rounded-[24px]" />
        ) : (
          <Link
            to="/become-a-seller"
            className="relative block w-full aspect-[16/8] sm:aspect-[16/6] max-h-[420px] rounded-[24px] overflow-hidden group"
          >
            <SkeletonImage
              src={bannerStoresImg}
              alt="Official Stores — 100% Authentic Brands on Kova"
              wrapperClassName="absolute inset-0"
              className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.015]"
            />
          </Link>
        )}

        {bootstrapping && storeChips.length === 0 && (
          <section
            aria-hidden="true"
            className="flex items-center gap-2 sm:gap-[10px] py-1 overflow-hidden"
          >
            {Array.from({ length: 6 }).map((_, idx) => (
              <Skeleton
                key={idx}
                className="h-[44px] sm:h-[52px] w-[140px] sm:w-[168px] rounded-full shrink-0"
              />
            ))}
          </section>
        )}
        {storeChips.length > 0 && (
          <section
            aria-label="Official stores quick directory"
            className="hidden items-center flex-wrap gap-2 sm:gap-2.5 py-1"
          >
            {storeChips.map((pill) => (
              <Link
                key={pill.id}
                to={pill.target}
                className="h-[42px] sm:h-[48px] rounded-full pl-[5px] pr-4 sm:pr-5 inline-flex items-center gap-2.5 shrink-0 bg-[#ffefe6] hover:bg-[#ffdfcd] border border-[#ffdfcd] text-[#ff6e20] transition-colors"
              >
                <span className="w-[32px] h-[32px] sm:w-[36px] sm:h-[36px] rounded-full overflow-hidden shrink-0 flex items-center justify-center bg-white border border-[#ececec]">
                  {pill.logo ? (
                    <img
                      src={pill.logo}
                      alt={pill.name}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <span className="text-[13px] font-bold text-[#ff6e20]">
                      {pill.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                </span>
                <span className="text-[14px] sm:text-[15px] font-semibold leading-none whitespace-nowrap">
                  {pill.name}
                </span>
              </Link>
            ))}
          </section>
        )}

        {bootstrapping && verifiedStores.length === 0 ? (
          <VerifiedStoreShowcaseSkeleton count={2} />
        ) : verifiedStores.length === 0 ? (
          <div className="bg-white border border-[#ececec] py-16 px-6 flex flex-col items-center text-center gap-3 rounded-[24px]">
            <FigmaIcon name="home" className="w-10 h-10 text-[#979797]" />
            <h1 className="text-[22px] font-semibold text-black">
              No official stores available yet
            </h1>
            <p className="text-[14px] text-[#767676] max-w-[440px]">
              Once store owners apply and are approved by Root Admin, their
              official storefronts and product rows will appear here.
            </p>
            <Link
              to="/become-a-seller"
              className="mt-1 bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[14px] font-semibold px-6 py-3 rounded-full"
            >
              Become a seller
            </Link>
          </div>
        ) : (
          <div className="flex flex-col gap-6 pt-1">
            {verifiedStores.map((store) => {
              const storeItems = products
                .filter((p) => p.store_id === store.id)
                .slice(0, 5);
              return (
                <section key={store.id} className="flex flex-col gap-[11px]">
                  <div className="relative w-full overflow-hidden bg-white border border-[#ececec] sm:bg-[#1e1e1e] sm:h-[340px] lg:h-[400px] rounded-[24px] sm:rounded-[34px]">
                    <Link
                      to={`/store/${store.slug}`}
                      className="block w-full h-[155px] sm:h-full bg-[#1e1e1e]"
                    >
                      {store.banner && store.banner.trim() ? (
                        <img
                          src={store.banner.trim()}
                          alt={store.name}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-[#2b2b2b] to-[#1a1a1a]" />
                      )}
                    </Link>

                    <StoreTagCard
                      store={store}
                      productsCount={store.products_count ?? storeItems.length}
                      variant="overlay"
                    />
                  </div>

                  {storeItems.length > 0 && (
                    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-[10px]">
                      {storeItems.map((product) => (
                        <ProductCard key={product.id} product={product} />
                      ))}
                    </div>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
