import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useClientDrawer } from '../../context/ClientDrawerContext';
import { useStore } from '../../context/StoreContext';
import { useConfirmDelete } from '../../context/ConfirmDeleteContext';
import { formatVariantOptions } from '../../data/productPresets';
import { formatRiel } from '../../utils/currency';
import { CartSkeleton } from '../../components/Skeleton';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import {
  computeCouponForSelection,
  filterStoresByCartItemIds,
  isCartItemOutOfStock,
  saveCheckoutSelection,
} from '../../utils/checkoutSelection';

function buildSimilarProductsPath(
  productName: string,
  categorySlug?: string | null,
): string {
  const params = new URLSearchParams();
  params.set('similar', productName);
  if (categorySlug) {
    params.set('category', categorySlug);
  }
  return `/products?${params.toString()}`;
}

function SelectionCheckbox({
  checked,
  indeterminate = false,
  disabled = false,
  onChange,
  label,
}: {
  checked: boolean;
  indeterminate?: boolean;
  disabled?: boolean;
  onChange: () => void;
  label: string;
}) {
  return (
    <button
      type="button"
      role="checkbox"
      aria-checked={indeterminate ? 'mixed' : checked}
      aria-disabled={disabled}
      aria-label={label}
      disabled={disabled}
      onClick={disabled ? undefined : onChange}
      className={`w-[22px] h-[22px] rounded-full border-[1.5px] flex items-center justify-center shrink-0 transition-colors ${
        disabled
          ? 'bg-[#f2f2f2] border-[#dcdce0] text-transparent cursor-not-allowed'
          : checked || indeterminate
            ? 'bg-[#ff6e20] border-[#ff6e20] text-white cursor-pointer'
            : 'bg-white border-[#c7c7cc] hover:border-[#ff6e20] text-transparent cursor-pointer'
      }`}
    >
      {indeterminate ? (
        <FigmaIcon name="minus" className="w-3.5 h-3.5" />
      ) : (
        <FigmaIcon name="check" className="w-3.5 h-3.5" />
      )}
    </button>
  );
}

