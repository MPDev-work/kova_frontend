import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  buildVariantKey,
  getColorSwatchHex,
  isColorAttributeName,
} from '../../data/productPresets';
import { validateUploadFile } from '../../utils/mediaUpload';
import { TableCheckbox } from '../DashboardPrimitives';
import { FigmaIcon } from '../FigmaIcon';
import {
  SellerCard,
  SellerFloatingBar,
  SellerStatusBadge,
  SellerTableFrame,
  SellerToolbarButton,
} from '../SellerUiPrimitives';

export interface SellerVariantAttributeDraft {
  name: string;
  values: string[];
}

export interface SellerVariantRowDraft {
  id?: number;
  key: string;
  name: string;
  sku: string;
  price: string;
  compare_at_price: string;
  stock_quantity: string;
  attributes: Record<string, string>;
  image_url: string | null;
  is_active: boolean;
}

const MAX_OPTION_GROUPS = 5;
const MAX_VARIANT_COMBINATIONS = 100;

function rebuildVariantsMatrix(
  nextAttributes: SellerVariantAttributeDraft[],
  currentVariants: SellerVariantRowDraft[],
  defaultPrice: string,
): { rows: SellerVariantRowDraft[]; truncated: boolean } {
  const validGroups = nextAttributes
    .slice(0, MAX_OPTION_GROUPS)
    .map((g) => ({
      name: g.name.trim(),
      values: g.values.map((v) => v.trim()).filter(Boolean),
    }))
    .filter((g) => g.name.length > 0 && g.values.length > 0);

  if (validGroups.length === 0) {
    return { rows: [], truncated: false };
  }

  const byKey = new Map<string, SellerVariantRowDraft>();
  const byName = new Map<string, SellerVariantRowDraft>();
  const primaryImages = new Map<string, string>();

  const primaryGroupName = validGroups[0].name;
  for (const row of currentVariants) {
    byKey.set(row.key, row);
    byName.set(row.name.trim().toLowerCase(), row);
    const primaryVal =
      row.attributes[primaryGroupName] ?? Object.values(row.attributes)[0];
    if (
      primaryVal &&
      row.image_url &&
      !primaryImages.has(primaryVal.toLowerCase())
    ) {
      primaryImages.set(primaryVal.toLowerCase(), row.image_url);
    }
  }

  let combinations: Record<string, string>[] = [{}];
  let truncated = false;
  for (const group of validGroups) {
    const nextCombos: Record<string, string>[] = [];
    for (const prefix of combinations) {
      for (const val of group.values) {
        nextCombos.push({ ...prefix, [group.name]: val });
        if (nextCombos.length >= MAX_VARIANT_COMBINATIONS) {
          if (
            combinations.length * group.values.length >
            MAX_VARIANT_COMBINATIONS
          ) {
            truncated = true;
          }
          break;
        }
      }
      if (nextCombos.length >= MAX_VARIANT_COMBINATIONS) break;
    }
    combinations = nextCombos;
  }

  const fallbackPrice =
    Number(defaultPrice) > 0 ? String(Number(defaultPrice).toFixed(2)) : '';

  const rows = combinations.map((attrs) => {
    const key = buildVariantKey(attrs);
    const name = Object.values(attrs).join(' / ');
    const existing =
      byKey.get(key) ?? byName.get(name.trim().toLowerCase()) ?? null;
    const primaryVal = attrs[primaryGroupName] ?? '';
    const inheritedImage =
      existing?.image_url ?? primaryImages.get(primaryVal.toLowerCase()) ?? null;

    if (existing) {
      return {
        ...existing,
        key,
        name,
        attributes: attrs,
        image_url: inheritedImage,
      };
    }

    return {
      key,
      name,
      sku: '',
      price: fallbackPrice,
      compare_at_price: '',
      stock_quantity: '10',
      attributes: attrs,
      image_url: inheritedImage,
      is_active: true,
    };
  });

  return { rows, truncated };
}

interface PortalPopoverProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  children: ReactNode;
  minWidth?: number;
}

function PortalPopover({
  open,
  anchorEl,
  onClose,
  children,
  minWidth = 220,
}: PortalPopoverProps) {
  const menuRef = useRef<HTMLDivElement>(null);
  const [coords, setCoords] = useState<{ top: number; left: number }>({
    top: -9999,
    left: -9999,
  });

  const reposition = useCallback(() => {
    if (!anchorEl || !menuRef.current || typeof window === 'undefined') return;
    const rect = anchorEl.getBoundingClientRect();
    const menuEl = menuRef.current;
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gap = 6;
    const menuW = Math.max(minWidth, menuEl.offsetWidth);
    const menuH = menuEl.offsetHeight;

    const spaceBelow = vh - rect.bottom - gap - 8;
    const spaceAbove = rect.top - gap - 8;
    const openUp = spaceBelow < menuH && spaceAbove > spaceBelow;

    const top = openUp
      ? Math.max(8, rect.top - gap - menuH)
      : Math.max(8, Math.min(vh - menuH - 8, rect.bottom + gap));
    const left = Math.max(8, Math.min(vw - menuW - 8, rect.right - menuW));

    setCoords({ top, left });
  }, [anchorEl, minWidth]);

  useLayoutEffect(() => {
    if (!open) return;
    reposition();
  }, [open, reposition, children]);

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        menuRef.current &&
        !menuRef.current.contains(target) &&
        anchorEl &&
        !anchorEl.contains(target)
      ) {
        onClose();
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const handleScrollOrResize = () => reposition();

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKey);
    window.addEventListener('scroll', handleScrollOrResize, true);
    window.addEventListener('resize', handleScrollOrResize);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKey);
      window.removeEventListener('scroll', handleScrollOrResize, true);
      window.removeEventListener('resize', handleScrollOrResize);
    };
  }, [open, anchorEl, onClose, reposition]);

  if (!open || !anchorEl || typeof document === 'undefined') return null;

  return createPortal(
    <div
      ref={menuRef}
      style={{
        position: 'fixed',
        top: coords.top,
        left: coords.left,
        minWidth,
      }}
      className="kova-select-menu z-[80] p-1.5 flex flex-col gap-1 max-w-[290px]"
    >
      {children}
    </div>,
    document.body,
  );
}

