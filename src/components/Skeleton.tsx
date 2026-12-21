import { useState } from 'react';
import { optimizeImageUrl } from '../utils/imageOptimization';

export function Skeleton({ className = '' }: { className?: string }) {
  return (
    <div
      aria-hidden="true"
      className={`kova-skeleton rounded-[14px] ${className}`}
    />
  );
}

export function SkeletonImage({
  src,
  srcSet,
  sizes,
  alt,
  className = '',
  wrapperClassName = '',
  priority = false,
  fetchPriority,
  maxWidth,
  width,
  height,
}: {
  src: string;
  srcSet?: string;
  sizes?: string;
  alt: string;
  className?: string;
  wrapperClassName?: string;
  priority?: boolean;
  fetchPriority?: 'high' | 'low' | 'auto';
  maxWidth?: number;
  width?: number;
  height?: number;
}) {
  // Priority/LCP images render immediately instead of fading in from opacity 0,
  // so the browser can paint (and record LCP) the moment the bytes arrive.
  const [loaded, setLoaded] = useState(priority);
  const optimizedSrc = optimizeImageUrl(src, maxWidth);

  return (
    <div
      className={`relative w-full h-full overflow-hidden ${wrapperClassName}`}
    >
      {!loaded && (
        <div
          aria-hidden="true"
          className="kova-skeleton absolute inset-0 w-full h-full"
        />
      )}
      <img
        ref={(el) => {
          if (el?.complete && !loaded) {
            setLoaded(true);
          }
        }}
        src={optimizedSrc}
        srcSet={srcSet}
        sizes={sizes}
        alt={alt}
        width={width}
        height={height}
        loading={priority ? 'eager' : 'lazy'}
        decoding="async"
        fetchPriority={
          fetchPriority ?? (priority ? 'high' : undefined)
        }
        onLoad={() => setLoaded(true)}
        onError={() => setLoaded(true)}
        className={`${className} ${
          priority ? '' : 't-skel-img'
        } ${loaded ? 'opacity-100' : 'opacity-0'}`}
      />
    </div>
  );
}

export function HomeBannerDeckSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-1.5 md:gap-2.5 lg:h-[460px] min-w-0"
    >
      <Skeleton className="w-full h-[220px] sm:h-[280px] lg:h-[314px] rounded-[24px]" />
      <div className="grid grid-cols-3 gap-1.5 md:gap-2.5 h-[110px] sm:h-[136px]">
        <Skeleton className="w-full h-full rounded-[24px]" />
        <Skeleton className="w-full h-full rounded-[24px]" />
        <Skeleton className="w-full h-full rounded-[24px]" />
      </div>
    </div>
  );
}

export function ProfilePillSkeleton() {
  return (
    <Skeleton
      aria-hidden="true"
      className="w-[36px] h-[36px] rounded-full shrink-0"
    />
  );
}

export function ProductCardSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="bg-white border border-[#ececec] p-2.5 flex flex-col gap-2.5 rounded-[24px] min-w-0 overflow-hidden"
    >
      <Skeleton className="w-full aspect-square rounded-[14px]" />
      <div className="flex flex-col gap-1.5 px-0.5 min-w-0">
        <Skeleton className="h-3.5 w-[92%] rounded-full" />
        <Skeleton className="h-3.5 w-[68%] rounded-full" />
        <div className="flex items-center gap-2 pt-0.5 min-w-0">
          <Skeleton className="h-4 w-12 max-w-[45%] rounded-full" />
          <Skeleton className="h-3 w-16 max-w-[45%] rounded-full" />
        </div>
        <div className="flex items-baseline gap-2 pt-1 min-w-0">
          <Skeleton className="h-5 w-20 max-w-[60%] rounded-full" />
          <Skeleton className="h-3 w-12 max-w-[35%] rounded-full" />
        </div>
        <Skeleton className="h-3 w-24 max-w-[80%] rounded-full" />
      </div>
    </div>
  );
}

export function ProductGridSkeleton({
  count = 10,
  columnsClass = 'grid-cols-2 md:grid-cols-3 lg:grid-cols-5',
}: {
  count?: number;
  columnsClass?: string;
}) {
  return (
    <div className={`grid ${columnsClass} gap-1.5 md:gap-2.5`}>
      {Array.from({ length: count }).map((_, idx) => (
        <ProductCardSkeleton key={idx} />
      ))}
    </div>
  );
}

