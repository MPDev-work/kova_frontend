import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Store as StoreIcon } from 'lucide-react';
import { FigmaIcon } from '../../components/FigmaIcon';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { useStore } from '../../context/StoreContext';
import { optimizeImageUrl } from '../../utils/imageOptimization';
import { extractStoreLocationTags } from '../../utils/storeLocation';
import { Skeleton } from '../../components/Skeleton';
import {
  SellerCard,
  SellerToolbar,
  SellerToolbarButton,
} from '../../components/SellerUiPrimitives';

function formatCompactCount(count: number): string {
  if (count >= 1_000_000) {
    return `${(count / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`;
  }
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1).replace(/\.0$/, '')}K`;
  }
  return String(count);
}

export function FollowingStoresPage() {
  const { followedStores, refreshFollowing, toggleFollowStore } = useStore();
  const [search, setSearch] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [busyStoreId, setBusyStoreId] = useState<number | null>(null);

  useEffect(() => {
    let active = true;
    const sync = async () => {
      setRefreshing(true);
      await refreshFollowing();
      if (active) setRefreshing(false);
    };
    void sync();
    return () => {
      active = false;
    };
  }, [refreshFollowing]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return followedStores;
    return followedStores.filter((store) => {
      const hay = [
        store.name,
        store.slug,
        store.province,
        store.district,
        store.commune,
        store.address,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [followedStores, search]);

  const handleUnfollow = async (storeId: number) => {
    if (busyStoreId !== null) return;
    setBusyStoreId(storeId);
    try {
      await toggleFollowStore(storeId);
    } finally {
      setBusyStoreId(null);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <span className="text-[12.5px] font-medium text-[#71717A] tabular-nums">
            <strong className="font-semibold text-[#111111]">
              {followedStores.length}
            </strong>{' '}
            followed store{followedStores.length === 1 ? '' : 's'}
          </span>
        }
        right={
          followedStores.length > 0 ? (
            <div className="kova-seller-search-box flex items-center gap-2 h-[34px] w-full sm:w-[240px] rounded-[10px] bg-white border border-[#E6E6E8] focus-within:border-[#FF6E20] px-2.5 transition-colors">
              <FigmaIcon
                name="search"
                className="w-3.5 h-3.5 text-[#9CA3AF] shrink-0"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Filter stores..."
                aria-label="Filter followed stores"
                className="flex-1 bg-transparent text-[12.5px] text-[#111111] placeholder:text-[#9CA3AF] outline-none min-w-0"
              />
            </div>
          ) : undefined
        }
      />

      {refreshing && followedStores.length === 0 ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {Array.from({ length: 4 }).map((_, idx) => (
            <SellerCard key={idx} padding="md" className="flex items-center gap-3.5">
              <Skeleton className="w-12 h-12 rounded-[10px] shrink-0" />
              <div className="flex-1 min-w-0 flex flex-col gap-2">
                <Skeleton className="h-4 w-36 rounded-full" />
                <Skeleton className="h-3 w-48 rounded-full" />
              </div>
              <Skeleton className="h-[34px] w-20 rounded-[10px] shrink-0" />
            </SellerCard>
          ))}
        </div>
      ) : followedStores.length === 0 ? (
        <SellerCard
          padding="lg"
          className="w-full min-h-[calc(100dvh-240px)] py-12 text-center flex flex-col items-center justify-center gap-2.5"
        >
          <span className="w-11 h-11 rounded-[12px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
            <StoreIcon size={20} strokeWidth={1} absoluteStrokeWidth />
          </span>
          <p className="text-[14.5px] font-semibold text-[#111111]">
            Not following any stores yet
          </p>
          <Link
            to="/products?verified=1"
            className="mt-1 h-[36px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-4 rounded-[10px] inline-flex items-center transition-colors"
          >
            Browse official stores
          </Link>
        </SellerCard>
      ) : filtered.length === 0 ? (
        <SellerCard
          padding="lg"
          className="w-full min-h-[calc(100dvh-240px)] py-12 text-center flex flex-col items-center justify-center gap-1.5"
        >
          <p className="text-[14.5px] font-semibold text-[#111111]">
            No matching stores
          </p>
          <p className="text-[12.5px] text-[#71717A]">
            No followed stores matched &ldquo;{search}&rdquo;.
          </p>
        </SellerCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {filtered.map((store) => {
            const locationTags = extractStoreLocationTags(store);
            const followers = Number(store.followers_count ?? 0);
            const productsCount = Number(store.products_count ?? 0);
            return (
              <SellerCard
                key={store.id}
                padding="md"
                className="flex flex-col justify-between gap-3"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <Link
                    to={`/store/${store.slug}`}
                    className="w-12 h-12 rounded-[10px] bg-[#FAFAFB] overflow-hidden shrink-0 flex items-center justify-center"
                  >
                    {store.logo && store.logo.trim() ? (
                      <img
                        src={optimizeImageUrl(store.logo.trim(), 160)}
                        alt={store.name}
                        loading="lazy"
                        decoding="async"
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <FigmaIcon
                        name="home"
                        className="w-5 h-5 text-[#ff6e20]"
                      />
                    )}
                  </Link>

                  <div className="min-w-0 flex-1 flex flex-col gap-0.5">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <Link
                        to={`/store/${store.slug}`}
                        className="text-[14.5px] font-semibold text-[#111111] hover:text-[#ff6e20] transition-colors truncate"
                      >
                        {store.name}
                      </Link>
                      {store.is_verified && <VerifiedBadge size="xs" />}
                    </div>
                    <p className="text-[12px] text-[#71717A] tabular-nums">
                      {formatCompactCount(followers)} follower
                      {followers === 1 ? '' : 's'} · {productsCount} product
                      {productsCount === 1 ? '' : 's'}
                    </p>
                    {locationTags.length > 0 && (
                      <p className="text-[12px] text-[#71717A] truncate">
                        {locationTags.join(', ')}
                      </p>
                    )}
                  </div>
                </div>

                <div className="pt-2.5 border-t border-[#EFEFEF] flex items-center justify-between gap-2">
                  <Link
                    to={`/store/${store.slug}`}
                    className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline inline-flex items-center gap-1"
                  >
                    <span>Visit store</span>
                    <FigmaIcon name="arrow-up-right" className="w-3.5 h-3.5" />
                  </Link>

                  <SellerToolbarButton
                    disabled={busyStoreId === store.id}
                    onClick={() => void handleUnfollow(store.id)}
                  >
                    <FigmaIcon name="check" className="w-3.5 h-3.5 text-[#ff6e20]" />
                    <span>Following</span>
                  </SellerToolbarButton>
                </div>
              </SellerCard>
            );
          })}
        </div>
      )}
    </div>
  );
}
