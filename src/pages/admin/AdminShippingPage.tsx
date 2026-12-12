import { useCallback, useEffect, useRef, useState } from 'react';
import {
  SlideOverDrawer,
  TableBadgePill,
} from '../../components/DashboardPrimitives';
import {
  SellerCard,
  SellerPrimaryButton,
  SellerStatsStrip,
  SellerStatusBadge,
  SellerTableFrame,
  SellerToolbar,
} from '../../components/SellerUiPrimitives';
import {
  SellerStatsStripSkeleton,
  SellerTableSkeleton,
} from '../../components/Skeleton';
import { SkeletonReveal } from '../../components/TransitionPrimitives';
import { SelectDropdown } from '../../components/SelectDropdown';
import { FigmaIcon } from '../../components/FigmaIcon';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { useStore } from '../../context/StoreContext';
import { useConfirmDelete } from '../../context/ConfirmDeleteContext';
import { ApiError } from '../../services/api';
import { runOptimisticMutation } from '../../utils/optimisticSync';
import {
  adminApi,
  type AdminShipmentItem,
  type AdminShippingMethod,
  type AdminShippingStats,
} from '../../services/dashboardApi';

const TOOLBAR_SELECT_CLASS =
  'kova-seller-select h-[34px] rounded-[10px] border border-[#ececec] bg-white px-2.5 text-[12.5px] font-medium text-[#111111] outline-none focus:border-[#ff6e20] cursor-pointer w-full sm:w-auto';

const FIELD_INPUT_CLASS =
  'h-[40px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] bg-white text-black outline-none transition-colors';

const FIELD_TEXTAREA_CLASS =
  'border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] p-3 text-[13px] bg-white text-black outline-none transition-colors resize-none';

const SHIPMENT_FILTERS = [
  { id: '', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'processing', label: 'Processing' },
  { id: 'shipped', label: 'In transit' },
  { id: 'delivered', label: 'Delivered' },
  { id: 'completed', label: 'Completed' },
] as const;