export function HomeCategoryListSkeleton() {
  const widths = [
    'w-16',
    'w-20',
    'w-28',
    'w-32',
    'w-32',
    'w-24',
    'w-24',
    'w-28',
    'w-28',
    'w-28',
    'w-20',
    'w-32',
  ];
  return (
    <div
      aria-hidden="true"
      className="w-full grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-1 content-start pl-1 gap-x-3 gap-y-1 flex-1 overflow-hidden"
    >
      {widths.map((w, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-2 px-2 -mx-1 py-[5px]"
        >
          <div className="inline-flex items-center gap-2 min-w-0 flex-1">
            <div className="w-[18px] h-[18px] rounded-[5px] bg-white/30 animate-pulse shrink-0" />
            <div
              className={`h-3.5 ${w} max-w-[75%] rounded-full bg-white/25 animate-pulse`}
            />
          </div>
          <div className="w-3.5 h-3.5 rounded-full bg-white/25 animate-pulse shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function HomeUserHubSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3 flex-1">
      <div className="flex items-center gap-2.5">
        <Skeleton className="w-[46px] h-[46px] rounded-full shrink-0" />
        <Skeleton className="h-4 w-32 rounded-full" />
      </div>

      <div className="bg-[#f7f7f7] px-2 py-2.5 grid grid-cols-4 gap-2 rounded-[14px]">
        {Array.from({ length: 4 }).map((_, idx) => (
          <div key={idx} className="flex flex-col items-center gap-1.5">
            <Skeleton className="h-5 w-7 rounded-full" />
            <Skeleton className="h-2.5 w-11 rounded-full" />
          </div>
        ))}
      </div>

      <Skeleton className="h-[104px] w-full rounded-[14px]" />

      <div className="flex flex-col gap-2 mt-auto">
        <Skeleton className="h-3.5 w-24 rounded-full" />
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex flex-col items-center gap-1.5">
              <Skeleton className="w-full h-[74px] rounded-[14px]" />
              <Skeleton className="h-3 w-12 rounded-full" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function StoreCardGridSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="flex gap-3 overflow-x-auto no-scrollbar pb-1 -mx-2.5 px-2.5 lg:mx-0 lg:px-0"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="w-[275px] sm:w-[320px] lg:w-[calc((100%-24px)/3)] shrink-0 bg-white border border-[#ececec] p-2.5 pb-3 flex flex-col gap-2.5 rounded-[24px]"
        >
          <Skeleton className="h-[150px] w-full rounded-[14px]" />
          <div className="flex items-center justify-between gap-2 px-0.5">
            <Skeleton className="h-4 w-36 rounded-full" />
            <Skeleton className="h-6 w-20 rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function StoreTagCardSkeleton({
  variant = 'card',
}: {
  variant?: 'overlay' | 'card';
}) {
  const wrapperClass =
    variant === 'overlay'
      ? 'relative sm:absolute sm:left-[10px] sm:right-[10px] sm:bottom-[10px] w-full sm:w-auto sm:max-w-[920px] sm:rounded-[24px] bg-white sm:backdrop-blur-[18px] sm:bg-white/88 sm:shadow-[0_6px_28px_rgba(0,0,0,0.18)] p-2.5'
      : 'w-full rounded-[24px] bg-white border border-[#ececec] shadow-[0_2px_14px_rgba(0,0,0,0.03)] p-2.5';

  return (
    <div aria-hidden="true" className={wrapperClass}>
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4 min-w-0">
        <div className="flex items-center gap-3 sm:gap-4 flex-1 min-w-0">
          <Skeleton className="w-[62px] h-[62px] sm:w-[100px] sm:h-[100px] rounded-[14px] shrink-0" />
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <Skeleton className="h-5 sm:h-6 w-32 sm:w-44 max-w-full rounded-full" />
              <Skeleton className="w-4 h-4 rounded-full shrink-0" />
            </div>
            <Skeleton className="h-3 w-24 sm:w-28 max-w-full rounded-full" />
            <Skeleton className="h-3 w-36 sm:w-40 max-w-full rounded-full" />
            <Skeleton className="h-3 w-48 sm:w-52 max-w-full rounded-full" />
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Skeleton className="h-[36px] sm:h-[38px] flex-1 sm:flex-none sm:w-[104px] rounded-full" />
          <Skeleton className="w-[36px] h-[36px] sm:w-[38px] sm:h-[38px] rounded-full shrink-0" />
          <Skeleton className="w-[36px] h-[36px] sm:w-[38px] sm:h-[38px] rounded-full shrink-0" />
        </div>
      </div>
    </div>
  );
}

export function ProductDetailSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="kova-container px-1.5 md:px-[10px] pt-1.5 md:pt-2.5 pb-7 flex flex-col gap-1.5 md:gap-2.5 overflow-x-hidden"
    >
      <div className="bg-white grid grid-cols-1 lg:grid-cols-[minmax(0,1.45fr)_minmax(390px,1fr)] xl:grid-cols-[minmax(0,1.55fr)_minmax(430px,1fr)] gap-1.5 md:gap-2.5 items-start">
        <div className="order-1 lg:col-start-1 lg:row-start-1 flex flex-col gap-1.5 md:gap-2.5 min-w-0">
          <div className="px-3 py-2.5 flex items-center justify-between gap-2.5 min-w-0">
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <Skeleton className="w-10 h-10 rounded-full shrink-0" />
              <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                <Skeleton className="h-4 w-32 sm:w-36 max-w-full rounded-full" />
                <Skeleton className="h-3 w-20 sm:w-24 max-w-full rounded-full" />
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <Skeleton className="h-9 w-24 rounded-full" />
              <Skeleton className="h-9 w-24 rounded-full hidden sm:block" />
            </div>
          </div>

          <div className="p-2.5 flex flex-col gap-3 min-w-0">
            <div className="flex flex-col-reverse sm:flex-row gap-2.5 items-stretch">
              <div className="flex sm:flex-col gap-2 overflow-hidden sm:w-[74px] shrink-0">
                {Array.from({ length: 5 }).map((_, idx) => (
                  <Skeleton
                    key={idx}
                    className="w-[66px] h-[66px] sm:w-[70px] sm:h-[70px] shrink-0 rounded-[12px]"
                  />
                ))}
              </div>
              <Skeleton className="flex-1 aspect-square lg:max-h-[520px] rounded-[14px]" />
            </div>
            <div className="flex items-center justify-between gap-2 pt-0.5 px-1">
              <Skeleton className="h-8 w-36 rounded-full" />
              <Skeleton className="h-4 w-16 rounded-full" />
            </div>
          </div>
        </div>

        <aside className="order-2 lg:col-start-2 lg:row-start-1 lg:row-span-6 lg:self-stretch min-w-0">
          <div className="p-4 sm:p-5 flex flex-col gap-4 lg:sticky lg:top-[68px]">
            <div className="flex flex-col gap-2 min-w-0">
              <Skeleton className="h-6 w-[94%] rounded-full" />
              <Skeleton className="h-6 w-[68%] rounded-full" />
            </div>

            <div className="flex items-center gap-2.5">
              <Skeleton className="h-4 w-16 rounded-full" />
              <Skeleton className="h-4 w-28 rounded-full" />
              <Skeleton className="h-4 w-14 rounded-full" />
            </div>

            <Skeleton className="h-[84px] w-full rounded-[14px]" />

            <div className="divide-y divide-[#f0f0f0] border-y border-[#f0f0f0]">
              <div className="py-2.5 flex items-center gap-2.5">
                <Skeleton className="w-[18px] h-[18px] rounded-full shrink-0" />
                <Skeleton className="h-4 w-28 rounded-full" />
              </div>
              <div className="py-2.5 flex items-center gap-2.5">
                <Skeleton className="w-[18px] h-[18px] rounded-full shrink-0" />
                <Skeleton className="h-4 w-36 rounded-full" />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between gap-2">
                <Skeleton className="h-4 w-24 rounded-full" />
                <Skeleton className="h-4 w-20 rounded-full" />
              </div>
              <div className="flex flex-wrap gap-2">
                <Skeleton className="h-[46px] w-32 rounded-[10px]" />
                <Skeleton className="h-[46px] w-32 rounded-[10px]" />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <Skeleton className="h-4 w-20 rounded-full" />
              <div className="flex flex-wrap gap-2">
                <Skeleton className="h-9 w-16 rounded-[10px]" />
                <Skeleton className="h-9 w-16 rounded-[10px]" />
                <Skeleton className="h-9 w-16 rounded-[10px]" />
              </div>
            </div>

            <div className="flex items-center gap-3.5 pt-1">
              <Skeleton className="h-4 w-16 rounded-full" />
              <Skeleton className="h-9 w-28 rounded-full" />
            </div>

            <div className="pt-2">
              <Skeleton className="h-[58px] w-full rounded-full" />
            </div>
          </div>
        </aside>

        <div className="order-3 lg:col-start-1 border-t border-[#ececec] mx-4 sm:mx-5 py-6 flex flex-col gap-2.5 min-w-0">
          <Skeleton className="h-5 w-44 rounded-full" />
          <Skeleton className="h-3.5 w-full rounded-full" />
          <Skeleton className="h-3.5 w-[92%] rounded-full" />
          <Skeleton className="h-3.5 w-[70%] rounded-full" />
        </div>

        <div className="order-4 lg:col-start-1 border-t border-[#ececec] mx-4 sm:mx-5 py-6 flex flex-col gap-3.5 min-w-0">
          <Skeleton className="h-5 w-40 rounded-full" />
          <div className="border border-[#ececec] rounded-[14px] overflow-hidden divide-y divide-[#ececec]">
            {Array.from({ length: 4 }).map((_, idx) => (
              <div key={idx} className="flex items-stretch">
                <div className="w-[36%] sm:w-[30%] bg-[#f7f7f7] px-4 py-3 border-r border-[#ececec] shrink-0">
                  <Skeleton className="h-4 w-20 rounded-full" />
                </div>
                <div className="bg-white px-4 py-3 flex-1">
                  <Skeleton className="h-4 w-36 max-w-full rounded-full" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="order-5 lg:col-start-1 border-t border-[#ececec] mx-4 sm:mx-5 py-6 flex flex-col gap-3.5 min-w-0">
          <Skeleton className="h-5 w-44 rounded-full" />
          <div className="border border-[#ececec] rounded-[10px] p-3.5 flex flex-col gap-2.5">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                <div className="flex flex-col gap-1.5">
                  <Skeleton className="h-4 w-28 rounded-full" />
                  <Skeleton className="h-3 w-20 rounded-full" />
                </div>
              </div>
              <Skeleton className="h-3 w-16 rounded-full" />
            </div>
            <Skeleton className="h-3.5 w-[88%] rounded-full" />
            <Skeleton className="h-3.5 w-[62%] rounded-full" />
          </div>
        </div>
      </div>

      <div className="border-t border-[#ececec] mx-5 pt-6 flex flex-col gap-3 min-w-0">
        <Skeleton className="h-5 w-36 rounded-full" />
        <ProductGridSkeleton count={5} />
      </div>
    </div>
  );
}

export function StorefrontSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="kova-container px-1.5 md:px-[10px] pt-1.5 md:pt-2.5 pb-10 flex flex-col gap-1.5 md:gap-2.5 overflow-x-hidden"
    >
      <div className="bg-[#f5f5f5] pb-4 flex flex-col gap-3 rounded-[24px]">
        <div className="relative h-[200px] sm:h-[280px] w-full overflow-hidden rounded-t-[24px]">
          <Skeleton className="w-full h-full rounded-none" />
          <Skeleton className="md:hidden absolute top-3 left-3 w-9 h-9 rounded-full" />
          <div className="flex md:hidden absolute top-3 right-3 items-center gap-2">
            <Skeleton className="w-9 h-9 rounded-full" />
            <Skeleton className="w-9 h-9 rounded-full" />
          </div>
        </div>

        <div className="flex flex-nowrap items-center justify-between gap-2.5 sm:gap-4 px-2.5 min-w-0">
          <div className="flex items-center gap-2.5 sm:gap-3.5 min-w-0 flex-1">
            <Skeleton className="w-12 h-12 sm:w-14 sm:h-14 rounded-full shrink-0" />
            <div className="flex flex-col gap-1.5 min-w-0 flex-1">
              <Skeleton className="h-5 sm:h-6 w-32 sm:w-44 max-w-full rounded-full" />
              <Skeleton className="h-3.5 w-24 max-w-full rounded-full" />
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="h-9 w-24 rounded-full" />
            <Skeleton className="w-9 md:w-24 h-9 rounded-full shrink-0" />
            <Skeleton className="hidden md:block w-9 h-9 rounded-full shrink-0" />
            <Skeleton className="hidden md:block w-9 h-9 rounded-full shrink-0" />
          </div>
        </div>

        <div className="px-2.5 flex flex-col gap-1.5">
          <Skeleton className="h-3.5 w-36 sm:w-44 max-w-full rounded-full" />
          <Skeleton className="h-3.5 w-52 sm:w-72 max-w-full rounded-full" />
        </div>

        <div className="px-2.5">
          <Skeleton className="h-3.5 w-48 sm:w-72 max-w-full rounded-full" />
        </div>
      </div>

      <div className="py-2 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 md:gap-5 overflow-hidden">
          <Skeleton className="h-[36px] w-28 rounded-[10px] shrink-0" />
          <Skeleton className="h-[36px] w-24 rounded-[10px] shrink-0" />
          <Skeleton className="h-[36px] w-28 rounded-[10px] shrink-0" />
          <Skeleton className="h-[36px] w-24 rounded-[10px] shrink-0 hidden sm:block" />
          <Skeleton className="h-[36px] w-32 rounded-[10px] shrink-0 hidden md:block" />
        </div>
        <Skeleton className="w-8 h-8 rounded-[10px] shrink-0" />
      </div>

      <ProductGridSkeleton count={10} />
    </div>
  );
}

export function CartSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="kova-container px-1.5 sm:px-2.5 lg:px-4 pt-2 sm:pt-4 pb-12 flex flex-col gap-1.5 md:gap-2.5 overflow-x-hidden"
    >
      <Skeleton className="h-3.5 w-36 max-w-full rounded-full" />
      <Skeleton className="h-8 w-44 sm:w-52 max-w-full rounded-full" />
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_380px] gap-1.5 md:gap-2.5 items-start">
        <div className="flex flex-col gap-1.5 md:gap-2.5 min-w-0">
          {Array.from({ length: 2 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-2.5 sm:gap-3 rounded-[24px] min-w-0"
            >
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-[#ececec] min-w-0">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <Skeleton className="w-9 h-9 rounded-full shrink-0" />
                  <Skeleton className="h-4 w-32 sm:w-36 max-w-full rounded-full" />
                </div>
                <Skeleton className="h-4 w-16 sm:w-20 rounded-full shrink-0" />
              </div>
              <div className="flex items-start gap-2.5 sm:gap-3 min-w-0">
                <div className="flex items-center gap-2 sm:gap-3 shrink-0">
                  <Skeleton className="w-[22px] h-[22px] rounded-full shrink-0" />
                  <Skeleton className="w-[84px] h-[84px] sm:w-24 sm:h-24 rounded-[14px] shrink-0" />
                </div>
                <div className="flex-1 flex flex-col gap-2 min-w-0">
                  <Skeleton className="h-4 w-[85%] rounded-full" />
                  <Skeleton className="h-3.5 w-24 max-w-full rounded-full" />
                  <div className="flex items-center justify-between gap-2 pt-1">
                    <Skeleton className="h-5 w-16 rounded-full" />
                    <Skeleton className="h-8 w-24 rounded-full shrink-0" />
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="hidden md:flex bg-white border border-[#ececec] p-2.5 sm:p-3 flex-col gap-2.5 sm:gap-3 rounded-[24px] min-w-0">
          <Skeleton className="h-6 w-36 max-w-full rounded-full" />
          <div className="flex flex-col gap-2 pt-1">
            <div className="flex justify-between gap-2">
              <Skeleton className="h-4 w-24 rounded-full" />
              <Skeleton className="h-4 w-20 rounded-full shrink-0" />
            </div>
            <div className="flex justify-between gap-2">
              <Skeleton className="h-5 w-20 rounded-full" />
              <Skeleton className="h-5 w-24 sm:w-28 rounded-full shrink-0" />
            </div>
          </div>
          <Skeleton className="h-11 w-full rounded-full mt-1" />
        </div>
      </div>
    </div>
  );
}

export function CheckoutSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="kova-container px-1.5 sm:px-2.5 lg:px-4 pt-2 sm:pt-4 pb-12 flex flex-col gap-1.5 md:gap-2.5 overflow-x-hidden"
    >
      <Skeleton className="h-3.5 w-32 max-w-full rounded-full" />
      <div className="flex flex-col gap-2 min-w-0">
        <Skeleton className="h-8 w-44 max-w-full rounded-full" />
        <Skeleton className="h-4 w-80 max-w-full rounded-full" />
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_420px] gap-1.5 md:gap-2.5 items-start">
        <div className="flex flex-col gap-1.5 md:gap-2.5 min-w-0">
          <div className="bg-white border border-[#ececec] lg:rounded-[24px] overflow-hidden min-w-0">
            <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#ececec]">
              <div className="px-4 py-3.5 flex items-start gap-2.5 min-w-0">
                <Skeleton className="w-[18px] h-[18px] rounded-full shrink-0 mt-0.5" />
                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                  <Skeleton className="h-3 w-24 rounded-full" />
                  <Skeleton className="h-4 w-[88%] rounded-full" />
                  <Skeleton className="h-3.5 w-36 max-w-full rounded-full" />
                </div>
              </div>
              <div className="px-4 py-3.5 flex items-start gap-2.5 min-w-0">
                <Skeleton className="w-[18px] h-[18px] rounded-full shrink-0 mt-0.5" />
                <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                  <Skeleton className="h-3 w-24 rounded-full" />
                  <Skeleton className="h-4 w-36 max-w-full rounded-full" />
                  <Skeleton className="h-3.5 w-28 max-w-full rounded-full" />
                </div>
              </div>
            </div>
          </div>

          <div className="flex flex-col gap-3 min-w-0">
            <div className="flex flex-col gap-1.5 min-w-0">
              <Skeleton className="h-6 w-48 sm:w-52 max-w-full rounded-full" />
              <Skeleton className="h-3.5 w-60 sm:w-64 max-w-full rounded-full" />
            </div>
            <div className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-3 rounded-[24px] min-w-0">
              <div className="flex items-center justify-between gap-2.5 pb-3 border-b border-[#ececec] min-w-0">
                <div className="flex items-center gap-2.5 sm:gap-3 min-w-0 flex-1">
                  <Skeleton className="w-10 h-10 rounded-full shrink-0" />
                  <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                    <Skeleton className="h-4 w-36 sm:w-44 max-w-full rounded-full" />
                    <Skeleton className="h-3 w-16 rounded-full" />
                  </div>
                </div>
                <Skeleton className="h-4 w-16 sm:w-20 rounded-full shrink-0" />
              </div>

              <div className="flex flex-col gap-2.5 min-w-0">
                {Array.from({ length: 2 }).map((_, idx) => (
                  <div key={idx} className="flex items-center gap-3 min-w-0">
                    <Skeleton className="w-14 h-14 rounded-[14px] shrink-0" />
                    <div className="flex-1 flex flex-col gap-1.5 min-w-0">
                      <Skeleton className="h-4 w-[65%] rounded-full" />
                      <Skeleton className="h-3 w-20 rounded-full" />
                    </div>
                    <Skeleton className="h-4 w-16 rounded-full shrink-0" />
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-3 min-w-0">
          <div className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-3 rounded-[24px] min-w-0">
            <div className="flex items-center justify-between gap-2">
              <Skeleton className="h-6 w-36 max-w-[70%] rounded-full" />
              <Skeleton className="h-3.5 w-16 rounded-full shrink-0" />
            </div>
            <div className="flex flex-col gap-2.5 min-w-0">
              <div className="flex items-center gap-2 min-w-0">
                <Skeleton className="w-4 h-4 rounded-full shrink-0" />
                <Skeleton className="h-3.5 w-28 max-w-full rounded-full" />
              </div>
              <div className="flex justify-between gap-3 pl-5 min-w-0">
                <Skeleton className="h-3.5 w-[64%] rounded-full" />
                <Skeleton className="h-3.5 w-14 rounded-full shrink-0" />
              </div>
              <div className="flex justify-between gap-3 pl-5 min-w-0">
                <Skeleton className="h-3.5 w-[52%] rounded-full" />
                <Skeleton className="h-3.5 w-14 rounded-full shrink-0" />
              </div>
            </div>
            <div className="border-t border-[#ececec] pt-3 flex flex-col gap-2">
              <div className="flex justify-between gap-2">
                <Skeleton className="h-4 w-20 rounded-full" />
                <Skeleton className="h-4 w-16 rounded-full shrink-0" />
              </div>
              <div className="flex justify-between gap-2">
                <Skeleton className="h-4 w-28 rounded-full" />
                <Skeleton className="h-4 w-14 rounded-full shrink-0" />
              </div>
              <div className="border-t border-[#ececec] pt-2.5 flex items-baseline justify-between gap-2">
                <Skeleton className="h-5 w-16 rounded-full" />
                <div className="flex flex-col items-end gap-1 shrink-0">
                  <Skeleton className="h-6 w-24 rounded-full" />
                  <Skeleton className="h-3 w-20 rounded-full" />
                </div>
              </div>
            </div>
            <Skeleton className="h-14 w-full rounded-[14px]" />
          </div>

          <div className="bg-white border border-[#ececec] p-2.5 flex flex-col gap-2.5 rounded-[24px]">
            <Skeleton className="h-11 w-full rounded-full" />
            <Skeleton className="h-10 w-full rounded-full" />
          </div>
        </div>
      </div>
    </div>
  );
}

export function NotificationsSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5 min-w-0">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="p-2.5 flex items-start gap-2.5 sm:gap-3 bg-[#f7f7f7] rounded-[14px] min-w-0"
        >
          <Skeleton className="w-9 h-9 rounded-full shrink-0" />
          <div className="flex-1 min-w-0 flex flex-col gap-2">
            <div className="flex items-center justify-between gap-2 min-w-0">
              <Skeleton className="h-4 w-32 sm:w-48 max-w-full rounded-full" />
              <Skeleton className="h-3 w-14 sm:w-20 rounded-full shrink-0" />
            </div>
            <Skeleton className="h-3.5 w-[75%] rounded-full" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function CustomerSettingsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="min-h-screen w-full bg-[#f7f7f7] flex overflow-x-hidden"
    >
      <aside className="hidden lg:flex w-[260px] px-[14px] py-[16px] bg-white border-r border-[#ececec] flex-col justify-between shrink-0 h-screen sticky top-0">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-1.5 px-1">
            <Skeleton className="w-4 h-4 rounded-full shrink-0" />
            <Skeleton className="h-4 w-24 rounded-full" />
          </div>

          <div className="bg-[#f7f7f7] border border-[#ececec] p-2.5 flex items-center gap-2.5 rounded-[14px]">
            <Skeleton className="w-9 h-9 rounded-full shrink-0" />
            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-28 max-w-full rounded-full" />
              <Skeleton className="h-2.5 w-36 max-w-full rounded-full" />
            </div>
          </div>

          {Array.from({ length: 3 }).map((_, groupIdx) => (
            <div key={groupIdx} className="flex flex-col gap-2 pt-1">
              <Skeleton className="h-2.5 w-20 rounded-full mx-2" />
              {Array.from({ length: 3 }).map((_, itemIdx) => (
                <div
                  key={itemIdx}
                  className="flex items-center gap-2.5 px-2.5 py-2"
                >
                  <Skeleton className="w-4 h-4 rounded-full shrink-0" />
                  <Skeleton className="h-3.5 w-28 rounded-full" />
                </div>
              ))}
            </div>
          ))}
        </div>

        <Skeleton className="h-[84px] w-full rounded-[14px]" />
      </aside>

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <header className="h-[60px] sm:h-[68px] bg-white border-b border-[#ececec] px-2.5 lg:px-7 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Skeleton className="w-8 h-8 rounded-[10px] shrink-0" />
            <Skeleton className="h-4 w-24 sm:w-32 max-w-full rounded-full" />
          </div>
          <Skeleton className="hidden md:block h-[38px] w-[280px] rounded-full shrink-0" />
        </header>

        <main className="flex-1 w-full max-w-[1220px] px-2.5 lg:px-[26px] pt-4 lg:pt-[22px] pb-[36px] flex flex-col gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 min-w-0">
            <div className="flex flex-col gap-2 min-w-0 flex-1">
              <Skeleton className="h-7 w-44 sm:w-64 max-w-full rounded-full" />
              <Skeleton className="h-3.5 w-64 sm:w-72 max-w-full rounded-full" />
            </div>
            <Skeleton className="h-9 w-32 sm:w-28 rounded-full shrink-0" />
          </div>

          <div className="bg-white border border-[#ececec] p-3.5 sm:p-4 max-w-[820px] flex flex-col gap-3 rounded-[24px] min-w-0">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[#ececec] min-w-0">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <Skeleton className="w-12 h-12 sm:w-14 sm:h-14 rounded-full shrink-0" />
                <div className="flex flex-col gap-2 min-w-0 flex-1">
                  <Skeleton className="h-5 w-32 sm:w-40 max-w-full rounded-full" />
                  <Skeleton className="h-3.5 w-44 sm:w-52 max-w-full rounded-full" />
                </div>
              </div>
              <Skeleton className="h-9 w-full sm:w-28 rounded-full shrink-0" />
            </div>

            <Skeleton className="h-4 w-36 sm:w-40 max-w-full rounded-full" />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="flex flex-col gap-2">
                <Skeleton className="h-3 w-20 rounded-full" />
                <Skeleton className="h-[42px] w-full rounded-full" />
              </div>
              <div className="flex flex-col gap-2">
                <Skeleton className="h-3 w-24 rounded-full" />
                <Skeleton className="h-[42px] w-full rounded-full" />
              </div>
              <div className="sm:col-span-2 flex flex-col gap-2">
                <Skeleton className="h-3 w-24 rounded-full" />
                <Skeleton className="h-[42px] w-full rounded-full" />
              </div>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}

export function DashboardKpiSkeleton({ count = 4 }: { count?: number }) {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5 sm:gap-3"
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="bg-white border border-[#ececec] p-4 sm:p-5 flex flex-col gap-2.5 rounded-[24px] min-w-0 overflow-hidden"
        >
          <div className="flex items-center justify-between gap-2 min-w-0">
            <Skeleton className="h-3.5 w-24 sm:w-28 max-w-full rounded-full" />
            <Skeleton className="h-5 w-14 rounded-full shrink-0" />
          </div>
          <Skeleton className="h-8 w-28 sm:w-32 max-w-full rounded-full" />
          <Skeleton className="h-3 w-32 sm:w-36 max-w-full rounded-full" />
        </div>
      ))}
    </div>
  );
}

