import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { ApiError } from '../../services/api';
import {
  storeOwnerApi,
  type SellerProductItem,
} from '../../services/dashboardApi';
import { validateUploadFile } from '../../utils/mediaUpload';
import { runOptimisticMutation } from '../../utils/optimisticSync';
import { DashboardModal } from '../../components/DashboardPrimitives';
import { FigmaIcon } from '../../components/FigmaIcon';
import { SelectDropdown } from '../../components/SelectDropdown';
import {
  SellerCard,
  SellerStatusBadge,
  SellerToolbarButton,
} from '../../components/SellerUiPrimitives';
import { SellerProductFormSkeleton } from '../../components/Skeleton';
import { ToggleSwitch } from '../../components/ToggleSwitch';
import { SkeletonReveal } from '../../components/TransitionPrimitives';
import {
  SellerSpecsEditor,
  type SpecRowDraft,
} from '../../components/seller/SellerSpecsEditor';
import {
  SellerVariantBuilder,
  type SellerVariantAttributeDraft,
  type SellerVariantRowDraft,
} from '../../components/seller/SellerVariantBuilder';
import {
  buildVariantKey,
  generateClientSku,
} from '../../data/productPresets';

interface SupportMediaDraft {
  id?: number;
  image_url: string;
  media_id?: number | null;
}

export interface SellerProductFormModalProps {
  open: boolean;
  productId: number | null;
  storeProducts?: SellerProductItem[];
  onClose: () => void;
  onOptimisticSave?: (
    item: SellerProductItem,
    isEditing: boolean,
  ) => () => void;
  onSaved: () => Promise<void>;
}