export function CartPage() {
  const { openCheckout } = useClientDrawer();
  const {
    bootstrapping,
    cart,
    khrRate,
    stores,
    updateCartQty,
    removeFromCart,
    appliedCoupon,
    removeCoupon,
    showToast,
  } = useStore();
  const { confirmDelete } = useConfirmDelete();
  const [hiddenCartItemIds, setHiddenCartItemIds] = useState<number[]>([]);

  const [deselectedIds, setDeselectedIds] = useState<number[]>([]);

  const visibleCartStores = useMemo(() => {
    if (hiddenCartItemIds.length === 0) return cart.stores;
    const hidden = new Set(hiddenCartItemIds);
    return cart.stores
      .map((g) => ({
        ...g,
        items: g.items.filter((item) => !hidden.has(item.id)),
      }))
      .filter((g) => g.items.length > 0);
  }, [cart.stores, hiddenCartItemIds]);

  const selectableItemIds = useMemo(
    () =>
      visibleCartStores.flatMap((g) =>
        g.items
          .filter((item) => !isCartItemOutOfStock(item))
          .map((item) => item.id),
      ),
    [visibleCartStores],
  );

  const selectedIds = useMemo(() => {
    const deselectedSet = new Set(deselectedIds);
    return selectableItemIds.filter((id) => !deselectedSet.has(id));
  }, [selectableItemIds, deselectedIds]);

  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds]);

  const {
    stores: selectedStores,
    totalItems: selectedTotalQty,
    subtotal: selectedSubtotal,
  } = useMemo(
    () => filterStoresByCartItemIds(visibleCartStores, selectedSet),
    [visibleCartStores, selectedSet],
  );

  const { discount: selectedCouponDiscount } = useMemo(
    () =>
      computeCouponForSelection(
        appliedCoupon,
        selectedStores,
        selectedSubtotal,
      ),
    [appliedCoupon, selectedStores, selectedSubtotal],
  );

  const total = Math.max(0, selectedSubtotal - selectedCouponDiscount);
  const allSelected =
    selectableItemIds.length > 0 &&
    selectedIds.length === selectableItemIds.length;
  const someSelected =
    selectedIds.length > 0 && selectedIds.length < selectableItemIds.length;
  const [totalDollars, totalCents] = total.toFixed(2).split('.');

  const toggleSelectAll = () => {
    if (selectableItemIds.length === 0) return;
    if (allSelected) {
      setDeselectedIds(selectableItemIds);
    } else {
      setDeselectedIds([]);
    }
  };

  const toggleSelectStore = (storeItemIds: number[]) => {
    const storeAllSelected =
      storeItemIds.length > 0 &&
      storeItemIds.every((id) => selectedSet.has(id));

    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (storeAllSelected) {
        storeItemIds.forEach((id) => next.add(id));
      } else {
        storeItemIds.forEach((id) => next.delete(id));
      }
      return Array.from(next);
    });
  };

  const toggleSelectItem = (itemId: number) => {
    setDeselectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(itemId)) {
        next.delete(itemId);
      } else {
        next.add(itemId);
      }
      return Array.from(next);
    });
  };

  const handleRemoveSingleItem = (itemId: number, itemName: string) => {
    confirmDelete({
      title: 'Remove item from cart?',
      description: `"${itemName}" will be removed from your shopping cart.`,
      itemLabel: itemName,
      confirmLabel: 'Remove',
      onOptimisticRemove: () => {
        setHiddenCartItemIds((prev) =>
          prev.includes(itemId) ? prev : [...prev, itemId],
        );
      },
      onUndo: () => {
        setHiddenCartItemIds((prev) => prev.filter((id) => id !== itemId));
      },
      onCommit: async () => {
        await removeFromCart(itemId);
        setHiddenCartItemIds((prev) => prev.filter((id) => id !== itemId));
      },
    });
  };

  const handleProceedToCheckout = () => {
    if (selectedIds.length === 0) {
      showToast('Please select at least one product to checkout.');
      return;
    }
    saveCheckoutSelection({
      mode: 'cart_items',
      cart_item_ids: selectedIds,
    });
    openCheckout({ mode: 'cart' });
  };

  if (bootstrapping) {
    return <CartSkeleton />;
  }

  if (visibleCartStores.length === 0) {
    return (
      <div className="kova-container px-4 lg:px-6 pt-5 pb-12 min-h-[calc(100dvh-67px)] flex flex-col gap-5">
        <p className="text-[12px] text-[#767676]">
          Home &nbsp;/&nbsp; Shopping cart
        </p>
        <div className="bg-white border border-[#ececec] w-full flex-1 min-h-[calc(100dvh-160px)] py-16 px-6 flex flex-col items-center justify-center text-center gap-2.5 sm:gap-3 rounded-[24px]">
          <div className="w-16 h-16 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
            <FigmaIcon name="shopping-bag" className="w-8 h-8" />
          </div>
          <h1 className="text-[30px] font-semibold text-black">
            Your cart is empty
          </h1>
          <p className="text-[15px] text-[#767676] max-w-[420px]">
            Add products from Kova stores to begin checkout.
          </p>
          <div className="flex flex-row items-center justify-center gap-2.5 sm:gap-3 mt-2 w-full">
            <Link
              to="/products"
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13.5px] sm:text-[14px] font-semibold px-5 sm:px-6 py-2.5 sm:py-3 rounded-full whitespace-nowrap transition-colors"
            >
              Explore products
            </Link>
            <Link
              to="/wishlist"
              className="bg-white border border-[#ececec] hover:bg-[#f7f7f7] text-black text-[13.5px] sm:text-[14px] font-semibold px-5 sm:px-6 py-2.5 sm:py-3 rounded-full whitespace-nowrap transition-colors"
            >
              View wishlist
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="kova-container px-1.5 sm:px-2.5 lg:px-4 pt-2 sm:pt-4 pb-24 md:pb-10 flex flex-col gap-1.5 md:gap-2.5">
      <p className="text-[12px] text-[#767676]">
        Home &nbsp;/&nbsp; Shopping cart
      </p>
      <div className="flex flex-col gap-0.5 sm:gap-1">
        <h1 className="text-[24px] sm:text-[34px] font-semibold text-black leading-[1.2]">
          Your cart
        </h1>
        <p className="text-[13px] sm:text-[15px] text-[#767676]">
          {cart.total_items} item{cart.total_items > 1 ? 's' : ''} from{' '}
          {cart.stores.length} store{cart.stores.length > 1 ? 's' : ''}. Select
          by store or item to check out.
        </p>
      </div>

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_440px] gap-1.5 md:gap-2.5 items-start">
        <div className="flex flex-col gap-1.5 md:gap-2.5">
          {visibleCartStores.map((group) => {
            const storeMeta = stores.find((s) => s.id === group.store.id);
            const isVerified = Boolean(storeMeta?.is_verified);
            const selectableStoreItemIds = group.items
              .filter((item) => !isCartItemOutOfStock(item))
              .map((item) => item.id);
            const selectedStoreCount = selectableStoreItemIds.filter((id) =>
              selectedSet.has(id),
            ).length;
            const storeAllSelected =
              selectableStoreItemIds.length > 0 &&
              selectedStoreCount === selectableStoreItemIds.length;
            const storeSomeSelected =
              selectedStoreCount > 0 &&
              selectedStoreCount < selectableStoreItemIds.length;
            const selectedStoreSubtotal =
              Math.round(
                group.items
                  .filter(
                    (item) =>
                      !isCartItemOutOfStock(item) && selectedSet.has(item.id),
                  )
                  .reduce((sum, item) => sum + Number(item.subtotal || 0), 0) *
                  100,
              ) / 100;

            return (
              <div
                key={group.store.id}
                className="bg-white border border-[#ececec] p-2.5 sm:p-3 flex flex-col gap-3 rounded-[24px]"
              >
                <div className="flex items-center justify-between gap-2 pb-3 sm:pb-4 border-b border-[#ececec]">
                  <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
                    <SelectionCheckbox
                      checked={storeAllSelected}
                      indeterminate={storeSomeSelected}
                      disabled={selectableStoreItemIds.length === 0}
                      onChange={() => toggleSelectStore(selectableStoreItemIds)}
                      label={`Select all items from ${group.store.name}`}
                    />
                    <Link
                      to={`/store/${group.store.slug}`}
                      className="flex items-center gap-2 sm:gap-3 group min-w-0"
                    >
                      <span className="w-8 h-8 sm:w-10 sm:h-10 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                        {group.store.logo ? (
                          <img
                            src={group.store.logo}
                            alt={group.store.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <FigmaIcon
                            name="home"
                            className="w-4 h-4 sm:w-5 sm:h-5 text-[#ff6e20]"
                          />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14.5px] sm:text-[16.5px] font-semibold text-black group-hover:text-[#ff6e20] transition-colors truncate">
                            {group.store.name}
                          </span>
                          {isVerified && (
                            <VerifiedBadge size="sm" label="Official store" />
                          )}
                        </div>
                      </div>
                    </Link>
                  </div>
                </div>

                <div className="flex flex-col gap-1.5 md:gap-2.5">
                  {group.items.map((item) => {
                    const outOfStock = isCartItemOutOfStock(item);
                    const isChecked = !outOfStock && selectedSet.has(item.id);
                    const similarPath = buildSimilarProductsPath(
                      item.product_name,
                      item.category_slug,
                    );
                    return (
                      <div
                        key={item.id}
                        className={`flex items-stretch gap-2.5 sm:gap-3.5 pb-3 sm:pb-4 border-b border-[#ececec] last:border-b-0 last:pb-0 transition-opacity ${
                          outOfStock || !isChecked ? 'opacity-70' : 'opacity-100'
                        }`}
                      >
                        <div className="flex items-center shrink-0">
                          <SelectionCheckbox
                            checked={isChecked}
                            disabled={outOfStock}
                            onChange={() => toggleSelectItem(item.id)}
                            label={
                              outOfStock
                                ? `${item.product_name} is out of stock`
                                : `Select ${item.product_name}`
                            }
                          />
                        </div>

                        {outOfStock ? (
                          <div
                            aria-disabled="true"
                            className="relative w-[84px] h-[84px] sm:w-[104px] sm:h-[104px] aspect-square shrink-0 overflow-hidden bg-[#f7f7f7] flex items-center justify-center rounded-[14px] cursor-not-allowed select-none"
                          >
                            {item.product_image ? (
                              <img
                                src={item.product_image}
                                alt={item.product_name}
                                className="w-full h-full object-cover grayscale opacity-70"
                              />
                            ) : (
                              <FigmaIcon
                                name="package"
                                className="w-7 h-7 sm:w-8 sm:h-8 text-[#979797]"
                              />
                            )}
                            <span className="absolute inset-x-1.5 bottom-1.5 text-center bg-[#222222]/85 text-white text-[10px] font-semibold px-2 py-0.5 rounded-full truncate">
                              Out of stock
                            </span>
                          </div>
                        ) : (
                          <Link
                            to={`/product/${item.product_slug}`}
                            className="w-[84px] h-[84px] sm:w-[104px] sm:h-[104px] aspect-square shrink-0 overflow-hidden bg-[#f7f7f7] flex items-center justify-center rounded-[14px]"
                          >
                            {item.product_image ? (
                              <img
                                src={item.product_image}
                                alt={item.product_name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <FigmaIcon
                                name="package"
                                className="w-7 h-7 sm:w-8 sm:h-8 text-[#979797]"
                              />
                            )}
                          </Link>
                        )}

                        <div className="flex-1 min-w-0 min-h-[84px] sm:min-h-[104px] flex flex-col justify-between gap-1">
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                              {outOfStock ? (
                                <p
                                  aria-disabled="true"
                                  className="text-[13.5px] sm:text-[16.5px] font-medium text-[#767676] leading-tight truncate min-w-0 cursor-not-allowed select-none"
                                >
                                  {item.product_name}
                                </p>
                              ) : (
                                <Link
                                  to={`/product/${item.product_slug}`}
                                  className="text-[13.5px] sm:text-[16.5px] font-medium text-black hover:text-[#ff6e20] leading-tight truncate min-w-0"
                                >
                                  {item.product_name}
                                </Link>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveSingleItem(
                                    item.id,
                                    item.product_name,
                                  )
                                }
                                aria-label={`Remove ${item.product_name}`}
                                className="sm:hidden shrink-0 p-0.5 -mr-0.5 text-[#979797] hover:text-[#e5322d] transition-colors cursor-pointer"
                              >
                                <FigmaIcon name="trash" className="w-4 h-4" />
                              </button>
                            </div>

                            <div className="hidden sm:flex items-center gap-1.5 text-[12px] leading-tight text-[#767676]">
                              {group.store.logo && (
                                <img
                                  src={group.store.logo}
                                  alt=""
                                  className="w-4 h-4 rounded-full object-cover border border-[#ececec]"
                                />
                              )}
                              <span>{group.store.name}</span>
                              {isVerified && <VerifiedBadge size="xs" />}
                            </div>

                            {(() => {
                              const optLabel = formatVariantOptions(
                                item.variant_attributes,
                                item.variant_name,
                              );
                              return optLabel ? (
                                <p className="text-[11.5px] sm:text-[13px] leading-tight text-[#767676] truncate">
                                  {optLabel}
                                </p>
                              ) : null;
                            })()}

                            {outOfStock ? (
                              <p className="text-[11.5px] sm:text-[12px] leading-tight font-medium text-[#e5322d]">
                                Out of stock
                              </p>
                            ) : (
                              item.free_shipping && (
                                <p className="text-[11.5px] sm:text-[12px] leading-tight font-medium text-[#029500]">
                                  Free delivery
                                </p>
                              )
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-4 min-w-0">
                              <p
                                className={`text-[15.5px] sm:text-[18px] font-bold sm:font-semibold tabular-nums ${
                                  outOfStock ? 'text-[#979797]' : 'text-[#ff6e20]'
                                }`}
                              >
                                ${item.subtotal.toFixed(2)}
                              </p>
                              <button
                                type="button"
                                onClick={() =>
                                  handleRemoveSingleItem(
                                    item.id,
                                    item.product_name,
                                  )
                                }
                                className="hidden sm:inline text-[12.5px] text-[#e5322d] hover:underline font-medium cursor-pointer"
                              >
                                Remove
                              </button>
                            </div>

                            {outOfStock ? (
                              <Link
                                to={similarPath}
                                className="inline-flex items-center gap-1.5 px-3 sm:px-3.5 py-1.5 rounded-full border border-[#ff6e20] bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[12px] sm:text-[13px] font-semibold transition-colors whitespace-nowrap shrink-0"
                              >
                                <FigmaIcon name="search" className="w-3.5 h-3.5" />
                                <span>Find similar</span>
                              </Link>
                            ) : (
                              <div className="bg-white border border-[#ececec] px-2.5 sm:px-3.5 py-1 sm:py-1.5 flex items-center gap-2 sm:gap-3 text-[13px] sm:text-[14px] font-semibold text-black rounded-full shrink-0">
                              <button
                                type="button"
                                onClick={() =>
                                  void updateCartQty(item.id, item.quantity - 1)
                                }
                                aria-label="Decrease quantity"
                                className="w-5 h-5 flex items-center justify-center hover:text-[#ff6e20] cursor-pointer"
                              >
                                −
                              </button>
                              <span className="tabular-nums min-w-[16px] text-center">
                                {item.quantity}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void updateCartQty(item.id, item.quantity + 1)
                                }
                                aria-label="Increase quantity"
                                className="w-5 h-5 flex items-center justify-center hover:text-[#ff6e20] cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="pt-3 sm:pt-4 border-t border-[#ececec] flex items-center justify-between text-[13px] sm:text-[14px]">
                  <span className="text-[#767676]">
                    Selected store subtotal ({selectedStoreCount}/
                    {selectableStoreItemIds.length})
                  </span>
                  <span className="font-semibold text-black tabular-nums">
                    ${selectedStoreSubtotal.toFixed(2)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <aside className="hidden md:flex bg-white border border-[#ececec] p-2.5 sm:p-6 flex-col gap-2.5 sticky top-[68px] rounded-[24px]">
          <h2 className="text-[24px] font-semibold text-black">
            Order summary
          </h2>

          <div className="flex flex-col gap-3 text-[14px]">
            <div className="flex items-center justify-between">
              <span className="text-[#767676]">
                Subtotal ({selectedTotalQty} selected item
                {selectedTotalQty === 1 ? '' : 's'})
              </span>
              <span className="font-medium text-black">
                ${selectedSubtotal.toFixed(2)}
              </span>
            </div>
            <div className="flex items-center justify-between">
              <span className="text-[#767676]">Shipping</span>
              <span className="text-[#767676]">Calculated at checkout</span>
            </div>
            {appliedCoupon && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[#767676] flex items-center gap-2 flex-wrap">
                    <span>
                      {appliedCoupon.code}
                      {appliedCoupon.store?.name
                        ? ` (${appliedCoupon.store.name} only)`
                        : ' discount'}
                    </span>
                    <button
                      type="button"
                      onClick={() => removeCoupon()}
                      className="text-[11px] text-[#e5322d] hover:underline cursor-pointer"
                    >
                      Remove
                    </button>
                  </span>
                  {appliedCoupon.discount_type === 'free_shipping' ? (
                    <span className="font-medium text-[#029500] shrink-0">
                      Free delivery
                    </span>
                  ) : (
                    <span
                      className={`font-medium shrink-0 ${
                        selectedCouponDiscount > 0
                          ? 'text-[#029500]'
                          : 'text-[#8a8a8a]'
                      }`}
                    >
                      {selectedCouponDiscount > 0
                        ? `−$${selectedCouponDiscount.toFixed(2)}`
                        : '$0.00'}
                    </span>
                  )}
                </div>
                {appliedCoupon.store_id &&
                  !selectedStores.some(
                    (g) => g.store.id === appliedCoupon.store_id,
                  ) && (
                    <p className="text-[11.5px] text-[#ff6e20]">
                      Select products from{' '}
                      {appliedCoupon.store?.name || 'this store'} to use this
                      voucher.
                    </p>
                  )}
                {appliedCoupon.store_id &&
                  appliedCoupon.min_order_amount &&
                  (() => {
                    const matched = selectedStores.find(
                      (g) => g.store.id === appliedCoupon.store_id,
                    );
                    if (
                      !matched ||
                      matched.store_subtotal >= appliedCoupon.min_order_amount
                    ) {
                      return null;
                    }
                    const remain =
                      appliedCoupon.min_order_amount - matched.store_subtotal;
                    return (
                      <p className="text-[11.5px] text-[#ff6e20]">
                        Select ${remain.toFixed(2)} more from{' '}
                        {appliedCoupon.store?.name || 'this store'} to activate
                        voucher.
                      </p>
                    );
                  })()}
              </div>
            )}
          </div>

          <div className="border-t border-[#ececec] pt-4 flex flex-col gap-1">
            <div className="flex items-center justify-between text-[16px]">
              <span className="text-[#767676]">Estimated total</span>
              <span className="font-bold text-[22px] text-black">
                ${total.toFixed(2)}
              </span>
            </div>
            <p className="text-[13px] text-[#767676]">
              {formatRiel(total, khrRate)}
            </p>
          </div>

          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleProceedToCheckout}
            className="w-full text-center bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-50 disabled:cursor-not-allowed transition-colors text-white text-[14px] font-semibold py-3.5 px-5 rounded-[25px] cursor-pointer"
          >
            {selectedIds.length === 0
              ? 'Select items to checkout'
              : `Proceed to checkout (${selectedTotalQty})`}
          </button>
        </aside>
      </div>

      <div
        aria-label="Cart checkout bar"
        className="md:hidden fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom))] z-40 bg-white/95 backdrop-blur-[12px] border-t border-[#ececec] rounded-t-[16px] shadow-[0_-4px_20px_rgba(0,0,0,0.06)] px-3 py-2 flex items-center justify-between gap-3"
      >
        <button
          type="button"
          role="checkbox"
          aria-checked={someSelected ? 'mixed' : allSelected}
          aria-disabled={selectableItemIds.length === 0}
          aria-label="Select all cart items"
          disabled={selectableItemIds.length === 0}
          onClick={toggleSelectAll}
          className={`inline-flex items-center gap-2 shrink-0 py-1 select-none ${
            selectableItemIds.length === 0
              ? 'opacity-50 cursor-not-allowed'
              : 'cursor-pointer'
          }`}
        >
          <span
            className={`w-[22px] h-[22px] rounded-full border-[1.5px] flex items-center justify-center transition-colors ${
              allSelected || someSelected
                ? 'bg-[#ff6e20] border-[#ff6e20] text-white'
                : 'bg-white border-[#c7c7cc] text-transparent'
            }`}
          >
            {someSelected ? (
              <FigmaIcon name="minus" className="w-3.5 h-3.5" />
            ) : (
              <FigmaIcon name="check" className="w-3.5 h-3.5" />
            )}
          </span>
          <span className="text-[14px] font-medium text-[#1c1c1e]">All</span>
        </button>

        <div className="flex items-center justify-end gap-3 flex-1 min-w-0">
          <div className="flex items-baseline text-black tabular-nums leading-none shrink-0">
            <span className="text-[13px] font-bold mr-0.5">$</span>
            <span className="text-[20px] font-bold tracking-[-0.02em]">
              {totalDollars}
            </span>
            <span className="text-[13.5px] font-bold">.{totalCents}</span>
          </div>

          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleProceedToCheckout}
            className="w-[44%] min-w-[132px] max-w-[190px] shrink-0 bg-[#ff6e20] hover:bg-[#e85d12] active:bg-[#d9530c] disabled:opacity-45 disabled:cursor-not-allowed text-white min-h-[44px] py-2.5 px-4 rounded-full text-[14.5px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            {selectedTotalQty > 0
              ? `Checkout (${selectedTotalQty})`
              : 'Checkout'}
          </button>
        </div>
      </div>
    </div>
  );
}