export function DashboardTableSkeleton({
  rows = 5,
  embedded = false,
}: {
  rows?: number;
  embedded?: boolean;
}) {
  const inner = (
    <div className="kova-table-frame overflow-hidden rounded-[14px] sm:rounded-[12px] min-w-0">
      <div className="px-4 py-2.5 border-b border-[#ececec] flex items-center justify-between gap-4">
        <Skeleton className="h-3 w-20 rounded-full" />
        <Skeleton className="h-3 w-16 rounded-full hidden sm:block" />
        <Skeleton className="h-3 w-16 rounded-full hidden md:block" />
        <Skeleton className="h-3 w-14 rounded-full" />
        <Skeleton className="h-3 w-14 rounded-full hidden sm:block" />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#f1f1f1] last:border-b-0 min-w-0"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <Skeleton className="w-9 h-9 rounded-full shrink-0" />
            <div className="flex flex-col gap-1.5 flex-1 min-w-0">
              <Skeleton className="h-3.5 w-28 sm:w-40 max-w-full rounded-full" />
              <Skeleton className="h-2.5 w-20 sm:w-28 max-w-full rounded-full" />
            </div>
          </div>
          <Skeleton className="h-5 w-16 rounded-full hidden sm:block shrink-0" />
          <Skeleton className="h-3.5 w-20 rounded-full hidden md:block shrink-0" />
          <div className="flex items-center gap-1.5 shrink-0">
            <Skeleton className="w-2 h-2 rounded-full" />
            <Skeleton className="h-3.5 w-14 rounded-full" />
          </div>
          <Skeleton className="h-3.5 w-14 rounded-full hidden sm:block shrink-0" />
        </div>
      ))}
    </div>
  );

  if (embedded) {
    return <div aria-hidden="true">{inner}</div>;
  }

  return (
    <div
      aria-hidden="true"
      className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-3 rounded-[24px] min-w-0 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-2.5 sm:gap-3 min-w-0">
        <Skeleton className="h-7 w-36 sm:w-48 max-w-full rounded-full" />
        <Skeleton className="h-8 w-24 sm:w-36 rounded-full shrink-0" />
      </div>
      {inner}
    </div>
  );
}

