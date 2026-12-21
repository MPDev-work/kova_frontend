import type { CartStoreGroup, ShippingMethod } from '../types/marketplace';

export interface ShippingOptionCalculation {
  fee: number;
  baseFee: number;
  threshold: number | null;
  isFreeByThreshold: boolean;
  isFreeByProduct: boolean;
}

export function computeShippingOption(
  method: ShippingMethod,
  storeSubtotal: number,
  province?: string | null,
  allItemsFreeShipping = false,
): ShippingOptionCalculation {
  const thresholdRaw = Number(method.free_shipping_threshold ?? 0);
  const threshold = thresholdRaw > 0 ? thresholdRaw : null;

  if (method.calculation_type === 'free') {
    return {
      fee: 0,
      baseFee: 0,
      threshold: null,
      isFreeByThreshold: false,
      isFreeByProduct: false,
    };
  }

  const provinceName = province?.trim().toLowerCase();
  const regionRate = provinceName
    ? method.rates?.find(
        (r) => r.province && r.province.trim().toLowerCase() === provinceName,
      )
    : undefined;

  const baseFee = Number(
    regionRate?.rate ??
      regionRate?.base_fee ??
      method.base_cost ??
      method.base_fee ??
      0,
  );

  if (allItemsFreeShipping) {
    return {
      fee: 0,
      baseFee,
      threshold,
      isFreeByThreshold: false,
      isFreeByProduct: true,
    };
  }

  if (threshold !== null && storeSubtotal >= threshold) {
    return {
      fee: 0,
      baseFee,
      threshold,
      isFreeByThreshold: true,
      isFreeByProduct: false,
    };
  }

  return {
    fee: baseFee,
    baseFee,
    threshold,
    isFreeByThreshold: false,
    isFreeByProduct: false,
  };
}

export function computeOrderShippingTotal(
  method: ShippingMethod,
  packages: CartStoreGroup[],
  province?: string | null,
): {
  totalFee: number;
  allPackagesFree: boolean;
  anyFreeByThreshold: boolean;
  minThreshold: number | null;
} {
  let totalFee = 0;
  let allPackagesFree = packages.length > 0;
  let anyFreeByThreshold = false;
  let minThreshold: number | null = null;

  packages.forEach((group) => {
    const allItemsFree =
      group.all_free_shipping ??
      (group.items.length > 0 &&
        group.items.every((i) => Boolean(i.free_shipping)));
    const calc = computeShippingOption(
      method,
      Number(group.store_subtotal || 0),
      province,
      allItemsFree,
    );
    totalFee += calc.fee;
    if (!allItemsFree) {
      allPackagesFree = false;
    }
    if (calc.isFreeByThreshold) {
      anyFreeByThreshold = true;
    }
    if (calc.threshold !== null) {
      minThreshold =
        minThreshold === null
          ? calc.threshold
          : Math.min(minThreshold, calc.threshold);
    }
  });

  return { totalFee, allPackagesFree, anyFreeByThreshold, minThreshold };
}
