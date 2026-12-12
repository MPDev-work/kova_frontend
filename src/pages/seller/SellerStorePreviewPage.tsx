import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { DashboardModal } from '../../components/DashboardPrimitives';
import { FigmaIcon } from '../../components/FigmaIcon';
import { ProductCard } from '../../components/ProductCard';
import {
  SellerCard,
  SellerStatusBadge,
  SellerToolbar,
  SellerToolbarButton,
} from '../../components/SellerUiPrimitives';
import { StorefrontSkeleton } from '../../components/Skeleton';
import { SkeletonReveal } from '../../components/TransitionPrimitives';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { VoucherCard } from '../../components/VoucherCard';
import { useStore } from '../../context/StoreContext';
import { catalogApi } from '../../services/api';
import { storeOwnerApi } from '../../services/dashboardApi';
import type { Product, Promotion, Store } from '../../types/marketplace';

interface StorefrontPreviewModalProps {
  open: boolean;
  onClose: () => void;
}

function toSafeHttpUrl(raw?: string | null): string | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsed = new URL(raw.trim());
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
  } catch {
    return null;
  }
  return null;
}

function useStorefrontPreviewData(enabled: boolean) {
  const { user, showToast } = useStore();
  const fallbackSlug = user?.store?.slug;
  const [store, setStore] = useState<Store | null>(null);
  const [products, setProducts] = useState<Product[]>([]);
  const [storeVouchers, setStoreVouchers] = useState<Promotion[]>([]);
  const [loading, setLoading] = useState(false);
  const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
  const requestIdRef = useRef(0);

  const loadPreview = useCallback(async () => {
    const reqId = ++requestIdRef.current;
    setLoading(true);
    setPreviewProduct(null);
    try {
      const profile = await storeOwnerApi.getProfile();
      if (reqId !== requestIdRef.current) return;
      const slug = profile.slug || fallbackSlug;
      if (!slug) {
        setStore(null);
        setProducts([]);
        setStoreVouchers([]);
        return;
      }
      const [storeRes, prodRes, vouchers] = await Promise.all([
        catalogApi.getStore(slug),
        catalogApi.getStoreProducts(slug, 40),
        catalogApi.getPromotions(profile.id).catch(() => [] as Promotion[]),
      ]);
      if (reqId !== requestIdRef.current) return;
      setStore(storeRes.data);
      setProducts(prodRes.products);
      setStoreVouchers(vouchers);
    } catch {
      if (reqId === requestIdRef.current) {
        showToast('Unable to load storefront preview.');
      }
    } finally {
      if (reqId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [fallbackSlug, showToast]);

  useEffect(() => {
    if (!enabled) return;
    const timer = window.setTimeout(() => {
      void loadPreview();
    }, 0);
    return () => {
      window.clearTimeout(timer);
    };
  }, [enabled, loadPreview]);

  return {
    store,
    products,
    storeVouchers,
    loading,
    previewProduct,
    setPreviewProduct,
    loadPreview,
    showToast,
  };
}

interface StorefrontPreviewBodyProps {
  store: Store | null;
  products: Product[];
  storeVouchers: Promotion[];
  loading: boolean;
  previewProduct: Product | null;
  onSelectProduct: (product: Product) => void;
  onShowToast: (message: string) => void;
  onNavigateAway?: () => void;
}

function StorefrontPreviewBody({
  store,
  products,
  storeVouchers,
  loading,
  previewProduct,
  onSelectProduct,
  onShowToast,
  onNavigateAway,
}: StorefrontPreviewBodyProps) {
  return (
    <SkeletonReveal loading={loading} skeleton={<StorefrontSkeleton />}>
      {() => {
        if (previewProduct) {
          return (
            <SellerCard padding="sm">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 items-start">
                <div className="aspect-square w-full overflow-hidden bg-[#f7f7f7] border border-[#ececec] flex items-center justify-center rounded-[10px]">
                  {previewProduct.image ? (
                    <img
                      src={previewProduct.image}
                      alt={previewProduct.name}
                      className="w-full h-full object-contain"
                    />
                  ) : (
                    <FigmaIcon
                      name="package"
                      className="w-12 h-12 text-[#979797]"
                    />
                  )}
                </div>
                <div className="flex flex-col gap-3 p-1">
                  <span className="self-start bg-[#ffefe6] text-[#ff6e20] text-[11px] font-semibold px-2.5 py-1 rounded-[8px]">
                    {previewProduct.category_name || 'Product'}
                  </span>
                  <h2 className="text-[22px] font-bold text-[#111111] leading-snug">
                    {previewProduct.name}
                  </h2>
                  <div className="flex items-baseline gap-2.5">
                    <span className="text-[28px] font-bold text-[#ff6e20] tabular-nums">
                      ${Number(previewProduct.price || 0).toFixed(2)}
                    </span>
                    {Number(previewProduct.regular_price || 0) >
                      Number(previewProduct.price || 0) && (
                      <span className="text-[14px] text-[#979797] line-through tabular-nums">
                        ${Number(previewProduct.regular_price || 0).toFixed(2)}
                      </span>
                    )}
                  </div>
                  {previewProduct.description && (
                    <p className="text-[13.5px] text-[#555555] leading-relaxed whitespace-pre-line pt-3 border-t border-[#f0f0f0]">
                      {previewProduct.description}
                    </p>
                  )}
                </div>
              </div>
            </SellerCard>
          );
        }

        if (!store) {
          return (
            <SellerCard
              padding="lg"
              className="py-12 text-center flex flex-col items-center gap-3"
            >
              <span className="w-11 h-11 rounded-[10px] bg-[#f7f7f7] text-[#979797] flex items-center justify-center">
                <FigmaIcon name="home" className="w-5 h-5" />
              </span>
              <p className="text-[15.5px] font-semibold text-[#111111]">
                Storefront preview unavailable
              </p>
              <p className="text-[12.5px] text-[#767676] max-w-[380px]">
          Configure your store name, branding, and storefront details to preview
          the live buyer experience.
        </p>
        <Link
          to="/seller/storefront"
          onClick={onNavigateAway}
          className="kova-seller-primary-btn h-[34px] rounded-[10px] bg-[#18181B] hover:bg-[#27272A] text-white px-4 text-[12.5px] font-semibold inline-flex items-center justify-center transition-colors"
        >
          Configure storefront
        </Link>
      </SellerCard>
    );
  }

  const safeMapsUrl = toSafeHttpUrl(store.google_maps_url);

  return (
    <div className="flex flex-col gap-2.5">
      <SellerCard padding="compact" className="flex flex-col gap-3.5">
        <div className="h-[180px] sm:h-[230px] w-full overflow-hidden bg-[#f7f7f7] flex items-center justify-center rounded-[10px] border border-[#ececec]">
          {store.banner ? (
            <img
              src={store.banner}
              alt={store.name}
              className="w-full h-full object-cover"
            />
          ) : (
            <FigmaIcon name="home" className="w-12 h-12 text-[#979797]" />
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4 px-1.5 pb-1">
          <div className="flex items-center gap-3.5 min-w-0">
            <span className="w-14 h-14 rounded-[10px] border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
              {store.logo ? (
                <img
                  src={store.logo}
                  alt={store.name}
                  className="w-full h-full object-cover"
                />
              ) : (
                <FigmaIcon name="home" className="w-6 h-6 text-[#ff6e20]" />
              )}
            </span>
            <div className="flex flex-col gap-0.5 min-w-0">
              <h2 className="text-[20px] font-bold text-[#111111] inline-flex items-center gap-1.5">
                <span className="truncate">{store.name}</span>
                {store.is_verified && (
                  <VerifiedBadge size="md" label="Official store" />
                )}
              </h2>
              <p className="text-[12.5px] text-[#767676]">
                {store.products_count ?? products.length} products
                {store.address ? ` · ${store.address}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {safeMapsUrl && (
              <a
                href={safeMapsUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="View store location on Maps"
                aria-label="Open store location on Maps"
                className="kova-seller-toolbar-btn w-[34px] h-[34px] rounded-[10px] bg-white hover:bg-[#F7F7F8] border border-[#E6E6E8] text-[#27272A] hover:text-[#ff6e20] flex items-center justify-center transition-colors shrink-0"
              >
                <FigmaIcon name="map" className="w-4 h-4" />
              </a>
            )}
            <button
              type="button"
              onClick={() =>
                onShowToast(
                  'Preview mode: buyers click this button to message your store.',
                )
              }
              title="Contact store"
              aria-label="Contact store"
              className="inline-flex items-center gap-1.5 h-[34px] px-3.5 rounded-[10px] bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[12.5px] font-semibold transition-colors shrink-0 cursor-pointer"
            >
              <FigmaIcon name="message-circle" className="w-3.5 h-3.5" />
              <span>Contact</span>
            </button>
          </div>
        </div>

        {store.description && (
          <p className="text-[13.5px] text-[#767676] px-1.5 pb-1 leading-[1.6] border-t border-[#f0f0f0] pt-3">
            {store.description}
          </p>
        )}
      </SellerCard>

      {storeVouchers.length > 0 && (
        <SellerCard padding="md" className="flex flex-col gap-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[15px] font-semibold text-[#111111]">
              Store Vouchers ({storeVouchers.length})
            </h3>
            <span className="text-[12px] text-[#767676]">
              Applies to {store.name} products only
            </span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {storeVouchers.map((promo) => (
              <VoucherCard
                key={promo.id}
                promo={promo}
                isApplied={false}
                onApply={(code) =>
                  onShowToast(
                    `Preview mode: buyers can apply voucher ${code} at checkout.`,
                  )
                }
                showStoreHeader={false}
              />
            ))}
          </div>
        </SellerCard>
      )}

      <SellerCard padding="md" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-[15px] font-semibold text-[#111111]">
            Storefront Catalog ({products.length})
          </h3>
          <span className="text-[12px] text-[#767676]">
            Click any product card to inspect buyer detail view
          </span>
        </div>

        {products.length === 0 ? (
          <div className="py-10 px-6 bg-[#f7f7f7] flex flex-col items-center text-center gap-2 rounded-[12px]">
            <FigmaIcon name="package" className="w-8 h-8 text-[#979797]" />
            <p className="text-[14.5px] font-semibold text-[#111111]">
              No products listed in this store yet
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2.5">
            {products.map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                previewOnly
                onPreviewClick={onSelectProduct}
              />
            ))}
          </div>
        )}
      </SellerCard>
    </div>
        );
      }}
    </SkeletonReveal>
  );
}

export function StorefrontPreviewModal({
  open,
  onClose,
}: StorefrontPreviewModalProps) {
  const {
    store,
    products,
    storeVouchers,
    loading,
    previewProduct,
    setPreviewProduct,
    loadPreview,
    showToast,
  } = useStorefrontPreviewData(open);

  return (
    <DashboardModal
      open={open}
      onClose={onClose}
      title={
        previewProduct
          ? previewProduct.name
          : store
            ? `${store.name} · Storefront Preview`
            : 'Storefront Preview'
      }
      subtitle={
        previewProduct
          ? `${previewProduct.category_name || 'Product'} · ${
              previewProduct.in_stock ? 'In stock' : 'Out of stock'
            }`
          : 'Exact buyer view inside Seller Center · Interactive links are preview-only'
      }
      widthClass="max-w-[1100px]"
      footer={
        <div className="w-full flex flex-wrap items-center justify-between gap-2">
          {previewProduct ? (
            <div className="flex flex-wrap items-center gap-2">
              <SellerToolbarButton onClick={() => setPreviewProduct(null)}>
                <FigmaIcon name="arrow-left" className="w-3.5 h-3.5" />
                <span>Back to storefront</span>
              </SellerToolbarButton>
              <SellerToolbarButton
                onClick={() => void loadPreview()}
                disabled={loading}
              >
                <FigmaIcon
                  name="refresh-cw"
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </SellerToolbarButton>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <SellerToolbarButton
                onClick={() => void loadPreview()}
                disabled={loading}
              >
                <FigmaIcon
                  name="refresh-cw"
                  className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
                />
                <span>Refresh</span>
              </SellerToolbarButton>
              <Link
                to="/seller/storefront"
                onClick={onClose}
                className="kova-seller-toolbar-btn h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] px-3 text-[12.5px] font-medium text-[#27272A] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                <span>Edit storefront</span>
              </Link>
            </div>
          )}

          {previewProduct ? (
            <Link
              to={`/seller/products/${previewProduct.id}/edit`}
              onClick={onClose}
              className="kova-seller-primary-btn h-[34px] rounded-[10px] bg-[#18181B] hover:bg-[#27272A] text-white px-3.5 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
              <span>Edit product</span>
            </Link>
          ) : (
            <Link
              to="/seller/products/new"
              onClick={onClose}
              className="kova-seller-primary-btn h-[34px] rounded-[10px] bg-[#18181B] hover:bg-[#27272A] text-white px-3.5 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FigmaIcon name="plus" className="w-3.5 h-3.5" />
              <span>Add product</span>
            </Link>
          )}
        </div>
      }
    >
      <StorefrontPreviewBody
        store={store}
        products={products}
        storeVouchers={storeVouchers}
        loading={loading}
        previewProduct={previewProduct}
        onSelectProduct={setPreviewProduct}
        onShowToast={showToast}
        onNavigateAway={onClose}
      />
    </DashboardModal>
  );
}

export function SellerStorePreviewPage() {
  const {
    store,
    products,
    storeVouchers,
    loading,
    previewProduct,
    setPreviewProduct,
    loadPreview,
    showToast,
  } = useStorefrontPreviewData(true);

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          previewProduct ? (
            <div className="flex flex-wrap items-center gap-2">
              <SellerToolbarButton onClick={() => setPreviewProduct(null)}>
                <FigmaIcon name="arrow-left" className="w-3.5 h-3.5" />
                <span>Back to storefront</span>
              </SellerToolbarButton>
              <span className="text-[12.5px] text-[#767676] truncate max-w-[260px]">
                Inspecting: {previewProduct.name}
              </span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-2">
              <SellerStatusBadge label="Preview Mode" tone="green" />
              <span className="text-[12.5px] text-[#767676]">
                {store
                  ? `${store.name} · Interactive links are preview-only`
                  : 'Exact buyer view inside Seller Center'}
              </span>
            </div>
          )
        }
        right={
          <>
            <SellerToolbarButton
              onClick={() => void loadPreview()}
              disabled={loading}
            >
              <FigmaIcon
                name="refresh-cw"
                className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`}
              />
              <span>Refresh</span>
            </SellerToolbarButton>

            <Link
              to="/seller/storefront"
              className="kova-seller-toolbar-btn h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] px-3 text-[12.5px] font-medium text-[#27272A] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
            >
              <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
              <span>Edit Storefront</span>
            </Link>

            {previewProduct ? (
              <Link
                to={`/seller/products/${previewProduct.id}/edit`}
                className="kova-seller-primary-btn h-[34px] rounded-[10px] bg-[#18181B] hover:bg-[#27272A] text-white px-3.5 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                <span>Edit Product</span>
              </Link>
            ) : (
              <Link
                to="/seller/products/new"
                className="kova-seller-primary-btn h-[34px] rounded-[10px] bg-[#18181B] hover:bg-[#27272A] text-white px-3.5 text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                <FigmaIcon name="plus" className="w-3.5 h-3.5" />
                <span>Add Product</span>
              </Link>
            )}
          </>
        }
      />

      <StorefrontPreviewBody
        store={store}
        products={products}
        storeVouchers={storeVouchers}
        loading={loading}
        previewProduct={previewProduct}
        onSelectProduct={setPreviewProduct}
        onShowToast={showToast}
      />
    </div>
  );
}
