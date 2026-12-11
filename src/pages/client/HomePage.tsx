import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useStore } from '../../context/StoreContext';
import { ProductCard } from '../../components/ProductCard';
import {
  HomeCategoryListSkeleton,
  HomeUserHubSkeleton,
  ProductGridSkeleton,
  SkeletonImage,
  StoreCardGridSkeleton,
} from '../../components/Skeleton';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { optimizeImageUrl } from '../../utils/imageOptimization';
import heroMainImg from '../../assets/banners/kova-hero-main.jpg';
import promoFlashImg from '../../assets/banners/kova-promo-flash.jpg';
import promoVouchersImg from '../../assets/banners/kova-promo-vouchers.jpg';
import promoFreeDeliveryImg from '../../assets/banners/kova-promo-freedelivery.jpg';

const GUESS_TABS = [
  'All Products',
  'Featured',
  'On Sale',
  'Under $25',
  'In Stock',
] as const;

type GuessTab = (typeof GUESS_TABS)[number];

export function HomePage() {
  const {
    bootstrapping,
    isSignedIn,
    user,
    categories,
    stores,
    products,
    promotions,
    orders,
  } = useStore();
  const [activeTab, setActiveTab] = useState<GuessTab>('All Products');
  const [visibleCount, setVisibleCount] = useState(20);

  const flashProducts = useMemo(
    () => products.filter((p) => p.discount_percent > 0).slice(0, 5),
    [products],
  );

  const verifiedStores = useMemo(
    () => stores.filter((s) => s.is_verified),
    [stores],
  );

  const filteredProducts = useMemo(() => {
    switch (activeTab) {
      case 'Featured':
        return products.filter((p) => p.is_featured);
      case 'On Sale':
        return products.filter((p) => p.discount_percent > 0);
      case 'Under $25':
        return products.filter((p) => p.price <= 25);
      case 'In Stock':
        return products.filter((p) => p.in_stock);
      default:
        return products;
    }
  }, [activeTab, products]);

  const visibleProducts = useMemo(
    () => filteredProducts.slice(0, visibleCount),
    [filteredProducts, visibleCount],
  );

  const { toPay, toShip, toReceive, completed } = useMemo(() => {
    let pay = 0;
    let ship = 0;
    let receive = 0;
    let done = 0;
    for (const o of orders) {
      if (o.payment_status === 'pending') pay += 1;
      if (o.status === 'processing' || o.status === 'confirmed') ship += 1;
      if (o.status === 'shipped') receive += 1;
      if (o.status === 'delivered') done += 1;
    }
    return { toPay: pay, toShip: ship, toReceive: receive, completed: done };
  }, [orders]);

  const initials = (user?.name || 'G')
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="kova-container px-2.5 lg:px-[10px] pt-[14px] pb-7 flex flex-col gap-4">
      <section className="grid grid-cols-1 lg:grid-cols-[216px_minmax(0,1fr)_258px] xl:grid-cols-[240px_minmax(0,1fr)_286px] gap-3 items-stretch">
        <aside className="bg-white border border-[#ececec] p-2.5 flex flex-col gap-2 h-auto lg:h-[460px] rounded-[24px]">
          <p className="text-[15px] font-bold text-[#ff6e20] leading-[1.35] px-1.5 pt-0.5">
            Categories
          </p>
          {bootstrapping && categories.length === 0 ? (
            <HomeCategoryListSkeleton />
          ) : categories.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-3 gap-1">
              <p className="text-[13px] font-medium text-black">
                No categories yet
              </p>
              <p className="text-[11.5px] text-[#767676]">
                Categories added by admin will appear here automatically.
              </p>
            </div>
          ) : (
            <div className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 content-start pl-1 gap-x-3 gap-y-1 flex-1 overflow-y-auto no-scrollbar">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  to={`/products?category=${encodeURIComponent(cat.slug)}`}
                  className="w-full flex items-center justify-between text-[13px] font-medium text-black hover:text-[#ff6e20] hover:bg-[#ffefe6]/60 px-2 -mx-1 py-1.5 transition-colors group rounded-full"
                >
                  <span className="truncate">{cat.name}</span>
                  <FigmaIcon
                    name="chevron-right"
                    className="w-3.5 h-3.5 text-[#979797] group-hover:text-[#ff6e20] shrink-0"
                  />
                </Link>
              ))}
            </div>
          )}
        </aside>

        <div className="flex flex-col gap-2.5 lg:h-[460px] min-w-0">
          <Link
            to="/products?promo=1"
            className="block relative w-full h-[220px] sm:h-[280px] lg:h-[314px] rounded-[24px] overflow-hidden group"
          >
            <SkeletonImage
              src={heroMainImg}
              alt="Shop Official Brands on Kova"
              priority
              wrapperClassName="absolute inset-0"
              className="w-full h-full object-cover object-[center_58%] transition-transform duration-500 group-hover:scale-[1.02]"
            />
          </Link>

          <div className="grid grid-cols-3 gap-2.5 h-[110px] sm:h-[136px]">
            <Link
              to="/products?promo=1"
              className="block rounded-[24px] overflow-hidden relative group col-span-1"
            >
              <SkeletonImage
                src={promoFlashImg}
                alt="Flash Sale — Up to 70% Off"
                wrapperClassName="absolute inset-0"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </Link>
            <Link
              to="/products?promo=1"
              className="block rounded-[24px] overflow-hidden relative group col-span-1"
            >
              <SkeletonImage
                src={promoVouchersImg}
                alt="Store Vouchers — Extra Savings"
                wrapperClassName="absolute inset-0"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </Link>
            <Link
              to="/products?free_delivery=1"
              className="block rounded-[24px] overflow-hidden relative group col-span-1"
            >
              <SkeletonImage
                src={promoFreeDeliveryImg}
                alt="Free Delivery — 25 Provinces"
                wrapperClassName="absolute inset-0"
                className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-105"
              />
            </Link>
          </div>
        </div>

        <aside className="bg-white border border-[#ececec] p-2.5 flex flex-col gap-3 lg:h-[460px] min-w-0 rounded-[24px]">
          {bootstrapping ? (
            <HomeUserHubSkeleton />
          ) : (
            <>
              <div className="flex items-center gap-2.5">
                <Link
                  to={isSignedIn ? '/account/profile' : '/login'}
                  className="shrink-0"
                >
                  {user?.avatar ? (
                    <img
                      src={user.avatar}
                      alt={user.name}
                      className="w-[46px] h-[46px] rounded-full object-cover border border-[#ececec]"
                    />
                  ) : (
                    <span className="w-[46px] h-[46px] rounded-full bg-[#ffefe6] text-[#ff6e20] text-[15px] font-bold flex items-center justify-center">
                      {isSignedIn ? initials : 'K'}
                    </span>
                  )}
                </Link>
                <div className="min-w-0 leading-[1.35]">
                  <p className="text-[15px] font-bold text-black truncate">
                    {isSignedIn && user
                      ? `Hi, ${user.name}`
                      : 'Welcome to Kova'}
                  </p>
                  {!(isSignedIn && user) && (
                    <p className="text-[12px] font-medium text-[#767676] truncate">
                      Sign in to manage orders
                    </p>
                  )}
                </div>
              </div>

              {isSignedIn ? (
                <div className="bg-[#ffefe6] px-2 py-2.5 grid grid-cols-4 text-center rounded-[14px]">
                  {[
                    { count: toPay, label: 'To Pay', to: '/account/orders' },
                    { count: toShip, label: 'To Ship', to: '/account/orders' },
                    {
                      count: toReceive,
                      label: 'Receive',
                      to: '/account/orders',
                    },
                    { count: completed, label: 'Done', to: '/account/orders' },
                  ].map((s) => (
                    <Link
                      key={s.label}
                      to={s.to}
                      className="flex flex-col items-center gap-0.5 hover:opacity-80 transition-opacity"
                    >
                      <span className="text-[18px] font-bold text-[#ff6e20] leading-tight">
                        {s.count}
                      </span>
                      <span className="text-[11px] font-medium text-[#767676]">
                        {s.label}
                      </span>
                    </Link>
                  ))}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <Link
                    to="/login"
                    className="text-center bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold py-2.5 rounded-full"
                  >
                    Sign in
                  </Link>
                  <Link
                    to="/register"
                    className="text-center bg-[#ffefe6] hover:bg-[#ffdfcd] text-[#ff6e20] text-[12.5px] font-semibold py-2.5 rounded-full"
                  >
                    Register
                  </Link>
                </div>
              )}

              <div className="kova-gradient px-3.5 py-3 flex flex-col gap-1.5 rounded-[14px]">
                <p className="text-[13px] font-bold text-white leading-[1.35]">
                  {promotions[0] ? promotions[0].name : '🎁 Daily KHQR Voucher'}
                </p>
                <p className="text-[11.5px] text-[#fff0e6] leading-[1.35]">
                  {promotions[0]
                    ? `Use code ${promotions[0].code} at checkout.`
                    : 'Pay official Cambodia stores directly via Bakong KHQR.'}
                </p>
                <Link
                  to="/products?promo=1"
                  className="mt-0.5 self-start bg-white hover:bg-[#ffefe6] text-[#ff6e20] text-[12px] font-bold px-3.5 py-[7px] rounded-full transition-colors"
                >
                  View promotions
                </Link>
              </div>

              <div className="flex flex-col gap-2 mt-auto">
                <p className="text-[12.5px] font-bold text-black">
                  Latest items
                </p>
                {products.length === 0 ? (
                  <p className="text-[12px] text-[#767676] py-4 text-center bg-[#f7f7f7] rounded-[14px]">
                    No products published yet.
                  </p>
                ) : (
                  <div className="grid grid-cols-3 gap-2">
                    {products.slice(0, 3).map((product) => (
                      <Link
                        key={product.id}
                        to={`/product/${product.slug}`}
                        className="flex flex-col items-center gap-1 group"
                      >
                        <div className="w-full h-[74px] overflow-hidden bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center rounded-[14px]">
                          {product.image ? (
                            <img
                              src={product.image}
                              alt={product.name}
                              className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                            />
                          ) : (
                            <FigmaIcon
                              name="package"
                              className="w-5 h-5 text-[#979797]"
                            />
                          )}
                        </div>
                        <span className="text-[12px] font-bold text-[#ff6e20]">
                          ${product.price.toFixed(2)}
                        </span>
                      </Link>
                    ))}
                  </div>
                )}
              </div>
            </>
          )}
        </aside>
      </section>

      {flashProducts.length > 0 && (
        <section className="bg-white border-[1.5px] border-[#ff6e20] p-2.5 flex flex-col gap-3 rounded-[24px]">
          <div className="kova-gradient px-4 lg:px-[18px] py-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px]">
            <h2 className="text-[18px] sm:text-[20px] font-bold text-white leading-[1.35]">
              KOVA PROMOTIONS
            </h2>
            <Link
              to="/products?promo=1"
              className="text-[13px] font-semibold text-white hover:underline whitespace-nowrap"
            >
              See all deals
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 md:gap-2 gap-1.5">
            {flashProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        </section>
      )}

      <section className="flex flex-col gap-3">
        <div className="flex items-center justify-between gap-4">
          <h2 className="text-[20px] font-bold text-black">Official Stores</h2>
          <Link
            to="/products?verified=1"
            className="text-[13px] font-semibold text-[#ff6e20] hover:underline whitespace-nowrap"
          >
            Explore all official stores
          </Link>
        </div>

        {bootstrapping && verifiedStores.length === 0 ? (
          <StoreCardGridSkeleton count={3} />
        ) : verifiedStores.length === 0 ? (
          <div className="bg-white border border-[#ececec] p-8 text-center flex flex-col items-center gap-2 rounded-[24px]">
            <FigmaIcon name="home" className="w-8 h-8 text-[#979797]" />
            <p className="text-[15px] font-semibold text-black">
              No official stores published yet
            </p>
            <p className="text-[13px] text-[#767676]">
              Approved official stores from the backend will appear here.
            </p>
          </div>
        ) : (
          <div className="flex gap-2.5 overflow-x-auto no-scrollbar snap-x snap-mandatory pb-1 lg:mx-0 lg:px-0">
            {verifiedStores.map((store) => {
              const storeImage = (store.banner || store.logo || '').trim();
              const count = store.products_count ?? 0;
              return (
                <Link
                  key={store.id}
                  to={`/store/${store.slug}`}
                  className="group w-[275px] sm:w-[320px] lg:w-[calc((100%-24px)/3)] shrink-0 snap-start bg-white border border-[#ececec] hover:border-[#ff6e20]/60 p-2.5 pb-3 flex flex-col gap-2 transition-all hover:shadow-md rounded-[24px]"
                >
                  <div className="h-[150px] w-full overflow-hidden bg-[#f7f7f7] flex items-center justify-center rounded-[14px]">
                    {storeImage ? (
                      <img
                        src={optimizeImageUrl(storeImage, 640)}
                        alt={store.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <FigmaIcon
                        name="home"
                        className="w-10 h-10 text-[#979797]"
                      />
                    )}
                  </div>
                  <div className="flex items-center justify-between gap-2 px-0.5">
                    <p className="text-[15px] font-bold text-black group-hover:text-[#ff6e20] transition-colors inline-flex items-center gap-1.5 min-w-0">
                      <span className="truncate">{store.name}</span>
                      <VerifiedBadge size="xs" label="Official store" />
                    </p>
                    <span className="bg-[#ffefe6] text-[#ff6e20] text-[12px] font-semibold px-3 py-1 rounded-full whitespace-nowrap shrink-0">
                      {count} {count === 1 ? 'product' : 'products'}
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>

      <section className="flex flex-col gap-4 pt-1">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-[22px] font-bold text-black mr-1">
              Discover Products
            </h2>
            <div className="hidden w-max md:flex flex-row flex-wrap items-center gap-2.5">
              {GUESS_TABS.map((tab) => {
                const active = activeTab === tab;
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => {
                      setActiveTab(tab);
                      setVisibleCount(20);
                    }}
                    className={`px-3 py-1.5 rounded-full text-[12px] transition-colors whitespace-nowrap ${
                      active
                        ? 'bg-[#ff6e20] text-white font-semibold'
                        : 'bg-white text-black font-medium hover:bg-[#ffefe6] hover:text-[#ff6e20]'
                    }`}
                  >
                    {tab}
                  </button>
                );
              })}
            </div>
          </div>
          <p className="text-[12px] font-medium text-[#767676]">
            {filteredProducts.length} product
            {filteredProducts.length === 1 ? '' : 's'}
          </p>
        </div>

        {bootstrapping && filteredProducts.length === 0 ? (
          <ProductGridSkeleton count={10} />
        ) : filteredProducts.length === 0 ? (
          <div className="bg-white border border-[#ececec] py-14 px-6 text-center flex flex-col items-center gap-3 rounded-[24px]">
            <FigmaIcon name="package" className="w-9 h-9 text-[#979797]" />
            <h3 className="text-[18px] font-semibold text-black">
              No products available yet
            </h3>
            <p className="text-[13.5px] text-[#767676] max-w-[440px]">
              Products published by approved Kova stores will appear here live.
            </p>
            <Link
              to="/become-a-seller"
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] font-semibold px-5 py-2.5 rounded-full"
            >
              Open a store
            </Link>
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 md:gap-2 gap-1.5">
              {visibleProducts.map((product) => (
                <ProductCard key={product.id} product={product} />
              ))}
            </div>
            {filteredProducts.length > visibleProducts.length && (
              <div className="flex justify-center pt-2">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 20)}
                  className="bg-white border border-[#ececec] hover:border-[#ff6e20] hover:text-[#ff6e20] text-[13px] font-semibold text-black px-6 py-2.5 rounded-full transition-colors cursor-pointer"
                >
                  Show more products (
                  {filteredProducts.length - visibleProducts.length} remaining)
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
