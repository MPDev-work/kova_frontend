import { useMemo, useState } from 'react';
import {
  ALL_QUICK_OPTION_PRESETS,
  buildVariantKey,
  getColorSwatchHex,
  isColorAttributeName,
  type CategoryPreset,
  type OptionGroupPreset,
} from '../../data/productPresets';
import { validateUploadFile } from '../../utils/mediaUpload';
import { FigmaIcon } from '../FigmaIcon';
import { SelectDropdown } from '../SelectDropdown';
import { SellerCard, SellerStatusBadge } from '../SellerUiPrimitives';
import { ToggleSwitch } from '../ToggleSwitch';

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

function rebuildVariantsMatrix(
  nextAttributes: SellerVariantAttributeDraft[],
  currentVariants: SellerVariantRowDraft[],
  defaultPrice: string,
): SellerVariantRowDraft[] {
  const validGroups = nextAttributes
    .slice(0, 2)
    .map((g) => ({
      name: g.name.trim(),
      values: g.values.map((v) => v.trim()).filter(Boolean),
    }))
    .filter((g) => g.name.length > 0 && g.values.length > 0);

  if (validGroups.length === 0) {
    return [];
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
    if (primaryVal && row.image_url && !primaryImages.has(primaryVal.toLowerCase())) {
      primaryImages.set(primaryVal.toLowerCase(), row.image_url);
    }
  }

  const combinations: Record<string, string>[] = [];
  if (validGroups.length === 1) {
    for (const v1 of validGroups[0].values) {
      combinations.push({ [validGroups[0].name]: v1 });
    }
  } else {
    for (const v1 of validGroups[0].values) {
      for (const v2 of validGroups[1].values) {
        combinations.push({
          [validGroups[0].name]: v1,
          [validGroups[1].name]: v2,
        });
      }
    }
  }

  const fallbackPrice =
    Number(defaultPrice) > 0 ? String(Number(defaultPrice).toFixed(2)) : '';

  return combinations.map((attrs) => {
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
  categoryPreset: CategoryPreset;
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
  categoryPreset,
  basePrice,
  onShowToast,
}: SellerVariantBuilderProps) {
  const [chipInputs, setChipInputs] = useState<Record<number, string>>({});
  const [galleryPickerForVal, setGalleryPickerForVal] = useState<string | null>(
    null,
  );
  const [uploadingForVal, setUploadingForVal] = useState<string | null>(null);
  const [draggingForVal, setDraggingForVal] = useState<string | null>(null);
  const [bulkScope, setBulkScope] = useState<string>('all');
  const [bulkPrice, setBulkPrice] = useState<string>('');
  const [bulkCompareAt, setBulkCompareAt] = useState<string>('');
  const [bulkStock, setBulkStock] = useState<string>('');

  const syncMatrix = (nextAttrs: SellerVariantAttributeDraft[]) => {
    onChangeAttributes(nextAttrs);
    onChangeVariants(rebuildVariantsMatrix(nextAttrs, variants, basePrice));
  };

  const handleToggle = (next: boolean) => {
    onToggleEnabled(next);
    if (next && attributes.length === 0) {
      const seedGroups: SellerVariantAttributeDraft[] =
        categoryPreset.optionGroups.slice(0, 2).map((g) => ({
          name: g.name,
          values: g.suggestions.slice(0, 2),
        }));
      syncMatrix(seedGroups);
    }
  };

  const applyOptionPreset = (groups: OptionGroupPreset[]) => {
    const nextGroups: SellerVariantAttributeDraft[] = groups
      .slice(0, 2)
      .map((g, idx) => {
        const current = attributes[idx];
        const keepValues =
          current &&
          current.name.trim().toLowerCase() === g.name.trim().toLowerCase() &&
          current.values.length > 0
            ? current.values
            : g.suggestions.slice(0, 2);
        return {
          name: g.name,
          values: keepValues,
        };
      });
    syncMatrix(nextGroups);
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

  const addSecondGroup = () => {
    if (attributes.length >= 2) return;
    const presetSecond =
      categoryPreset.optionGroups[1] ??
      ({ name: 'Size', suggestions: ['M', 'L'] } as OptionGroupPreset);
    const firstNameLower = (attributes[0]?.name || '').trim().toLowerCase();
    const chosenName =
      presetSecond.name.trim().toLowerCase() === firstNameLower
        ? 'Size'
        : presetSecond.name;
    syncMatrix([
      ...attributes,
      { name: chosenName, values: presetSecond.suggestions.slice(0, 2) },
    ]);
  };

  const removeGroup = (idx: number) => {
    const next = attributes.filter((_, i) => i !== idx);
    if (next.length === 0) {
      onChangeAttributes([]);
      onChangeVariants([]);
      onToggleEnabled(false);
      return;
    }
    syncMatrix(next);
  };

  const primaryGroup = attributes[0];
  const primaryGroupName = primaryGroup?.name.trim() || '';
  const primaryValues = primaryGroup?.values ?? [];

  const primaryImageMap = useMemo(() => {
    const map = new Map<string, string>();
    if (!primaryGroupName) return map;
    for (const v of variants) {
      const pVal = v.attributes[primaryGroupName];
      if (pVal && v.image_url && !map.has(pVal)) {
        map.set(pVal, v.image_url);
      }
    }
    return map;
  }, [variants, primaryGroupName]);

  const setPrimaryValueImage = (value: string, imageUrl: string | null) => {
    if (!primaryGroupName) return;
    onChangeVariants(
      variants.map((row) =>
        row.attributes[primaryGroupName]?.toLowerCase() === value.toLowerCase()
          ? { ...row, image_url: imageUrl }
          : row,
      ),
    );
  };

  const handleUploadForPrimaryValue = async (value: string, file: File) => {
    const err = validateUploadFile(file, 'image');
    if (err) {
      onShowToast(err);
      return;
    }
    setUploadingForVal(value);
    try {
      const uploadedUrl = await onUploadVariantImage(file);
      if (uploadedUrl) {
        setPrimaryValueImage(value, uploadedUrl);
        setGalleryPickerForVal(null);
      }
    } finally {
      setUploadingForVal(null);
    }
  };

  const handleDropForPrimaryValue = (
    value: string,
    e: React.DragEvent<HTMLElement>,
  ) => {
    e.preventDefault();
    e.stopPropagation();
    setDraggingForVal(null);

    const draggedGalleryUrl = e.dataTransfer.getData(KOVA_DRAG_IMAGE_MIME);
    if (draggedGalleryUrl) {
      setPrimaryValueImage(value, draggedGalleryUrl);
      setGalleryPickerForVal(null);
      onShowToast(`Assigned image to ${value}.`);
      return;
    }

    if (uploadingForVal === value) return;
    const file = e.dataTransfer.files?.[0];
    if (file) {
      void handleUploadForPrimaryValue(value, file);
    }
  };

  const bulkScopeOptions = useMemo(() => {
    const opts: { value: string; label: string }[] = [
      { value: 'all', label: `All variants (${variants.length})` },
    ];
    for (const group of attributes) {
      const gName = group.name.trim();
      if (!gName) continue;
      for (const val of group.values) {
        opts.push({
          value: `attr::${gName}::${val}`,
          label: `Only ${gName}: ${val}`,
        });
      }
    }
    return opts;
  }, [attributes, variants.length]);

  const handleApplyBulk = () => {
    if (
      bulkPrice.trim() === '' &&
      bulkCompareAt.trim() === '' &&
      bulkStock.trim() === ''
    ) {
      onShowToast('Enter a price, compare-at price, or stock value to apply.');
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
        onShowToast('Bulk compare-at price must be greater than $0.00.');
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

    let filterAttrName: string | null = null;
    let filterAttrVal: string | null = null;
    if (bulkScope.startsWith('attr::')) {
      const [, aName, aVal] = bulkScope.split('::');
      filterAttrName = aName ?? null;
      filterAttrVal = aVal ?? null;
    }

    let updatedCount = 0;
    const next = variants.map((row) => {
      const matches =
        filterAttrName === null ||
        row.attributes[filterAttrName]?.toLowerCase() ===
          (filterAttrVal || '').toLowerCase();
      if (!matches) return row;
      updatedCount += 1;
      return {
        ...row,
        price: bulkPrice.trim() !== '' ? bulkPrice.trim() : row.price,
        compare_at_price:
          bulkCompareAt.trim() !== ''
            ? bulkCompareAt.trim()
            : row.compare_at_price,
        stock_quantity:
          bulkStock.trim() !== '' ? bulkStock.trim() : row.stock_quantity,
      };
    });

    onChangeVariants(next);
    if (updatedCount > 0) {
      onShowToast(`Applied bulk update to ${updatedCount} variant(s).`);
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

  const summary = useMemo(() => {
    const active = variants.filter((v) => v.is_active);
    const prices = active
      .map((v) => Number(v.price))
      .filter((n) => Number.isFinite(n) && n > 0);
    const totalStock = active.reduce(
      (sum, v) => sum + Math.max(0, Number(v.stock_quantity) || 0),
      0,
    );
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const maxPrice = prices.length > 0 ? Math.max(...prices) : 0;
    return {
      activeCount: active.length,
      totalCount: variants.length,
      totalStock,
      minPrice,
      maxPrice,
    };
  }, [variants]);

  return (
    <SellerCard padding="md" className="flex flex-col gap-3.5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-[14.5px] font-semibold text-[#111111]">
            Product options &amp; variants
          </h2>
          <p className="text-[12px] text-[#8a8a8a] mt-0.5">
            Sell multiple colors, sizes, or storage editions with their own
            prices, photos, and stock.
          </p>
        </div>
        <ToggleSwitch
          checked={enabled}
          onChange={handleToggle}
          ariaLabel="This product has options like Color, Size, or Storage"
        />
      </div>

      {enabled && (
        <div className="flex flex-col gap-3.5 pt-2 border-t border-[#f1f1f1]">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[11.5px] font-semibold text-[#767676] mr-1">
              Quick presets:
            </span>
            <button
              type="button"
              onClick={() => applyOptionPreset(categoryPreset.optionGroups)}
              className="px-3 py-1 rounded-full text-[11.5px] font-semibold bg-[#ffefe6] text-[#ff6e20] hover:bg-[#ff6e20] hover:text-white transition-colors cursor-pointer"
            >
              {categoryPreset.label} (
              {categoryPreset.optionGroups.map((g) => g.name).join(' + ')})
            </button>
            {ALL_QUICK_OPTION_PRESETS.map((preset) => (
              <button
                key={preset.id}
                type="button"
                onClick={() => applyOptionPreset(preset.groups)}
                className="px-2.5 py-1 rounded-full text-[11.5px] font-medium bg-[#f7f7f7] border border-[#ececec] text-[#555555] hover:border-[#ff6e20] hover:text-[#ff6e20] transition-colors cursor-pointer"
              >
                {preset.label}
              </button>
            ))}
          </div>

          <div className="flex flex-col gap-2.5">
            {attributes.map((group, idx) => {
              const matchedPresetGroup =
                categoryPreset.optionGroups.find(
                  (pg) =>
                    pg.name.toLowerCase() === group.name.trim().toLowerCase(),
                ) ?? categoryPreset.optionGroups[idx];
              const unusedSuggestions = (
                matchedPresetGroup?.suggestions ?? []
              ).filter(
                (s) =>
                  !group.values.some(
                    (v) => v.toLowerCase() === s.toLowerCase(),
                  ),
              );
              const showColorDots = isColorAttributeName(group.name);

              return (
                <div
                  key={idx}
                  className="bg-[#fafafa] border border-[#ececec] rounded-[10px] p-3 flex flex-col gap-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 flex-1 min-w-[200px]">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-[#8a8a8a] shrink-0">
                        Option {idx + 1}
                      </span>
                      <input
                        type="text"
                        maxLength={60}
                        value={group.name}
                        onChange={(e) =>
                          handleGroupNameChange(idx, e.target.value)
                        }
                        placeholder="e.g. Color, Size, Storage"
                        className="h-[34px] flex-1 max-w-[220px] bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full px-3 text-[12.5px] font-semibold text-[#111111] outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => removeGroup(idx)}
                      className="text-[11.5px] font-semibold text-[#e5322d] hover:underline cursor-pointer"
                    >
                      Remove option
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    {group.values.map((val) => {
                      const hex = showColorDots ? getColorSwatchHex(val) : null;
                      return (
                        <span
                          key={val}
                          className="inline-flex items-center gap-1.5 bg-white border border-[#ececec] rounded-full pl-2.5 pr-2 py-1 text-[12px] font-medium text-[#111111]"
                        >
                          {hex && (
                            <span
                              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                          )}
                          <span>{val}</span>
                          <button
                            type="button"
                            aria-label={`Remove ${val}`}
                            onClick={() => removeOptionValue(idx, val)}
                            className="text-[#8a8a8a] hover:text-[#e5322d] cursor-pointer ml-0.5"
                          >
                            <FigmaIcon name="x" className="w-3 h-3" />
                          </button>
                        </span>
                      );
                    })}
                    <div className="inline-flex items-center gap-1.5">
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
                          }
                        }}
                        placeholder="Type value & press Enter..."
                        className="h-[30px] w-[175px] bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full px-3 text-[12px] outline-none"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          addOptionValue(idx, chipInputs[idx] ?? '')
                        }
                        className="h-[30px] px-3 rounded-full bg-[#ffefe6] text-[#ff6e20] hover:bg-[#ff6e20] hover:text-white text-[11.5px] font-semibold transition-colors cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>

                  {unusedSuggestions.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-[11px] text-[#8a8a8a]">
                        Suggested:
                      </span>
                      {unusedSuggestions.slice(0, 7).map((suggestion) => (
                        <button
                          key={suggestion}
                          type="button"
                          onClick={() => addOptionValue(idx, suggestion)}
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-medium bg-white border border-dashed border-[#d4d4d8] text-[#555555] hover:border-[#ff6e20] hover:text-[#ff6e20] transition-colors cursor-pointer"
                        >
                          + {suggestion}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}

            {attributes.length < 2 && (
              <div>
                <button
                  type="button"
                  onClick={addSecondGroup}
                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-dashed border-[#ff6e20] text-[#ff6e20] hover:bg-[#ffefe6] text-[12px] font-semibold transition-colors cursor-pointer"
                >
                  <FigmaIcon name="plus" className="w-3.5 h-3.5" />
                  <span>Add second option (e.g. Size, Storage)</span>
                </button>
              </div>
            )}
          </div>

          {primaryGroupName && primaryValues.length > 0 && (
            <div className="bg-[#fafafa] border border-[#ececec] rounded-[10px] p-3 flex flex-col gap-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-[12.5px] font-semibold text-[#111111]">
                    Image per {primaryGroupName} (optional)
                  </p>
                  <p className="text-[11px] text-[#8a8a8a]">
                    Drag &amp; drop or click to add a photo for each{' '}
                    {primaryGroupName.toLowerCase()} — all sizes/editions
                    inherit it automatically. The first photo is used as the
                    main cover.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {primaryValues.map((val) => {
                  const assignedImg = primaryImageMap.get(val) ?? null;
                  const hex = isColorAttributeName(primaryGroupName)
                    ? getColorSwatchHex(val)
                    : null;
                  const pickerOpen = galleryPickerForVal === val;
                  const isUploading = uploadingForVal === val;
                  const isDragging = draggingForVal === val;

                  return (
                    <div
                      key={val}
                      onDragOver={(e) => {
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'copy';
                        if (draggingForVal !== val) setDraggingForVal(val);
                      }}
                      onDragLeave={(e) => {
                        if (
                          !e.currentTarget.contains(
                            e.relatedTarget as Node | null,
                          )
                        ) {
                          setDraggingForVal((prev) =>
                            prev === val ? null : prev,
                          );
                        }
                      }}
                      onDrop={(e) => handleDropForPrimaryValue(val, e)}
                      className={`bg-white border rounded-[12px] p-2.5 flex flex-col gap-2 transition-all ${
                        isDragging
                          ? 'border-[#ff6e20] ring-2 ring-[#ff6e20]/25 bg-[#fffaf7]'
                          : 'border-[#ececec]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {hex && (
                            <span
                              className="w-3 h-3 rounded-full border border-black/15 shrink-0"
                              style={{ backgroundColor: hex }}
                            />
                          )}
                          <p className="text-[12.5px] font-semibold text-[#111111] truncate">
                            {val}
                          </p>
                        </div>
                        {assignedImg && (
                          <button
                            type="button"
                            onClick={() => setPrimaryValueImage(val, null)}
                            className="text-[11px] font-semibold text-[#e5322d] hover:underline cursor-pointer shrink-0"
                          >
                            Clear
                          </button>
                        )}
                      </div>

                      <label
                        className={`relative block w-full rounded-[10px] overflow-hidden cursor-pointer transition-all ${
                          assignedImg
                            ? 'h-[112px] border border-[#ececec] bg-[#f7f7f7] group'
                            : isDragging
                              ? 'min-h-[96px] border border-dashed border-[#ff6e20] bg-[#ffefe6] flex flex-col items-center justify-center gap-1 p-3 text-center'
                              : 'min-h-[96px] border border-dashed border-[#ff6e20]/60 bg-[#fffaf7] hover:bg-[#ffefe6]/60 flex flex-col items-center justify-center gap-1 p-3 text-center'
                        }`}
                      >
                        {assignedImg ? (
                          <>
                            <img
                              src={assignedImg}
                              alt={val}
                              className="w-full h-full object-cover"
                            />
                            <div
                              className={`absolute inset-0 flex flex-col items-center justify-center gap-1 text-center px-2 transition-opacity ${
                                isDragging || isUploading
                                  ? 'bg-black/60 opacity-100'
                                  : 'bg-black/55 opacity-0 group-hover:opacity-100'
                              }`}
                            >
                              <FigmaIcon
                                name="upload"
                                className="w-4 h-4 text-white"
                              />
                              <span className="text-[11px] font-semibold text-white">
                                {isUploading
                                  ? 'Uploading...'
                                  : isDragging
                                    ? `Drop photo for ${val}`
                                    : 'Drop or click to replace'}
                              </span>
                            </div>
                          </>
                        ) : (
                          <>
                            <FigmaIcon
                              name="upload"
                              className="w-4 h-4 text-[#ff6e20]"
                            />
                            <span className="text-[11.5px] font-semibold text-[#ff6e20]">
                              {isUploading
                                ? 'Uploading...'
                                : isDragging
                                  ? `Drop photo for ${val}`
                                  : 'Drop photo or click'}
                            </span>
                            <span className="text-[10.5px] text-[#8a8a8a]">
                              PNG, JPG, WebP
                            </span>
                          </>
                        )}
                        <input
                          type="file"
                          accept="image/*"
                          disabled={isUploading}
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            e.target.value = '';
                            if (f) void handleUploadForPrimaryValue(val, f);
                          }}
                          className="hidden"
                        />
                      </label>

                      <div className="flex items-center gap-1.5">
                        {productImages.length > 0 && (
                          <button
                            type="button"
                            onClick={() =>
                              setGalleryPickerForVal(pickerOpen ? null : val)
                            }
                            className={`flex-1 h-[28px] px-2.5 rounded-full text-[11px] font-semibold border transition-colors cursor-pointer ${
                              pickerOpen
                                ? 'bg-[#ff6e20] border-[#ff6e20] text-white'
                                : 'bg-[#ffefe6] border-transparent text-[#ff6e20] hover:bg-[#ff6e20] hover:text-white'
                            }`}
                          >
                            {pickerOpen ? 'Close gallery' : 'From gallery'}
                          </button>
                        )}
                        <label className="flex-1 h-[28px] px-2.5 rounded-full text-[11px] font-semibold border border-[#ececec] bg-[#fafafa] text-[#555555] hover:border-[#ff6e20] hover:text-[#ff6e20] inline-flex items-center justify-center transition-colors cursor-pointer">
                          {isUploading
                            ? 'Uploading...'
                            : assignedImg
                              ? 'Replace'
                              : 'Upload file'}
                          <input
                            type="file"
                            accept="image/*"
                            disabled={isUploading}
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              if (f) void handleUploadForPrimaryValue(val, f);
                            }}
                            className="hidden"
                          />
                        </label>
                      </div>

                      {pickerOpen && productImages.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1.5 border-t border-[#f1f1f1]">
                          {productImages.map((pImg, pIdx) => (
                            <button
                              key={`${pImg.image_url}-${pIdx}`}
                              type="button"
                              onClick={() => {
                                setPrimaryValueImage(val, pImg.image_url);
                                setGalleryPickerForVal(null);
                              }}
                              className={`w-9 h-9 rounded-[8px] overflow-hidden border-2 cursor-pointer ${
                                assignedImg === pImg.image_url
                                  ? 'border-[#ff6e20]'
                                  : 'border-transparent hover:border-[#ff6e20]/60'
                              }`}
                            >
                              <img
                                src={pImg.image_url}
                                alt=""
                                className="w-full h-full object-cover"
                              />
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {variants.length > 0 && (
            <>
              <div className="bg-[#fff9f5] border border-[#ffefe6] rounded-[10px] p-2.5 flex flex-wrap items-center gap-2">
                <span className="text-[11.5px] font-semibold text-[#ff6e20] mr-0.5">
                  Bulk fill:
                </span>
                <div className="w-full sm:w-[175px]">
                  <SelectDropdown
                    ariaLabel="Bulk edit target"
                    value={bulkScope}
                    onChange={setBulkScope}
                    options={bulkScopeOptions}
                    className="kova-seller-select h-[32px] border border-[#ececec] rounded-full px-3 text-[12px] bg-white outline-none w-full"
                  />
                </div>
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={bulkPrice}
                  onChange={(e) => setBulkPrice(e.target.value)}
                  placeholder="Price ($)"
                  className="h-[32px] w-[105px] bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full px-3 text-[12px] outline-none"
                />
                <input
                  type="number"
                  step="0.01"
                  min={0}
                  value={bulkCompareAt}
                  onChange={(e) => setBulkCompareAt(e.target.value)}
                  placeholder="Was ($)"
                  className="h-[32px] w-[100px] bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full px-3 text-[12px] outline-none"
                />
                <input
                  type="number"
                  min={0}
                  value={bulkStock}
                  onChange={(e) => setBulkStock(e.target.value)}
                  placeholder="Stock"
                  className="h-[32px] w-[85px] bg-white border border-[#ececec] focus:border-[#ff6e20] rounded-full px-3 text-[12px] outline-none"
                />
                <button
                  type="button"
                  onClick={handleApplyBulk}
                  className="h-[32px] px-4 rounded-full bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12px] font-semibold transition-colors cursor-pointer"
                >
                  Apply
                </button>
              </div>

              <div className="hidden md:block overflow-x-auto border border-[#ececec] rounded-[10px]">
                <table className="w-full text-left border-collapse text-[12.5px]">
                  <thead>
                    <tr className="bg-[#fafafa] border-b border-[#ececec] text-[11px] uppercase tracking-wider text-[#767676]">
                      <th className="py-2.5 px-3 font-semibold">Variant</th>
                      <th className="py-2.5 px-2 font-semibold w-[110px]">
                        Price ($)
                      </th>
                      <th className="py-2.5 px-2 font-semibold w-[110px]">
                        Compare ($)
                      </th>
                      <th className="py-2.5 px-2 font-semibold w-[85px]">
                        Stock
                      </th>
                      <th className="py-2.5 px-2 font-semibold w-[145px]">
                        SKU
                      </th>
                      <th className="py-2.5 px-3 font-semibold text-right w-[75px]">
                        Active
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#f1f1f1] bg-white">
                    {variants.map((row) => {
                      const primaryVal = primaryGroupName
                        ? row.attributes[primaryGroupName]
                        : undefined;
                      const hex =
                        primaryVal && isColorAttributeName(primaryGroupName)
                          ? getColorSwatchHex(primaryVal)
                          : null;
                      return (
                        <tr
                          key={row.key}
                          className={!row.is_active ? 'opacity-60' : ''}
                        >
                          <td className="py-2 px-3">
                            <div className="flex items-center gap-2 min-w-0">
                              {row.image_url ? (
                                <img
                                  src={row.image_url}
                                  alt={row.name}
                                  className="w-8 h-8 rounded-[8px] object-cover border border-[#ececec] shrink-0"
                                />
                              ) : hex ? (
                                <span
                                  className="w-5 h-5 rounded-full border border-black/15 shrink-0"
                                  style={{ backgroundColor: hex }}
                                />
                              ) : null}
                              <span className="font-semibold text-[#111111] truncate">
                                {row.name}
                              </span>
                            </div>
                          </td>
                          <td className="py-2 px-2">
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
                              className="h-[32px] w-full border border-[#ececec] focus:border-[#ff6e20] rounded-[8px] px-2.5 text-[12.5px] outline-none tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-2">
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
                              placeholder="Optional"
                              className="h-[32px] w-full border border-[#ececec] focus:border-[#ff6e20] rounded-[8px] px-2.5 text-[12.5px] outline-none tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="number"
                              min={0}
                              value={row.stock_quantity}
                              onChange={(e) =>
                                updateVariantField(row.key, {
                                  stock_quantity: e.target.value,
                                })
                              }
                              className="h-[32px] w-full border border-[#ececec] focus:border-[#ff6e20] rounded-[8px] px-2.5 text-[12.5px] outline-none tabular-nums"
                            />
                          </td>
                          <td className="py-2 px-2">
                            <input
                              type="text"
                              value={row.sku}
                              onChange={(e) =>
                                updateVariantField(row.key, {
                                  sku: e.target.value,
                                })
                              }
                              placeholder="Auto"
                              className="h-[32px] w-full border border-[#ececec] focus:border-[#ff6e20] rounded-[8px] px-2.5 text-[11.5px] font-mono outline-none"
                            />
                          </td>
                          <td className="py-2 px-3 text-right">
                            <div className="inline-flex justify-end">
                              <ToggleSwitch
                                checked={row.is_active}
                                onChange={(checked) =>
                                  updateVariantField(row.key, {
                                    is_active: checked,
                                  })
                                }
                                ariaLabel={`Toggle ${row.name}`}
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div className="flex flex-col gap-2 md:hidden">
                {variants.map((row) => (
                  <div
                    key={row.key}
                    className={`border border-[#ececec] rounded-[10px] p-3 bg-white flex flex-col gap-2.5 ${
                      !row.is_active ? 'opacity-60' : ''
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        {row.image_url && (
                          <img
                            src={row.image_url}
                            alt={row.name}
                            className="w-8 h-8 rounded-[8px] object-cover border border-[#ececec] shrink-0"
                          />
                        )}
                        <span className="font-semibold text-[13px] text-[#111111] truncate">
                          {row.name}
                        </span>
                      </div>
                      <ToggleSwitch
                        checked={row.is_active}
                        onChange={(checked) =>
                          updateVariantField(row.key, { is_active: checked })
                        }
                        ariaLabel={`Toggle ${row.name}`}
                      />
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
                          placeholder="Optional"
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
                        <span className="text-[11px] text-[#767676]">SKU</span>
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
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[12px]">
                <div className="flex flex-wrap items-center gap-2">
                  <SellerStatusBadge
                    label={`${summary.activeCount} / ${summary.totalCount} active`}
                    tone={summary.activeCount > 0 ? 'green' : 'red'}
                  />
                  <SellerStatusBadge
                    label={`Total stock: ${summary.totalStock} units`}
                    tone={summary.totalStock > 0 ? 'neutral' : 'red'}
                  />
                </div>
                {summary.minPrice > 0 && (
                  <span className="font-semibold text-[#ff6e20] tabular-nums">
                    {summary.maxPrice > summary.minPrice + 0.001
                      ? `$${summary.minPrice.toFixed(2)} – $${summary.maxPrice.toFixed(2)} USD`
                      : `$${summary.minPrice.toFixed(2)} USD`}
                  </span>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </SellerCard>
  );
}