interface SellerVariantBuilderProps {
  enabled: boolean;
  onToggleEnabled: (next: boolean) => void;
  attributes: SellerVariantAttributeDraft[];
  onChangeAttributes: (next: SellerVariantAttributeDraft[]) => void;
  variants: SellerVariantRowDraft[];
  onChangeVariants: (next: SellerVariantRowDraft[]) => void;
  productImages: { image_url: string; is_primary?: boolean }[];
  onUploadVariantImage: (file: File) => Promise<string | null>;
  basePrice: string;
  onShowToast: (msg: string) => void;
}

const KOVA_DRAG_IMAGE_MIME = 'application/x-kova-image-url';

export function SellerVariantBuilder({
  enabled,
  onToggleEnabled,
  attributes,
  onChangeAttributes,
  variants,
  onChangeVariants,
  productImages,
  onUploadVariantImage,
  basePrice,
  onShowToast,
}: SellerVariantBuilderProps) {
  const [chipInputs, setChipInputs] = useState<Record<number, string>>({});
  const [editingChip, setEditingChip] = useState<{
    groupIdx: number;
    valueIdx: number;
    draft: string;
  } | null>(null);
  const [selectedKeys, setSelectedKeys] = useState<string[]>([]);
  const [bulkPrice, setBulkPrice] = useState('');
  const [bulkCompareAt, setBulkCompareAt] = useState('');
  const [bulkStock, setBulkStock] = useState('');

  const [uploadingRowKey, setUploadingRowKey] = useState<string | null>(null);
  const [draggingRowKey, setDraggingRowKey] = useState<string | null>(null);

  const [openGroupMenu, setOpenGroupMenu] = useState<{
    idx: number;
    anchor: HTMLElement;
  } | null>(null);

  const [openRowMenu, setOpenRowMenu] = useState<{
    key: string;
    anchor: HTMLElement;
    showGallery: boolean;
  } | null>(null);

  const rowFileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const cardHostRef = useRef<HTMLDivElement | null>(null);
  const [floatingBounds, setFloatingBounds] = useState<{
    left: number;
    width: number;
  } | null>(null);

  const validSelectedKeys = useMemo(() => {
    const existing = new Set(variants.map((v) => v.key));
    return selectedKeys.filter((k) => existing.has(k));
  }, [selectedKeys, variants]);

  const hasSelected = validSelectedKeys.length > 0;
  useLayoutEffect(() => {
    if (!hasSelected) return;
    const updateBounds = () => {
      const rect = cardHostRef.current?.getBoundingClientRect();
      if (!rect) return;
      setFloatingBounds((prev) =>
        prev &&
        Math.abs(prev.left - rect.left) <= 0.5 &&
        Math.abs(prev.width - rect.width) <= 0.5
          ? prev
          : { left: rect.left, width: rect.width },
      );
    };
    updateBounds();
    const rafId = window.requestAnimationFrame(updateBounds);
    const observer =
      typeof ResizeObserver !== 'undefined'
        ? new ResizeObserver(updateBounds)
        : null;
    if (observer && cardHostRef.current) {
      observer.observe(cardHostRef.current);
    }
    window.addEventListener('resize', updateBounds);
    return () => {
      window.cancelAnimationFrame(rafId);
      observer?.disconnect();
      window.removeEventListener('resize', updateBounds);
    };
  }, [hasSelected]);

  const allSelected =
    variants.length > 0 &&
    variants.every((v) => validSelectedKeys.includes(v.key));

  const syncMatrix = (
    nextAttrs: SellerVariantAttributeDraft[],
    sourceVariants: SellerVariantRowDraft[] = variants,
  ) => {
    onChangeAttributes(nextAttrs);
    const { rows, truncated } = rebuildVariantsMatrix(
      nextAttrs,
      sourceVariants,
      basePrice,
    );
    onChangeVariants(rows);
    if (truncated) {
      onShowToast(
        `Showing the first ${MAX_VARIANT_COMBINATIONS} variant combinations (maximum allowed).`,
      );
    }
  };

  const handleAddOptionGroup = () => {
    if (!enabled || attributes.length === 0) {
      onToggleEnabled(true);
      syncMatrix([{ name: '', values: [] }]);
      return;
    }
    if (attributes.length >= MAX_OPTION_GROUPS) return;
    syncMatrix([...attributes, { name: '', values: [] }]);
  };

  const handleGroupNameChange = (idx: number, nextName: string) => {
    const next = attributes.map((g, i) =>
      i === idx ? { ...g, name: nextName } : g,
    );
    syncMatrix(next);
  };

  const addOptionValue = (idx: number, rawValue: string) => {
    const parts = rawValue
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const next = attributes.map((g, i) => {
      if (i !== idx) return g;
      const existingLower = new Set(g.values.map((v) => v.toLowerCase()));
      const merged = [...g.values];
      for (const part of parts) {
        if (!existingLower.has(part.toLowerCase()) && merged.length < 30) {
          existingLower.add(part.toLowerCase());
          merged.push(part);
        }
      }
      return { ...g, values: merged };
    });

    setChipInputs((prev) => ({ ...prev, [idx]: '' }));
    syncMatrix(next);
  };

  const removeOptionValue = (idx: number, valueToRemove: string) => {
    setEditingChip((prev) => (prev?.groupIdx === idx ? null : prev));
    const next = attributes.map((g, i) =>
      i === idx
        ? {
            ...g,
            values: g.values.filter(
              (v) => v.toLowerCase() !== valueToRemove.toLowerCase(),
            ),
          }
        : g,
    );
    syncMatrix(next);
  };

  const commitEditChip = () => {
    if (!editingChip) return;
    const { groupIdx, valueIdx, draft } = editingChip;
    const group = attributes[groupIdx];
    if (!group) {
      setEditingChip(null);
      return;
    }
    const oldValue = group.values[valueIdx];
    const trimmed = draft.trim();
    setEditingChip(null);

    if (!oldValue || !trimmed || trimmed === oldValue) return;

    const hasDuplicate = group.values.some(
      (v, i) => i !== valueIdx && v.toLowerCase() === trimmed.toLowerCase(),
    );
    if (hasDuplicate) {
      onShowToast(`"${trimmed}" already exists in ${group.name || 'this option'}.`);
      return;
    }

    const groupName = group.name.trim();
    const nextAttributes = attributes.map((g, i) =>
      i === groupIdx
        ? {
            ...g,
            values: g.values.map((v, vi) => (vi === valueIdx ? trimmed : v)),
          }
        : g,
    );

    const keyRenameMap = new Map<string, string>();
    const migratedVariants = variants.map((row) => {
      const currentAttrVal = groupName ? row.attributes[groupName] : undefined;
      if (
        !currentAttrVal ||
        currentAttrVal.toLowerCase() !== oldValue.toLowerCase()
      ) {
        return row;
      }
      const nextRowAttrs = { ...row.attributes, [groupName]: trimmed };
      const nextKey = buildVariantKey(nextRowAttrs);
      const nextName = Object.values(nextRowAttrs).join(' / ');
      keyRenameMap.set(row.key, nextKey);
      return {
        ...row,
        key: nextKey,
        name: nextName,
        attributes: nextRowAttrs,
      };
    });

    if (keyRenameMap.size > 0) {
      setSelectedKeys((prev) =>
        prev.map((k) => keyRenameMap.get(k) ?? k),
      );
    }

    syncMatrix(nextAttributes, migratedVariants);
  };

  const clearGroupValues = (idx: number) => {
    setEditingChip((prev) => (prev?.groupIdx === idx ? null : prev));
    const next = attributes.map((g, i) => (i === idx ? { ...g, values: [] } : g));
    syncMatrix(next);
    setOpenGroupMenu(null);
  };

  const removeGroup = (idx: number) => {
    setOpenGroupMenu(null);
    const next = attributes.filter((_, i) => i !== idx);
    if (next.length === 0) {
      onChangeAttributes([]);
      onChangeVariants([]);
      onToggleEnabled(false);
      setSelectedKeys([]);
      return;
    }
    syncMatrix(next);
  };

  const primaryGroupName = attributes[0]?.name.trim() || '';

  const assignImageToRow = (rowKey: string, imageUrl: string | null) => {
    const targetRow = variants.find((r) => r.key === rowKey);
    const targetPrimaryVal =
      targetRow && primaryGroupName
        ? targetRow.attributes[primaryGroupName]?.toLowerCase()
        : null;

    onChangeVariants(
      variants.map((row) => {
        if (row.key === rowKey) {
          return { ...row, image_url: imageUrl };
        }
        // Auto-populate siblings sharing the same primary option value when they have no photo yet
        if (
          imageUrl &&
          targetPrimaryVal &&
          row.attributes[primaryGroupName]?.toLowerCase() === targetPrimaryVal &&
          !row.image_url
        ) {
          return { ...row, image_url: imageUrl };
        }
        return row;
      }),
    );
  };

  const applyPhotoToAllPrimarySiblings = (row: SellerVariantRowDraft) => {
    if (!row.image_url || !primaryGroupName) return;
    const primaryVal = row.attributes[primaryGroupName];
    if (!primaryVal) return;
    onChangeVariants(
      variants.map((item) =>
        item.attributes[primaryGroupName]?.toLowerCase() ===
        primaryVal.toLowerCase()
          ? { ...item, image_url: row.image_url }
          : item,
      ),
    );
    onShowToast(`Applied photo to all ${primaryVal} variants.`);
  };

  const handleUploadForRow = async (rowKey: string, file: File) => {
    const err = validateUploadFile(file, 'image');
    if (err) {
      onShowToast(err);
      return;
    }
    setUploadingRowKey(rowKey);
    try {
      const uploadedUrl = await onUploadVariantImage(file);
      if (uploadedUrl) {
        assignImageToRow(rowKey, uploadedUrl);
      }
    } finally {
      setUploadingRowKey(null);
    }
  };

  const handleDropForRow = (
    rowKey: string,
    e: React.DragEvent<HTMLElement>,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingRowKey(null);

    const draggedGalleryUrl = e.dataTransfer.getData(KOVA_DRAG_IMAGE_MIME);
    if (draggedGalleryUrl) {
      assignImageToRow(rowKey, draggedGalleryUrl);
      onShowToast('Assigned photo to variant.');
      return;
    }

    if (uploadingRowKey === rowKey) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleUploadForRow(rowKey, file);
    }
  };

  const updateVariantField = (
    key: string,
    patch: Partial<SellerVariantRowDraft>,
  ) => {
    onChangeVariants(
      variants.map((row) => (row.key === key ? { ...row, ...patch } : row)),
    );
  };

  const toggleSelectAll = () => {
    if (allSelected) {
      setSelectedKeys([]);
    } else {
      setSelectedKeys(variants.map((v) => v.key));
    }
  };

  const toggleSelectRow = (key: string) => {
    setSelectedKeys((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    );
  };

  const handleApplyBulkToSelected = () => {
    if (validSelectedKeys.length === 0) return;
    if (
      bulkPrice.trim() === '' &&
      bulkCompareAt.trim() === '' &&
      bulkStock.trim() === ''
    ) {
      onShowToast('Enter a price, compare price, or stock value to apply.');
      return;
    }
    if (bulkPrice.trim() !== '') {
      const p = Number(bulkPrice);
      if (!Number.isFinite(p) || p <= 0) {
        onShowToast('Bulk price must be greater than $0.00.');
        return;
      }
    }
    if (bulkCompareAt.trim() !== '') {
      const c = Number(bulkCompareAt);
      if (!Number.isFinite(c) || c <= 0) {
        onShowToast('Bulk compare price must be greater than $0.00.');
        return;
      }
    }
    if (bulkStock.trim() !== '') {
      const s = Number(bulkStock);
      if (!Number.isFinite(s) || !Number.isInteger(s) || s < 0) {
        onShowToast('Bulk stock must be a non-negative whole number.');
        return;
      }
    }

    const selectedSet = new Set(validSelectedKeys);
    onChangeVariants(
      variants.map((row) =>
        selectedSet.has(row.key)
          ? {
              ...row,
              price: bulkPrice.trim() !== '' ? bulkPrice.trim() : row.price,
              compare_at_price:
                bulkCompareAt.trim() !== ''
                  ? bulkCompareAt.trim()
                  : row.compare_at_price,
              stock_quantity:
                bulkStock.trim() !== '' ? bulkStock.trim() : row.stock_quantity,
            }
          : row,
      ),
    );
    onShowToast(`Updated ${validSelectedKeys.length} selected variant(s).`);
  };

  const handleBulkToggleSelectedActive = (nextActive: boolean) => {
    if (validSelectedKeys.length === 0) return;
    const selectedSet = new Set(validSelectedKeys);
    onChangeVariants(
      variants.map((row) =>
        selectedSet.has(row.key) ? { ...row, is_active: nextActive } : row,
      ),
    );
  };

  const activeGroupMenuData =
    openGroupMenu !== null ? attributes[openGroupMenu.idx] ?? null : null;

  const activeRowMenuData = useMemo(
    () =>
      openRowMenu ? variants.find((v) => v.key === openRowMenu.key) ?? null : null,
    [openRowMenu, variants],
  );

  return (
    <div ref={cardHostRef}>
      <SellerCard padding="none" className="overflow-hidden flex flex-col">
        <div className="p-4 sm:p-5 flex flex-col gap-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <h2 className="text-[15px] font-semibold text-[#111111]">
                Variants
              </h2>
              {enabled && variants.length > 0 && (
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#ffefe6] text-[#ff6e20] tabular-nums">
                  {variants.length}
                </span>
              )}
            </div>
            <button
              type="button"
              disabled={enabled && attributes.length >= MAX_OPTION_GROUPS}
              title={
                enabled && attributes.length >= MAX_OPTION_GROUPS
                  ? `Maximum ${MAX_OPTION_GROUPS} option groups`
                  : 'Add option group'
              }
              onClick={handleAddOptionGroup}
              className="inline-flex items-center gap-1.5 text-[12px] font-semibold tracking-[0.03em] uppercase text-[#ff6e20] hover:text-[#e85d12] disabled:opacity-40 disabled:cursor-not-allowed transition-colors cursor-pointer"
            >
              <FigmaIcon name="plus" className="w-3.5 h-3.5" />
              <span>Add option</span>
            </button>
          </div>

          {!enabled ? (
            <p className="text-[12.5px] text-[#71717A]">
              Click{' '}
              <span className="font-semibold text-[#ff6e20]">+ Add option</span>{' '}
              to add options like Color, Size, RAM, or Storage with individual
              prices, photos, and stock.
            </p>
          ) : (
            <div className="flex flex-col gap-2">
            <span className="text-[12.5px] font-medium text-[#71717A]">
              Variant name
            </span>

            {attributes.map((group, idx) => {
              const showColorDots = isColorAttributeName(group.name);
              const isMenuOpen = openGroupMenu?.idx === idx;

              return (
                <div key={idx} className="flex items-stretch gap-2">
                  <div className="kova-chip-bar flex-1 min-w-0 min-h-[42px] rounded-[10px] px-3 py-1.5 flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      maxLength={60}
                      value={group.name}
                      onChange={(e) =>
                        handleGroupNameChange(idx, e.target.value)
                      }
                      aria-label={`Variant option ${idx + 1} name`}
                      placeholder={
                        idx === 0
                          ? 'e.g. Color'
                          : idx === 1
                            ? 'e.g. Storage'
                            : 'Option name'
                      }
                      className="kova-inline-input w-[88px] sm:w-[110px] shrink-0 bg-transparent border-0 text-[13px] font-semibold text-[#111111] outline-none"
                    />
                    <span
                      aria-hidden="true"
                      className="h-4 w-px bg-[#E6E6E8] shrink-0"
                    />
                    {group.values.map((val, valIdx) => {
                      const hex = showColorDots ? getColorSwatchHex(val) : null;
                      const isEditingThis =
                        editingChip?.groupIdx === idx &&
                        editingChip?.valueIdx === valIdx;
                      return (
                        <span
                          key={`${val}-${valIdx}`}
                          onDoubleClick={() => {
                            if (!isEditingThis) {
                              setEditingChip({
                                groupIdx: idx,
                                valueIdx: valIdx,
                                draft: val,
                              });
                            }
                          }}
                          title="Double-click to edit"
                          className={`inline-flex items-center gap-1.5 bg-[#F4F4F5] border rounded-full pl-2.5 pr-1.5 py-0.5 text-[12px] font-medium text-[#111111] ${
                            isEditingThis
                              ? 'border-[#ff6e20] ring-2 ring-[#ff6e20]/20'
                              : 'border-[#EAEAEA] cursor-text'
                          }`}
                        >
                          {hex && (
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                          )}
                          {isEditingThis ? (
                            <input
                              type="text"
                              autoFocus
                              maxLength={60}
                              value={editingChip.draft}
                              onChange={(e) =>
                                setEditingChip((prev) =>
                                  prev ? { ...prev, draft: e.target.value } : null,
                                )
                              }
                              onBlur={commitEditChip}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  commitEditChip();
                                } else if (e.key === 'Escape') {
                                  e.preventDefault();
                                  setEditingChip(null);
                                }
                              }}
                              aria-label={`Edit ${val}`}
                              style={{
                                width: `${Math.max(4, editingChip.draft.length + 1)}ch`,
                              }}
                              className="kova-inline-input bg-transparent border-0 text-[12px] font-medium text-[#111111] outline-none max-w-[180px]"
                            />
                          ) : (
                            <span>{val}</span>
                          )}
                          <button
                            type="button"
                            aria-label={`Remove ${val}`}
                            onClick={() => removeOptionValue(idx, val)}
                            className="text-[#8a8a8a] hover:text-[#e5322d] cursor-pointer"
                          >
                            <FigmaIcon name="x" className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                    <input
                      type="text"
                      value={chipInputs[idx] ?? ''}
                      onChange={(e) =>
                        setChipInputs((prev) => ({
                          ...prev,
                          [idx]: e.target.value,
                        }))
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          addOptionValue(idx, chipInputs[idx] ?? '');
                        } else if (
                          e.key === 'Backspace' &&
                          !(chipInputs[idx] ?? '') &&
                          group.values.length > 0
                        ) {
                          e.preventDefault();
                          removeOptionValue(
                            idx,
                            group.values[group.values.length - 1],
                          );
                        }
                      }}
                      placeholder="Type value & press Enter..."
                      className="kova-inline-input flex-1 min-w-[120px] bg-transparent border-0 text-[12.5px] outline-none"
                    />
                  </div>

                  <button
                    type="button"
                    aria-label={`Options for ${group.name || `Option ${idx + 1}`}`}
                    aria-expanded={isMenuOpen}
                    onClick={(e) => {
                      const el = e.currentTarget;
                      setOpenRowMenu(null);
                      setOpenGroupMenu((prev) =>
                        prev?.idx === idx ? null : { idx, anchor: el },
                      );
                    }}
                    className="kova-seller-toolbar-btn w-[40px] min-h-[42px] shrink-0 rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] flex items-center justify-center text-[#52525B] cursor-pointer transition-colors"
                  >
                    <FigmaIcon name="more-vertical" className="w-4 h-4" />
                  </button>
                </div>
              );
            })}
            </div>
          )}
        </div>

        {enabled &&
          validSelectedKeys.length > 0 &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              style={
                floatingBounds
                  ? {
                      left: `${floatingBounds.left}px`,
                      width: `${floatingBounds.width}px`,
                    }
                  : { left: 0, right: 0 }
              }
              className="fixed bottom-[20px] z-[70] pointer-events-none flex justify-center px-3"
            >
              <SellerFloatingBar
                count={validSelectedKeys.length}
                label="Selected"
                clearPosition="left"
                nowrap
                onClear={() => setSelectedKeys([])}
                className="!static !mx-0 shrink-0 pointer-events-auto"
              >
                <input
                  type="number"
                  step="0.01"
                  min={0.01}
                  value={bulkPrice}
                  onChange={(e) => setBulkPrice(e.target.value)}
                  placeholder="Price ($)"
                  aria-label="Bulk variant price"
                  className="h-[30px] w-[92px] shrink-0 rounded-[10px] border border-[#E6E6E8] bg-white px-2.5 text-[12px] outline-none focus:border-[#ff6e20]"
                />
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={bulkCompareAt}
                  onChange={(e) => setBulkCompareAt(e.target.value)}
                  placeholder="Compare ($)"
                  aria-label="Bulk variant compare price"
                  className="h-[30px] w-[116px] shrink-0 rounded-[10px] border border-[#E6E6E8] bg-white px-2.5 text-[12px] outline-none focus:border-[#ff6e20]"
                />
                <input
                  type="number"
                  min={0}
                  value={bulkStock}
                  onChange={(e) => setBulkStock(e.target.value)}
                  placeholder="Stock"
                  aria-label="Bulk variant stock"
                  className="h-[30px] w-[78px] shrink-0 rounded-[10px] border border-[#E6E6E8] bg-white px-2.5 text-[12px] outline-none focus:border-[#ff6e20]"
                />
                <button
                  type="button"
                  onClick={handleApplyBulkToSelected}
                  className="h-[30px] px-3 shrink-0 rounded-[10px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12px] font-semibold transition-colors cursor-pointer"
                >
                  Apply
                </button>
                <SellerToolbarButton
                  type="button"
                  onClick={() => handleBulkToggleSelectedActive(true)}
                  className="!h-[30px] !px-2.5 !text-[12px] shrink-0"
                >
                  Enable
                </SellerToolbarButton>
                <SellerToolbarButton
                  type="button"
                  onClick={() => handleBulkToggleSelectedActive(false)}
                  className="!h-[30px] !px-2.5 !text-[12px] shrink-0"
                >
                  Disable
                </SellerToolbarButton>
              </SellerFloatingBar>
            </div>,
            document.body,
          )}

        {enabled && variants.length > 0 && (
          <>
            <div className="hidden md:block">
              <SellerTableFrame className="kova-flush-table border-t border-[#EAEAEA]">
                  <table>
                    <thead>
                      <tr>
                        <th className="w-11 !pr-2">
                          <TableCheckbox
                            checked={allSelected}
                            onChange={toggleSelectAll}
                            ariaLabel="Select all variants"
                          />
                        </th>
                        <th>Variants</th>
                        <th className="w-[126px]">Price</th>
                        <th className="w-[116px]">Compare</th>
                        <th className="w-[88px]">Stock</th>
                        <th className="w-[132px]">SKU</th>
                        <th className="w-[104px]">Status</th>
                        <th className="w-[62px] text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {variants.map((row) => {
                        const isChecked = validSelectedKeys.includes(row.key);
                        const isUploading = uploadingRowKey === row.key;
                        const isDragging = draggingRowKey === row.key;
                        const primaryVal = primaryGroupName
                          ? row.attributes[primaryGroupName]
                          : undefined;
                        const hex =
                          primaryVal && isColorAttributeName(primaryGroupName)
                            ? getColorSwatchHex(primaryVal)
                            : null;
                        const stockNum = Number(row.stock_quantity) || 0;
                        const statusLabel = !row.is_active
                          ? 'Hidden'
                          : stockNum === 0
                            ? 'Out of Stock'
                            : 'Active';
                        const statusTone = !row.is_active
                          ? 'neutral'
                          : stockNum === 0
                            ? 'red'
                            : 'indigo';

                        return (
                          <tr
                            key={row.key}
                            className={`${isChecked ? 'kova-table-row-selected' : ''} ${
                              !row.is_active ? 'opacity-65' : ''
                            }`}
                          >
                            <td className="w-11 !pr-2">
                              <TableCheckbox
                                checked={isChecked}
                                onChange={() => toggleSelectRow(row.key)}
                                ariaLabel={`Select ${row.name}`}
                              />
                            </td>

                            <td className="min-w-[190px]">
                              <div className="flex items-center gap-3 min-w-0">
                                <label
                                  onDragOver={(e) => {
                                    e.preventDefault();
                                    e.dataTransfer.dropEffect = 'copy';
                                    if (draggingRowKey !== row.key) {
                                      setDraggingRowKey(row.key);
                                    }
                                  }}
                                  onDragLeave={(e) => {
                                    if (
                                      !e.currentTarget.contains(
                                        e.relatedTarget as Node | null,
                                      )
                                    ) {
                                      setDraggingRowKey((prev) =>
                                        prev === row.key ? null : prev,
                                      );
                                    }
                                  }}
                                  onDrop={(e) => handleDropForRow(row.key, e)}
                                  title="Click or drop photo"
                                  className={`relative w-9 h-9 rounded-[10px] shrink-0 overflow-hidden flex items-center justify-center cursor-pointer transition-all ${
                                    row.image_url
                                      ? 'border border-[#ececec] bg-white group'
                                      : isDragging
                                        ? 'border border-dashed border-[#ff6e20] bg-[#ffefe6]'
                                        : 'border border-dashed border-[#d4d4d8] bg-[#fafafa] hover:border-[#ff6e20]'
                                  }`}
                                >
                                  {row.image_url ? (
                                    <>
                                      <img
                                        src={row.image_url}
                                        alt={row.name}
                                        className="w-full h-full object-cover"
                                      />
                                      <span
                                        className={`absolute inset-0 flex items-center justify-center transition-opacity ${
                                          isUploading || isDragging
                                            ? 'bg-black/60 opacity-100'
                                            : 'bg-black/45 opacity-0 group-hover:opacity-100'
                                        }`}
                                      >
                                        <FigmaIcon
                                          name="upload"
                                          className="w-3.5 h-3.5 text-white"
                                        />
                                      </span>
                                    </>
                                  ) : (
                                    <FigmaIcon
                                      name="image-plus"
                                      className={`w-4 h-4 ${
                                        isUploading || isDragging
                                          ? 'text-[#ff6e20]'
                                          : 'text-[#8a8a8a]'
                                      }`}
                                    />
                                  )}
                                  <input
                                    ref={(el) => {
                                      rowFileInputRefs.current[row.key] = el;
                                    }}
                                    type="file"
                                    accept="image/*"
                                    disabled={isUploading}
                                    onChange={(e) => {
                                      const f = e.target.files?.[0];
                                      e.target.value = '';
                                      if (f) void handleUploadForRow(row.key, f);
                                    }}
                                    className="hidden"
                                  />
                                </label>

                                <div className="flex items-center gap-1.5 min-w-0">
                                  {hex && (
                                    <span
                                      className="w-2.5 h-2.5 rounded-full border border-black/15 shrink-0"
                                      style={{ backgroundColor: hex }}
                                    />
                                  )}
                                  <span className="font-medium text-[#111111] truncate">
                                    {row.name}
                                  </span>
                                </div>
                              </div>
                            </td>

                            <td className="kova-cell-editable">
                              <div className="flex items-center h-[44px] px-3 gap-1">
                                <span className="text-[12.5px] text-[#8a8a8a] select-none">
                                  $
                                </span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min={0.01}
                                  value={row.price}
                                  onChange={(e) =>
                                    updateVariantField(row.key, {
                                      price: e.target.value,
                                    })
                                  }
                                  placeholder="0.00"
                                  aria-label={`Price for ${row.name}`}
                                  className="kova-inline-input w-full h-full bg-transparent border-0 text-[13px] font-medium tabular-nums outline-none"
                                />
                              </div>
                            </td>

                            <td className="kova-cell-editable">
                              <div className="flex items-center h-[44px] px-3 gap-1">
                                <span className="text-[12.5px] text-[#8a8a8a] select-none">
                                  $
                                </span>
                                <input
                                  type="number"
                                  step="0.01"
                                  min={0}
                                  value={row.compare_at_price}
                                  onChange={(e) =>
                                    updateVariantField(row.key, {
                                      compare_at_price: e.target.value,
                                    })
                                  }
                                  placeholder="0.00"
                                  aria-label={`Compare price for ${row.name}`}
                                  className="kova-inline-input w-full h-full bg-transparent border-0 text-[13px] tabular-nums outline-none"
                                />
                              </div>
                            </td>

                            <td className="kova-cell-editable">
                              <input
                                type="number"
                                min={0}
                                value={row.stock_quantity}
                                onChange={(e) =>
                                  updateVariantField(row.key, {
                                    stock_quantity: e.target.value,
                                  })
                                }
                                placeholder="0"
                                aria-label={`Stock for ${row.name}`}
                                className="kova-inline-input w-full h-[44px] px-3 bg-transparent border-0 text-[13px] font-medium tabular-nums outline-none"
                              />
                            </td>

                            <td className="kova-cell-editable">
                              <input
                                type="text"
                                value={row.sku}
                                onChange={(e) =>
                                  updateVariantField(row.key, {
                                    sku: e.target.value,
                                  })
                                }
                                placeholder="Auto"
                                aria-label={`SKU for ${row.name}`}
                                className="kova-inline-input w-full h-[44px] px-3 bg-transparent border-0 text-[12px] font-mono outline-none"
                              />
                            </td>

                            <td>
                              <button
                                type="button"
                                onClick={() =>
                                  updateVariantField(row.key, {
                                    is_active: !row.is_active,
                                  })
                                }
                                title="Click to toggle active / hidden"
                                className="cursor-pointer"
                              >
                                <SellerStatusBadge
                                  label={statusLabel}
                                  tone={statusTone}
                                />
                              </button>
                            </td>

                            <td className="text-right">
                              <button
                                type="button"
                                aria-label={`Actions for ${row.name}`}
                                onClick={(e) => {
                                  const el = e.currentTarget;
                                  setOpenGroupMenu(null);
                                  setOpenRowMenu((prev) =>
                                    prev?.key === row.key
                                      ? null
                                      : {
                                          key: row.key,
                                          anchor: el,
                                          showGallery: false,
                                        },
                                  );
                                }}
                                className="w-8 h-8 rounded-[8px] inline-flex items-center justify-center text-[#555555] hover:text-[#111111] hover:bg-[#f7f7f7] transition-colors cursor-pointer"
                              >
                                <FigmaIcon
                                  name="more-vertical"
                                  className="w-4 h-4"
                                />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </SellerTableFrame>
              </div>

              <div className="flex flex-col gap-2.5 px-4 pb-4 md:hidden">
                {variants.map((row) => {
                  const isUploading = uploadingRowKey === row.key;
                  const stockNum = Number(row.stock_quantity) || 0;
                  const statusLabel = !row.is_active
                    ? 'Hidden'
                    : stockNum === 0
                      ? 'Out of Stock'
                      : 'Active';
                  const statusTone = !row.is_active
                    ? 'neutral'
                    : stockNum === 0
                      ? 'red'
                      : 'indigo';

                  return (
                    <div
                      key={row.key}
                      className={`border border-[#EAEAEA] rounded-[14px] p-3 bg-white flex flex-col gap-2.5 ${
                        !row.is_active ? 'opacity-65' : ''
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <label className="relative w-9 h-9 rounded-[10px] border border-[#ececec] bg-[#fafafa] overflow-hidden shrink-0 flex items-center justify-center cursor-pointer">
                            {row.image_url ? (
                              <img
                                src={row.image_url}
                                alt={row.name}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <FigmaIcon
                                name="image-plus"
                                className="w-4 h-4 text-[#8a8a8a]"
                              />
                            )}
                            <input
                              type="file"
                              accept="image/*"
                              disabled={isUploading}
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                e.target.value = '';
                                if (f) void handleUploadForRow(row.key, f);
                              }}
                              className="hidden"
                            />
                          </label>
                          <span className="font-semibold text-[13px] text-[#111111] truncate">
                            {row.name}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            updateVariantField(row.key, {
                              is_active: !row.is_active,
                            })
                          }
                          className="cursor-pointer shrink-0"
                        >
                          <SellerStatusBadge
                            label={statusLabel}
                            tone={statusTone}
                          />
                        </button>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-[#767676]">
                            Price ($)
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min={0.01}
                            value={row.price}
                            onChange={(e) =>
                              updateVariantField(row.key, {
                                price: e.target.value,
                              })
                            }
                            placeholder="0.00"
                            className="h-[34px] border border-[#ececec] rounded-[8px] px-2.5 text-[12.5px] outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-[#767676]">
                            Compare ($)
                          </span>
                          <input
                            type="number"
                            step="0.01"
                            min={0}
                            value={row.compare_at_price}
                            onChange={(e) =>
                              updateVariantField(row.key, {
                                compare_at_price: e.target.value,
                              })
                            }
                            placeholder="0.00"
                            className="h-[34px] border border-[#ececec] rounded-[8px] px-2.5 text-[12.5px] outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-[#767676]">
                            Stock
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={row.stock_quantity}
                            onChange={(e) =>
                              updateVariantField(row.key, {
                                stock_quantity: e.target.value,
                              })
                            }
                            className="h-[34px] border border-[#ececec] rounded-[8px] px-2.5 text-[12.5px] outline-none"
                          />
                        </label>
                        <label className="flex flex-col gap-1">
                          <span className="text-[11px] text-[#767676]">
                            SKU
                          </span>
                          <input
                            type="text"
                            value={row.sku}
                            onChange={(e) =>
                              updateVariantField(row.key, { sku: e.target.value })
                            }
                            placeholder="Auto"
                            className="h-[34px] border border-[#ececec] rounded-[8px] px-2.5 text-[12px] font-mono outline-none"
                          />
                        </label>
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}

      <PortalPopover
        open={Boolean(openGroupMenu && activeGroupMenuData)}
        anchorEl={openGroupMenu?.anchor ?? null}
        onClose={() => setOpenGroupMenu(null)}
        minWidth={190}
      >
        {openGroupMenu !== null && activeGroupMenuData && (
          <>
            <button
              type="button"
              onClick={() => clearGroupValues(openGroupMenu.idx)}
              className="kova-select-option w-full text-left px-3 py-2 rounded-[8px] text-[12.5px] font-medium cursor-pointer"
            >
              Clear values
            </button>
            <button
              type="button"
              onClick={() => removeGroup(openGroupMenu.idx)}
              className="kova-select-option w-full text-left px-3 py-2 rounded-[8px] text-[12.5px] font-medium !text-[#e5322d] cursor-pointer"
            >
              Remove option
            </button>
          </>
        )}
      </PortalPopover>

      <PortalPopover
        open={Boolean(openRowMenu && activeRowMenuData)}
        anchorEl={openRowMenu?.anchor ?? null}
        onClose={() => setOpenRowMenu(null)}
        minWidth={220}
      >
        {openRowMenu && activeRowMenuData && (
          <>
            <button
              type="button"
              onClick={() => {
                const targetInput =
                  rowFileInputRefs.current[activeRowMenuData.key];
                setOpenRowMenu(null);
                targetInput?.click();
              }}
              className="kova-select-option w-full text-left px-3 py-2 rounded-[8px] text-[12.5px] font-medium flex items-center gap-2 cursor-pointer"
            >
              <FigmaIcon name="upload" className="w-3.5 h-3.5" />
              <span>Upload photo</span>
            </button>

            {productImages.length > 0 && (
              <button
                type="button"
                onClick={() =>
                  setOpenRowMenu((prev) =>
                    prev ? { ...prev, showGallery: !prev.showGallery } : null,
                  )
                }
                className="kova-select-option w-full text-left px-3 py-2 rounded-[8px] text-[12.5px] font-medium flex items-center gap-2 cursor-pointer"
              >
                <FigmaIcon name="image" className="w-3.5 h-3.5" />
                <span>Pick from gallery</span>
              </button>
            )}

            {openRowMenu.showGallery && productImages.length > 0 && (
              <div className="px-2.5 py-2 border-y border-[#f1f1f1] flex flex-wrap gap-1.5">
                {productImages.map((img, pIdx) => (
                  <button
                    key={`${img.image_url}-${pIdx}`}
                    type="button"
                    onClick={() => {
                      assignImageToRow(activeRowMenuData.key, img.image_url);
                      setOpenRowMenu(null);
                    }}
                    className={`w-9 h-9 rounded-[8px] overflow-hidden border-2 cursor-pointer ${
                      activeRowMenuData.image_url === img.image_url
                        ? 'border-[#ff6e20]'
                        : 'border-transparent hover:border-[#ff6e20]/60'
                    }`}
                  >
                    <img
                      src={img.image_url}
                      alt=""
                      className="w-full h-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}

            {activeRowMenuData.image_url &&
              primaryGroupName &&
              activeRowMenuData.attributes[primaryGroupName] && (
                <button
                  type="button"
                  onClick={() => {
                    applyPhotoToAllPrimarySiblings(activeRowMenuData);
                    setOpenRowMenu(null);
                  }}
                  className="kova-select-option w-full text-left px-3 py-2 rounded-[8px] text-[12.5px] font-medium flex items-center gap-2 cursor-pointer"
                >
                  <FigmaIcon name="copy" className="w-3.5 h-3.5" />
                  <span className="truncate">
                    Apply photo to all{' '}
                    {activeRowMenuData.attributes[primaryGroupName]}
                  </span>
                </button>
              )}

            {activeRowMenuData.image_url && (
              <button
                type="button"
                onClick={() => {
                  assignImageToRow(activeRowMenuData.key, null);
                  setOpenRowMenu(null);
                }}
                className="kova-select-option w-full text-left px-3 py-2 rounded-[8px] text-[12.5px] font-medium flex items-center gap-2 cursor-pointer"
              >
                <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                <span>Remove photo</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                const sourcePrice = activeRowMenuData.price;
                if (!sourcePrice.trim()) {
                  onShowToast('Enter a price on this variant first.');
                  return;
                }
                onChangeVariants(
                  variants.map((v) => ({ ...v, price: sourcePrice })),
                );
                onShowToast('Copied price to all variants.');
                setOpenRowMenu(null);
              }}
              className="kova-select-option w-full text-left px-3 py-2 rounded-[8px] text-[12.5px] font-medium flex items-center gap-2 cursor-pointer"
            >
              <FigmaIcon name="copy" className="w-3.5 h-3.5" />
              <span>Copy price to all</span>
            </button>

            <button
              type="button"
              onClick={() => {
                updateVariantField(activeRowMenuData.key, {
                  is_active: !activeRowMenuData.is_active,
                });
                setOpenRowMenu(null);
              }}
              className="kova-select-option w-full text-left px-3 py-2 rounded-[8px] text-[12.5px] font-medium flex items-center gap-2 cursor-pointer"
            >
              <FigmaIcon
                name={activeRowMenuData.is_active ? 'eye-off' : 'eye'}
                className="w-3.5 h-3.5"
              />
              <span>
                {activeRowMenuData.is_active
                  ? 'Hide variant'
                  : 'Activate variant'}
              </span>
            </button>
          </>
        )}
      </PortalPopover>
      </SellerCard>
    </div>
  );
}