export function AdminShippingPage() {
  const { showToast } = useStore();
  const { confirmDelete } = useConfirmDelete();
  const [methods, setMethods] = useState<AdminShippingMethod[]>([]);
  const [shipments, setShipments] = useState<AdminShipmentItem[]>([]);
  const [stats, setStats] = useState<AdminShippingStats>({
    active_methods: 0,
    total_methods: 0,
    pending_dispatch: 0,
    in_transit: 0,
    delivered: 0,
  });
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editing, setEditing] = useState<AdminShippingMethod | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [calcType, setCalcType] = useState<
    'fixed' | 'weight_based' | 'free' | 'distance_based'
  >('fixed');
  const [baseCost, setBaseCost] = useState('1.50');
  const [freeThreshold, setFreeThreshold] = useState('25');
  const [estDays, setEstDays] = useState('1-2 business days');
  const [isActive, setIsActive] = useState(true);
  const [saving, setSaving] = useState(false);
  const savingRef = useRef(false);

  const [selectedShipment, setSelectedShipment] =
    useState<AdminShipmentItem | null>(null);
  const [shipStatus, setShipStatus] = useState<
    'processing' | 'shipped' | 'delivered' | 'completed'
  >('shipped');
  const [shipCarrier, setShipCarrier] = useState('');
  const [shipTracking, setShipTracking] = useState('');
  const [shipNotes, setShipNotes] = useState('');
  const [savingShipment, setSavingShipment] = useState(false);
  const savingShipmentRef = useRef(false);
  const [togglingId, setTogglingId] = useState<number | null>(null);
  const loadReqIdRef = useRef(0);

  const loadData = useCallback(
    async (opts?: { status?: string; search?: string }) => {
      const reqId = ++loadReqIdRef.current;
      try {
        const res = await adminApi.getShipping({
          status: (opts?.status ?? statusFilter) || undefined,
          search: (opts?.search ?? search).trim() || undefined,
        });
        if (reqId !== loadReqIdRef.current) return;
        setMethods(res.methods);
        setShipments(res.shipments);
        setStats(res.stats);
      } catch (err) {
        if (reqId !== loadReqIdRef.current) return;
        showToast(
          err instanceof ApiError
            ? err.message
            : 'Unable to load shipping & logistics.',
        );
      } finally {
        if (reqId === loadReqIdRef.current) {
          setLoading(false);
        }
      }
    },
    [showToast, statusFilter, search],
  );

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadData();
    }, 150);
    return () => window.clearTimeout(t);
  }, [loadData]);

  const openNewDrawer = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setCalcType('fixed');
    setBaseCost('1.50');
    setFreeThreshold('25');
    setEstDays('1-2 business days');
    setIsActive(true);
    setDrawerOpen(true);
  };

  const openEditDrawer = (m: AdminShippingMethod) => {
    setEditing(m);
    setName(m.name);
    setDescription(m.description || '');
    setCalcType(m.calculation_type);
    setBaseCost(String(m.base_cost));
    setFreeThreshold(
      m.free_shipping_threshold ? String(m.free_shipping_threshold) : '',
    );
    setEstDays(m.estimated_delivery_days || '');
    setIsActive(Boolean(m.is_active));
    setDrawerOpen(true);
  };

  const handleSaveMethod = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingRef.current) return;
    if (!name.trim()) {
      showToast('Carrier / method name is required.');
      return;
    }
    let parsedBaseCost = 0;
    if (calcType !== 'free') {
      if (baseCost.trim() === '') {
        showToast('Please enter a valid base cost.');
        return;
      }
      parsedBaseCost = Number(baseCost);
      if (!Number.isFinite(parsedBaseCost) || parsedBaseCost < 0) {
        showToast('Base cost must be a valid non-negative number.');
        return;
      }
    }
    let parsedFreeThreshold: number | null = null;
    if (calcType !== 'free' && freeThreshold.trim() !== '') {
      const t = Number(freeThreshold);
      if (!Number.isFinite(t) || t < 0) {
        showToast('Free shipping threshold must be a non-negative number.');
        return;
      }
      parsedFreeThreshold = t;
    }

    const editingTarget = editing;
    const payload = {
      name: name.trim(),
      description: description.trim() || null,
      calculation_type: calcType,
      base_cost: parsedBaseCost,
      free_shipping_threshold: parsedFreeThreshold,
      estimated_delivery_days: estDays.trim() || null,
      is_active: isActive,
    };
    const prevMethods = methods;
    const optimisticMethod: AdminShippingMethod = {
      id: editingTarget ? editingTarget.id : -Date.now(),
      store_id: editingTarget?.store_id ?? null,
      name: payload.name,
      description: payload.description,
      calculation_type: payload.calculation_type,
      base_cost: String(payload.base_cost),
      free_shipping_threshold:
        payload.free_shipping_threshold !== null
          ? String(payload.free_shipping_threshold)
          : null,
      estimated_delivery_days: payload.estimated_delivery_days,
      is_active: payload.is_active,
    };

    savingRef.current = true;
    setSaving(true);
    try {
      const res = await runOptimisticMutation({
        label: editingTarget
          ? 'Update shipping method'
          : 'Create shipping method',
        applyOptimistic: () => {
          setMethods((prev) =>
            editingTarget
              ? prev.map((m) =>
                  m.id === editingTarget.id ? optimisticMethod : m,
                )
              : [optimisticMethod, ...prev],
          );
        },
        commit: () =>
          editingTarget
            ? adminApi.updateShippingMethod(editingTarget.id, payload)
            : adminApi.createShippingMethod(payload),
        onSuccess: () => {
          setDrawerOpen(false);
          showToast(
            editingTarget
              ? 'Shipping method updated.'
              : 'Shipping method added.',
          );
          void loadData();
        },
        rollback: () => {
          setMethods(prevMethods);
        },
        offlineRequest: {
          path: editingTarget
            ? `/admin/shipping/${editingTarget.id}`
            : '/admin/shipping',
          method: editingTarget ? 'PUT' : 'POST',
          body: payload,
          dedupeKey: editingTarget
            ? `admin-ship-method-${editingTarget.id}`
            : undefined,
        },
        onReconcileAfterOffline: () => {
          void loadData();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError
            ? err.message
            : 'Unable to save shipping method.',
      });
      if (res.status === 'queued') {
        setDrawerOpen(false);
      }
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  const handleToggleActive = async (m: AdminShippingMethod) => {
    if (togglingId === m.id) return;
    setTogglingId(m.id);
    const nextActive = !m.is_active;
    const prevMethods = methods;
    try {
      await runOptimisticMutation({
        label: nextActive ? 'Activate shipping method' : 'Pause shipping method',
        applyOptimistic: () => {
          setMethods((prev) =>
            prev.map((item) =>
              item.id === m.id ? { ...item, is_active: nextActive } : item,
            ),
          );
        },
        commit: () =>
          adminApi.updateShippingMethod(m.id, { is_active: nextActive }),
        onSuccess: () => {
          showToast(
            nextActive
              ? `${m.name} activated for checkout.`
              : `${m.name} paused.`,
          );
          void loadData();
        },
        rollback: () => {
          setMethods(prevMethods);
        },
        offlineRequest: {
          path: `/admin/shipping/${m.id}`,
          method: 'PUT',
          body: { is_active: nextActive },
          dedupeKey: `admin-ship-toggle-${m.id}`,
        },
        onReconcileAfterOffline: () => {
          void loadData();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError
            ? err.message
            : 'Unable to update shipping method.',
      });
    } finally {
      setTogglingId(null);
    }
  };

  const handleDeleteMethod = (id: number) => {
    const target = methods.find((m) => m.id === id);
    const label = target?.name || 'shipping method';
    confirmDelete({
      title: 'Delete shipping method?',
      description: `"${label}" will be removed from platform shipping options.`,
      itemLabel: label,
      onOptimisticRemove: () => {
        setMethods((prev) => prev.filter((m) => m.id !== id));
      },
      onUndo: () => {
        void loadData();
      },
      onCommit: async () => {
        await adminApi.deleteShippingMethod(id);
        showToast('Shipping method removed.');
        await loadData();
      },
    });
  };

  const openShipmentDrawer = (ord: AdminShipmentItem) => {
    setSelectedShipment(ord);
    setShipStatus(
      ord.status === 'completed'
        ? 'completed'
        : ord.status === 'delivered'
          ? 'completed'
          : ord.status === 'shipped'
            ? 'delivered'
            : 'shipped',
    );
    setShipCarrier(ord.shipping_carrier || ord.shipping_method_name || '');
    setShipTracking(ord.tracking_number || '');
    setShipNotes('');
  };

  const handleSaveShipment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedShipment || savingShipmentRef.current) return;
    savingShipmentRef.current = true;
    setSavingShipment(true);
    const target = selectedShipment;
    const payload = {
      status: shipStatus,
      shipping_carrier: shipCarrier.trim() || undefined,
      tracking_number: shipTracking.trim() || undefined,
      notes: shipNotes.trim() || undefined,
    };
    const prevShipments = shipments;
    try {
      const res = await runOptimisticMutation({
        label: `Update shipment #${target.order_number}`,
        applyOptimistic: () => {
          setShipments((prev) =>
            prev.map((s) =>
              s.id === target.id
                ? {
                    ...s,
                    status: shipStatus,
                    shipping_carrier:
                      payload.shipping_carrier ?? s.shipping_carrier,
                    tracking_number: payload.tracking_number ?? s.tracking_number,
                  }
                : s,
            ),
          );
        },
        commit: () => adminApi.updateShipment(target.id, payload),
        onSuccess: () => {
          setSelectedShipment(null);
          showToast(
            `Shipment #${target.order_number} updated to ${shipStatus}.`,
          );
          void loadData();
        },
        rollback: () => {
          setShipments(prevShipments);
        },
        offlineRequest: {
          path: `/admin/shipping/shipments/${target.id}`,
          method: 'PUT',
          body: payload,
          dedupeKey: `admin-shipment-${target.id}`,
        },
        onReconcileAfterOffline: () => {
          void loadData();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to update shipment.',
      });
      if (res.status === 'queued') {
        setSelectedShipment(null);
      }
    } finally {
      savingShipmentRef.current = false;
      setSavingShipment(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        right={
          <SellerPrimaryButton onClick={openNewDrawer}>
            <FigmaIcon name="plus" className="w-3.5 h-3.5" />
            <span>Add Method</span>
          </SellerPrimaryButton>
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-2.5">
            <SellerStatsStripSkeleton count={4} />
            <SellerTableSkeleton rows={4} />
          </div>
        }
      >
        <div className="flex flex-col gap-2.5">
          <SellerStatsStrip
            items={[
              {
                label: 'Active Methods',
                value: String(stats.active_methods),
                sub: 'Shown at buyer checkout',
                badge: 'Configured',
                badgeTone: 'green',
              },
              {
                label: 'Pending Dispatch',
                value: String(stats.pending_dispatch),
                sub: 'Orders waiting to ship',
                badge: stats.pending_dispatch > 0 ? 'Queue' : 'Clear',
                badgeTone: stats.pending_dispatch > 0 ? 'orange' : 'green',
              },
              {
                label: 'In Transit',
                value: String(stats.in_transit),
                sub: 'Phnom Penh & provinces',
                badge: stats.in_transit > 0 ? 'Active' : undefined,
                badgeTone: 'blue',
              },
              {
                label: 'Delivered',
                value: String(stats.delivered),
                sub: 'Completed deliveries',
                badge: 'Completed',
                badgeTone: 'neutral',
              },
            ]}
          />

          <div className="flex flex-col gap-2.5">
            <div>
              <h2 className="text-[14.5px] font-semibold text-black">
                Configured delivery methods
              </h2>
              <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                Global Cambodia shipping options managed by Root Admin and
                available to buyers across all Kova stores at checkout
              </p>
            </div>

            {methods.length === 0 ? (
              <SellerCard className="py-10 text-center flex flex-col items-center gap-3">
                <p className="text-[13.5px] text-[#767676]">
                  No platform shipping methods configured yet.
                </p>
                <SellerPrimaryButton onClick={openNewDrawer}>
                  <FigmaIcon name="plus" className="w-3.5 h-3.5" />
                  <span>Add Method</span>
                </SellerPrimaryButton>
              </SellerCard>
            ) : (
              <SellerTableFrame>
                <table>
                  <thead>
                    <tr>
                      <th>Carrier / Method</th>
                      <th>Calculation</th>
                      <th>Base Cost</th>
                      <th>Free Over</th>
                      <th>Est. Delivery</th>
                      <th>Status</th>
                      <th className="text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {methods.map((m) => (
                      <tr key={m.id}>
                        <td>
                          <p className="font-semibold text-black leading-snug">
                            {m.name}
                          </p>
                          {m.description && (
                            <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 line-clamp-1 max-w-[260px]">
                              {m.description}
                            </p>
                          )}
                        </td>
                        <td>
                          <TableBadgePill
                            label={m.calculation_type.replace('_', ' ')}
                            tone="neutral"
                          />
                        </td>
                        <td className="font-semibold text-[#ff6e20] tabular-nums whitespace-nowrap">
                          {m.calculation_type === 'free'
                            ? 'Free'
                            : `$${Number(m.base_cost).toFixed(2)}`}
                        </td>
                        <td className="text-[#555555] tabular-nums whitespace-nowrap">
                          {m.free_shipping_threshold
                            ? `$${Number(m.free_shipping_threshold).toFixed(0)}`
                            : '—'}
                        </td>
                        <td className="text-[#767676]">
                          {m.estimated_delivery_days || 'Standard delivery'}
                        </td>
                        <td>
                          <button
                            type="button"
                            disabled={togglingId === m.id}
                            onClick={() => void handleToggleActive(m)}
                            title="Toggle active status"
                            className="cursor-pointer disabled:opacity-60"
                          >
                            <SellerStatusBadge
                              label={m.is_active ? 'Active' : 'Paused'}
                            />
                          </button>
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditDrawer(m)}
                              title="Edit shipping method"
                              aria-label={`Edit ${m.name}`}
                              className="w-7 h-7 rounded-[8px] bg-[#ffefe6] hover:bg-[#ff6e20] border border-[#ffd8c2] hover:border-[#ff6e20] text-[#ff6e20] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteMethod(m.id)}
                              title="Delete shipping method"
                              aria-label={`Delete ${m.name}`}
                              className="w-7 h-7 rounded-[8px] bg-red-500/15 hover:bg-red-500 border border-red-300 hover:border-red-500 text-red-600 hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                            >
                              <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </SellerTableFrame>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div>
                <h2 className="text-[14.5px] font-semibold text-black">
                  Active shipments
                </h2>
                <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                  Live fulfillment and courier tracking across all official
                  stores
                </p>
              </div>

              <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
                <SelectDropdown
                  ariaLabel="Filter shipments by status"
                  value={statusFilter}
                  onChange={setStatusFilter}
                  options={SHIPMENT_FILTERS.map((f) => ({
                    value: f.id,
                    label: f.id === '' ? 'All statuses' : f.label,
                  }))}
                  className={TOOLBAR_SELECT_CLASS}
                />

                <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#ececec] focus-within:border-[#ff6e20] rounded-[10px] px-3 h-[34px] flex-1 sm:flex-none sm:w-[250px] min-w-0 transition-colors">
                  <FigmaIcon
                    name="search"
                    className="w-3.5 h-3.5 text-[#979797] shrink-0"
                  />
                  <input
                    type="text"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder="Search #order, tracking, store, buyer..."
                    className="flex-1 bg-transparent text-[12.5px] text-black placeholder:text-[#979797] outline-none min-w-0"
                  />
                </div>
              </div>
            </div>

            {shipments.length === 0 ? (
              <SellerCard className="py-10 text-center">
                <p className="text-[13px] text-[#767676]">
                  No matching shipments found.
                </p>
              </SellerCard>
            ) : (
              <SellerTableFrame>
                <table>
                  <thead>
                    <tr>
                      <th>Tracking #</th>
                      <th>Order #</th>
                      <th>Store</th>
                      <th>Recipient</th>
                      <th>Provider</th>
                      <th>Status</th>
                      <th className="text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shipments.map((ord) => (
                      <tr key={ord.id}>
                        <td className="font-mono text-[12px] font-medium text-black whitespace-nowrap">
                          {ord.tracking_number || 'Pending label'}
                        </td>
                        <td className="text-[#555555] whitespace-nowrap">
                          #{ord.order_number}
                        </td>
                        <td>
                          <span className="inline-flex items-center gap-1 font-medium text-black">
                            <span>{ord.store?.name || 'Kova Store'}</span>
                            {ord.store?.is_verified && (
                              <VerifiedBadge size="xs" />
                            )}
                          </span>
                        </td>
                        <td>
                          <p className="font-medium text-black leading-snug">
                            {ord.customer_name}
                          </p>
                          <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                            {ord.shipping_address?.province ||
                              ord.customer_phone}
                          </p>
                        </td>
                        <td className="text-[#555555]">
                          {ord.shipping_carrier ||
                            ord.shipping_method_name ||
                            '—'}
                        </td>
                        <td>
                          <SellerStatusBadge label={ord.status} />
                        </td>
                        <td className="text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openShipmentDrawer(ord)}
                            className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer"
                          >
                            Update
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </SellerTableFrame>
            )}
          </div>
        </div>
      </SkeletonReveal>

      <SlideOverDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        title={
          editing ? `Edit shipping · ${editing.name}` : 'Add shipping method'
        }
        subtitle="Configure platform-wide delivery options shown to buyers at checkout."
        footer={
          <SellerPrimaryButton
            type="submit"
            form="admin-shipping-form"
            disabled={saving}
          >
            {saving ? 'Saving...' : editing ? 'Save method' : 'Create method'}
          </SellerPrimaryButton>
        }
      >
        <form
          id="admin-shipping-form"
          onSubmit={handleSaveMethod}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Carrier / Method name
            </span>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. J&T Express Cambodia"
              className={FIELD_INPUT_CLASS}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Description (optional)
            </span>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="e.g. Doorstep delivery across Phnom Penh & 25 provinces"
              className={FIELD_INPUT_CLASS}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Rate calculation
            </span>
            <SelectDropdown
              ariaLabel="Rate calculation"
              value={calcType}
              onChange={(val) =>
                setCalcType(
                  val as
                    | 'fixed'
                    | 'weight_based'
                    | 'free'
                    | 'distance_based',
                )
              }
              options={[
                { value: 'fixed', label: 'Fixed rate' },
                { value: 'free', label: 'Free delivery' },
                { value: 'weight_based', label: 'Weight based' },
                { value: 'distance_based', label: 'Distance based' },
              ]}
              className={FIELD_INPUT_CLASS}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Base cost (USD)
              </span>
              <input
                type="number"
                step="0.01"
                min={0}
                disabled={calcType === 'free'}
                value={calcType === 'free' ? '0' : baseCost}
                onChange={(e) => setBaseCost(e.target.value)}
                className={`${FIELD_INPUT_CLASS} disabled:bg-[#f7f7f7]`}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Free over (USD)
              </span>
              <input
                type="number"
                step="0.01"
                min={0}
                disabled={calcType === 'free'}
                value={calcType === 'free' ? '' : freeThreshold}
                onChange={(e) => setFreeThreshold(e.target.value)}
                placeholder={calcType === 'free' ? 'Always free' : 'Optional'}
                className={`${FIELD_INPUT_CLASS} disabled:bg-[#f7f7f7]`}
              />
            </label>
          </div>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Estimated delivery time
            </span>
            <input
              type="text"
              value={estDays}
              onChange={(e) => setEstDays(e.target.value)}
              placeholder="e.g. Same-day Phnom Penh · 1-3 days provinces"
              className={FIELD_INPUT_CLASS}
            />
          </label>

          <label className="flex items-center gap-2.5 pt-1 cursor-pointer">
            <input
              type="checkbox"
              checked={isActive}
              onChange={(e) => setIsActive(e.target.checked)}
              className="w-4 h-4 accent-[#ff6e20]"
            />
            <span className="text-[13px] font-medium text-black">
              Active (visible at buyer checkout)
            </span>
          </label>
        </form>
      </SlideOverDrawer>

      <SlideOverDrawer
        open={Boolean(selectedShipment)}
        onClose={() => setSelectedShipment(null)}
        title={
          selectedShipment
            ? `Shipment · #${selectedShipment.order_number}`
            : 'Update shipment'
        }
        subtitle={
          selectedShipment
            ? `${selectedShipment.store?.name || 'Store'} → ${selectedShipment.customer_name}`
            : undefined
        }
        footer={
          <SellerPrimaryButton
            type="submit"
            form="admin-shipment-update-form"
            disabled={savingShipment}
          >
            {savingShipment ? 'Updating...' : 'Save shipment'}
          </SellerPrimaryButton>
        }
      >
        <form
          id="admin-shipment-update-form"
          onSubmit={handleSaveShipment}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Delivery status
            </span>
            <SelectDropdown
              ariaLabel="Delivery status"
              value={shipStatus}
              onChange={(val) =>
                setShipStatus(
                  val as 'processing' | 'shipped' | 'delivered' | 'completed',
                )
              }
              options={[
                { value: 'processing', label: 'Processing' },
                { value: 'shipped', label: 'Shipped (In transit)' },
                { value: 'delivered', label: 'Delivered' },
                { value: 'completed', label: 'Completed' },
              ]}
              className={FIELD_INPUT_CLASS}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Courier / Provider
            </span>
            <input
              type="text"
              value={shipCarrier}
              onChange={(e) => setShipCarrier(e.target.value)}
              placeholder="e.g. J&T Express Cambodia"
              className={FIELD_INPUT_CLASS}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Tracking number
            </span>
            <input
              type="text"
              value={shipTracking}
              onChange={(e) => setShipTracking(e.target.value)}
              placeholder="e.g. JT-KH-20260001"
              className={`${FIELD_INPUT_CLASS} font-mono`}
            />
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Notes (optional)
            </span>
            <textarea
              rows={3}
              value={shipNotes}
              onChange={(e) => setShipNotes(e.target.value)}
              placeholder="Dispatch or delivery note..."
              className={FIELD_TEXTAREA_CLASS}
            />
          </label>
        </form>
      </SlideOverDrawer>
    </div>
  );
}
