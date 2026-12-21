import { FigmaIcon } from './FigmaIcon';
import { DashboardModal } from './DashboardPrimitives';
import {
  computeOrderShippingTotal,
  computeShippingOption,
} from '../utils/shipping';
import type { Address, CartStoreGroup, ShippingMethod } from '../types/marketplace';

export function AddressDeliveryMethodSelector({
  methods,
  loading,
  selectedId,
  province,
  error,
  onChange,
}: {
  methods: ShippingMethod[];
  loading: boolean;
  selectedId: number | null;
  province: string;
  error?: string;
  onChange: (methodId: number) => void;
}) {
  return (
    <div className="sm:col-span-2 flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-medium text-black">
          Delivery method <span className="text-[#e5322d]">*</span>
        </span>
        {methods.length > 0 && (
          <span className="text-[11px] text-[#8e8e93]">
            Used as default at checkout
          </span>
        )}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <div className="h-[62px] rounded-[14px] bg-[#f5f5f5] animate-pulse" />
          <div className="h-[62px] rounded-[14px] bg-[#f5f5f5] animate-pulse" />
        </div>
      ) : methods.length === 0 ? (
        <p className="text-[12px] text-[#767676] bg-[#f7f7f7] px-3.5 py-2.5 rounded-[14px]">
          Standard delivery will be applied automatically.
        </p>
      ) : (
        <div
          role="radiogroup"
          aria-label="Delivery method"
          aria-invalid={Boolean(error) || undefined}
          className="grid grid-cols-1 sm:grid-cols-2 gap-2"
        >
          {methods.map((m) => {
            const active = selectedId === m.id;
            const calc = computeShippingOption(m, 0, province, false);
            return (
              <button
                key={m.id}
                type="button"
                role="radio"
                aria-checked={active}
                onClick={() => onChange(m.id)}
                className={`text-left rounded-[14px] px-3.5 py-2.5 flex flex-col gap-0.5 transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#ffefe6] border-[#ff6e20]'
                    : error
                      ? 'bg-[#f7f7f7] border-[#e5322d]/60 hover:border-[#e5322d]'
                      : 'bg-[#f7f7f7] border-transparent hover:border-[#ececec]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[13px] font-medium truncate ${
                      active ? 'text-[#ff6e20]' : 'text-black'
                    }`}
                  >
                    {m.name}
                  </span>
                  <span
                    className={`text-[12.5px] font-semibold shrink-0 tabular-nums ${
                      calc.fee === 0 ? 'text-[#ff6e20]' : 'text-black'
                    }`}
                  >
                    {calc.fee > 0 ? `$${calc.fee.toFixed(2)}` : 'Free'}
                  </span>
                </div>
                {(m.estimated_delivery_days || m.description) && (
                  <span className="text-[11.5px] text-[#767676] truncate">
                    {m.estimated_delivery_days || m.description}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      )}

      {error && (
        <span role="alert" className="text-[11.5px] font-medium text-[#e5322d]">
          {error}
        </span>
      )}
    </div>
  );
}

export function CheckoutAddressDeliveryCard({
  activeAddress,
  formattedAddress,
  selectedMethod,
  estimatedShipping,
  allPackagesFree,
  shippingLoading,
  shippingError,
  onRetryShipping,
  onOpenAddress,
  onOpenDelivery,
  className = '',
}: {
  activeAddress: Address | null;
  formattedAddress: string | null;
  selectedMethod: ShippingMethod | null;
  estimatedShipping: number;
  allPackagesFree: boolean;
  shippingLoading: boolean;
  shippingError: string | null;
  onRetryShipping: () => void;
  onOpenAddress: () => void;
  onOpenDelivery: () => void;
  className?: string;
}) {
  const showFree =
    allPackagesFree ||
    (Boolean(selectedMethod) && estimatedShipping === 0);

  return (
    <section
      className={`bg-white border border-[#ececec] rounded-[14px] md:rounded-[24px] overflow-hidden ${className}`}
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 divide-y sm:divide-y-0 sm:divide-x divide-[#ececec]">
        <button
          type="button"
          onClick={onOpenAddress}
          className="w-full px-4 py-3.5 flex items-center gap-2.5 text-left hover:bg-[#fafafa] transition-colors cursor-pointer min-w-0"
        >
          <FigmaIcon
            name="map-pin"
            className="w-[18px] h-[18px] text-[#111111] shrink-0 self-start mt-0.5"
          />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-medium text-[#8e8e93] leading-tight">
              Delivery address
            </p>
            {activeAddress && formattedAddress ? (
              <>
                <p className="text-[13.5px] font-semibold text-[#111111] leading-snug line-clamp-2 mt-0.5">
                  {formattedAddress}
                </p>
                <p className="text-[12.5px] text-[#8e8e93] mt-0.5 truncate">
                  {activeAddress.full_name}
                  {activeAddress.phone ? ` · ${activeAddress.phone}` : ''}
                </p>
              </>
            ) : (
              <>
                <p className="text-[13.5px] font-semibold text-[#ff6e20] leading-snug mt-0.5">
                  Add a delivery address
                </p>
                <p className="text-[12.5px] text-[#8e8e93] mt-0.5 truncate">
                  Tap to enter your shipping details
                </p>
              </>
            )}
          </div>
          <FigmaIcon
            name="chevron-right"
            className="w-4 h-4 text-[#a1a1aa] shrink-0"
          />
        </button>

        <button
          type="button"
          onClick={onOpenDelivery}
          className="w-full px-4 py-3.5 flex items-center gap-2.5 text-left hover:bg-[#fafafa] transition-colors cursor-pointer min-w-0"
        >
          <FigmaIcon
            name="truck"
            className="w-[18px] h-[18px] text-[#111111] shrink-0 self-start mt-0.5"
          />
          <div className="flex-1 min-w-0">
            <p className="text-[11px] font-medium text-[#8e8e93] leading-tight">
              Delivery method
            </p>
            {shippingLoading ? (
              <p className="text-[13px] font-medium text-[#767676] mt-0.5 truncate">
                Calculating delivery...
              </p>
            ) : selectedMethod ? (
              <>
                <p className="text-[13.5px] font-semibold text-[#111111] leading-snug truncate mt-0.5">
                  {selectedMethod.name}
                </p>
                <p className="text-[12.5px] text-[#8e8e93] mt-0.5 truncate flex items-center gap-1.5">
                  <span
                    className={`font-semibold tabular-nums ${
                      showFree ? 'text-[#ff6e20]' : 'text-[#111111]'
                    }`}
                  >
                    {showFree ? 'Free' : `$${estimatedShipping.toFixed(2)}`}
                  </span>
                  {(selectedMethod.estimated_delivery_days ||
                    selectedMethod.description) && (
                    <span className="truncate">
                      ·{' '}
                      {selectedMethod.estimated_delivery_days ||
                        selectedMethod.description}
                    </span>
                  )}
                </p>
              </>
            ) : (
              <>
                <p className="text-[13.5px] font-semibold text-[#ff6e20] leading-snug mt-0.5">
                  Select delivery method
                </p>
                <p className="text-[12.5px] text-[#8e8e93] mt-0.5 truncate">
                  {allPackagesFree
                    ? 'Free shipping on your items'
                    : 'Choose how your order is delivered'}
                </p>
              </>
            )}
          </div>
          <FigmaIcon
            name="chevron-right"
            className="w-4 h-4 text-[#a1a1aa] shrink-0"
          />
        </button>
      </div>

      {shippingError && (
        <div className="border-t border-[#ececec] bg-[#fdecec] px-4 py-2.5 text-[12.5px] font-medium text-[#e5322d] flex flex-wrap items-center justify-between gap-2">
          <span>{shippingError}</span>
          <button
            type="button"
            disabled={shippingLoading}
            onClick={onRetryShipping}
            className="bg-white border border-[#e5322d]/30 hover:bg-[#fff5f5] text-[#e5322d] text-[11.5px] font-semibold px-3 py-1 rounded-full transition-colors cursor-pointer"
          >
            {shippingLoading ? 'Retrying...' : 'Retry'}
          </button>
        </div>
      )}
    </section>
  );
}

export function DeliveryMethodPickerModal({
  open,
  onClose,
  methods,
  selectedId,
  packages,
  province,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  methods: ShippingMethod[];
  selectedId: number | null;
  packages: CartStoreGroup[];
  province?: string | null;
  onSelect: (method: ShippingMethod) => void;
}) {
  return (
    <DashboardModal
      open={open}
      onClose={onClose}
      title="Select delivery method"
      widthClass="max-w-[520px]"
    >
      {methods.length === 0 ? (
        <p className="text-[13px] text-[#767676] py-4 text-center">
          No delivery methods are currently available.
        </p>
      ) : (
        <div className="flex flex-col gap-2">
          {methods.map((m) => {
            const active = m.id === selectedId;
            const {
              totalFee,
              allPackagesFree,
              anyFreeByThreshold,
              minThreshold,
            } = computeOrderShippingTotal(m, packages, province);
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => onSelect(m)}
                className={`text-left rounded-[14px] p-3.5 flex flex-col gap-1 transition-colors cursor-pointer border ${
                  active
                    ? 'bg-[#ffefe6] border-[#ff6e20]'
                    : 'bg-[#f7f7f7] border-transparent hover:border-[#ff6e20]/60'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span
                    className={`text-[13.5px] font-medium ${
                      active ? 'text-[#ff6e20]' : 'text-black'
                    }`}
                  >
                    {m.name}
                  </span>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`text-[13px] font-semibold tabular-nums ${
                        totalFee === 0 ? 'text-[#ff6e20]' : 'text-black'
                      }`}
                    >
                      {totalFee > 0 ? `$${totalFee.toFixed(2)}` : 'Free'}
                    </span>
                    {active && (
                      <span className="text-[10.5px] font-semibold bg-[#ff6e20] text-white px-2 py-0.5 rounded-full">
                        Selected
                      </span>
                    )}
                  </div>
                </div>
                {(m.estimated_delivery_days || m.description) && (
                  <p className="text-[12px] text-[#767676]">
                    {m.estimated_delivery_days || m.description}
                  </p>
                )}
                {allPackagesFree ? (
                  <p className="text-[11.5px] font-medium text-[#ff6e20]">
                    Free shipping included on your items
                  </p>
                ) : anyFreeByThreshold && minThreshold !== null ? (
                  <p className="text-[11.5px] font-medium text-[#ff6e20]">
                    Free delivery unlocked (over ${minThreshold.toFixed(2)})
                  </p>
                ) : minThreshold !== null ? (
                  <p className="text-[11.5px] text-[#8a8a8a]">
                    Free delivery over ${minThreshold.toFixed(2)} per store
                  </p>
                ) : null}
              </button>
            );
          })}
        </div>
      )}
    </DashboardModal>
  );
}