export function CartDrawerSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      {Array.from({ length: 2 }).map((_, cardIdx) => (
        <div
          key={cardIdx}
          className="bg-white border border-[#ececec] p-2.5 flex flex-col gap-3 rounded-[24px]"
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ececec]">
            <div className="flex items-center gap-2.5 min-w-0">
              <Skeleton className="w-[22px] h-[22px] rounded-full shrink-0" />
              <Skeleton className="w-8 h-8 rounded-full shrink-0" />
              <Skeleton className="h-4 w-28 rounded-full" />
            </div>
            <Skeleton className="h-3.5 w-16 rounded-full shrink-0" />
          </div>
          {Array.from({ length: 2 }).map((_, rowIdx) => (
            <div
              key={rowIdx}
              className="flex items-start gap-2.5 pb-3 border-b border-[#ececec] last:border-b-0 last:pb-0"
            >
              <div className="flex items-center gap-2 shrink-0">
                <Skeleton className="w-[22px] h-[22px] rounded-full shrink-0" />
                <Skeleton className="w-[80px] h-[80px] rounded-[14px] shrink-0" />
              </div>
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <Skeleton className="h-3.5 w-[90%] rounded-full" />
                <Skeleton className="h-3 w-24 rounded-full" />
                <div className="flex items-center justify-between gap-2 pt-1">
                  <Skeleton className="h-4 w-16 rounded-full" />
                  <Skeleton className="h-7 w-20 rounded-full" />
                </div>
              </div>
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

export function CheckoutDrawerSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-3">
      <div className="bg-white border border-[#ececec] p-3.5 flex flex-col gap-3 rounded-[24px]">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="h-3.5 w-14 rounded-full" />
        </div>
        <div className="flex flex-col gap-2">
          <Skeleton className="h-3.5 w-[85%] rounded-full" />
          <Skeleton className="h-3.5 w-[72%] rounded-full" />
        </div>
        <div className="border-t border-[#ececec] pt-3 flex flex-col gap-2">
          <div className="flex justify-between">
            <Skeleton className="h-3.5 w-20 rounded-full" />
            <Skeleton className="h-3.5 w-16 rounded-full" />
          </div>
          <div className="flex justify-between">
            <Skeleton className="h-3.5 w-28 rounded-full" />
            <Skeleton className="h-3.5 w-14 rounded-full" />
          </div>
          <div className="flex justify-between pt-1">
            <Skeleton className="h-5 w-16 rounded-full" />
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#ececec] p-3.5 flex flex-col gap-2.5 rounded-[24px]">
        <Skeleton className="h-5 w-28 rounded-full" />
        <div className="flex items-center gap-2">
          <Skeleton className="h-[42px] flex-1 rounded-full" />
          <Skeleton className="h-[42px] w-20 rounded-full shrink-0" />
        </div>
      </div>

      <div className="bg-white border border-[#ececec] rounded-[14px] overflow-hidden">
        <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#ececec]">
          <div className="px-4 py-3.5 flex items-start gap-2.5">
            <Skeleton className="w-[18px] h-[18px] rounded-full shrink-0 mt-0.5" />
            <div className="flex-1 flex flex-col gap-1.5 min-w-0">
              <Skeleton className="h-3 w-24 rounded-full" />
              <Skeleton className="h-4 w-[85%] rounded-full" />
              <Skeleton className="h-3 w-28 rounded-full" />
            </div>
          </div>
          <div className="px-4 py-3.5 flex items-start gap-2.5">
            <Skeleton className="w-[18px] h-[18px] rounded-full shrink-0 mt-0.5" />
            <div className="flex-1 flex flex-col gap-1.5 min-w-0">
              <Skeleton className="h-3 w-24 rounded-full" />
              <Skeleton className="h-4 w-32 rounded-full" />
              <Skeleton className="h-3 w-24 rounded-full" />
            </div>
          </div>
        </div>
      </div>

      <div className="bg-white border border-[#ececec] p-3 flex flex-col gap-2.5 rounded-[24px]">
        <div className="flex items-center justify-between gap-2">
          <Skeleton className="h-5 w-32 rounded-full" />
          <Skeleton className="h-8 w-28 rounded-full" />
        </div>
        <Skeleton className="h-20 w-full rounded-[14px]" />
      </div>
    </div>
  );
}

export function StorefrontRouteSkeleton({ pathname }: { pathname: string }) {
  if (pathname.startsWith('/product/')) {
    return <ProductDetailSkeleton />;
  }

  if (pathname.startsWith('/store/')) {
    return <StorefrontSkeleton />;
  }

  if (pathname === '/cart') {
    return <CartSkeleton />;
  }

  if (pathname === '/checkout') {
    return <CheckoutSkeleton />;
  }

  if (pathname === '/notifications') {
    return <NotificationsSkeleton count={5} />;
  }

  return (
    <div
      aria-hidden="true"
      className="kova-container px-1.5 md:px-[10px] pt-1.5 md:pt-2.5 pb-12 flex flex-col gap-1.5 md:gap-2.5"
    >
      <div className="flex items-center justify-between gap-3">
        <Skeleton className="h-8 w-44 max-w-full rounded-full" />
        <div className="hidden sm:flex items-center gap-2">
          <Skeleton className="h-8 w-24 rounded-full" />
          <Skeleton className="h-8 w-28 rounded-full" />
        </div>
      </div>
      <ProductGridSkeleton count={10} />
    </div>
  );
}

export function DashboardPageSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex flex-col gap-2 min-w-0">
          <Skeleton className="h-7 w-44 sm:w-56 max-w-full rounded-full" />
          <Skeleton className="h-3.5 w-60 sm:w-80 max-w-full rounded-full" />
        </div>
        <Skeleton className="h-9 w-28 rounded-full shrink-0" />
      </div>
      <DashboardKpiSkeleton count={4} />
      <DashboardTableSkeleton rows={6} />
    </div>
  );
}

export function DashboardShellSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="min-h-screen w-full bg-[#f7f7f7] flex overflow-x-hidden"
    >
      <aside className="hidden lg:flex w-[256px] px-[14px] py-[16px] bg-white border-r border-[#ececec] flex-col justify-between shrink-0 h-screen sticky top-0">
        <div className="flex flex-col gap-4">
          <div className="flex items-center gap-2 px-1">
            <Skeleton className="h-7 w-24 rounded-full" />
            <Skeleton className="h-5 w-16 rounded-full" />
          </div>

          <div className="bg-[#f7f7f7] border border-[#ececec] p-2.5 flex items-center gap-2.5 rounded-[14px]">
            <Skeleton className="w-9 h-9 rounded-full shrink-0" />
            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-28 max-w-full rounded-full" />
              <Skeleton className="h-2.5 w-36 max-w-full rounded-full" />
            </div>
          </div>

          {Array.from({ length: 3 }).map((_, groupIdx) => (
            <div key={groupIdx} className="flex flex-col gap-2 pt-1">
              <Skeleton className="h-2.5 w-20 rounded-full mx-2" />
              {Array.from({ length: 3 }).map((_, itemIdx) => (
                <div
                  key={itemIdx}
                  className="flex items-center gap-2.5 px-2.5 py-2"
                >
                  <Skeleton className="w-4 h-4 rounded-full shrink-0" />
                  <Skeleton className="h-3.5 w-28 rounded-full" />
                </div>
              ))}
            </div>
          ))}
        </div>

        <Skeleton className="h-[72px] w-full rounded-[14px]" />
      </aside>

      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        <header className="h-[60px] sm:h-[68px] bg-white border-b border-[#ececec] px-2.5 lg:px-7 flex items-center justify-between gap-2 sm:gap-3">
          <div className="flex items-center gap-2.5 min-w-0 flex-1">
            <Skeleton className="w-8 h-8 rounded-full shrink-0" />
            <Skeleton className="h-4 w-24 sm:w-48 max-w-full rounded-full" />
          </div>
          <Skeleton className="hidden md:block h-[38px] w-[260px] rounded-full shrink-0" />
          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="h-8 w-8 rounded-full" />
            <Skeleton className="hidden sm:block h-9 w-28 rounded-full" />
          </div>
        </header>

        <main className="flex-1 min-w-0 w-full max-w-[1320px] mx-auto px-2.5 lg:px-7 py-4 lg:py-6">
          <DashboardPageSkeleton />
        </main>
      </div>
    </div>
  );
}

