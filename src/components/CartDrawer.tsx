import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { FigmaIcon } from './FigmaIcon';
import { RightSlideModal } from './RightSlideModal';
import { CartDrawerSkeleton } from './Skeleton';
import { VerifiedBadge } from './VerifiedBadge';
import { useStore } from '../context/StoreContext';
import { useConfirmDelete } from '../context/ConfirmDeleteContext';
import { formatVariantOptions } from '../data/productPresets';
import { formatRiel } from '../utils/currency';
import {
  computeCouponForSelection,
  filterStoresByCartItemIds,
  isCartItemOutOfStock,
  saveCheckoutSelection,
} from '../utils/checkoutSelection';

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

interface CartDrawerProps {
  open: boolean;
  onClose: () => void;
  onOpenWishlist: () => void;
  onProceedToCheckout: () => void;
}

export function CartDrawer({
  open,
  onClose,
  onOpenWishlist,
  onProceedToCheckout,
}: CartDrawerProps) {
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
    onProceedToCheckout();
  };

  const subtitle =
    visibleCartStores.length > 0
      ? `${cart.total_items} item${cart.total_items > 1 ? 's' : ''} from ${cart.stores.length} store${cart.stores.length > 1 ? 's' : ''}. Select to check out.`
      : 'Add products from Kova stores to begin checkout.';

  const checkoutBarFooter =
    !bootstrapping && visibleCartStores.length > 0 ? (
      <div
        aria-label="Cart checkout bar"
        className="px-3.5 py-2.5 flex items-center justify-between gap-3"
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
          <div className="flex flex-col items-end shrink-0">
            <div className="flex items-baseline text-black tabular-nums leading-none">
              <span className="text-[13px] font-bold mr-0.5">$</span>
              <span className="text-[20px] font-bold tracking-[-0.02em]">
                {totalDollars}
              </span>
              <span className="text-[13.5px] font-bold">.{totalCents}</span>
            </div>
            <span className="text-[10.5px] text-[#767676] leading-tight mt-0.5">
              {formatRiel(total, khrRate)}
            </span>
          </div>

          <button
            type="button"
            disabled={selectedIds.length === 0}
            onClick={handleProceedToCheckout}
            className="min-w-[138px] max-w-[190px] shrink-0 bg-[#ff6e20] hover:bg-[#e85d12] active:bg-[#d9530c] disabled:opacity-45 disabled:cursor-not-allowed text-white min-h-[44px] py-2.5 px-4 rounded-full text-[14px] font-semibold whitespace-nowrap transition-colors cursor-pointer"
          >
            {selectedTotalQty > 0
              ? `Checkout (${selectedTotalQty})`
              : 'Checkout'}
          </button>
        </div>
      </div>
    ) : undefined;

  const isEmptyState = !bootstrapping && visibleCartStores.length === 0;

  return (
    <RightSlideModal
      open={open}
      onClose={onClose}
      title="Your cart"
      subtitle={subtitle}
      bodyClassName={isEmptyState ? 'p-0 flex flex-col bg-white' : 'p-2.5'}
      footer={checkoutBarFooter}
      ariaLabel="Shopping cart"
    >
      {bootstrapping ? (
        <CartDrawerSkeleton />
      ) : visibleCartStores.length === 0 ? (
        <div className="flex-1 min-h-full w-full bg-white px-6 py-10 flex flex-col items-center justify-center text-center gap-2.5">
          <div className="w-14 h-14 rounded-full bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
            <FigmaIcon name="shopping-bag" className="w-7 h-7" />
          </div>
          <h3 className="text-[22px] font-semibold text-black">
            Your cart is empty
          </h3>
          <p className="text-[13.5px] text-[#767676] max-w-[300px]">
            Add products from Kova stores to begin checkout.
          </p>
          <div className="flex flex-row items-center justify-center gap-2.5 mt-2 w-full">
            <Link
              to="/products"
              onClick={onClose}
              className="bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[13px] font-semibold px-4 py-2.5 rounded-full whitespace-nowrap transition-colors"
            >
              Explore products
            </Link>
            <button
              type="button"
              onClick={onOpenWishlist}
              className="bg-white border border-[#ececec] hover:bg-[#f7f7f7] text-black text-[13px] font-semibold px-4 py-2.5 rounded-full whitespace-nowrap transition-colors cursor-pointer"
            >
              View wishlist
            </button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3 pb-2">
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
                className="bg-white border border-[#ececec] p-2.5 flex flex-col gap-3 rounded-[24px]"
              >
                <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#ececec]">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <SelectionCheckbox
                      checked={storeAllSelected}
                      indeterminate={storeSomeSelected}
                      disabled={selectableStoreItemIds.length === 0}
                      onChange={() => toggleSelectStore(selectableStoreItemIds)}
                      label={`Select all items from ${group.store.name}`}
                    />
                    <Link
                      to={`/store/${group.store.slug}`}
                      onClick={onClose}
                      className="flex items-center gap-2 group min-w-0"
                    >
                      <span className="w-8 h-8 rounded-full border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center">
                        {group.store.logo ? (
                          <img
                            src={group.store.logo}
                            alt={group.store.name}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <FigmaIcon
                            name="home"
                            className="w-4 h-4 text-[#ff6e20]"
                          />
                        )}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-[14.5px] font-semibold text-black group-hover:text-[#ff6e20] transition-colors truncate">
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

                <div className="flex flex-col gap-3.5">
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
                        className={`flex items-stretch gap-2.5 pb-3 border-b border-[#ececec] last:border-b-0 last:pb-0 transition-opacity ${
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
                            className="relative w-[84px] h-[84px] aspect-square shrink-0 overflow-hidden bg-[#f7f7f7] flex items-center justify-center rounded-[14px] cursor-not-allowed select-none"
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
                                className="w-7 h-7 text-[#979797]"
                              />
                            )}
                            <span className="absolute inset-x-1 bottom-1 text-center bg-[#222222]/85 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded-full truncate">
                              Out of stock
                            </span>
                          </div>
                        ) : (
                          <Link
                            to={`/product/${item.product_slug}`}
                            onClick={onClose}
                            className="w-[84px] h-[84px] aspect-square shrink-0 overflow-hidden bg-[#f7f7f7] flex items-center justify-center rounded-[14px]"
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
                                className="w-7 h-7 text-[#979797]"
                              />
                            )}
                          </Link>
                        )}

                        <div className="flex-1 min-w-0 min-h-[84px] flex flex-col justify-between gap-1">
                          <div className="flex flex-col gap-0.5 min-w-0">
                            <div className="flex items-center justify-between gap-1.5 min-w-0">
                              {outOfStock ? (
                                <p
                                  aria-disabled="true"
                                  className="text-[13.5px] font-medium text-[#767676] leading-tight truncate min-w-0 cursor-not-allowed select-none"
                                >
                                  {item.product_name}
                                </p>
                              ) : (
                                <Link
                                  to={`/product/${item.product_slug}`}
                                  onClick={onClose}
                                  className="text-[13.5px] font-medium text-black hover:text-[#ff6e20] leading-tight truncate min-w-0"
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
                                className="shrink-0 p-0.5 -mr-0.5 text-[#979797] hover:text-[#e5322d] transition-colors cursor-pointer"
                              >
                                <FigmaIcon name="trash" className="w-4 h-4" />
                              </button>
                            </div>

                            {(() => {
                              const optLabel = formatVariantOptions(
                                item.variant_attributes,
                                item.variant_name,
                              );
                              return optLabel ? (
                                <p className="text-[11.5px] text-[#767676] leading-tight truncate">
                                  {optLabel}
                                </p>
                              ) : null;
                            })()}

                            {outOfStock ? (
                              <p className="text-[11.5px] font-medium text-[#e5322d] leading-tight">
                                Out of stock
                              </p>
                            ) : (
                              item.free_shipping && (
                                <p className="text-[11.5px] font-medium text-[#029500] leading-tight">
                                  Free delivery
                                </p>
                              )
                            )}
                          </div>

                          <div className="flex items-center justify-between gap-2">
                            <p
                              className={`text-[15.5px] font-bold tabular-nums ${
                                outOfStock ? 'text-[#979797]' : 'text-[#ff6e20]'
                              }`}
                            >
                              ${item.subtotal.toFixed(2)}
                            </p>

                            {outOfStock ? (
                              <Link
                                to={similarPath}
                                onClick={onClose}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full border border-[#ff6e20] bg-[#ffefe6] hover:bg-[#ff6e20] text-[#ff6e20] hover:text-white text-[12px] font-semibold transition-colors whitespace-nowrap shrink-0"
                              >
                                <FigmaIcon name="search" className="w-3.5 h-3.5" />
                                <span>Find similar</span>
                              </Link>
                            ) : (
                              <div className="bg-white border border-[#ececec] px-2.5 py-0.5 flex items-center gap-2 text-[13px] font-semibold text-black rounded-full shrink-0">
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

                <div className="pt-3 border-t border-[#ececec] flex items-center justify-between text-[13px]">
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

          {appliedCoupon && (
            <div className="bg-white border border-[#ececec] p-3.5 rounded-[24px] flex flex-col gap-1.5 text-[13px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[#767676] flex items-center gap-2 flex-wrap">
                  <span className="font-semibold text-black">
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
                  <span className="font-semibold text-[#029500] shrink-0">
                    Free delivery
                  </span>
                ) : (
                  <span
                    className={`font-semibold shrink-0 ${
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
      )}
    </RightSlideModal>
  );
}