export function SellerProductFormModal({
  open,
  productId,
  storeProducts = [],
  onClose,
  onOptimisticSave,
  onSaved,
}: SellerProductFormModalProps) {
  const isEdit = Boolean(productId);
  const { user, categories, showToast, refreshCatalog } = useStore();
  const storeSkuPrefix = user?.store?.slug?.trim() || user?.store?.id || null;

  const nextProductOrder = storeProducts.length + 1;

  const existingStoreSkus = useMemo(
    () =>
      storeProducts
        .filter((item) => item.id !== productId)
        .map((item) => item.sku)
        .filter(Boolean),
    [storeProducts, productId],
  );

  const syncKey = open ? String(productId ?? 'new') : null;
  const [prevSyncKey, setPrevSyncKey] = useState<string | null>(syncKey);

  const [loading, setLoading] = useState(Boolean(productId));
  const [draggingImages, setDraggingImages] = useState(false);
  const [name, setName] = useState('');
  const [sku, setSku] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [editingTag, setEditingTag] = useState<{
    idx: number;
    draft: string;
  } | null>(null);
  const [regularPrice, setRegularPrice] = useState('');
  const [discountPrice, setDiscountPrice] = useState('');
  const [stockQuantity, setStockQuantity] = useState('10');
  const [lowStockThreshold, setLowStockThreshold] = useState('5');
  const [status, setStatus] = useState<'draft' | 'published' | 'archived'>(
    'published',
  );
  const [isFeatured, setIsFeatured] = useState(false);
  const [freeShipping, setFreeShipping] = useState(false);
  const [description, setDescription] = useState('');
  const [supportMedia, setSupportMedia] = useState<SupportMediaDraft[]>([]);
  const [draggedMediaIdx, setDraggedMediaIdx] = useState<number | null>(null);
  const [dragOverMediaIdx, setDragOverMediaIdx] = useState<number | null>(null);
  const [uploadingImg, setUploadingImg] = useState(false);
  const [hasVariants, setHasVariants] = useState(false);
  const [variantAttributes, setVariantAttributes] = useState<
    SellerVariantAttributeDraft[]
  >([]);
  const [variantRows, setVariantRows] = useState<SellerVariantRowDraft[]>([]);
  const [specRows, setSpecRows] = useState<SpecRowDraft[]>([]);
  const [saving, setSaving] = useState(false);

  if (open && syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    setLoading(Boolean(productId));
    setDraggingImages(false);
    setName('');
    setSku(
      productId
        ? ''
        : generateClientSku(
            storeSkuPrefix,
            nextProductOrder,
            existingStoreSkus,
          ),
    );
    setCategoryId('');
    setTags([]);
    setTagInput('');
    setEditingTag(null);
    setRegularPrice('');
    setDiscountPrice('');
    setStockQuantity('10');
    setLowStockThreshold('5');
    setStatus('published');
    setIsFeatured(false);
    setFreeShipping(false);
    setDescription('');
    setSupportMedia([]);
    setDraggedMediaIdx(null);
    setDragOverMediaIdx(null);
    setUploadingImg(false);
    setHasVariants(false);
    setVariantAttributes([]);
    setVariantRows([]);
    setSpecRows([]);
    setSaving(false);
  } else if (!open && prevSyncKey !== null) {
    setPrevSyncKey(null);
  }

  const savingRef = useRef(false);
  const unsavedUploadsRef = useRef<{ media_id: number; image_url: string }[]>(
    [],
  );
  const savedSuccessfullyRef = useRef(false);
  const isMountedRef = useRef(true);
  const titleRef = useRef<HTMLTextAreaElement>(null);
  const descriptionRef = useRef<HTMLTextAreaElement>(null);

  const syncTitleHeight = useCallback(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(40, el.scrollHeight)}px`;
  }, []);

  useLayoutEffect(() => {
    if (!open || loading) return;
    syncTitleHeight();
    const raf = requestAnimationFrame(syncTitleHeight);
    window.addEventListener('resize', syncTitleHeight);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncTitleHeight);
    };
  }, [open, loading, name, syncTitleHeight]);

  const syncDescriptionHeight = useCallback(() => {
    const el = descriptionRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.max(104, el.scrollHeight)}px`;
  }, []);

  useLayoutEffect(() => {
    if (!open || loading) return;
    syncDescriptionHeight();
    const raf = requestAnimationFrame(syncDescriptionHeight);
    window.addEventListener('resize', syncDescriptionHeight);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', syncDescriptionHeight);
    };
  }, [open, loading, description, syncDescriptionHeight]);

  const flushUnsavedUploads = useCallback(() => {
    if (savedSuccessfullyRef.current) {
      unsavedUploadsRef.current = [];
      return;
    }
    const pending = unsavedUploadsRef.current;
    if (pending.length === 0) return;
    unsavedUploadsRef.current = [];
    storeOwnerApi.cleanupMedia({
      media_ids: pending.map((item) => item.media_id),
      urls: pending.map((item) => item.image_url),
    });
  }, []);

  const handleCancelClose = useCallback(() => {
    flushUnsavedUploads();
    onClose();
  }, [flushUnsavedUploads, onClose]);

  useEffect(() => {
    if (open) {
      savedSuccessfullyRef.current = false;
      savingRef.current = false;
    } else {
      flushUnsavedUploads();
    }
  }, [open, flushUnsavedUploads]);

  useEffect(() => {
    isMountedRef.current = true;
    const handlePageHide = () => {
      flushUnsavedUploads();
    };
    window.addEventListener('pagehide', handlePageHide);
    return () => {
      isMountedRef.current = false;
      window.removeEventListener('pagehide', handlePageHide);
      flushUnsavedUploads();
    };
  }, [flushUnsavedUploads]);

  useEffect(() => {
    if (!open || !productId) return;

    let active = true;
    storeOwnerApi
      .getProduct(productId)
      .then((p) => {
        if (!active) return;
        const isDraftProduct = p.status === 'draft';
        setName(
          isDraftProduct && p.name === 'Untitled Draft' ? '' : p.name,
        );
        setSku(p.sku);
        setCategoryId(p.category_id ? String(p.category_id) : '');
        setRegularPrice(
          isDraftProduct && Number(p.regular_price) <= 0
            ? ''
            : String(p.regular_price),
        );
        setDiscountPrice(p.discount_price ? String(p.discount_price) : '');
        setStockQuantity(String(p.stock_quantity));
        setLowStockThreshold(String(p.low_stock_threshold ?? 5));
        setStatus(p.status);
        setIsFeatured(Boolean(p.is_featured));
        setFreeShipping(Boolean(p.free_shipping));
        setDescription(p.description || '');

        const rawImages = p.images || [];
        const rawSupportMedia = Array.isArray(p.support_media)
          ? p.support_media.filter(
              (u): u is string => typeof u === 'string' && u.trim().length > 0,
            )
          : [];
        const hasLoadedVariants =
          Array.isArray(p.variants) && p.variants.length > 0;
        if (rawSupportMedia.length > 0) {
          const byUrl = new Map(rawImages.map((img) => [img.image_url, img]));
          setSupportMedia(
            rawSupportMedia.map((url) => {
              const matched = byUrl.get(url);
              return {
                id: matched?.id,
                image_url: url,
                media_id: matched?.media_id ?? null,
              };
            }),
          );
        } else if (!hasLoadedVariants && rawImages.length > 0) {
          setSupportMedia(
            rawImages.map((img) => ({
              id: img.id,
              image_url: img.image_url,
              media_id: img.media_id ?? null,
            })),
          );
        } else {
          setSupportMedia([]);
        }

        const loadedSpecs =
          p.specifications && typeof p.specifications === 'object'
            ? Object.entries(p.specifications)
                .filter(
                  ([k, v]) => k.trim() !== '' && String(v ?? '').trim() !== '',
                )
                .map(([key, value]) => ({ key, value: String(value) }))
            : [];
        setSpecRows(loadedSpecs);

        if (p.seo_keywords && p.seo_keywords.trim()) {
          const parsedTags = p.seo_keywords
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean)
            .slice(0, 20);
          setTags(parsedTags);
        } else {
          setTags([]);
        }

        const loadedVariants = Array.isArray(p.variants) ? p.variants : [];
        if (loadedVariants.length > 0) {
          setHasVariants(true);

          const rawAttrs = Array.isArray(p.attributes)
            ? p.attributes
                .filter(
                  (a) =>
                    a.name &&
                    Array.isArray(a.values) &&
                    a.values.length > 0,
                )
                .map((a) => ({
                  name: a.name,
                  values: a.values as string[],
                }))
            : [];

          if (rawAttrs.length > 0) {
            setVariantAttributes(rawAttrs.slice(0, 5));
          } else {
            const inferredMap = new Map<string, Set<string>>();
            loadedVariants.forEach((v) => {
              if (v.attributes && typeof v.attributes === 'object') {
                Object.entries(v.attributes).forEach(([k, val]) => {
                  if (!inferredMap.has(k)) inferredMap.set(k, new Set());
                  if (String(val).trim()) {
                    inferredMap.get(k)!.add(String(val).trim());
                  }
                });
              }
            });
            if (inferredMap.size > 0) {
              setVariantAttributes(
                Array.from(inferredMap.entries())
                  .slice(0, 5)
                  .map(([attrName, vals]) => ({
                    name: attrName,
                    values: Array.from(vals),
                  })),
              );
            } else {
              setVariantAttributes([
                {
                  name: 'Option',
                  values: loadedVariants.map((v) => v.name),
                },
              ]);
            }
          }

          setVariantRows(
            loadedVariants.map((v) => {
              const attrs =
                v.attributes &&
                typeof v.attributes === 'object' &&
                Object.keys(v.attributes).length > 0
                  ? Object.fromEntries(
                      Object.entries(v.attributes).map(([k, val]) => [
                        k,
                        String(val),
                      ]),
                    )
                  : { Option: v.name };
              return {
                id: v.id,
                key: buildVariantKey(attrs),
                name: v.name,
                sku: v.sku || '',
                price:
                  p.status === 'draft' && Number(v.price ?? 0) <= 0
                    ? ''
                    : String(v.price ?? ''),
                compare_at_price:
                  v.compare_at_price !== null &&
                  v.compare_at_price !== undefined
                    ? String(v.compare_at_price)
                    : '',
                stock_quantity: String(v.stock_quantity ?? 0),
                attributes: attrs,
                image_url: v.image_url ?? null,
                is_active: v.is_active !== false,
              };
            }),
          );
        } else {
          setHasVariants(false);
          setVariantAttributes([]);
          setVariantRows([]);
        }
      })
      .catch((err) => {
        if (!active) return;
        showToast(
          err instanceof ApiError ? err.message : 'Unable to load product.',
        );
        onClose();
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [open, productId, showToast, onClose]);

  const uploadProductImageFiles = async (rawFiles: File[]) => {
    if (rawFiles.length === 0) return;
    const validFiles: File[] = [];
    for (const file of rawFiles) {
      const err = validateUploadFile(file, 'image');
      if (err) {
        showToast(err);
        continue;
      }
      validFiles.push(file);
    }
    if (validFiles.length === 0) return;

    const remainingSlots = Math.max(0, 8 - supportMedia.length);
    if (remainingSlots === 0) {
      showToast('Maximum of 8 support media images allowed.');
      return;
    }
    const filesToUpload = validFiles.slice(0, remainingSlots);
    setUploadingImg(true);
    try {
      let uploadedCount = 0;
      for (const file of filesToUpload) {
        if (!isMountedRef.current) break;
        const media = await storeOwnerApi.uploadProductImage(file);
        if (!isMountedRef.current) {
          storeOwnerApi.cleanupMedia({
            media_ids: [media.id],
            urls: [media.secure_url],
          });
          break;
        }
        unsavedUploadsRef.current.push({
          media_id: media.id,
          image_url: media.secure_url,
        });
        uploadedCount += 1;
        setSupportMedia((prev) => [
          ...prev,
          {
            image_url: media.secure_url,
            media_id: media.id,
          },
        ]);
      }
      if (isMountedRef.current && uploadedCount > 0) {
        showToast('Image uploaded.');
      }
    } catch (err) {
      if (isMountedRef.current) {
        showToast(
          err instanceof ApiError ? err.message : 'Image upload failed.',
        );
      }
    } finally {
      if (isMountedRef.current) {
        setUploadingImg(false);
      }
    }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = '';
    await uploadProductImageFiles(files);
  };

  const handleProductDrop = (e: React.DragEvent<HTMLElement>) => {
    e.preventDefault();
    setDraggingImages(false);
    if (uploadingImg || draggedMediaIdx !== null) return;
    const files = Array.from(e.dataTransfer.files || []);
    if (files.length > 0) {
      void uploadProductImageFiles(files);
    }
  };

  const handleReorderSupportMedia = (fromIdx: number, toIdx: number) => {
    if (fromIdx === toIdx) return;
    setSupportMedia((prev) => {
      if (
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= prev.length ||
        toIdx >= prev.length
      ) {
        return prev;
      }
      const next = [...prev];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return next;
    });
  };

  const handleRemoveSupportMedia = (idx: number) => {
    const target = supportMedia[idx];
    if (target) {
      const matched = unsavedUploadsRef.current.find(
        (u) =>
          (target.media_id && u.media_id === target.media_id) ||
          u.image_url === target.image_url,
      );
      if (matched) {
        unsavedUploadsRef.current = unsavedUploadsRef.current.filter(
          (u) => u !== matched,
        );
        storeOwnerApi.cleanupMedia({
          media_ids: [matched.media_id],
          urls: [matched.image_url],
        });
      }
    }

    setSupportMedia((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleUploadVariantImage = async (file: File): Promise<string | null> => {
    try {
      const media = await storeOwnerApi.uploadProductImage(file);
      if (!isMountedRef.current) {
        storeOwnerApi.cleanupMedia({
          media_ids: [media.id],
          urls: [media.secure_url],
        });
        return null;
      }
      unsavedUploadsRef.current.push({
        media_id: media.id,
        image_url: media.secure_url,
      });
      showToast('Variant image uploaded.');
      return media.secure_url;
    } catch (err) {
      if (isMountedRef.current) {
        showToast(
          err instanceof ApiError ? err.message : 'Variant image upload failed.',
        );
      }
      return null;
    }
  };

  const addTagsFromInput = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;

    const existingLower = new Set(tags.map((t) => t.toLowerCase()));
    const next = [...tags];
    let hitMaxCount = false;
    let hitMaxChars = false;

    for (const part of parts) {
      if (existingLower.has(part.toLowerCase())) continue;
      if (next.length >= 20) {
        hitMaxCount = true;
        break;
      }
      const candidate = [...next, part];
      if (candidate.join(', ').length > 255) {
        hitMaxChars = true;
        break;
      }
      existingLower.add(part.toLowerCase());
      next.push(part);
    }

    if (hitMaxCount) {
      showToast('Maximum of 20 tags allowed.');
    } else if (hitMaxChars) {
      showToast('Combined tags cannot exceed 255 characters.');
    }

    setTags(next);
    setTagInput('');
  };

  const removeTag = (tagToRemove: string) => {
    setEditingTag(null);
    setTags((prev) =>
      prev.filter((t) => t.toLowerCase() !== tagToRemove.toLowerCase()),
    );
  };

  const commitEditTag = () => {
    if (!editingTag) return;
    const { idx, draft } = editingTag;
    const oldTag = tags[idx];
    const trimmed = draft.trim();
    setEditingTag(null);

    if (!oldTag || !trimmed || trimmed === oldTag) return;

    const hasDuplicate = tags.some(
      (t, i) => i !== idx && t.toLowerCase() === trimmed.toLowerCase(),
    );
    if (hasDuplicate) {
      showToast(`Tag "${trimmed}" already exists.`);
      return;
    }

    const next = tags.map((t, i) => (i === idx ? trimmed : t));
    if (next.join(', ').length > 255) {
      showToast('Combined tags cannot exceed 255 characters.');
      return;
    }

    setTags(next);
  };

  const submitProduct = async (
    forcedStatus?: 'draft' | 'published' | 'archived',
  ) => {
    if (savingRef.current) return;
    const finalStatus = forcedStatus ?? status;
    const isDraft = finalStatus === 'draft';

    if (!isDraft && !name.trim()) {
      showToast('Please enter a product title.');
      return;
    }
    const resolvedName = name.trim() || 'Untitled Draft';

    const parsedLowThreshold =
      lowStockThreshold.trim() === '' ? 5 : Number(lowStockThreshold);
    let lowThresholdNum = 5;
    if (!isDraft) {
      if (
        !Number.isFinite(parsedLowThreshold) ||
        !Number.isInteger(parsedLowThreshold) ||
        parsedLowThreshold < 0
      ) {
        showToast('Low stock threshold must be a non-negative whole number.');
        return;
      }
      lowThresholdNum = parsedLowThreshold;
    } else if (
      Number.isFinite(parsedLowThreshold) &&
      Number.isInteger(parsedLowThreshold) &&
      parsedLowThreshold >= 0
    ) {
      lowThresholdNum = parsedLowThreshold;
    }

    let regularNum: number;
    let discountNum: number | null = null;
    let stockNum: number;

    let normalizedAttributes: { name: string; values: string[] }[] = [];
    const normalizedVariants: {
      id?: number;
      sku?: string | null;
      name: string;
      price: number;
      compare_at_price?: number | null;
      stock_quantity: number;
      attributes?: Record<string, string> | null;
      image_url?: string | null;
      is_active?: boolean;
      sort_order?: number;
    }[] = [];

    if (hasVariants) {
      normalizedAttributes = variantAttributes
        .slice(0, 5)
        .map((g) => ({
          name: g.name.trim(),
          values: g.values.map((v) => v.trim()).filter(Boolean),
        }))
        .filter((g) => g.name.length > 0 && g.values.length > 0);

      if (variantRows.length > 100) {
        showToast('A product can have at most 100 variant combinations.');
        return;
      }

      if (!isDraft) {
        if (normalizedAttributes.length === 0 || variantRows.length === 0) {
          showToast(
            'Add at least one variant option name and value, or remove variants.',
          );
          return;
        }

        const activeRows = variantRows.filter((r) => r.is_active);
        if (activeRows.length === 0) {
          showToast('Keep at least one variant active.');
          return;
        }

        for (let i = 0; i < variantRows.length; i += 1) {
          const row = variantRows[i];
          const pNum = Number(row.price);
          if (!Number.isFinite(pNum) || pNum <= 0) {
            showToast(
              `Enter a valid price greater than $0.00 for "${row.name}".`,
            );
            return;
          }
          let compareNum: number | null = null;
          if (row.compare_at_price.trim() !== '') {
            const parsedCompare = Number(row.compare_at_price);
            if (!Number.isFinite(parsedCompare) || parsedCompare <= pNum) {
              showToast(
                `Compare price for "${row.name}" must be higher than $${pNum.toFixed(2)}.`,
              );
              return;
            }
            compareNum = parsedCompare;
          }
          const sNum = Number(row.stock_quantity);
          if (
            row.stock_quantity.trim() === '' ||
            !Number.isFinite(sNum) ||
            !Number.isInteger(sNum) ||
            sNum < 0
          ) {
            showToast(
              `Stock for "${row.name}" must be a non-negative whole number.`,
            );
            return;
          }

          normalizedVariants.push({
            id: row.id,
            sku: row.sku.trim() || null,
            name: row.name,
            price: pNum,
            compare_at_price: compareNum,
            stock_quantity: sNum,
            attributes: row.attributes,
            image_url: row.image_url,
            is_active: row.is_active,
            sort_order: i,
          });
        }
      } else {
        for (let i = 0; i < variantRows.length; i += 1) {
          const row = variantRows[i];
          const rawP = row.price.trim();
          const pNum = rawP === '' ? 0 : Number(rawP);
          if (!Number.isFinite(pNum) || pNum < 0) {
            showToast(`Enter a valid price for "${row.name}".`);
            return;
          }
          let compareNum: number | null = null;
          if (row.compare_at_price.trim() !== '') {
            const parsedCompare = Number(row.compare_at_price);
            if (
              !Number.isFinite(parsedCompare) ||
              parsedCompare < 0 ||
              (pNum > 0 && parsedCompare <= pNum)
            ) {
              showToast(
                pNum > 0
                  ? `Compare price for "${row.name}" must be higher than $${pNum.toFixed(2)}.`
                  : `Enter a valid compare price for "${row.name}".`,
              );
              return;
            }
            compareNum = parsedCompare;
          }
          const rawS = row.stock_quantity.trim();
          const sNum = rawS === '' ? 0 : Number(rawS);
          if (!Number.isFinite(sNum) || !Number.isInteger(sNum) || sNum < 0) {
            showToast(
              `Stock for "${row.name}" must be a non-negative whole number.`,
            );
            return;
          }

          normalizedVariants.push({
            id: row.id,
            sku: row.sku.trim() || null,
            name: row.name.trim() || `Variant ${i + 1}`,
            price: pNum,
            compare_at_price: compareNum,
            stock_quantity: sNum,
            attributes: row.attributes,
            image_url: row.image_url,
            is_active: row.is_active,
            sort_order: i,
          });
        }
      }

      const activePrices = normalizedVariants
        .filter((v) => v.is_active !== false)
        .map((v) => v.price);
      regularNum = activePrices.length > 0 ? Math.min(...activePrices) : 0;
      stockNum = normalizedVariants
        .filter((v) => v.is_active !== false)
        .reduce((sum, v) => sum + v.stock_quantity, 0);
    } else {
      if (isDraft) {
        const rawRegular = regularPrice.trim();
        regularNum = rawRegular === '' ? 0 : Number(rawRegular);
        if (!Number.isFinite(regularNum) || regularNum < 0) {
          showToast('Regular price cannot be negative.');
          return;
        }

        if (discountPrice.trim() !== '') {
          const parsedDiscount = Number(discountPrice);
          if (
            !Number.isFinite(parsedDiscount) ||
            parsedDiscount < 0 ||
            (regularNum > 0 && parsedDiscount >= regularNum)
          ) {
            showToast(
              regularNum > 0
                ? 'Discount price must be less than regular price.'
                : 'Discount price cannot be negative.',
            );
            return;
          }
          discountNum = parsedDiscount > 0 ? parsedDiscount : null;
        }

        const rawStock = stockQuantity.trim();
        stockNum = rawStock === '' ? 0 : Number(rawStock);
        if (
          !Number.isFinite(stockNum) ||
          !Number.isInteger(stockNum) ||
          stockNum < 0
        ) {
          showToast('Stock quantity must be a non-negative whole number.');
          return;
        }
      } else {
        if (!regularPrice.trim()) {
          showToast('Please enter a regular price.');
          return;
        }
        regularNum = Number(regularPrice);
        if (!Number.isFinite(regularNum) || regularNum <= 0) {
          showToast('Regular price must be greater than $0.00.');
          return;
        }

        if (discountPrice.trim() !== '') {
          const parsedDiscount = Number(discountPrice);
          if (
            !Number.isFinite(parsedDiscount) ||
            parsedDiscount <= 0 ||
            parsedDiscount >= regularNum
          ) {
            showToast(
              'Discount price must be greater than $0.00 and less than regular price.',
            );
            return;
          }
          discountNum = parsedDiscount;
        }

        stockNum = Number(stockQuantity);
        if (
          stockQuantity.trim() === '' ||
          !Number.isFinite(stockNum) ||
          !Number.isInteger(stockNum) ||
          stockNum < 0
        ) {
          showToast('Stock quantity must be a non-negative whole number.');
          return;
        }
      }
    }

    const cleanSpecs: Record<string, string> = {};
    for (const row of specRows) {
      const k = row.key.trim();
      const v = row.value.trim();
      if (k && v) {
        cleanSpecs[k] = v;
      }
    }

    const seoKeywordsStr = tags.join(', ').slice(0, 255).trim() || null;
    const effectiveCategory = categoryId ? Number(categoryId) : null;
    const hasVariantRows = hasVariants && normalizedVariants.length > 0;
    const supportMediaUrls = supportMedia.map((m) => m.image_url);
    const existingImageMetaByUrl = new Map(
      supportMedia.map((img) => [img.image_url, img]),
    );

    const normalizedImages = hasVariants
      ? (() => {
          const orderedVariants = [
            ...normalizedVariants.filter((v) => v.is_active !== false),
            ...normalizedVariants.filter((v) => v.is_active === false),
          ];
          const seenUrls = new Set<string>();
          const derived: {
            id?: number;
            image_url: string;
            media_id?: number | null;
            sort_order: number;
            is_primary: boolean;
          }[] = [];

          for (const v of orderedVariants) {
            const url = v.image_url?.trim();
            if (!url || seenUrls.has(url)) continue;
            seenUrls.add(url);
            const matchedMeta = existingImageMetaByUrl.get(url);
            derived.push({
              id: matchedMeta?.id,
              image_url: url,
              media_id: matchedMeta?.media_id ?? null,
              sort_order: derived.length,
              is_primary: derived.length === 0,
            });
            if (derived.length >= 8) break;
          }

          if (derived.length === 0) {
            for (const g of supportMedia) {
              if (derived.length >= 8) break;
              if (!g.image_url || seenUrls.has(g.image_url)) continue;
              seenUrls.add(g.image_url);
              derived.push({
                id: g.id,
                image_url: g.image_url,
                media_id: g.media_id ?? null,
                sort_order: derived.length,
                is_primary: derived.length === 0,
              });
            }
          }

          return derived;
        })()
      : supportMedia.map((img, idx) => ({
          id: img.id,
          image_url: img.image_url,
          media_id: img.media_id ?? null,
          sort_order: idx,
          is_primary: idx === 0,
        }));

    const payload = {
      name: resolvedName,
      sku: sku.trim() || null,
      category_id: effectiveCategory,
      regular_price: regularNum,
      discount_price: discountNum,
      stock_quantity: stockNum,
      low_stock_threshold: lowThresholdNum,
      status: finalStatus,
      is_featured: isFeatured,
      free_shipping: freeShipping,
      description: description.trim() || null,
      specifications: Object.keys(cleanSpecs).length > 0 ? cleanSpecs : null,
      support_media: supportMediaUrls.length > 0 ? supportMediaUrls : null,
      seo_keywords: seoKeywordsStr,
      images: normalizedImages,
      attributes: hasVariants ? normalizedAttributes : [],
      variants: hasVariantRows ? normalizedVariants : [],
    };

    const primaryImg =
      normalizedImages.find((img) => img.is_primary) ||
      normalizedImages[0] ||
      null;
    const matchedCategory = effectiveCategory
      ? categories.find((c) => c.id === effectiveCategory) || null
      : null;

    const optimisticProduct: SellerProductItem = {
      id: isEdit && productId ? productId : -Date.now(),
      name: payload.name,
      slug: payload.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      sku: payload.sku || 'AUTO-SKU',
      regular_price: String(regularNum),
      discount_price: discountNum !== null ? String(discountNum) : null,
      stock_quantity: stockNum,
      low_stock_threshold: payload.low_stock_threshold,
      status: payload.status,
      is_featured: payload.is_featured,
      free_shipping: payload.free_shipping,
      description: payload.description,
      specifications: payload.specifications,
      support_media: payload.support_media,
      seo_keywords: payload.seo_keywords,
      attributes: payload.attributes,
      variants: payload.variants.map((v, idx) => ({
        id: v.id ?? -(idx + 1),
        name: v.name,
        sku: v.sku ?? null,
        price: v.price,
        compare_at_price: v.compare_at_price ?? null,
        stock_quantity: v.stock_quantity,
        image_url: v.image_url ?? null,
        attributes: v.attributes ?? null,
        is_active: v.is_active !== false,
        sort_order: v.sort_order ?? idx,
      })),
      category: matchedCategory
        ? { id: matchedCategory.id, name: matchedCategory.name }
        : null,
      primary_image: primaryImg ? { image_url: primaryImg.image_url } : null,
      created_at: new Date().toISOString(),
    };

    let rollbackFn: (() => void) | undefined;
    savingRef.current = true;
    setSaving(true);
    try {
      const res = await runOptimisticMutation({
        label: isEdit ? 'Update product' : 'Create product',
        applyOptimistic: () => {
          rollbackFn = onOptimisticSave?.(
            optimisticProduct,
            Boolean(isEdit && productId),
          );
        },
        commit: () =>
          isEdit && productId
            ? storeOwnerApi.updateProduct(productId, payload)
            : storeOwnerApi.createProduct(payload),
        onSuccess: () => {
          savedSuccessfullyRef.current = true;
          const savedUrls = new Set<string>([
            ...payload.images.map((img) => img.image_url),
            ...(payload.support_media ?? []),
            ...payload.variants
              .map((v) => v.image_url)
              .filter((u): u is string => Boolean(u)),
          ]);
          const discardedUploads = unsavedUploadsRef.current.filter(
            (item) => !savedUrls.has(item.image_url),
          );
          unsavedUploadsRef.current = [];
          if (discardedUploads.length > 0) {
            storeOwnerApi.cleanupMedia({
              media_ids: discardedUploads.map((item) => item.media_id),
              urls: discardedUploads.map((item) => item.image_url),
            });
          }
          showToast(
            isEdit
              ? finalStatus === 'draft'
                ? 'Draft saved.'
                : 'Product updated.'
              : finalStatus === 'draft'
                ? 'Saved as draft.'
                : 'Product published.',
          );
          onClose();
          void Promise.all([onSaved(), refreshCatalog()]);
        },
        rollback: () => {
          rollbackFn?.();
        },
        offlineRequest: {
          path:
            isEdit && productId
              ? `/store-owner/products/${productId}`
              : '/store-owner/products',
          method: isEdit && productId ? 'PUT' : 'POST',
          body: payload,
          dedupeKey:
            isEdit && productId ? `seller-prod-edit-${productId}` : undefined,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([onSaved(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to save product.',
      });

      if (res.status === 'queued') {
        savedSuccessfullyRef.current = true;
        const savedUrls = new Set<string>([
          ...payload.images.map((img) => img.image_url),
          ...(payload.support_media ?? []),
          ...payload.variants
            .map((v) => v.image_url)
            .filter((u): u is string => Boolean(u)),
        ]);
        const discardedUploads = unsavedUploadsRef.current.filter(
          (item) => !savedUrls.has(item.image_url),
        );
        unsavedUploadsRef.current = [];
        if (discardedUploads.length > 0) {
          storeOwnerApi.cleanupMedia({
            media_ids: discardedUploads.map((item) => item.media_id),
            urls: discardedUploads.map((item) => item.image_url),
          });
        }
        onClose();
      }
    } finally {
      savingRef.current = false;
      if (isMountedRef.current) {
        setSaving(false);
      }
    }
  };

  const activeVariantDrafts = variantRows.filter((r) => r.is_active);
  const variantTotalStock = activeVariantDrafts.reduce(
    (sum, r) => sum + Math.max(0, Number(r.stock_quantity) || 0),
    0,
  );

  const parsedRegular = Number(regularPrice) || 0;
  const parsedDiscount = Number(discountPrice) || 0;
  const effectivePrice =
    parsedDiscount > 0 && parsedDiscount < parsedRegular
      ? parsedDiscount
      : parsedRegular;
  const discountPct =
    parsedDiscount > 0 && parsedDiscount < parsedRegular
      ? Math.min(
          99,
          Math.max(
            1,
            Math.round(
              ((parsedRegular - parsedDiscount) / parsedRegular) * 100,
            ),
          ),
        )
      : 0;

  const statusBadge =
    status === 'published'
      ? { label: 'Active', tone: 'green' as const }
      : status === 'draft'
        ? { label: 'Draft', tone: 'amber' as const }
        : { label: 'Archived', tone: 'neutral' as const };

  const formId = 'seller-product-modal-form';

  const handleSubmitForm = (e: FormEvent) => {
    e.preventDefault();
    void submitProduct();
  };

  return (
    <DashboardModal
      open={open}
      onClose={handleCancelClose}
      title={isEdit ? 'Edit Product' : 'Add Product'}
      subtitle="Create or update product details, specifications, variants, pricing, and media."
      fullscreen
      hideCloseButton
        headerActions={
          <div className="flex flex-nowrap items-center gap-2">
            <SellerToolbarButton
              disabled={saving}
              onClick={handleCancelClose}
              className="!h-[32px] !px-3.5 !text-[12px] !rounded-full"
            >
              Cancel
            </SellerToolbarButton>
            <SellerToolbarButton
              disabled={saving || uploadingImg || loading}
              onClick={() => void submitProduct('draft')}
              className="inline-flex !h-[32px] !px-3.5 !text-[12px] !rounded-full"
            >
              <span className="sm:hidden">Draft</span>
              <span className="hidden sm:inline">Save as Draft</span>
            </SellerToolbarButton>
            <button
              type="submit"
              form={formId}
              disabled={saving || uploadingImg || loading}
              className="h-[32px] px-4 rounded-full bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12px] font-semibold inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
            >
              {saving
                ? 'Saving...'
                : isEdit
                  ? 'Save Changes'
                  : 'Publish Product'}
            </button>
          </div>
        }
      >
        <SkeletonReveal
          loading={loading}
          skeleton={<SellerProductFormSkeleton />}
        >
          <form
            id={formId}
            onSubmit={handleSubmitForm}
            className="max-w-[1360px] mx-auto w-full pb-6"
          >
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] xl:grid-cols-[minmax(0,1fr)_340px] gap-2.5 items-start">
              <div className="flex flex-col gap-2.5 min-w-0">
                <SellerCard padding="md" className="flex flex-col gap-4">
                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12.5px] font-medium text-[#71717A]">
                      Title
                    </span>
                    <textarea
                      ref={titleRef}
                      rows={1}
                      required={status !== 'draft'}
                      maxLength={150}
                      value={name}
                      onChange={(e) => {
                        setName(e.target.value.replace(/\r?\n/g, ' '));
                        syncTitleHeight();
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                        }
                      }}
                      placeholder='e.g. Xiaomi 18 Pro Max — 6.9" Flagship'
                      className="min-h-[40px] resize-none overflow-hidden border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] px-3.5 py-2 text-[13.5px] font-medium text-[#111111] leading-[1.45] outline-none"
                    />
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12.5px] font-medium text-[#71717A]">
                      Description
                    </span>
                    <textarea
                      ref={descriptionRef}
                      rows={4}
                      value={description}
                      onChange={(e) => {
                        setDescription(e.target.value);
                        syncDescriptionHeight();
                      }}
                      placeholder="Detailed specifications, warranty coverage, what's in the box..."
                      className="min-h-[104px] resize-none overflow-hidden border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] p-3 text-[13px] text-[#111111] leading-relaxed outline-none"
                    />
                  </label>
                </SellerCard>

                <SellerSpecsEditor
                  specs={specRows}
                  onChangeSpecs={setSpecRows}
                />

                <SellerVariantBuilder
                  key={syncKey ?? 'closed'}
                  enabled={hasVariants}
                  onToggleEnabled={setHasVariants}
                  attributes={variantAttributes}
                  onChangeAttributes={setVariantAttributes}
                  variants={variantRows}
                  onChangeVariants={setVariantRows}
                  productImages={supportMedia}
                  onUploadVariantImage={handleUploadVariantImage}
                  basePrice={regularPrice}
                  onShowToast={showToast}
                />

                <SellerCard padding="md" className="flex flex-col gap-3">
                  <div className="flex items-center justify-between gap-2.5">
                    <div>
                      <h2 className="text-[15px] font-semibold text-[#111111]">
                        Support Media
                      </h2>
                      <p className="text-[12px] text-[#71717A] mt-0.5">
                        Upload your supporting image of your product. Drag
                        images to reorder.
                      </p>
                    </div>
                    <span className="text-[11.5px] font-semibold text-[#8a8a8a] tabular-nums shrink-0">
                      {supportMedia.length} / 8
                    </span>
                  </div>

                  <div className="flex flex-wrap items-stretch gap-2.5">
                    {supportMedia.map((img, idx) => {
                      const isBeingDragged = draggedMediaIdx === idx;
                      const isDropTarget =
                        dragOverMediaIdx === idx &&
                        draggedMediaIdx !== null &&
                        draggedMediaIdx !== idx;

                      return (
                        <div
                          key={`${img.id ?? 'new'}-${img.image_url}-${idx}`}
                          draggable
                          onDragStart={(e) => {
                            setDraggedMediaIdx(idx);
                            e.dataTransfer.setData(
                              'application/x-kova-support-idx',
                              String(idx),
                            );
                            e.dataTransfer.setData(
                              'application/x-kova-image-url',
                              img.image_url,
                            );
                            e.dataTransfer.effectAllowed = 'copyMove';
                          }}
                          onDragOver={(e) => {
                            if (
                              draggedMediaIdx !== null &&
                              draggedMediaIdx !== idx
                            ) {
                              e.preventDefault();
                              e.dataTransfer.dropEffect = 'move';
                              if (dragOverMediaIdx !== idx) {
                                setDragOverMediaIdx(idx);
                              }
                            }
                          }}
                          onDragLeave={(e) => {
                            if (
                              !e.currentTarget.contains(
                                e.relatedTarget as Node | null,
                              )
                            ) {
                              setDragOverMediaIdx((prev) =>
                                prev === idx ? null : prev,
                              );
                            }
                          }}
                          onDrop={(e) => {
                            e.preventDefault();
                            if (
                              draggedMediaIdx !== null &&
                              draggedMediaIdx !== idx
                            ) {
                              handleReorderSupportMedia(draggedMediaIdx, idx);
                            }
                            setDraggedMediaIdx(null);
                            setDragOverMediaIdx(null);
                          }}
                          onDragEnd={() => {
                            setDraggedMediaIdx(null);
                            setDragOverMediaIdx(null);
                          }}
                          title="Drag to reorder"
                          className={`relative border rounded-[12px] overflow-hidden w-[116px] h-[116px] shrink-0 cursor-grab active:cursor-grabbing transition-all select-none ${
                            isDropTarget
                              ? 'border-[#ff6e20] ring-2 ring-[#ff6e20]/30 scale-[1.02]'
                              : isBeingDragged
                                ? 'opacity-45 border-[#ff6e20]'
                                : 'border-[#ececec] bg-white hover:border-[#cccccc]'
                          }`}
                        >
                          <img
                            src={img.image_url}
                            alt={`Support media ${idx + 1}`}
                            draggable={false}
                            className="w-full h-full object-cover pointer-events-none"
                          />
                          <span className="pointer-events-none absolute bottom-1.5 left-1.5 bg-black/65 backdrop-blur-xs text-white text-[10px] font-bold px-1.5 py-0.5 rounded-[6px] tabular-nums">
                            {idx + 1}
                          </span>
                          <button
                            type="button"
                            aria-label={`Remove support media ${idx + 1}`}
                            title="Remove image"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleRemoveSupportMedia(idx);
                            }}
                            className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-black/70 hover:bg-[#e5322d] text-white flex items-center justify-center transition-colors cursor-pointer"
                          >
                            <FigmaIcon name="x" className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}

                    {supportMedia.length < 8 && (
                      <label
                        onDragOver={(e) => {
                          if (draggedMediaIdx !== null) return;
                          e.preventDefault();
                          e.dataTransfer.dropEffect = 'copy';
                          if (!draggingImages) setDraggingImages(true);
                        }}
                        onDragLeave={() => setDraggingImages(false)}
                        onDrop={handleProductDrop}
                        className={`flex-1 min-w-[210px] min-h-[116px] border border-dashed transition-all px-4 py-4 flex flex-col items-center justify-center gap-1 cursor-pointer text-center rounded-[12px] ${
                          draggingImages
                            ? 'border-[#ff6e20] bg-[#ffefe6] ring-2 ring-[#ff6e20]/25'
                            : 'border-[#ff6e20]/65 bg-[#fffaf7] hover:bg-[#ffefe6]/60'
                        }`}
                      >
                        <FigmaIcon
                          name="upload"
                          className="w-4 h-4 text-[#ff6e20]"
                        />
                        <span className="text-[12.5px] font-semibold text-[#ff6e20]">
                          {uploadingImg
                            ? 'Uploading images...'
                            : draggingImages
                              ? 'Drop images here'
                              : 'Drag & drop or click to upload'}
                        </span>
                        <span className="text-[11px] text-[#8a8a8a]">
                          PNG, JPG, WebP · Max 20MB
                        </span>
                        <input
                          type="file"
                          multiple
                          disabled={uploadingImg}
                          accept="image/*"
                          onChange={handleImageUpload}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                </SellerCard>
              </div>

              <div className="flex flex-col gap-2.5 lg:sticky lg:top-0 min-w-0">
                <SellerCard padding="md" className="flex flex-col gap-4">
                  <div className="flex flex-col gap-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-[#71717A]">
                        Status
                      </span>
                      <SellerStatusBadge
                        label={statusBadge.label}
                        tone={statusBadge.tone}
                      />
                    </div>
                    <SelectDropdown
                      ariaLabel="Product status"
                      value={status}
                      onChange={(val) =>
                        setStatus(val as 'draft' | 'published' | 'archived')
                      }
                      options={[
                        { value: 'published', label: 'Active (Published)' },
                        { value: 'draft', label: 'Draft (Hidden)' },
                        { value: 'archived', label: 'Archived' },
                      ]}
                      className="kova-seller-select h-[38px] border border-[#E6E6E8] rounded-[10px] px-3 text-[13px] font-medium bg-white outline-none w-full"
                    />
                  </div>

                  <div className="border-t border-[#f1f1f1]" />

                  <label className="flex flex-col gap-1.5">
                    <span className="text-[12.5px] font-medium text-[#71717A]">
                      Select Category
                    </span>
                    <SelectDropdown
                      ariaLabel="Select Category"
                      value={categoryId}
                      onChange={setCategoryId}
                      options={[
                        { value: '', label: 'No category' },
                        ...categories.map((c) => ({
                          value: String(c.id),
                          label: c.name,
                        })),
                      ]}
                      className="kova-seller-select h-[38px] border border-[#E6E6E8] rounded-[10px] px-3 text-[13px] font-medium bg-white outline-none w-full"
                    />
                  </label>

                  <div className="flex flex-col gap-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[12.5px] font-medium text-[#71717A]">
                        Tag (maximum 20)
                      </span>
                      <span className="text-[11px] text-[#8a8a8a] tabular-nums">
                        {tags.length}/20
                      </span>
                    </div>
                    <div className="kova-chip-bar min-h-[42px] rounded-[10px] px-2.5 py-1.5 flex flex-wrap items-center gap-1.5">
                      {tags.map((tag, idx) => {
                        const isEditingThisTag = editingTag?.idx === idx;
                        return (
                          <span
                            key={`${tag}-${idx}`}
                            onDoubleClick={() => {
                              if (!isEditingThisTag) {
                                setEditingTag({ idx, draft: tag });
                              }
                            }}
                            title="Double-click to edit"
                            className={`inline-flex items-center gap-1 bg-[#F4F4F5] border rounded-full pl-2.5 pr-1.5 py-0.5 text-[11.5px] font-medium text-[#111111] ${
                              isEditingThisTag
                                ? 'border-[#ff6e20] ring-2 ring-[#ff6e20]/20'
                                : 'border-[#EAEAEA] cursor-text'
                            }`}
                          >
                            {isEditingThisTag ? (
                              <input
                                type="text"
                                autoFocus
                                maxLength={40}
                                value={editingTag.draft}
                                onChange={(e) =>
                                  setEditingTag((prev) =>
                                    prev
                                      ? { ...prev, draft: e.target.value }
                                      : null,
                                  )
                                }
                                onBlur={commitEditTag}
                                onKeyDown={(e) => {
                                  if (e.key === 'Enter') {
                                    e.preventDefault();
                                    commitEditTag();
                                  } else if (e.key === 'Escape') {
                                    e.preventDefault();
                                    setEditingTag(null);
                                  }
                                }}
                                aria-label={`Edit tag ${tag}`}
                                style={{
                                  width: `${Math.max(4, editingTag.draft.length + 1)}ch`,
                                }}
                                className="kova-inline-input bg-transparent border-0 text-[11.5px] font-medium text-[#111111] outline-none max-w-[160px]"
                              />
                            ) : (
                              <span>{tag}</span>
                            )}
                            <button
                              type="button"
                              aria-label={`Remove tag ${tag}`}
                              onClick={() => removeTag(tag)}
                              className="text-[#8a8a8a] hover:text-[#e5322d] cursor-pointer"
                            >
                              <FigmaIcon name="x" className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                      <input
                        type="text"
                        value={tagInput}
                        onChange={(e) => setTagInput(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ',') {
                            e.preventDefault();
                            addTagsFromInput(tagInput);
                          } else if (
                            e.key === 'Backspace' &&
                            !tagInput &&
                            tags.length > 0
                          ) {
                            e.preventDefault();
                            removeTag(tags[tags.length - 1]);
                          }
                        }}
                        placeholder={
                          tags.length >= 20 ? 'Limit reached' : 'Add tag'
                        }
                        disabled={tags.length >= 20}
                        className="kova-inline-input flex-1 min-w-[90px] bg-transparent border-0 text-[12.5px] outline-none"
                      />
                    </div>
                  </div>

                  <div className="border-t border-[#f1f1f1]" />

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] font-semibold text-[#111111]">
                        Feature on storefront
                      </p>
                      <p className="text-[11px] text-[#8a8a8a] leading-snug mt-0.5">
                        Highlight in your store&apos;s featured section.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={isFeatured}
                      onChange={setIsFeatured}
                      ariaLabel="Toggle feature on storefront"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <p className="text-[12.5px] font-semibold text-[#111111]">
                        Free shipping
                      </p>
                      <p className="text-[11px] text-[#8a8a8a] leading-snug mt-0.5">
                        Offer free delivery regardless of order amount.
                      </p>
                    </div>
                    <ToggleSwitch
                      checked={freeShipping}
                      onChange={setFreeShipping}
                      ariaLabel="Toggle free shipping"
                    />
                  </div>
                </SellerCard>

                <SellerCard padding="md" className="flex flex-col gap-3.5">
                  <div>
                    <h2 className="text-[15px] font-semibold text-[#111111]">
                      {hasVariants
                        ? 'Inventory & SKU'
                        : 'Pricing, Inventory & SKU'}
                    </h2>
                    <p className="text-[12px] text-[#71717A] mt-0.5">
                      {hasVariants
                        ? 'Price and total stock sync automatically from your active variants.'
                        : 'Set regular pricing, optional promo discount, stock count, and SKU.'}
                    </p>
                  </div>

                  {!hasVariants ? (
                    <div className="flex flex-col gap-3">
                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="flex flex-col gap-1.5">
                          <span className="text-[12.5px] font-medium text-[#71717A]">
                            Regular price (USD)
                          </span>
                          <div className="relative flex items-center">
                            <span className="absolute left-3 text-[13px] text-[#8a8a8a] pointer-events-none">
                              $
                            </span>
                            <input
                              type="number"
                              required={status !== 'draft'}
                              step="0.01"
                              min={status === 'draft' ? 0 : 0.01}
                              value={regularPrice}
                              onChange={(e) => setRegularPrice(e.target.value)}
                              placeholder="0.00"
                              className="h-[38px] w-full border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] pl-7 pr-3 text-[13px] tabular-nums outline-none"
                            />
                          </div>
                        </label>

                        <label className="flex flex-col gap-1.5">
                          <span className="text-[12.5px] font-medium text-[#71717A]">
                            Sale price (optional)
                          </span>
                          <div className="relative flex items-center">
                            <span className="absolute left-3 text-[13px] text-[#8a8a8a] pointer-events-none">
                              $
                            </span>
                            <input
                              type="number"
                              step="0.01"
                              min={0}
                              value={discountPrice}
                              onChange={(e) => setDiscountPrice(e.target.value)}
                              placeholder="0.00"
                              className="h-[38px] w-full border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] pl-7 pr-3 text-[13px] tabular-nums outline-none"
                            />
                          </div>
                          {discountPct > 0 && (
                            <span className="text-[11px] text-[#029500] font-semibold">
                              -{discountPct}% off (${effectivePrice.toFixed(2)}{' '}
                              USD)
                            </span>
                          )}
                        </label>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <label className="flex flex-col gap-1.5">
                          <span className="text-[12.5px] font-medium text-[#71717A]">
                            Stock quantity
                          </span>
                          <input
                            type="number"
                            required={status !== 'draft'}
                            min={0}
                            value={stockQuantity}
                            onChange={(e) => setStockQuantity(e.target.value)}
                            className="h-[38px] border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] px-3 text-[13px] tabular-nums outline-none"
                          />
                        </label>

                        <label className="flex flex-col gap-1.5">
                          <span
                            title="Alerts when stock drops to or below this count"
                            className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#71717A] w-fit cursor-help"
                          >
                            <span>Low stock threshold</span>
                            <FigmaIcon
                              name="help-circle"
                              className="w-3.5 h-3.5 text-[#979797]"
                            />
                          </span>
                          <input
                            type="number"
                            min={0}
                            value={lowStockThreshold}
                            onChange={(e) =>
                              setLowStockThreshold(e.target.value)
                            }
                            className="h-[38px] border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] px-3 text-[13px] tabular-nums outline-none"
                          />
                        </label>
                      </div>

                      <label className="flex flex-col gap-1.5">
                        <span className="text-[12.5px] font-medium text-[#71717A]">
                          Base SKU (optional)
                        </span>
                        <input
                          type="text"
                          value={sku}
                          onChange={(e) => setSku(e.target.value)}
                          placeholder="Auto-generated if left blank"
                          className="h-[38px] border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] px-3 text-[13px] font-mono outline-none"
                        />
                      </label>
                    </div>
                  ) : (
                    <div className="flex flex-col gap-3">
                      <label className="flex flex-col gap-1.5">
                        <span className="text-[12.5px] font-medium text-[#71717A]">
                          Base SKU (optional)
                        </span>
                        <input
                          type="text"
                          value={sku}
                          onChange={(e) => setSku(e.target.value)}
                          placeholder="Auto-generated if left blank"
                          className="h-[38px] border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] px-3 text-[13px] font-mono outline-none"
                        />
                      </label>

                      <div className="flex flex-col gap-1.5">
                        <span className="text-[12.5px] font-medium text-[#71717A]">
                          Active variant stock
                        </span>
                        <div className="h-[38px] bg-[#fafafa] border border-[#E6E6E8] rounded-[10px] px-3 flex items-center text-[13px] font-semibold text-[#111111] tabular-nums">
                          {variantTotalStock} units ·{' '}
                          {activeVariantDrafts.length} active
                        </div>
                      </div>

                      <label className="flex flex-col gap-1.5">
                        <span
                          title="Alerts when stock drops to or below this count"
                          className="inline-flex items-center gap-1 text-[12.5px] font-medium text-[#71717A] w-fit cursor-help"
                        >
                          <span>Low stock threshold</span>
                          <FigmaIcon
                            name="help-circle"
                            className="w-3.5 h-3.5 text-[#979797]"
                          />
                        </span>
                        <input
                          type="number"
                          min={0}
                          value={lowStockThreshold}
                          onChange={(e) => setLowStockThreshold(e.target.value)}
                          className="h-[38px] border border-[#E6E6E8] focus:border-[#ff6e20] rounded-[10px] px-3 text-[13px] tabular-nums outline-none"
                        />
                      </label>
                    </div>
                  )}
                </SellerCard>
              </div>
            </div>
          </form>
        </SkeletonReveal>
      </DashboardModal>
  );
}

export function SellerProductFormPage() {
  const { productId } = useParams<{ productId: string }>();
  return (
    <Navigate
      to={
        productId
          ? `/seller/products?edit=${encodeURIComponent(productId)}`
          : '/seller/products?add=1'
      }
      replace
    />
  );
}