export function AccountContentSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-4 sm:gap-5">
      <div className="flex flex-col gap-1.5">
        <Skeleton className="h-7 w-44 max-w-full rounded-full" />
        <Skeleton className="h-3.5 w-64 max-w-full rounded-full" />
      </div>

      <div className="bg-white border border-[#ececec] p-4 sm:p-5 flex flex-col gap-4 rounded-[24px]">
        <div className="flex items-center gap-3.5">
          <Skeleton className="w-16 h-16 rounded-full shrink-0" />
          <div className="flex flex-col gap-2 flex-1 min-w-0">
            <Skeleton className="h-4 w-36 max-w-full rounded-full" />
            <Skeleton className="h-3 w-48 max-w-full rounded-full" />
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <Skeleton className="h-[42px] w-full rounded-full" />
          <Skeleton className="h-[42px] w-full rounded-full" />
          <Skeleton className="h-[42px] w-full rounded-full" />
          <Skeleton className="h-[42px] w-full rounded-full" />
        </div>
      </div>

      <div className="bg-white border border-[#ececec] p-4 sm:p-5 flex flex-col gap-3 rounded-[24px]">
        <Skeleton className="h-4 w-40 max-w-full rounded-full" />
        <Skeleton className="h-24 w-full rounded-[10px]" />
      </div>
    </div>
  );
}

export function AuthPageSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="h-screen w-full bg-white grid grid-cols-1 lg:grid-cols-2 overflow-hidden"
    >
      <Skeleton className="hidden lg:block w-full h-screen rounded-none rounded-r-[60px]" />
      <div className="h-full flex justify-center px-5 sm:px-10 lg:px-14 xl:px-20 py-8 sm:py-12">
        <div className="flex flex-col gap-5 w-full max-w-[430px] my-auto">
          <div className="flex flex-col items-center gap-2">
            <Skeleton className="h-9 w-40 rounded-full" />
            <Skeleton className="h-4 w-64 max-w-full rounded-full" />
          </div>
          <div className="flex flex-col gap-2.5">
            <Skeleton className="h-[46px] w-full rounded-full" />
            <Skeleton className="h-[46px] w-full rounded-full" />
          </div>
          <Skeleton className="h-[42px] w-full rounded-full" />
          <Skeleton className="h-[42px] w-full rounded-full" />
          <Skeleton className="h-[48px] w-full rounded-full" />
        </div>
      </div>
    </div>
  );
}

export function SellerStatsStripSkeleton({ count = 4 }: { count?: number }) {
  const gridColsClass =
    count === 1
      ? 'grid-cols-1'
      : count === 2
        ? 'grid-cols-1 sm:grid-cols-2'
        : count === 3
          ? 'grid-cols-1 sm:grid-cols-3'
          : 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4';

  return (
    <div
      aria-hidden="true"
      className={`kova-seller-stats-strip rounded-[14px] border border-[#EAEAEA] bg-white grid ${gridColsClass} divide-y sm:divide-y-0 sm:divide-x divide-[#EFEFEF] overflow-hidden`}
    >
      {Array.from({ length: count }).map((_, idx) => (
        <div key={idx} className="p-4 sm:p-5 flex flex-col gap-2 min-w-0">
          <Skeleton className="h-3.5 w-24 max-w-full rounded-[6px]" />
          <Skeleton className="h-7 w-28 max-w-full rounded-[8px]" />
          <div className="flex items-center gap-1.5">
            <Skeleton className="h-3 w-20 rounded-[6px]" />
            <Skeleton className="h-5 w-14 rounded-[8px] shrink-0" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function SellerTableSkeleton({
  rows = 6,
  withHeader = false,
  showCheckbox = true,
}: {
  rows?: number;
  withHeader?: boolean;
  showCheckbox?: boolean;
}) {
  return (
    <div
      aria-hidden="true"
      className="kova-seller-table-frame rounded-[14px] border border-[#EAEAEA] bg-white overflow-hidden min-w-0"
    >
      {withHeader && (
        <div className="kova-seller-table-header px-[18px] py-3.5 border-b border-[#EAEAEA] flex items-center justify-between gap-3">
          <div className="flex flex-col gap-1.5 min-w-0">
            <Skeleton className="h-4 w-36 max-w-full rounded-[6px]" />
            <Skeleton className="h-3 w-48 max-w-full rounded-[6px]" />
          </div>
          <Skeleton className="h-3.5 w-20 rounded-[6px] shrink-0" />
        </div>
      )}
      <div className="px-4 py-3 border-b border-[#EAEAEA] bg-[#FAFAFB] flex items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          {showCheckbox && (
            <Skeleton className="w-4 h-4 rounded-[5px] shrink-0" />
          )}
          <Skeleton className="h-3 w-24 rounded-[6px]" />
        </div>
        <Skeleton className="h-3 w-16 rounded-[6px] hidden sm:block" />
        <Skeleton className="h-3 w-16 rounded-[6px] hidden md:block" />
        <Skeleton className="h-3 w-14 rounded-[6px]" />
        <Skeleton className="h-3 w-16 rounded-[6px] hidden sm:block" />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-[46px] px-4 flex items-center justify-between gap-3 border-b border-[#F1F1F4] last:border-b-0 min-w-0"
        >
          <div className="flex items-center gap-3 flex-1 min-w-0">
            {showCheckbox && (
              <Skeleton className="w-4 h-4 rounded-[5px] shrink-0" />
            )}
            <Skeleton className="w-7 h-7 rounded-[8px] shrink-0" />
            <Skeleton className="h-3.5 w-32 sm:w-44 max-w-full rounded-[6px]" />
          </div>
          <Skeleton className="h-3.5 w-14 rounded-[6px] hidden sm:block shrink-0" />
          <Skeleton className="h-3.5 w-20 rounded-[6px] hidden md:block shrink-0" />
          <Skeleton className="h-5 w-16 rounded-[8px] shrink-0" />
          <div className="hidden sm:flex items-center gap-1.5 shrink-0">
            <Skeleton className="w-7 h-7 rounded-[8px]" />
            <Skeleton className="w-7 h-7 rounded-[8px]" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function AdminUsersTableSkeleton({ rows = 6 }: { rows?: number }) {
  return (
    <div
      aria-hidden="true"
      className="kova-seller-table-frame rounded-[14px] border border-[#EAEAEA] bg-white overflow-hidden min-w-0"
    >
      <div className="px-4 py-3 border-b border-[#EAEAEA] bg-[#FAFAFB] flex items-center justify-between gap-4">
        <Skeleton className="h-3 w-16 rounded-[6px] flex-1 max-w-[180px]" />
        <Skeleton className="h-3 w-20 rounded-[6px] hidden md:block" />
        <Skeleton className="h-3 w-14 rounded-[6px]" />
        <Skeleton className="h-3 w-16 rounded-[6px] hidden lg:block" />
        <Skeleton className="h-3 w-20 rounded-[6px] hidden xl:block" />
        <Skeleton className="h-3 w-14 rounded-[6px]" />
        <Skeleton className="h-3 w-14 rounded-[6px]" />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 border-b border-[#F1F1F4] last:border-b-0 min-w-0"
        >
          <div className="flex items-center gap-2.5 flex-1 min-w-0 max-w-[230px]">
            <Skeleton className="w-8 h-8 rounded-full shrink-0" />
            <div className="flex flex-col gap-1.5 min-w-0 flex-1">
              <Skeleton className="h-3.5 w-28 max-w-full rounded-[6px]" />
              <Skeleton className="h-2.5 w-36 max-w-full rounded-[6px]" />
            </div>
          </div>
          <Skeleton className="h-3.5 w-24 rounded-[6px] hidden md:block shrink-0" />
          <Skeleton className="h-5 w-16 rounded-full shrink-0" />
          <Skeleton className="h-3.5 w-24 rounded-[6px] hidden lg:block shrink-0" />
          <Skeleton className="h-3.5 w-20 rounded-[6px] hidden xl:block shrink-0" />
          <Skeleton className="h-5 w-16 rounded-[8px] shrink-0" />
          <Skeleton className="h-3.5 w-12 rounded-[6px] shrink-0" />
        </div>
      ))}
    </div>
  );
}

export function AdminCategoriesTableSkeleton({
  rows = 6,
}: {
  rows?: number;
}) {
  return (
    <div
      aria-hidden="true"
      className="kova-seller-table-frame rounded-[14px] border border-[#EAEAEA] bg-white overflow-hidden min-w-0"
    >
      <div className="px-4 py-3 border-b border-[#EAEAEA] bg-[#FAFAFB] flex items-center justify-between gap-4">
        <Skeleton className="h-3 w-20 rounded-[6px] flex-1 max-w-[200px]" />
        <Skeleton className="h-3 w-16 rounded-[6px] hidden sm:block" />
        <Skeleton className="h-3 w-16 rounded-[6px] hidden md:block" />
        <Skeleton className="h-3 w-20 rounded-[6px] hidden lg:block" />
        <Skeleton className="h-3 w-14 rounded-[6px]" />
        <Skeleton className="h-3 w-14 rounded-[6px]" />
      </div>
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="min-h-[56px] px-4 py-2.5 flex items-center justify-between gap-3 border-b border-[#F1F1F4] last:border-b-0 min-w-0"
        >
          <div className="flex items-center gap-2.5 flex-1 min-w-0 max-w-[260px]">
            <Skeleton className="w-8 h-8 rounded-[8px] shrink-0" />
            <div className="flex flex-col gap-1.5 min-w-0 flex-1">
              <Skeleton className="h-3.5 w-28 max-w-full rounded-[6px]" />
              <Skeleton className="h-2.5 w-40 max-w-full rounded-[6px]" />
            </div>
          </div>
          <Skeleton className="h-5 w-10 rounded-full hidden sm:block shrink-0" />
          <Skeleton className="h-3.5 w-28 rounded-[6px] hidden md:block shrink-0" />
          <Skeleton className="h-3.5 w-24 rounded-[6px] hidden lg:block shrink-0" />
          <Skeleton className="h-5 w-16 rounded-[8px] shrink-0" />
          <div className="flex items-center gap-1.5 shrink-0">
            <Skeleton className="w-7 h-7 rounded-[8px]" />
            <Skeleton className="w-7 h-7 rounded-[8px]" />
          </div>
        </div>
      ))}
    </div>
  );
}

const GAUGE_SKELETON_TRACK_PATH =
  'M 28.09 156.77 A 122 122 0 1 1 271.91 156.77 Q 271.33 164.75 263.38 163.92 L 233.54 160.78 Q 225.58 159.94 226.00 151.96 A 76 76 0 0 0 74.00 151.96 Q 74.42 159.94 66.46 160.78 L 36.62 163.92 Q 28.67 164.75 28.09 156.77 Z';

export function SellerOverviewSkeleton({
  statsStrips = 1,
}: {
  statsStrips?: number;
} = {}) {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-col gap-1.5 min-w-0">
          <Skeleton className="h-6 w-48 max-w-full rounded-[8px]" />
          <Skeleton className="h-3.5 w-72 max-w-full rounded-[6px]" />
        </div>
        <Skeleton className="h-[34px] w-36 rounded-[10px]" />
      </div>

      {Array.from({ length: statsStrips }).map((_, idx) => (
        <SellerStatsStripSkeleton key={idx} count={4} />
      ))}

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.75fr)_minmax(340px,1fr)] gap-2.5 items-stretch">
        <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col justify-between gap-5 h-full">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-36 rounded-[6px]" />
              <div className="flex items-center gap-2">
                <Skeleton className="h-8 w-32 rounded-[8px]" />
                <Skeleton className="h-5 w-20 rounded-[8px]" />
              </div>
            </div>
            <Skeleton className="h-[34px] w-48 rounded-[10px]" />
          </div>

          <div className="flex items-end gap-2 sm:gap-2.5 h-[196px] sm:h-[216px]">
            {[38, 66, 84, 62, 40, 28, 44, 56, 68, 48, 92, 74].map(
              (pct, idx) => (
                <div
                  key={idx}
                  className="flex-1 h-full flex flex-col items-center justify-end gap-2"
                >
                  <div className="kova-seller-bar-track w-full max-w-[40px] flex-1 rounded-[10px] bg-[#F0F0F2] flex items-end overflow-hidden">
                    <div
                      style={{ height: `${pct}%` }}
                      className="w-full rounded-[10px] overflow-hidden"
                    >
                      <Skeleton className="w-full h-full rounded-[10px]" />
                    </div>
                  </div>
                  <Skeleton className="h-2.5 w-6 rounded-[4px]" />
                </div>
              ),
            )}
          </div>
        </div>

        <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col justify-between gap-4 h-full">
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1.5 min-w-0">
              <Skeleton className="h-3 w-32 rounded-[6px]" />
              <Skeleton className="h-5 w-44 rounded-[6px]" />
            </div>
            <Skeleton className="h-[28px] w-[108px] rounded-[10px] shrink-0" />
          </div>

          <div className="relative w-full max-w-[290px] mx-auto my-auto flex flex-col items-center">
            <svg
              viewBox="0 0 300 176"
              className="w-full h-auto overflow-visible"
              aria-hidden="true"
            >
              <path
                d={GAUGE_SKELETON_TRACK_PATH}
                className="kova-gauge-track animate-pulse"
                fill="#EAEAEA"
              />
            </svg>
            <div className="pointer-events-none absolute inset-x-0 bottom-[10px] flex flex-col items-center text-center px-10">
              <Skeleton className="h-6 w-20 rounded-[8px]" />
              <Skeleton className="h-3 w-24 rounded-[6px] mt-2" />
            </div>
          </div>

          <div className="flex flex-wrap items-start justify-around gap-x-3 gap-y-2 pt-1">
            {Array.from({ length: 3 }).map((_, idx) => (
              <div key={idx} className="px-1.5 py-1 flex flex-col gap-1">
                <div className="flex items-center gap-1.5">
                  <Skeleton className="w-2.5 h-2.5 rounded-full shrink-0" />
                  <Skeleton className="h-3 w-14 rounded-[4px]" />
                </div>
                <div className="pl-4 flex items-baseline gap-1.5">
                  <Skeleton className="h-3.5 w-10 rounded-[4px]" />
                  <Skeleton className="h-2.5 w-10 rounded-[4px]" />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(310px,1fr)] gap-2.5 items-start">
        <SellerTableSkeleton rows={5} withHeader />

        <div className="flex flex-col gap-2.5">
          <SellerTableSkeleton rows={3} withHeader />

          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-3.5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2 px-0.5">
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-4 w-32 rounded-[6px]" />
                <Skeleton className="h-3 w-28 rounded-[6px]" />
              </div>
              <Skeleton className="h-5 w-16 rounded-[8px] shrink-0" />
            </div>
            <div className="flex flex-col divide-y divide-[#f1f1f1]">
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="flex items-center justify-between gap-2.5 py-2.5 first:pt-0 last:pb-0"
                >
                  <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                    <Skeleton className="h-3.5 w-36 max-w-full rounded-[6px]" />
                    <Skeleton className="h-2.5 w-20 rounded-[6px]" />
                  </div>
                  <Skeleton className="h-5 w-16 rounded-[8px] shrink-0" />
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function AdminSettingsSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-2.5 items-start"
    >
      <div className="flex flex-col gap-2.5">
        {Array.from({ length: 2 }).map((_, cardIdx) => (
          <div
            key={cardIdx}
            className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col gap-4"
          >
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-44 rounded-[6px]" />
              <Skeleton className="h-3 w-72 max-w-full rounded-[6px]" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div key={idx} className="flex flex-col gap-1.5">
                  <Skeleton className="h-3 w-24 rounded-[6px]" />
                  <Skeleton className="h-[40px] w-full rounded-[10px]" />
                </div>
              ))}
            </div>
            <div className="flex justify-end pt-3 border-t border-[#f1f1f1]">
              <Skeleton className="h-[34px] w-20 rounded-[10px]" />
            </div>
          </div>
        ))}
      </div>

      <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col gap-3">
        <Skeleton className="h-4 w-36 rounded-[6px]" />
        <div className="flex flex-col divide-y divide-[#f1f1f1]">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="flex items-center justify-between py-2.5">
              <Skeleton className="h-3 w-28 rounded-[6px]" />
              <Skeleton className="h-4 w-20 rounded-[6px]" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function SellerPageSkeleton() {
  return (
    <div aria-hidden="true" className="flex flex-col gap-2.5 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <Skeleton className="h-[34px] w-44 rounded-[10px]" />
          <Skeleton className="h-[34px] w-28 rounded-[10px]" />
        </div>
        <div className="flex items-center gap-2">
          <Skeleton className="h-[34px] w-24 rounded-[10px]" />
          <Skeleton className="h-[34px] w-32 rounded-[10px]" />
        </div>
      </div>
      <SellerStatsStripSkeleton count={4} />
      <SellerTableSkeleton rows={6} />
    </div>
  );
}

export function SellerProductFormSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-4 min-w-0 max-w-[1360px] w-full mx-auto pb-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3.5 w-14 rounded-[6px]" />
                <Skeleton className="h-[40px] w-full rounded-[10px]" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3.5 w-24 rounded-[6px]" />
                <Skeleton className="h-[104px] w-full rounded-[10px]" />
              </div>
            </div>
            <div className="kova-seller-section-divider border-t border-[#EAEAEA] px-4 sm:px-5 py-3.5 flex items-center justify-between">
              <Skeleton className="h-4 w-28 rounded-[6px]" />
              <Skeleton className="h-4 w-36 rounded-[6px]" />
            </div>
          </div>

          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-4 w-24 rounded-[6px]" />
                <Skeleton className="h-4 w-28 rounded-[6px]" />
              </div>
              <Skeleton className="h-[42px] w-full rounded-[10px]" />
            </div>
            <div className="kova-seller-table-frame kova-flush-table border-t border-[#EAEAEA] overflow-hidden min-w-0">
              <div className="px-4 py-3 border-b border-[#EAEAEA] bg-[#FAFAFB] flex items-center justify-between gap-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="w-4 h-4 rounded-[5px] shrink-0" />
                  <Skeleton className="h-3 w-20 rounded-[6px]" />
                </div>
                <Skeleton className="h-3 w-16 rounded-[6px]" />
                <Skeleton className="h-3 w-16 rounded-[6px] hidden sm:block" />
                <Skeleton className="h-3 w-14 rounded-[6px]" />
              </div>
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[46px] px-4 flex items-center justify-between gap-3 border-b border-[#F1F1F4] last:border-b-0 min-w-0"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Skeleton className="w-4 h-4 rounded-[5px] shrink-0" />
                    <Skeleton className="w-7 h-7 rounded-[8px] shrink-0" />
                    <Skeleton className="h-3.5 w-28 rounded-[6px]" />
                  </div>
                  <Skeleton className="h-3.5 w-14 rounded-[6px]" />
                  <Skeleton className="h-3.5 w-14 rounded-[6px] hidden sm:block" />
                  <Skeleton className="h-5 w-16 rounded-[8px]" />
                </div>
              ))}
            </div>
          </div>

          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col gap-3">
            <div className="flex items-center justify-between gap-2.5">
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-4 w-32 rounded-[6px]" />
                <Skeleton className="h-3 w-64 max-w-full rounded-[6px]" />
              </div>
              <Skeleton className="h-3.5 w-10 rounded-[6px] shrink-0" />
            </div>
            <div className="flex flex-wrap items-stretch gap-2.5">
              <Skeleton className="w-[116px] h-[116px] rounded-[12px] shrink-0" />
              <Skeleton className="w-[116px] h-[116px] rounded-[12px] shrink-0" />
              <Skeleton className="flex-1 min-w-[200px] h-[116px] rounded-[12px]" />
            </div>
          </div>

          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-32 rounded-[6px]" />
              <Skeleton className="h-3 w-56 max-w-full rounded-[6px]" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-24 rounded-[6px]" />
                <Skeleton className="h-[40px] w-full rounded-[10px]" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-28 rounded-[6px]" />
                <Skeleton className="h-[40px] w-full rounded-[10px]" />
              </div>
              <div className="flex flex-col gap-1.5">
                <Skeleton className="h-3 w-32 rounded-[6px]" />
                <Skeleton className="h-[40px] w-full rounded-[10px]" />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between">
                <Skeleton className="h-3.5 w-16 rounded-[6px]" />
                <Skeleton className="h-5 w-16 rounded-[8px]" />
              </div>
              <Skeleton className="h-[40px] w-full rounded-[10px]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-20 rounded-[6px]" />
              <Skeleton className="h-[40px] w-full rounded-[10px]" />
            </div>
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-16 rounded-[6px]" />
              <Skeleton className="h-[42px] w-full rounded-[10px]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function SellerProductDetailSkeleton() {
  return (
    <div
      aria-hidden="true"
      className="flex flex-col gap-2.5 min-w-0 max-w-[1360px] w-full mx-auto pb-6"
    >
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 flex flex-col gap-4">
              <div className="flex flex-col sm:flex-row gap-4 items-start">
                <div className="w-full sm:w-[168px] shrink-0 flex flex-col gap-2">
                  <Skeleton className="aspect-square w-full rounded-[12px]" />
                  <div className="flex gap-1.5">
                    <Skeleton className="w-11 h-11 rounded-[8px] shrink-0" />
                    <Skeleton className="w-11 h-11 rounded-[8px] shrink-0" />
                    <Skeleton className="w-11 h-11 rounded-[8px] shrink-0" />
                  </div>
                </div>
                <div className="flex-1 min-w-0 flex flex-col gap-2.5">
                  <Skeleton className="h-6 w-72 max-w-full rounded-[8px]" />
                  <Skeleton className="h-8 w-40 rounded-[8px]" />
                  <Skeleton className="h-3.5 w-32 rounded-[6px]" />
                </div>
              </div>
              <div className="kova-seller-section-divider border-t border-[#EAEAEA] pt-3.5 flex flex-col gap-2">
                <Skeleton className="h-3.5 w-20 rounded-[6px]" />
                <Skeleton className="h-3.5 w-full rounded-[6px]" />
                <Skeleton className="h-3.5 w-[85%] rounded-[6px]" />
              </div>
            </div>
            <div className="kova-seller-section-divider border-t border-[#EAEAEA] px-4 sm:px-5 py-3.5 flex items-center justify-between">
              <Skeleton className="h-4 w-28 rounded-[6px]" />
              <Skeleton className="h-5 w-8 rounded-[8px]" />
            </div>
            <div className="kova-seller-table-frame kova-flush-table border-t border-[#EAEAEA] overflow-hidden min-w-0">
              <div className="px-4 py-3 border-b border-[#EAEAEA] bg-[#FAFAFB] flex items-center justify-between gap-4">
                <Skeleton className="h-3 w-24 rounded-[6px]" />
                <Skeleton className="h-3 w-20 rounded-[6px]" />
              </div>
              {Array.from({ length: 3 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[46px] px-4 flex items-center justify-between gap-3 border-b border-[#F1F1F4] last:border-b-0 min-w-0"
                >
                  <Skeleton className="h-3.5 w-28 rounded-[6px]" />
                  <Skeleton className="h-3.5 w-40 rounded-[6px]" />
                </div>
              ))}
            </div>
          </div>

          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white overflow-hidden flex flex-col">
            <div className="p-4 sm:p-5 flex flex-col gap-3">
              <Skeleton className="h-4 w-24 rounded-[6px]" />
              <Skeleton className="h-[42px] w-full rounded-[10px]" />
            </div>
            <div className="kova-seller-table-frame kova-flush-table border-t border-[#EAEAEA] overflow-hidden min-w-0">
              <div className="px-4 py-3 border-b border-[#EAEAEA] bg-[#FAFAFB] flex items-center justify-between gap-4">
                <Skeleton className="h-3 w-20 rounded-[6px]" />
                <Skeleton className="h-3 w-14 rounded-[6px]" />
                <Skeleton className="h-3 w-14 rounded-[6px] hidden sm:block" />
                <Skeleton className="h-3 w-14 rounded-[6px]" />
              </div>
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-[46px] px-4 flex items-center justify-between gap-3 border-b border-[#F1F1F4] last:border-b-0 min-w-0"
                >
                  <div className="flex items-center gap-3 flex-1 min-w-0">
                    <Skeleton className="w-7 h-7 rounded-[8px] shrink-0" />
                    <Skeleton className="h-3.5 w-28 rounded-[6px]" />
                  </div>
                  <Skeleton className="h-3.5 w-14 rounded-[6px]" />
                  <Skeleton className="h-3.5 w-14 rounded-[6px] hidden sm:block" />
                  <Skeleton className="h-5 w-16 rounded-[8px]" />
                </div>
              ))}
            </div>
          </div>

          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col gap-3.5">
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-4 w-32 rounded-[6px]" />
              <Skeleton className="h-3 w-52 max-w-full rounded-[6px]" />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <Skeleton className="h-[54px] w-full rounded-[10px]" />
              <Skeleton className="h-[54px] w-full rounded-[10px]" />
              <Skeleton className="h-[54px] w-full rounded-[10px]" />
            </div>
          </div>
        </div>

        <div className="flex flex-col gap-2.5 min-w-0">
          <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-4 sm:p-5 flex flex-col gap-3.5">
            <div className="flex items-center justify-between">
              <Skeleton className="h-3.5 w-16 rounded-[6px]" />
              <Skeleton className="h-5 w-16 rounded-[8px]" />
            </div>
            <div className="kova-seller-section-divider border-t border-[#EAEAEA]" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-20 rounded-[6px]" />
              <Skeleton className="h-4 w-32 rounded-[6px]" />
            </div>
            <div className="kova-seller-section-divider border-t border-[#EAEAEA]" />
            <div className="flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-14 rounded-[6px]" />
              <div className="flex flex-wrap gap-1.5">
                <Skeleton className="h-6 w-16 rounded-full" />
                <Skeleton className="h-6 w-20 rounded-full" />
              </div>
            </div>
            <div className="kova-seller-section-divider border-t border-[#EAEAEA]" />
            <div className="flex flex-col gap-2">
              <Skeleton className="h-3.5 w-24 rounded-[6px]" />
              <Skeleton className="h-3 w-full rounded-[6px]" />
              <Skeleton className="h-3 w-3/4 rounded-[6px]" />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DashboardRouteSkeleton({
  pathname = '',
}: {
  pathname?: string;
}) {
  const normalized = pathname.replace(/\/+$/, '');
  if (normalized === '/admin') {
    return <SellerOverviewSkeleton statsStrips={2} />;
  }
  if (normalized === '/seller') {
    return <SellerOverviewSkeleton statsStrips={1} />;
  }
  if (normalized === '/admin/settings') {
    return <AdminSettingsSkeleton />;
  }
  if (normalized === '/admin/users') {
    return (
      <div aria-hidden="true" className="flex flex-col gap-2.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-[34px] w-40 rounded-[10px]" />
            <Skeleton className="h-[34px] w-[230px] rounded-[10px]" />
          </div>
          <div className="flex items-center gap-2">
            <Skeleton className="h-[34px] w-28 rounded-[10px]" />
            <Skeleton className="h-[34px] w-24 rounded-[10px]" />
          </div>
        </div>
        <AdminUsersTableSkeleton rows={6} />
      </div>
    );
  }
  if (normalized === '/admin/catalog') {
    return (
      <div aria-hidden="true" className="flex flex-col gap-2.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-[34px] w-40 rounded-[10px]" />
            <Skeleton className="h-[34px] w-[230px] rounded-[10px]" />
          </div>
          <Skeleton className="h-[34px] w-28 rounded-[10px]" />
        </div>
        <div className="kova-seller-card rounded-[14px] border border-[#EAEAEA] bg-white p-3.5 flex flex-col sm:flex-row sm:items-end gap-3">
          <div className="flex-1 flex flex-col gap-1.5 min-w-0">
            <Skeleton className="h-3 w-28 rounded-[6px]" />
            <Skeleton className="h-[40px] w-full rounded-[10px]" />
          </div>
          <div className="w-full sm:w-[170px] flex flex-col gap-1.5 shrink-0">
            <Skeleton className="h-3 w-32 rounded-[6px]" />
            <Skeleton className="h-[40px] w-full rounded-[10px]" />
          </div>
          <Skeleton className="h-[40px] w-28 rounded-[10px] shrink-0" />
        </div>
        <AdminCategoriesTableSkeleton rows={6} />
      </div>
    );
  }
  if (normalized === '/admin/audit-logs') {
    return (
      <div aria-hidden="true" className="flex flex-col gap-2.5 min-w-0">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <Skeleton className="h-[34px] w-40 rounded-[10px]" />
            <Skeleton className="h-[34px] w-[230px] rounded-[10px]" />
          </div>
          <Skeleton className="h-[34px] w-32 rounded-[10px]" />
        </div>
        <SellerTableSkeleton rows={6} showCheckbox={false} />
      </div>
    );
  }
  if (
    normalized === '/seller/products/new' ||
    /^\/seller\/products\/[^/]+\/edit$/.test(normalized)
  ) {
    return <SellerProductFormSkeleton />;
  }
  return <SellerPageSkeleton />;
}

export function SellerShellSkeleton({ pathname = '' }: { pathname?: string }) {
  return (
    <div
      aria-hidden="true"
      className="kova-seller-shell min-h-screen w-full bg-[#F5F5F5] flex overflow-x-hidden"
    >
      <aside className="hidden lg:flex w-[240px] px-3 py-3 flex-col justify-between shrink-0 h-screen sticky top-0">
        <div className="flex flex-col gap-3">
          <div className="kova-seller-store-card rounded-[12px] border border-[#EAEAEA] bg-white px-2.5 py-2 flex items-center gap-2.5">
            <Skeleton className="w-8 h-8 rounded-[8px] shrink-0" />
            <div className="flex-1 min-w-0 flex flex-col gap-1.5">
              <Skeleton className="h-3.5 w-24 max-w-full rounded-[6px]" />
              <Skeleton className="h-2.5 w-20 max-w-full rounded-[6px]" />
            </div>
          </div>

          <Skeleton className="h-[34px] w-full rounded-[9px]" />

          {[5, 4, 2].map((count, groupIdx) => (
            <div key={groupIdx} className="flex flex-col gap-1.5 pt-1">
              <Skeleton className="h-2.5 w-20 rounded-[4px] mx-2" />
              {Array.from({ length: count }).map((_, itemIdx) => (
                <div
                  key={itemIdx}
                  className="flex items-center gap-2.5 px-2.5 h-[34px]"
                >
                  <Skeleton className="w-4 h-4 rounded-[5px] shrink-0" />
                  <Skeleton className="h-3 w-28 rounded-[6px]" />
                </div>
              ))}
            </div>
          ))}
        </div>

        <div className="flex flex-col gap-1.5 pt-2 border-t border-[#EAEAEA]">
          <Skeleton className="h-[34px] w-full rounded-[10px]" />
          <Skeleton className="h-[34px] w-full rounded-[10px]" />
        </div>
      </aside>

      <div className="kova-seller-workspace flex-1 min-w-0 w-full min-h-screen bg-[#F5F5F5] lg:border-l border-[#EAEAEA] flex flex-col">
        <header className="kova-seller-workspace-header h-[60px] bg-[#F5F5F5] border-b border-[#EFEFEF] px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <Skeleton className="lg:hidden w-8 h-8 rounded-[9px] shrink-0" />
            <Skeleton className="h-6 w-32 rounded-[8px]" />
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <Skeleton className="w-8 h-8 rounded-[9px]" />
            <Skeleton className="w-8 h-8 rounded-[9px]" />
          </div>
        </header>

        <main className="flex-1 min-w-0 w-full px-2.5 sm:px-4 lg:px-6 py-4 lg:py-5 flex flex-col overflow-x-clip">
          <DashboardRouteSkeleton pathname={pathname} />
        </main>
      </div>
    </div>
  );
}
