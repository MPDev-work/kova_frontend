import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Link,
  Navigate,
  useNavigate,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  Clock,
  Eye,
  KeyRound,
  Loader2,
  PauseCircle,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { FigmaIcon } from '../../components/FigmaIcon';
import { useStore } from '../../context/StoreContext';
import { useConfirmDelete } from '../../context/ConfirmDeleteContext';
import { ApiError, authApi, checkoutApi, customerApi } from '../../services/api';
import {
  DEFAULT_NOTIFICATION_PREFS,
  DEFAULT_PRIVACY_PREFS,
  type Address,
  type NotificationPreferences,
  type PrivacyPreferences,
  type ReviewItem,
  type ShippingMethod,
} from '../../types/marketplace';
import { formatShortDate } from '../../utils/currency';
import { DashboardModal } from '../../components/DashboardPrimitives';
import { OtpInputBlocks } from '../../components/OtpInputBlocks';
import { ContactVerificationCard } from '../../components/ContactVerificationCard';
import { ProductCard } from '../../components/ProductCard';
import { VerifiedBadge } from '../../components/VerifiedBadge';
import { CambodiaLocationSelector } from '../../components/CambodiaLocationSelector';
import { AddressDeliveryMethodSelector } from '../../components/CheckoutAddressDeliveryCard';
import { ToggleSwitch } from '../../components/ToggleSwitch';
import { SelectDropdown } from '../../components/SelectDropdown';
import { PasswordInput } from '../../components/PasswordInput';
import { AvatarCropModal } from '../../components/AvatarCropModal';
import {
  SellerCard,
  SellerPrimaryButton,
  SellerStatsStrip,
  SellerStatusBadge,
  SellerToolbar,
  SellerToolbarButton,
} from '../../components/SellerUiPrimitives';
import { validateUploadFile } from '../../utils/mediaUpload';
import {
  isValidEmail,
  isValidPhoneNumber,
  validateAddressFields,
} from '../../utils/validation';

const SECURITY_NAV_TABS = [
  { key: 'security', label: 'Sign-in & Contact', to: '/account/security', icon: 'shield' as const },
  { key: 'password', label: 'Password', to: '/account/password', icon: 'key' as const },
  { key: 'deactivate', label: 'Deactivate', to: '/account/deactivate', icon: 'pause-circle' as const },
  { key: 'delete', label: 'Delete Account', to: '/account/delete', icon: 'trash' as const, danger: true },
] as const;

function AccountSecuritySubNav({
  active,
}: {
  active: 'security' | 'password' | 'deactivate' | 'delete';
}) {
  return (
    <SellerToolbar
      left={
        <>
          {SECURITY_NAV_TABS.map((tab) => {
            const isActive = tab.key === active;
            const isDanger = 'danger' in tab && tab.danger;
            return (
              <Link
                key={tab.key}
                to={tab.to}
                className={`kova-seller-toolbar-btn h-[34px] rounded-[10px] border px-3 text-[12.5px] font-medium inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap ${
                  isActive
                    ? isDanger
                      ? 'is-active border-[#e5322d] bg-[#fdecec] text-[#e5322d]'
                      : 'is-active border-[#FF6E20] bg-[#FFF6F1] text-[#FF6E20]'
                    : isDanger
                      ? 'border-[#E6E6E8] bg-white text-[#52525B] hover:text-[#e5322d]'
                      : 'border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[#27272A]'
                }`}
              >
                <FigmaIcon name={tab.icon} className="w-3.5 h-3.5 shrink-0" />
                <span>{tab.label}</span>
              </Link>
            );
          })}
        </>
      }
    />
  );
}

export function MyProfilePage() {
  const {
    user,
    orders,
    addresses,
    followedStores,
    updateProfile,
    uploadAvatar,
    showToast,
  } = useStore();

  const [nameDraft, setNameDraft] = useState<string | null>(null);
  const [phoneDraft, setPhoneDraft] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [pendingAvatarFile, setPendingAvatarFile] = useState<File | null>(null);
  const [avatarFailedUrl, setAvatarFailedUrl] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  if (!user) return null;

  const name = nameDraft ?? (user.name || '');
  const phone = phoneDraft ?? (user.phone || '');

  const initials = user.name
    .split(' ')
    .map((s) => s[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();

  const avatarSrc =
    typeof user.avatar === 'string' && user.avatar.trim()
      ? user.avatar.trim()
      : null;
  const showAvatarImg = Boolean(avatarSrc && avatarFailedUrl !== avatarSrc);
  const hasLinkedEmail = Boolean(user.email?.trim());
  const hasLinkedPhone = Boolean(user.phone?.trim());
  const activeOrdersCount = orders.filter(
    (o) => !['delivered', 'completed', 'cancelled', 'refunded'].includes(o.status),
  ).length;
  const isSellerOrPending = Boolean(
    user.roles?.includes('store_owner') ||
      (user.store && user.store.status !== 'rejected'),
  );

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: Record<string, string> = {};
    const trimmedName = name.trim();
    const trimmedPhone = phone.trim();

    if (!trimmedName) {
      nextErrors.name = 'Full name is required.';
    } else if (trimmedName.length > 100) {
      nextErrors.name = 'Full name must be 100 characters or fewer.';
    }
    if (trimmedPhone && !isValidPhoneNumber(trimmedPhone)) {
      nextErrors.phone =
        'Enter a valid phone number (e.g. 012 345 678 or +855 12 345 678).';
    }
    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      await updateProfile({ name: trimmedName, phone: trimmedPhone || null });
      setNameDraft(null);
      setPhoneDraft(null);
    } catch (err) {
      if (err instanceof ApiError && err.errors) {
        const mapped: Record<string, string> = {};
        Object.entries(err.errors).forEach(([k, msgs]) => {
          if (msgs[0]) mapped[k] = msgs[0];
        });
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
          return;
        }
      }
      const msg =
        err instanceof ApiError ? err.message : 'Unable to save profile.';
      setFieldErrors({ phone: msg });
      showToast(msg, 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const err = validateUploadFile(file, 'image');
    if (err) {
      showToast(err, 'warning');
      return;
    }
    setPendingAvatarFile(file);
  };

  const handleConfirmCroppedAvatar = async (croppedFile: File) => {
    setUploading(true);
    try {
      await uploadAvatar(croppedFile);
      setPendingAvatarFile(null);
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Image upload failed. Please try again.',
        'error',
      );
    } finally {
      setUploading(false);
    }
  };

  const isProfileDirty =
    name.trim() !== (user.name || '').trim() ||
    phone.trim() !== (user.phone || '').trim();

  return (
    <div className="flex flex-col gap-2.5">
      <SellerStatsStrip
        items={[
          {
            label: 'Orders',
            value: String(orders.length),
            badge: activeOrdersCount > 0 ? `${activeOrdersCount} active` : undefined,
            badgeTone: 'orange',
            sub: `${addresses.length} saved address${addresses.length === 1 ? '' : 'es'}`,
          },
          {
            label: 'Email',
            value: user.email_verified_at
              ? 'Verified'
              : hasLinkedEmail
                ? 'Unverified'
                : 'Not set',
            badge: user.email_verified_at ? 'Confirmed' : undefined,
            badgeTone: 'green',
            sub: user.email || 'No email linked',
          },
          {
            label: 'Phone',
            value: user.phone_verified_at
              ? 'Verified'
              : hasLinkedPhone
                ? 'Unverified'
                : 'Optional',
            badge: user.phone_verified_at ? 'Confirmed' : undefined,
            badgeTone: 'green',
            sub: user.phone || 'Not linked yet',
          },
          {
            label: 'Member since',
            value: user.created_at ? formatShortDate(user.created_at) : 'Active',
            sub: `${followedStores.length} followed store${followedStores.length === 1 ? '' : 's'}`,
          },
        ]}
      />

      <AvatarCropModal
        open={Boolean(pendingAvatarFile)}
        file={pendingAvatarFile}
        uploading={uploading}
        variant="seller"
        onCancel={() => setPendingAvatarFile(null)}
        onConfirm={handleConfirmCroppedAvatar}
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <SellerCard padding="md">
            <form onSubmit={handleSave} noValidate className="flex flex-col gap-4">
              <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#EFEFEF]">
                <div className="flex items-center gap-3.5 min-w-0">
                  {showAvatarImg && avatarSrc ? (
                    <img
                      src={avatarSrc}
                      alt={user.name}
                      onError={() => setAvatarFailedUrl(avatarSrc)}
                      className="w-16 h-16 rounded-[12px] object-cover border border-[#EAEAEA] bg-white shrink-0"
                    />
                  ) : (
                    <span className="w-16 h-16 rounded-[12px] bg-[#ffefe6] text-[#ff6e20] text-[20px] font-bold flex items-center justify-center shrink-0">
                      {initials}
                    </span>
                  )}

                  <div className="min-w-0">
                    <p className="text-[15.5px] font-semibold text-[#111111] flex items-center gap-1.5">
                      <span className="truncate">{user.name}</span>
                      {user.email_verified_at && (
                        <VerifiedBadge size="xs" label="Verified email" />
                      )}
                    </p>
                    <p className="text-[12.5px] text-[#71717A] truncate mt-0.5">
                      {user.email || user.phone || 'Customer account'}
                    </p>
                  </div>
                </div>

                <div className="shrink-0">
                  <input
                    ref={fileRef}
                    type="file"
                    accept="image/*"
                    onChange={handleAvatarChange}
                    className="hidden"
                  />
                  <SellerToolbarButton
                    disabled={uploading}
                    onClick={() => fileRef.current?.click()}
                  >
                    <FigmaIcon name="camera" className="w-3.5 h-3.5" />
                    <span>{uploading ? 'Uploading...' : 'Change photo'}</span>
                  </SellerToolbarButton>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-[#111111]">
                    Full name
                  </span>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={name}
                    aria-invalid={Boolean(fieldErrors.name) || undefined}
                    onChange={(e) => {
                      setNameDraft(e.target.value);
                      clearFieldError('name');
                    }}
                    className={`h-[40px] bg-white border rounded-[10px] px-3.5 text-[13px] text-[#111111] outline-none transition-colors ${
                      fieldErrors.name
                        ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                        : 'border-[#EAEAEA] focus:border-[#ff6e20]'
                    }`}
                  />
                  {fieldErrors.name && (
                    <span
                      role="alert"
                      className="text-[11.5px] font-medium text-[#e5322d]"
                    >
                      {fieldErrors.name}
                    </span>
                  )}
                </label>

                <label className="flex flex-col gap-1.5">
                  <span className="text-[12px] font-semibold text-[#111111]">
                    Phone number{' '}
                    <span className="font-normal text-[#71717A]">(optional)</span>
                  </span>
                  <input
                    type="text"
                    value={phone}
                    aria-invalid={Boolean(fieldErrors.phone) || undefined}
                    onChange={(e) => {
                      setPhoneDraft(e.target.value);
                      clearFieldError('phone');
                    }}
                    placeholder="+855 12 345 678"
                    className={`h-[40px] bg-white border rounded-[10px] px-3.5 text-[13px] text-[#111111] outline-none transition-colors ${
                      fieldErrors.phone
                        ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                        : 'border-[#EAEAEA] focus:border-[#ff6e20]'
                    }`}
                  />
                  {fieldErrors.phone && (
                    <span
                      role="alert"
                      className="text-[11.5px] font-medium text-[#e5322d]"
                    >
                      {fieldErrors.phone}
                    </span>
                  )}
                </label>

                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[12px] font-semibold text-[#111111]">
                      Email address
                    </span>
                    <Link
                      to="/account/security"
                      className="text-[11.5px] font-semibold text-[#ff6e20] hover:underline"
                    >
                      {user.email ? 'Change in Security' : 'Add in Security'}
                    </Link>
                  </div>
                  <input
                    type="email"
                    disabled
                    value={user.email || ''}
                    placeholder="Not linked"
                    className="h-[40px] border border-[#EAEAEA] bg-[#FAFAFB] text-[#71717A] rounded-[10px] px-3.5 text-[13px] outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-[#EFEFEF]">
                {isProfileDirty && (
                  <SellerToolbarButton
                    disabled={saving}
                    onClick={() => {
                      setNameDraft(null);
                      setPhoneDraft(null);
                      setFieldErrors({});
                    }}
                  >
                    Reset
                  </SellerToolbarButton>
                )}
                <button
                  type="submit"
                  disabled={!isProfileDirty || saving}
                  className={`h-[36px] px-4 rounded-[10px] text-[12.5px] font-semibold inline-flex items-center gap-1.5 transition-colors shrink-0 ${
                    isProfileDirty
                      ? 'bg-[#ff6e20] hover:bg-[#e85d12] text-white cursor-pointer disabled:opacity-60'
                      : 'kova-seller-stat-badge-green bg-[#EAF7EE] text-[#15803D] cursor-default'
                  }`}
                >
                  {saving ? (
                    <span>Saving...</span>
                  ) : isProfileDirty ? (
                    <span>Save profile</span>
                  ) : (
                    <>
                      <FigmaIcon name="check" className="w-3.5 h-3.5" />
                      <span>Saved</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          </SellerCard>

          <ContactVerificationCard phoneDraft={phone} variant="seller" />
        </div>

        <div className="flex flex-col gap-2.5 min-w-0">
          <SellerCard padding="md" className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                <ShieldCheck size={16} strokeWidth={1} absoluteStrokeWidth />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#111111]">
                Account overview
              </h2>
            </div>

            <dl className="flex flex-col divide-y divide-[#EFEFEF] text-[12.5px] mt-1">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#71717A]">Role</dt>
                <dd className="font-semibold text-[#111111]">Customer</dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#71717A]">Email</dt>
                <dd>
                  <SellerStatusBadge
                    label={user.email_verified_at ? 'Verified' : 'Unverified'}
                    tone={user.email_verified_at ? 'green' : 'amber'}
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#71717A]">Phone</dt>
                <dd>
                  <SellerStatusBadge
                    label={
                      user.phone_verified_at
                        ? 'Verified'
                        : hasLinkedPhone
                          ? 'Unverified'
                          : 'Not linked'
                    }
                    tone={
                      user.phone_verified_at
                        ? 'green'
                        : hasLinkedPhone
                          ? 'amber'
                          : 'neutral'
                    }
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#71717A]">Saved addresses</dt>
                <dd className="font-semibold text-[#111111] tabular-nums">
                  {addresses.length}
                </dd>
              </div>
              {user.created_at && (
                <div className="flex items-center justify-between py-2.5">
                  <dt className="text-[#71717A]">Joined</dt>
                  <dd className="font-semibold text-[#111111]">
                    {formatShortDate(user.created_at)}
                  </dd>
                </div>
              )}
            </dl>
          </SellerCard>

          <SellerCard padding="md" className="flex flex-col gap-2">
            <h2 className="text-[14.5px] font-semibold text-[#111111] mb-0.5">
              Shortcuts
            </h2>
            <Link
              to="/account/security"
              className="bg-[#FAFAFB] hover:bg-[#EFEFF1] rounded-[10px] px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px] font-medium text-[#111111] transition-colors"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <FigmaIcon name="shield" className="w-4 h-4 text-[#71717A] shrink-0" />
                <span className="truncate">Security &amp; password</span>
              </span>
              <FigmaIcon name="chevron-right" className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            </Link>
            <Link
              to="/account/notification-preferences"
              className="bg-[#FAFAFB] hover:bg-[#EFEFF1] rounded-[10px] px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px] font-medium text-[#111111] transition-colors"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <FigmaIcon name="bell" className="w-4 h-4 text-[#71717A] shrink-0" />
                <span className="truncate">Notification preferences</span>
              </span>
              <FigmaIcon name="chevron-right" className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            </Link>
            <Link
              to="/account/privacy"
              className="bg-[#FAFAFB] hover:bg-[#EFEFF1] rounded-[10px] px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px] font-medium text-[#111111] transition-colors"
            >
              <span className="inline-flex items-center gap-2.5 min-w-0">
                <FigmaIcon name="eye" className="w-4 h-4 text-[#71717A] shrink-0" />
                <span className="truncate">Privacy settings</span>
              </span>
              <FigmaIcon name="chevron-right" className="w-3.5 h-3.5 text-[#71717A] shrink-0" />
            </Link>
            {!isSellerOrPending && (
              <Link
                to="/become-a-seller"
                className="bg-[#ffefe6] hover:bg-[#ffdfcd] rounded-[10px] px-3 py-2.5 flex items-center justify-between gap-2 text-[12.5px] font-semibold text-[#ff6e20] transition-colors"
              >
                <span className="inline-flex items-center gap-2.5 min-w-0">
                  <FigmaIcon name="shopping-bag" className="w-4 h-4 shrink-0" />
                  <span className="truncate">Sell on Kova</span>
                </span>
                <FigmaIcon name="chevron-right" className="w-3.5 h-3.5 shrink-0" />
              </Link>
            )}
          </SellerCard>
        </div>
      </div>
    </div>
  );
}

function AddressFormModal({
  open,
  editingAddress,
  onClose,
}: {
  open: boolean;
  editingAddress: Address | null;
  onClose: () => void;
}) {
  const { addAddress, updateAddress, user, showToast } = useStore();
  const isEdit = Boolean(editingAddress);
  const syncKey = open ? String(editingAddress?.id ?? 'new') : null;
  const [prevSyncKey, setPrevSyncKey] = useState<string | null>(syncKey);

  const [fullName, setFullName] = useState(
    editingAddress?.full_name || user?.name || '',
  );
  const [phone, setPhone] = useState(
    editingAddress?.phone || user?.phone || '',
  );
  const [province, setProvince] = useState(
    editingAddress?.province || 'Phnom Penh',
  );
  const [district, setDistrict] = useState(
    editingAddress ? editingAddress.district || '' : 'Chamkar Mon',
  );
  const [commune, setCommune] = useState(
    editingAddress ? editingAddress.commune || '' : 'Tonle Basak',
  );
  const [street, setStreet] = useState(editingAddress?.address_line_1 || '');
  const [shippingMethodId, setShippingMethodId] = useState<number | null>(
    editingAddress?.shipping_method_id ?? null,
  );
  const [shippingMethods, setShippingMethods] = useState<ShippingMethod[]>([]);
  const [methodsLoading, setMethodsLoading] = useState(false);
  const [isDefault, setIsDefault] = useState(
    editingAddress ? Boolean(editingAddress.is_default) : true,
  );
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  if (open && syncKey !== prevSyncKey) {
    setPrevSyncKey(syncKey);
    setFullName(editingAddress?.full_name || user?.name || '');
    setPhone(editingAddress?.phone || user?.phone || '');
    setProvince(editingAddress?.province || 'Phnom Penh');
    setDistrict(editingAddress ? editingAddress.district || '' : 'Chamkar Mon');
    setCommune(editingAddress ? editingAddress.commune || '' : 'Tonle Basak');
    setStreet(editingAddress?.address_line_1 || '');
    setShippingMethodId(editingAddress?.shipping_method_id ?? null);
    setIsDefault(editingAddress ? Boolean(editingAddress.is_default) : true);
    setFieldErrors({});
    setSaving(false);
  } else if (!open && prevSyncKey !== null) {
    setPrevSyncKey(null);
  }

  useEffect(() => {
    if (!open) return;
    let active = true;
    const loadMethods = async () => {
      setMethodsLoading(true);
      try {
        const list = await checkoutApi.getShippingMethods();
        if (!active) return;
        setShippingMethods(list);
      } catch {
        if (active) setShippingMethods([]);
      } finally {
        if (active) setMethodsLoading(false);
      }
    };
    void loadMethods();
    return () => {
      active = false;
    };
  }, [open]);

  const clearFieldError = (field: string) => {
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const errors = validateAddressFields({
      full_name: fullName,
      phone,
      province,
      address_line_1: street,
      shipping_method_id: shippingMethodId,
      requireShippingMethod: shippingMethods.length > 0,
    });
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setSaving(true);
    try {
      if (editingAddress) {
        await updateAddress(editingAddress.id, {
          type: editingAddress.type || 'shipping',
          full_name: fullName.trim(),
          phone: phone.trim(),
          province,
          district: district || null,
          commune: commune || null,
          address_line_1: street.trim(),
          address_line_2: editingAddress.address_line_2 ?? null,
          postal_code: editingAddress.postal_code ?? null,
          shipping_method_id: shippingMethodId,
          is_default: isDefault,
        });
      } else {
        await addAddress({
          type: 'shipping',
          full_name: fullName.trim(),
          phone: phone.trim(),
          province,
          district: district || null,
          commune: commune || null,
          address_line_1: street.trim(),
          shipping_method_id: shippingMethodId,
          is_default: isDefault,
        });
      }
      onClose();
    } catch (err) {
      if (err instanceof ApiError && err.errors) {
        const mapped: Record<string, string> = {};
        Object.entries(err.errors).forEach(([k, msgs]) => {
          if (msgs[0]) mapped[k] = msgs[0];
        });
        if (Object.keys(mapped).length > 0) {
          setFieldErrors(mapped);
          return;
        }
      }
      showToast(
        err instanceof ApiError
          ? err.message
          : isEdit
            ? 'Unable to update address.'
            : 'Unable to save address.',
        'error',
      );
    } finally {
      setSaving(false);
    }
  };

  const formId = 'customer-address-modal-form';

  return (
    <DashboardModal
      open={open}
      onClose={onClose}
      title={isEdit ? 'Edit address' : 'Add address'}
      widthClass="max-w-[680px]"
      footer={
        <div className="w-full flex flex-wrap items-center justify-end gap-2">
          <button
            type="submit"
            form={formId}
            disabled={saving}
            className="h-[36px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[12.5px] font-semibold px-5 rounded-[10px] transition-colors cursor-pointer"
          >
            {saving
              ? isEdit
                ? 'Updating...'
                : 'Saving...'
              : isEdit
                ? 'Update address'
                : 'Save address'}
          </button>
        </div>
      }
    >
      <SellerCard padding="md">
        <form
          id={formId}
          onSubmit={handleSubmit}
          noValidate
          className="grid grid-cols-1 sm:grid-cols-2 gap-3.5"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-[#111111]">
              Full name
            </span>
            <input
              type="text"
              required
              maxLength={100}
              value={fullName}
              aria-invalid={Boolean(fieldErrors.full_name) || undefined}
              onChange={(e) => {
                setFullName(e.target.value);
                clearFieldError('full_name');
              }}
              className={`h-[40px] border rounded-[10px] px-3.5 text-[13px] outline-none ${
                fieldErrors.full_name
                  ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                  : 'border-[#EAEAEA] focus:border-[#ff6e20]'
              }`}
            />
            {fieldErrors.full_name && (
              <span
                role="alert"
                className="text-[11.5px] font-medium text-[#e5322d]"
              >
                {fieldErrors.full_name}
              </span>
            )}
          </label>

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-[#111111]">
              Phone number
            </span>
            <input
              type="text"
              required
              value={phone}
              aria-invalid={Boolean(fieldErrors.phone) || undefined}
              onChange={(e) => {
                setPhone(e.target.value);
                clearFieldError('phone');
              }}
              className={`h-[40px] border rounded-[10px] px-3.5 text-[13px] outline-none ${
                fieldErrors.phone
                  ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                  : 'border-[#EAEAEA] focus:border-[#ff6e20]'
              }`}
            />
            {fieldErrors.phone && (
              <span
                role="alert"
                className="text-[11.5px] font-medium text-[#e5322d]"
              >
                {fieldErrors.phone}
              </span>
            )}
          </label>

          <CambodiaLocationSelector
            province={province}
            district={district}
            commune={commune}
            onChange={(loc) => {
              setProvince(loc.province);
              setDistrict(loc.district);
              setCommune(loc.commune);
            }}
          />

          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-[#111111]">
              Street address
            </span>
            <input
              type="text"
              required
              value={street}
              aria-invalid={Boolean(fieldErrors.address_line_1) || undefined}
              onChange={(e) => {
                setStreet(e.target.value);
                clearFieldError('address_line_1');
              }}
              placeholder="House #, Street..."
              className={`h-[40px] border rounded-[10px] px-3.5 text-[13px] outline-none ${
                fieldErrors.address_line_1
                  ? 'kova-input-error border-[#e5322d] focus:border-[#e5322d]'
                  : 'border-[#EAEAEA] focus:border-[#ff6e20]'
              }`}
            />
            {fieldErrors.address_line_1 && (
              <span
                role="alert"
                className="text-[11.5px] font-medium text-[#e5322d]"
              >
                {fieldErrors.address_line_1}
              </span>
            )}
          </label>

          <AddressDeliveryMethodSelector
            methods={shippingMethods}
            loading={methodsLoading}
            selectedId={shippingMethodId}
            province={province}
            error={fieldErrors.shipping_method_id}
            onChange={(id) => {
              setShippingMethodId(id);
              clearFieldError('shipping_method_id');
            }}
          />

          <div className="sm:col-span-2 flex items-center justify-between gap-3 pt-3 border-t border-[#EFEFEF]">
            <div>
              <p className="text-[13px] font-semibold text-[#111111]">
                Default address
              </p>
              <p className="text-[12px] text-[#71717A]">
                Pre-select at checkout
              </p>
            </div>
            <ToggleSwitch
              checked={isDefault}
              onChange={setIsDefault}
              ariaLabel="Set as default delivery address"
            />
          </div>
        </form>
      </SellerCard>
    </DashboardModal>
  );
}

export function AddressBookPage() {
  const { addresses, setDefaultAddress, deleteAddress } = useStore();
  const { confirmDelete } = useConfirmDelete();
  const [searchParams, setSearchParams] = useSearchParams();
  const [hiddenAddressIds, setHiddenAddressIds] = useState<number[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingAddress, setEditingAddress] = useState<Address | null>(null);

  const visibleAddresses = addresses.filter(
    (addr) => !hiddenAddressIds.includes(addr.id),
  );
  const defaultAddr = visibleAddresses.find((a) => a.is_default);

  const openAddModal = () => {
    setEditingAddress(null);
    setModalOpen(true);
  };

  const openEditModal = (addr: Address) => {
    setEditingAddress(addr);
    setModalOpen(true);
  };

  const closeModal = () => {
    setModalOpen(false);
    setEditingAddress(null);
    if (searchParams.has('add') || searchParams.has('edit')) {
      const next = new URLSearchParams(searchParams);
      next.delete('add');
      next.delete('edit');
      setSearchParams(next, { replace: true });
    }
  };

  const addParam = searchParams.get('add');
  const editParam = searchParams.get('edit');
  const urlEditAddress = editParam
    ? addresses.find((a) => a.id === Number(editParam)) || null
    : null;
  const effectiveModalOpen =
    modalOpen ||
    addParam === '1' ||
    addParam === 'true' ||
    Boolean(urlEditAddress);
  const effectiveEditingAddress = modalOpen ? editingAddress : urlEditAddress;

  const handleDeleteAddress = (addr: Address) => {
    const label = addr.full_name || addr.address_line_1 || 'saved address';
    confirmDelete({
      title: 'Delete address?',
      description: `Remove "${label}" from your saved delivery addresses?`,
      itemLabel: label,
      onOptimisticRemove: () => {
        setHiddenAddressIds((prev) => [...prev, addr.id]);
      },
      onUndo: () => {
        setHiddenAddressIds((prev) => prev.filter((id) => id !== addr.id));
      },
      onCommit: async () => {
        await deleteAddress(addr.id);
        setHiddenAddressIds((prev) => prev.filter((id) => id !== addr.id));
      },
    });
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex items-center gap-2 text-[12.5px] text-[#71717A]">
            <span className="font-medium text-[#111111] tabular-nums">
              {visibleAddresses.length} saved
            </span>
            {defaultAddr?.province && (
              <>
                <span>·</span>
                <span>Default: {defaultAddr.province}</span>
              </>
            )}
          </div>
        }
        right={
          <button
            type="button"
            onClick={openAddModal}
            className="h-[34px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-3.5 rounded-[10px] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
          >
            <FigmaIcon name="plus" className="w-3.5 h-3.5" />
            <span>Add address</span>
          </button>
        }
      />

      {visibleAddresses.length === 0 ? (
        <SellerCard
          padding="lg"
          className="py-12 text-center flex flex-col items-center gap-3"
        >
          <span className="w-11 h-11 rounded-[12px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
            <FigmaIcon name="map-pin" className="w-5 h-5" />
          </span>
          <p className="text-[14.5px] font-semibold text-[#111111]">
            No saved addresses
          </p>
          <button
            type="button"
            onClick={openAddModal}
            className="h-[36px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer"
          >
            Add address
          </button>
        </SellerCard>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {visibleAddresses.map((addr) => (
            <SellerCard
              key={addr.id}
              padding="md"
              className="flex flex-col justify-between gap-3"
            >
              <div className="flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <p className="text-[14.5px] font-semibold text-[#111111] truncate">
                      {addr.full_name}
                    </p>
                    {addr.is_default && (
                      <SellerStatusBadge label="Default" tone="green" />
                    )}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => openEditModal(addr)}
                      title="Edit address"
                      aria-label={`Edit address for ${addr.full_name}`}
                      className="kova-seller-toolbar-btn w-8 h-8 rounded-[8px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[#52525B] hover:text-[#111111] inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteAddress(addr)}
                      title="Delete address"
                      aria-label={`Delete address for ${addr.full_name}`}
                      className="w-8 h-8 rounded-[8px] bg-[#fdecec] hover:bg-[#e5322d] text-[#e5322d] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer"
                    >
                      <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <p className="text-[13px] font-medium text-[#111111]">
                  {addr.phone}
                </p>
                <p className="text-[12.5px] text-[#71717A] leading-relaxed">
                  {[
                    addr.address_line_1,
                    addr.commune,
                    addr.district,
                    addr.province,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                </p>
                {addr.shipping_method?.name && (
                  <p className="text-[12px] font-medium text-[#52525B] flex items-center gap-1.5 pt-0.5">
                    <FigmaIcon
                      name="truck"
                      className="w-3.5 h-3.5 text-[#ff6e20] shrink-0"
                    />
                    <span className="truncate">{addr.shipping_method.name}</span>
                  </p>
                )}
              </div>

              {!addr.is_default && (
                <div className="pt-2 border-t border-[#EFEFEF] flex justify-end">
                  <SellerToolbarButton
                    onClick={() => void setDefaultAddress(addr.id)}
                  >
                    Set as default
                  </SellerToolbarButton>
                </div>
              )}
            </SellerCard>
          ))}
        </div>
      )}

      <AddressFormModal
        open={effectiveModalOpen}
        editingAddress={effectiveEditingAddress}
        onClose={closeModal}
      />
    </div>
  );
}

export function AddAddressPage() {
  return <Navigate to="/account/addresses?add=1" replace />;
}

export function EditAddressPage() {
  const { addressId } = useParams<{ addressId: string }>();
  return (
    <Navigate
      to={
        addressId
          ? `/account/addresses?edit=${encodeURIComponent(addressId)}`
          : '/account/addresses'
      }
      replace
    />
  );
}

export function RecentlyViewedPage() {
  const { recentlyViewedIds, products, privacyPrefs, clearRecentlyViewed } =
    useStore();
  const items = recentlyViewedIds
    .map((id) => products.find((p) => p.id === id))
    .filter((p): p is NonNullable<typeof p> => Boolean(p));

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-wrap items-center gap-2 text-[12.5px] text-[#71717A]">
            <span className="font-medium text-[#111111] tabular-nums">
              {items.length} item{items.length === 1 ? '' : 's'}
            </span>
            {!privacyPrefs.browsing_history && (
              <>
                <SellerStatusBadge label="History paused" tone="amber" />
                <Link
                  to="/account/privacy"
                  className="text-[12px] font-semibold text-[#ff6e20] hover:underline"
                >
                  Resume in Privacy
                </Link>
              </>
            )}
          </div>
        }
        right={
          items.length > 0 ? (
            <SellerToolbarButton
              onClick={clearRecentlyViewed}
              className="hover:text-[#e5322d]"
            >
              <Trash2 size={14} strokeWidth={1} absoluteStrokeWidth />
              <span>Clear history</span>
            </SellerToolbarButton>
          ) : undefined
        }
      />

      {items.length === 0 ? (
        <SellerCard
          padding="lg"
          className="py-12 text-center flex flex-col items-center gap-2.5"
        >
          <span className="w-11 h-11 rounded-[12px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
            <Clock size={20} strokeWidth={1} absoluteStrokeWidth />
          </span>
          <p className="text-[14.5px] font-semibold text-[#111111]">
            No recently viewed products
          </p>
          <Link
            to="/products"
            className="h-[34px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-4 rounded-[10px] inline-flex items-center transition-colors mt-1"
          >
            Browse products
          </Link>
        </SellerCard>
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-2.5">
          {items.map((p) => (
            <ProductCard key={p.id} product={p} />
          ))}
        </div>
      )}
    </div>
  );
}

const REVIEW_RATING_LABELS: Record<number, string> = {
  1: 'Poor',
  2: 'Fair',
  3: 'Good',
  4: 'Very good',
  5: 'Excellent',
};

interface PendingReviewItem {
  key: string;
  orderItemId: number;
  productId: number;
  productName: string;
  productImage?: string | null;
  storeName?: string | null;
  orderNumber: string;
  orderDate: string;
  orderStatus: string;
}

export function MyReviewsPage() {
  const {
    orders,
    reviews,
    addReview,
    deleteReview,
    refreshOrders,
    refreshReviews,
    showToast,
  } = useStore();
  const { confirmDelete } = useConfirmDelete();
  const [activeTab, setActiveTab] = useState<'reviewed' | 'to_review'>(
    'reviewed',
  );
  const [selectedReview, setSelectedReview] = useState<ReviewItem | null>(null);
  const [hiddenReviewIds, setHiddenReviewIds] = useState<number[]>([]);

  const [reviewTarget, setReviewTarget] = useState<PendingReviewItem | null>(
    null,
  );
  const [rating, setRating] = useState(5);
  const [hoverRating, setHoverRating] = useState<number | null>(null);
  const [title, setTitle] = useState('');
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    void refreshOrders();
    void refreshReviews();
  }, [refreshOrders, refreshReviews]);

  const toReviewItems = useMemo<PendingReviewItem[]>(() => {
    const eligibleStatuses = new Set(['completed', 'delivered', 'shipped']);
    const list: PendingReviewItem[] = [];
    const seenKeys = new Set<string>();

    for (const order of orders) {
      if (order.status === 'cancelled') continue;
      for (const child of order.children || []) {
        if (child.status === 'cancelled') continue;
        const effectiveStatus = eligibleStatuses.has(child.status)
          ? child.status
          : eligibleStatuses.has(order.status)
            ? order.status
            : null;
        if (!effectiveStatus) continue;

        for (const item of child.items || []) {
          if (!item.product_id) continue;
          const alreadyReviewed = reviews.some(
            (r) =>
              (r.order_item_id && r.order_item_id === item.id) ||
              r.product_id === item.product_id,
          );
          if (alreadyReviewed) continue;

          const dedupeKey = `${order.id}-${item.id}`;
          if (seenKeys.has(dedupeKey)) continue;
          seenKeys.add(dedupeKey);

          list.push({
            key: dedupeKey,
            orderItemId: item.id,
            productId: item.product_id,
            productName: item.product_name,
            productImage: item.image ?? null,
            storeName: child.store?.name ?? null,
            orderNumber: order.order_number,
            orderDate: order.created_at,
            orderStatus: effectiveStatus,
          });
        }
      }
    }

    return list;
  }, [orders, reviews]);

  const openWriteModal = (item: PendingReviewItem) => {
    setReviewTarget(item);
    setRating(5);
    setHoverRating(null);
    setTitle('');
    setComment('');
  };

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewTarget) return;
    if (comment.trim().length < 5) {
      showToast('Write at least 5 characters.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await addReview({
        product_id: reviewTarget.productId,
        order_item_id: reviewTarget.orderItemId,
        rating,
        title: title.trim() || undefined,
        comment: comment.trim(),
      });
      setReviewTarget(null);
      setActiveTab('reviewed');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to submit review.',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  const visibleReviews = useMemo(
    () => reviews.filter((r) => !hiddenReviewIds.includes(r.id)),
    [reviews, hiddenReviewIds],
  );

  const handleDelete = (review: ReviewItem) => {
    const label = review.product_name || review.title || 'your review';
    confirmDelete({
      title: 'Delete review?',
      description: `Remove your review for "${label}"?`,
      itemLabel: label,
      onOptimisticRemove: () => {
        setHiddenReviewIds((prev) => [...prev, review.id]);
        if (selectedReview?.id === review.id) {
          setSelectedReview(null);
        }
      },
      onUndo: () => {
        setHiddenReviewIds((prev) => prev.filter((id) => id !== review.id));
      },
      onCommit: async () => {
        await deleteReview(review.id);
        setHiddenReviewIds((prev) => prev.filter((id) => id !== review.id));
      },
    });
  };

  const displayRating = hoverRating ?? rating;

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <>
            <SellerToolbarButton
              active={activeTab === 'reviewed'}
              onClick={() => setActiveTab('reviewed')}
            >
              <FigmaIcon name="star" className="w-3.5 h-3.5" />
              <span>Reviewed</span>
              <span className="text-[11px] opacity-75 tabular-nums">
                ({visibleReviews.length})
              </span>
            </SellerToolbarButton>

            <SellerToolbarButton
              active={activeTab === 'to_review'}
              onClick={() => setActiveTab('to_review')}
            >
              <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
              <span>To review</span>
              <span className="text-[11px] opacity-75 tabular-nums">
                ({toReviewItems.length})
              </span>
            </SellerToolbarButton>
          </>
        }
      />

      {activeTab === 'reviewed' ? (
        visibleReviews.length === 0 ? (
          <SellerCard
            padding="lg"
            className="py-12 text-center flex flex-col items-center gap-2"
          >
            <span className="w-11 h-11 rounded-[12px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
              <FigmaIcon name="star" className="w-5 h-5" />
            </span>
            <p className="text-[14.5px] font-semibold text-[#111111]">
              No reviews yet
            </p>
            {toReviewItems.length > 0 && (
              <SellerToolbarButton
                onClick={() => setActiveTab('to_review')}
                className="mt-1"
              >
                Rate {toReviewItems.length} delivered item
                {toReviewItems.length === 1 ? '' : 's'}
              </SellerToolbarButton>
            )}
          </SellerCard>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
            {visibleReviews.map((rev) => (
              <button
                key={rev.id}
                type="button"
                onClick={() => setSelectedReview(rev)}
                className="kova-seller-card group bg-white border border-[#EAEAEA] rounded-[14px] p-3.5 text-left flex items-start gap-3.5 hover:shadow-[0_6px_20px_rgba(0,0,0,0.05)] transition-shadow cursor-pointer"
              >
                <div className="w-[78px] h-[78px] shrink-0 bg-[#F4F4F5] overflow-hidden flex items-center justify-center rounded-[10px]">
                  {rev.product_image ? (
                    <img
                      src={rev.product_image}
                      alt={rev.product_name || 'Product'}
                      className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                    />
                  ) : (
                    <FigmaIcon
                      name="package"
                      className="w-6 h-6 text-[#9CA3AF]"
                    />
                  )}
                </div>

                <div className="flex-1 min-w-0 flex flex-col gap-1">
                  <div className="flex items-start justify-between gap-2">
                    <p className="text-[13.5px] font-semibold text-[#111111] line-clamp-1">
                      {rev.product_name || `Product #${rev.product_id}`}
                    </p>
                    <span className="text-[11.5px] text-[#71717A] whitespace-nowrap shrink-0">
                      {formatShortDate(rev.created_at)}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="inline-flex items-center gap-0.5 text-[#ff6e20]">
                      {Array.from({ length: 5 }).map((_, i) => (
                        <FigmaIcon
                          key={i}
                          name={i < rev.rating ? 'star-filled' : 'star'}
                          className={`w-3.5 h-3.5 ${
                            i < rev.rating ? 'text-[#ff6e20]' : 'text-[#D4D4D8]'
                          }`}
                        />
                      ))}
                    </span>
                    <span className="text-[11.5px] font-semibold text-[#52525B] tabular-nums">
                      {rev.rating}.0
                    </span>
                  </div>

                  {rev.title && (
                    <p className="text-[13px] font-medium text-[#111111] line-clamp-1">
                      {rev.title}
                    </p>
                  )}

                  <p className="text-[12.5px] text-[#71717A] leading-snug line-clamp-2">
                    {rev.comment}
                  </p>
                </div>
              </button>
            ))}
          </div>
        )
      ) : toReviewItems.length === 0 ? (
        <SellerCard
          padding="lg"
          className="py-12 text-center flex flex-col items-center gap-2"
        >
          <span className="w-11 h-11 rounded-[12px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center">
            <FigmaIcon name="check-circle" className="w-5 h-5" />
          </span>
          <p className="text-[14.5px] font-semibold text-[#111111]">
            All caught up
          </p>
          <p className="text-[12.5px] text-[#71717A]">
            Delivered products ready for rating appear here.
          </p>
        </SellerCard>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2.5">
          {toReviewItems.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => openWriteModal(item)}
              className="kova-seller-card group bg-white border border-[#EAEAEA] rounded-[14px] p-3.5 text-left flex items-center gap-3.5 hover:shadow-[0_6px_20px_rgba(0,0,0,0.05)] transition-shadow cursor-pointer"
            >
              <div className="w-[78px] h-[78px] shrink-0 bg-[#F4F4F5] overflow-hidden flex items-center justify-center rounded-[10px]">
                {item.productImage ? (
                  <img
                    src={item.productImage}
                    alt={item.productName}
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                  />
                ) : (
                  <FigmaIcon
                    name="package"
                    className="w-6 h-6 text-[#9CA3AF]"
                  />
                )}
              </div>

              <div className="flex-1 min-w-0 flex flex-col gap-1.5">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-[13.5px] font-semibold text-[#111111] line-clamp-1">
                    {item.productName}
                  </p>
                  <SellerStatusBadge label={item.orderStatus} />
                </div>

                <p className="text-[12px] text-[#71717A] truncate">
                  {item.storeName ? `${item.storeName} · ` : ''}#
                  {item.orderNumber}
                </p>

                <div className="flex items-center justify-between pt-1 text-[11.5px]">
                  <span className="text-[#71717A]">
                    {formatShortDate(item.orderDate)}
                  </span>
                  <span className="font-semibold text-[#ff6e20] group-hover:underline">
                    Write review
                  </span>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      <DashboardModal
        open={Boolean(selectedReview)}
        onClose={() => setSelectedReview(null)}
        title="Review details"
        subtitle={
          selectedReview
            ? formatShortDate(selectedReview.created_at)
            : undefined
        }
        widthClass="max-w-[540px]"
        footer={
          selectedReview && (
            <div className="w-full flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => handleDelete(selectedReview)}
                className="h-[34px] inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-[#e5322d] hover:bg-[#fdecec] px-3.5 rounded-[10px] transition-colors cursor-pointer"
              >
                <FigmaIcon name="trash" className="w-3.5 h-3.5" />
                <span>Delete review</span>
              </button>
            </div>
          )
        }
      >
        {selectedReview && (
          <SellerCard padding="md" className="flex flex-col gap-4">
            <div className="bg-[#FAFAFB] p-3 flex items-center gap-3 rounded-[10px]">
              <div className="w-14 h-14 rounded-[10px] overflow-hidden bg-white shrink-0 flex items-center justify-center">
                {selectedReview.product_image ? (
                  <img
                    src={selectedReview.product_image}
                    alt={selectedReview.product_name || 'Product'}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FigmaIcon
                    name="package"
                    className="w-5 h-5 text-[#9CA3AF]"
                  />
                )}
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-[14px] font-semibold text-[#111111] flex items-center gap-1.5">
                  <span className="truncate">
                    {selectedReview.product_name ||
                      `Product #${selectedReview.product_id}`}
                  </span>
                  {selectedReview.is_verified_purchase && (
                    <VerifiedBadge size="xs" />
                  )}
                </p>
                <div className="flex items-center gap-1.5 mt-1">
                  <span className="inline-flex items-center gap-0.5 text-[#ff6e20]">
                    {Array.from({ length: 5 }).map((_, i) => (
                      <FigmaIcon
                        key={i}
                        name={i < selectedReview.rating ? 'star-filled' : 'star'}
                        className={`w-3.5 h-3.5 ${
                          i < selectedReview.rating
                            ? 'text-[#ff6e20]'
                            : 'text-[#D4D4D8]'
                        }`}
                      />
                    ))}
                  </span>
                  <span className="text-[12px] font-semibold text-[#ff6e20]">
                    {selectedReview.rating}/5 ·{' '}
                    {REVIEW_RATING_LABELS[selectedReview.rating] || 'Rated'}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              {selectedReview.title && (
                <h3 className="text-[14.5px] font-semibold text-[#111111]">
                  {selectedReview.title}
                </h3>
              )}
              <p className="text-[13.5px] text-[#52525B] leading-relaxed whitespace-pre-wrap">
                {selectedReview.comment}
              </p>
            </div>
          </SellerCard>
        )}
      </DashboardModal>

      <DashboardModal
        open={Boolean(reviewTarget)}
        onClose={() => setReviewTarget(null)}
        title="Write a review"
        widthClass="max-w-[540px]"
        footer={
          <button
            type="submit"
            form="my-reviews-write-form"
            disabled={submitting}
            className="h-[36px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer"
          >
            {submitting ? 'Submitting...' : 'Submit review'}
          </button>
        }
      >
        {reviewTarget && (
          <SellerCard padding="md">
            <form
              id="my-reviews-write-form"
              onSubmit={handleSubmitReview}
              className="flex flex-col gap-4"
            >
              <div className="bg-[#FAFAFB] p-3 flex items-center gap-3 rounded-[10px]">
                <div className="w-12 h-12 rounded-[10px] overflow-hidden bg-white shrink-0 flex items-center justify-center">
                  {reviewTarget.productImage ? (
                    <img
                      src={reviewTarget.productImage}
                      alt={reviewTarget.productName}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <FigmaIcon
                      name="package"
                      className="w-5 h-5 text-[#9CA3AF]"
                    />
                  )}
                </div>
                <div className="min-w-0">
                  <p className="text-[13.5px] font-semibold text-[#111111] truncate">
                    {reviewTarget.productName}
                  </p>
                  <p className="text-[12px] text-[#71717A] truncate">
                    {reviewTarget.storeName
                      ? `${reviewTarget.storeName} · `
                      : ''}
                    #{reviewTarget.orderNumber}
                  </p>
                </div>
              </div>

              <div className="flex flex-col gap-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[12px] font-semibold text-[#111111]">
                    Rating
                  </span>
                  <span className="text-[12px] font-semibold text-[#ff6e20]">
                    {displayRating}/5 · {REVIEW_RATING_LABELS[displayRating]}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  {[1, 2, 3, 4, 5].map((star) => (
                    <button
                      key={star}
                      type="button"
                      onMouseEnter={() => setHoverRating(star)}
                      onMouseLeave={() => setHoverRating(null)}
                      onClick={() => setRating(star)}
                      aria-label={`Rate ${star} out of 5`}
                      className="p-0.5 transition-transform hover:scale-110 cursor-pointer"
                    >
                      <FigmaIcon
                        name={star <= displayRating ? 'star-filled' : 'star'}
                        className={`w-6 h-6 ${
                          star <= displayRating
                            ? 'text-[#ff6e20]'
                            : 'text-[#D4D4D8]'
                        }`}
                      />
                    </button>
                  ))}
                </div>
              </div>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[#111111]">
                  Title{' '}
                  <span className="font-normal text-[#71717A]">(optional)</span>
                </span>
                <input
                  type="text"
                  maxLength={255}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Short summary..."
                  className="h-[40px] border border-[#EAEAEA] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] text-[#111111] outline-none"
                />
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="text-[12px] font-semibold text-[#111111]">
                  Review
                </span>
                <textarea
                  required
                  minLength={5}
                  maxLength={2000}
                  rows={4}
                  value={comment}
                  onChange={(e) => setComment(e.target.value)}
                  placeholder="Product quality, packaging, delivery..."
                  className="border border-[#EAEAEA] focus:border-[#ff6e20] rounded-[10px] px-3.5 py-2.5 text-[13px] text-[#111111] outline-none resize-none"
                />
              </label>
            </form>
          </SellerCard>
        )}
      </DashboardModal>
    </div>
  );
}

export function WriteReviewPage() {
  const [searchParams] = useSearchParams();
  const {
    orders,
    reviews,
    addReview,
    refreshOrders,
    refreshReviews,
    showToast,
  } = useStore();
  const navigate = useNavigate();

  useEffect(() => {
    void refreshOrders();
    void refreshReviews();
  }, [refreshOrders, refreshReviews]);

  const eligibleItems = useMemo(() => {
    const eligibleStatuses = new Set(['shipped', 'delivered', 'completed']);
    const items: {
      orderItemId: number;
      productId: number;
      productName: string;
      orderNumber: string;
    }[] = [];
    const seen = new Set<number>();

    for (const order of orders) {
      if (order.status === 'cancelled' || order.status === 'refunded') continue;
      for (const child of order.children || []) {
        if (child.status === 'cancelled' || child.status === 'refunded') {
          continue;
        }
        const isEligible =
          child.payment_status === 'paid' ||
          order.payment_status === 'paid' ||
          eligibleStatuses.has(child.status) ||
          eligibleStatuses.has(order.status);
        if (!isEligible) continue;

        for (const item of child.items || []) {
          if (!item.product_id || seen.has(item.id)) continue;
          const alreadyReviewed = reviews.some(
            (r) =>
              (r.order_item_id && r.order_item_id === item.id) ||
              r.product_id === item.product_id,
          );
          if (alreadyReviewed) continue;

          seen.add(item.id);
          items.push({
            orderItemId: item.id,
            productId: item.product_id,
            productName: item.product_name,
            orderNumber: order.order_number,
          });
        }
      }
    }
    return items;
  }, [orders, reviews]);

  const paramProductId = Number(searchParams.get('productId'));
  const [selectedOrderItemId, setSelectedOrderItemId] = useState<number | null>(
    null,
  );
  const selectedItem =
    eligibleItems.find((i) => i.orderItemId === selectedOrderItemId) ??
    (paramProductId
      ? eligibleItems.find((i) => i.productId === paramProductId)
      : undefined) ??
    eligibleItems[0] ??
    null;

  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedItem) {
      showToast('Select a purchased product.', 'warning');
      return;
    }
    if (comment.trim().length < 5) {
      showToast('Write at least 5 characters.', 'warning');
      return;
    }
    setSubmitting(true);
    try {
      await addReview({
        product_id: selectedItem.productId,
        order_item_id: selectedItem.orderItemId,
        rating,
        comment: comment.trim(),
      });
      navigate('/account/reviews');
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to publish review.',
        'error',
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (eligibleItems.length === 0) {
    return (
      <SellerCard padding="lg" className="max-w-[540px] flex flex-col items-start gap-3">
        <p className="text-[14px] font-semibold text-[#111111]">
          No items waiting for review
        </p>
        <p className="text-[12.5px] text-[#71717A]">
          Purchased products become eligible once paid or delivered.
        </p>
        <Link
          to="/account/orders"
          className="h-[36px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-4 rounded-[10px] inline-flex items-center transition-colors"
        >
          View orders
        </Link>
      </SellerCard>
    );
  }

  return (
    <SellerCard padding="md" className="max-w-[640px]">
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold text-[#111111]">
            Product
          </span>
          <SelectDropdown
            ariaLabel="Select purchased product"
            value={selectedItem ? String(selectedItem.orderItemId) : ''}
            onChange={(val) => setSelectedOrderItemId(Number(val))}
            options={eligibleItems.map((item) => ({
              value: String(item.orderItemId),
              label: `${item.productName} (#${item.orderNumber})`,
            }))}
            className="h-[40px] border border-[#EAEAEA] rounded-[10px] px-3.5 text-[13px] bg-white"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold text-[#111111]">
            Rating
          </span>
          <div className="flex items-center gap-1.5">
            {[1, 2, 3, 4, 5].map((star) => (
              <button
                key={star}
                type="button"
                onClick={() => setRating(star)}
                aria-label={`Rate ${star} out of 5`}
                className="p-0.5 transition-transform hover:scale-110 cursor-pointer"
              >
                <FigmaIcon
                  name={star <= rating ? 'star-filled' : 'star'}
                  className={`w-6 h-6 ${
                    star <= rating ? 'text-[#ff6e20]' : 'text-[#D4D4D8]'
                  }`}
                />
              </button>
            ))}
          </div>
        </div>

        <label className="flex flex-col gap-1.5">
          <span className="text-[12px] font-semibold text-[#111111]">
            Review
          </span>
          <textarea
            rows={4}
            required
            minLength={5}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
            placeholder="Share your experience..."
            className="border border-[#EAEAEA] focus:border-[#ff6e20] rounded-[10px] p-3.5 text-[13px] outline-none resize-none"
          />
        </label>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-[#EFEFEF]">
          <Link
            to="/account/reviews"
            className="kova-seller-toolbar-btn h-[36px] rounded-[10px] border border-[#E6E6E8] bg-white px-4 text-[12.5px] font-medium text-[#27272A] inline-flex items-center"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting}
            className="h-[36px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-60 text-white text-[12.5px] font-semibold px-5 rounded-[10px] cursor-pointer"
          >
            {submitting ? 'Publishing...' : 'Publish review'}
          </button>
        </div>
      </form>
    </SellerCard>
  );
}

const ALERT_PREF_ITEMS: {
  key: keyof NotificationPreferences;
  label: string;
  desc: string;
}[] = [
  {
    key: 'order_updates',
    label: 'Order & delivery updates',
    desc: 'Status changes, shipment tracking, and order cancellations.',
  },
  {
    key: 'payment_receipts',
    label: 'Bakong KHQR receipts',
    desc: 'Instant confirmation when your payment is verified.',
  },
  {
    key: 'chat_messages',
    label: 'Store & support messages',
    desc: 'New replies from sellers and Kova Support.',
  },
  {
    key: 'store_promotions',
    label: 'Followed store promotions',
    desc: 'New voucher codes published by stores you follow.',
  },
  {
    key: 'wishlist_price_drops',
    label: 'Wishlist price drops',
    desc: 'Alerts when a saved product goes on sale.',
  },
];

export function NotificationPrefsPage() {
  const { notifPrefs, updateNotifPrefs, unreadNotificationsCount } = useStore();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const prefKeys = Object.keys(
    DEFAULT_NOTIFICATION_PREFS,
  ) as (keyof NotificationPreferences)[];
  const enabledCount = prefKeys.filter((k) => notifPrefs[k]).length;
  const allEnabled = enabledCount === prefKeys.length;
  const isModified = prefKeys.some(
    (k) => notifPrefs[k] !== DEFAULT_NOTIFICATION_PREFS[k],
  );

  const handleToggle = async (
    key: keyof NotificationPreferences,
    next: boolean,
  ) => {
    setBusyKey(key);
    try {
      await updateNotifPrefs({ [key]: next });
    } finally {
      setBusyKey(null);
    }
  };

  const handleToggleAll = async (next: boolean) => {
    setBusyKey('all');
    try {
      await updateNotifPrefs({
        order_updates: next,
        payment_receipts: next,
        chat_messages: next,
        store_promotions: next,
        wishlist_price_drops: next,
        live_toast_alerts: next,
      });
    } finally {
      setBusyKey(null);
    }
  };

  const handleReset = async () => {
    setBusyKey('reset');
    try {
      await updateNotifPrefs(DEFAULT_NOTIFICATION_PREFS);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex items-center gap-2 text-[12.5px] text-[#71717A]">
            <span className="font-medium text-[#111111] tabular-nums">
              {enabledCount} of {prefKeys.length} enabled
            </span>
            {busyKey && (
              <span className="inline-flex items-center gap-1 text-[12px] text-[#71717A]">
                <Loader2
                  size={13}
                  strokeWidth={1.5}
                  className="animate-spin"
                />
                <span>Saving</span>
              </span>
            )}
          </div>
        }
        right={
          <>
            <SellerToolbarButton
              disabled={busyKey !== null}
              onClick={() => void handleToggleAll(!allEnabled)}
            >
              <span>{allEnabled ? 'Mute all' : 'Enable all'}</span>
            </SellerToolbarButton>
            {isModified && (
              <SellerToolbarButton
                disabled={busyKey !== null}
                onClick={() => void handleReset()}
              >
                <RotateCcw size={14} strokeWidth={1} absoluteStrokeWidth />
                <span>Reset defaults</span>
              </SellerToolbarButton>
            )}
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <SellerCard padding="md" className="flex flex-col gap-1">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#EFEFEF]">
              <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                <Bell size={16} strokeWidth={1} absoluteStrokeWidth />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#111111]">
                Activity alerts
              </h2>
            </div>

            <div className="divide-y divide-[#EFEFEF]">
              {ALERT_PREF_ITEMS.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 py-3.5 first:pt-3 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#111111]">
                      {item.label}
                    </p>
                    <p className="text-[12px] text-[#71717A] mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={notifPrefs[item.key]}
                    disabled={busyKey === 'all' || busyKey === 'reset'}
                    onChange={(next) => void handleToggle(item.key, next)}
                    ariaLabel={item.label}
                  />
                </div>
              ))}
            </div>
          </SellerCard>

          <SellerCard padding="md" className="flex flex-col gap-1">
            <h2 className="text-[14.5px] font-semibold text-[#111111] pb-3 border-b border-[#EFEFEF]">
              In-app display
            </h2>
            <div className="flex items-center justify-between gap-4 pt-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#111111]">
                  Live popup banners
                </p>
                <p className="text-[12px] text-[#71717A] mt-0.5">
                  Show a real-time toast banner when a new alert arrives.
                </p>
              </div>
              <ToggleSwitch
                checked={notifPrefs.live_toast_alerts}
                disabled={busyKey === 'all' || busyKey === 'reset'}
                onChange={(next) => void handleToggle('live_toast_alerts', next)}
                ariaLabel="Live popup banners"
              />
            </div>
          </SellerCard>
        </div>

        <SellerCard padding="md" className="flex flex-col gap-2">
          <h2 className="text-[14.5px] font-semibold text-[#111111]">
            Delivery summary
          </h2>
          <dl className="flex flex-col divide-y divide-[#EFEFEF] text-[12.5px] mt-1">
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#71717A]">Sync</dt>
              <dd>
                <SellerStatusBadge label="Account synced" tone="green" />
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#71717A]">Active categories</dt>
              <dd className="font-semibold text-[#111111] tabular-nums">
                {enabledCount} / {prefKeys.length}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#71717A]">Unread alerts</dt>
              <dd className="font-semibold text-[#111111] tabular-nums">
                {unreadNotificationsCount}
              </dd>
            </div>
          </dl>
          <Link
            to="/notifications"
            className="mt-2 kova-seller-toolbar-btn h-[36px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[12.5px] font-semibold text-[#111111] inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <FigmaIcon name="bell" className="w-3.5 h-3.5" />
            <span>View notification inbox</span>
          </Link>
        </SellerCard>
      </div>
    </div>
  );
}

const PRIVACY_ITEMS: {
  key: keyof PrivacyPreferences;
  label: string;
  desc: string;
}[] = [
  {
    key: 'share_reviews_publicly',
    label: 'Public review name',
    desc: 'Display your name and photo on product reviews, or show "Kova Shopper" instead.',
  },
  {
    key: 'personalized_recs',
    label: 'Personalized storefront feed',
    desc: 'Prioritize items from categories and stores you interact with.',
  },
  {
    key: 'browsing_history',
    label: 'Save recently viewed history',
    desc: 'Record visited products in Recently Viewed. Pausing keeps existing items intact.',
  },
];

export function PrivacySettingsPage() {
  const {
    user,
    privacyPrefs,
    updatePrivacyPrefs,
    recentlyViewedIds,
    clearRecentlyViewed,
  } = useStore();
  const [busyKey, setBusyKey] = useState<string | null>(null);

  const prefKeys = Object.keys(
    DEFAULT_PRIVACY_PREFS,
  ) as (keyof PrivacyPreferences)[];
  const enabledCount = prefKeys.filter((k) => privacyPrefs[k]).length;
  const isModified = prefKeys.some(
    (k) => privacyPrefs[k] !== DEFAULT_PRIVACY_PREFS[k],
  );

  const handleToggle = async (key: keyof PrivacyPreferences, next: boolean) => {
    setBusyKey(key);
    try {
      await updatePrivacyPrefs({ [key]: next });
    } finally {
      setBusyKey(null);
    }
  };

  const handleReset = async () => {
    setBusyKey('reset');
    try {
      await updatePrivacyPrefs(DEFAULT_PRIVACY_PREFS);
    } finally {
      setBusyKey(null);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex items-center gap-2 text-[12.5px] text-[#71717A]">
            <span className="font-medium text-[#111111] tabular-nums">
              {enabledCount} of {prefKeys.length} active
            </span>
            {busyKey && (
              <span className="inline-flex items-center gap-1 text-[12px] text-[#71717A]">
                <Loader2
                  size={13}
                  strokeWidth={1.5}
                  className="animate-spin"
                />
                <span>Saving</span>
              </span>
            )}
          </div>
        }
        right={
          <>
            {isModified && (
              <SellerToolbarButton
                disabled={busyKey !== null}
                onClick={() => void handleReset()}
              >
                <RotateCcw size={14} strokeWidth={1} absoluteStrokeWidth />
                <span>Reset defaults</span>
              </SellerToolbarButton>
            )}
            <Link
              to="/privacy"
              className="kova-seller-toolbar-btn h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] px-3 text-[12.5px] font-medium text-[#27272A] inline-flex items-center gap-1.5 transition-colors"
            >
              <span>Privacy policy</span>
              <FigmaIcon name="external-link" className="w-3.5 h-3.5" />
            </Link>
          </>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <SellerCard padding="md" className="flex flex-col gap-1">
            <div className="flex items-center gap-2.5 pb-3 border-b border-[#EFEFEF]">
              <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                <Eye size={16} strokeWidth={1} absoluteStrokeWidth />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#111111]">
                Visibility &amp; personalization
              </h2>
            </div>

            <div className="divide-y divide-[#EFEFEF]">
              {PRIVACY_ITEMS.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 py-3.5 first:pt-3 last:pb-0"
                >
                  <div className="min-w-0">
                    <p className="text-[13.5px] font-semibold text-[#111111]">
                      {item.label}
                    </p>
                    <p className="text-[12px] text-[#71717A] mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                  <ToggleSwitch
                    checked={privacyPrefs[item.key]}
                    disabled={busyKey === 'reset'}
                    onChange={(next) => void handleToggle(item.key, next)}
                    ariaLabel={item.label}
                  />
                </div>
              ))}
            </div>
          </SellerCard>

          <SellerCard padding="md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-[13.5px] font-semibold text-[#111111]">
                  Recently viewed history
                </p>
                <p className="text-[12px] text-[#71717A] mt-0.5 tabular-nums">
                  {recentlyViewedIds.length} product
                  {recentlyViewedIds.length === 1 ? '' : 's'} stored in this
                  browser
                </p>
              </div>
              <SellerToolbarButton
                disabled={recentlyViewedIds.length === 0}
                onClick={clearRecentlyViewed}
                className="hover:text-[#e5322d]"
              >
                <Trash2 size={14} strokeWidth={1} absoluteStrokeWidth />
                <span>Clear history</span>
              </SellerToolbarButton>
            </div>
          </SellerCard>
        </div>

        <SellerCard padding="md" className="flex flex-col gap-2">
          <h2 className="text-[14.5px] font-semibold text-[#111111]">
            Current visibility
          </h2>
          <dl className="flex flex-col divide-y divide-[#EFEFEF] text-[12.5px] mt-1">
            <div className="flex items-center justify-between py-2.5 gap-2">
              <dt className="text-[#71717A]">Review author</dt>
              <dd className="font-semibold text-[#111111] truncate max-w-[155px]">
                {privacyPrefs.share_reviews_publicly
                  ? user?.name || 'Your name'
                  : 'Kova Shopper'}
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#71717A]">Home feed</dt>
              <dd>
                <SellerStatusBadge
                  label={
                    privacyPrefs.personalized_recs ? 'Personalized' : 'Standard'
                  }
                  tone={privacyPrefs.personalized_recs ? 'green' : 'neutral'}
                />
              </dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt className="text-[#71717A]">View tracking</dt>
              <dd>
                <SellerStatusBadge
                  label={privacyPrefs.browsing_history ? 'Active' : 'Paused'}
                  tone={privacyPrefs.browsing_history ? 'green' : 'amber'}
                />
              </dd>
            </div>
          </dl>
        </SellerCard>
      </div>
    </div>
  );
}

export function AccountSecurityPage() {
  const { user, refreshUser, showToast } = useStore();

  const [editingEmail, setEditingEmail] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [emailCodeSentTo, setEmailCodeSentTo] = useState<string | null>(null);
  const [emailCode, setEmailCode] = useState('');
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [emailCooldown, setEmailCooldown] = useState(0);

  const [editingPhone, setEditingPhone] = useState(false);
  const [newPhone, setNewPhone] = useState('');
  const [phoneCodeSentTo, setPhoneCodeSentTo] = useState<string | null>(null);
  const [phoneCode, setPhoneCode] = useState('');
  const [phoneBusy, setPhoneBusy] = useState(false);
  const [phoneError, setPhoneError] = useState<string | null>(null);
  const [phoneCooldown, setPhoneCooldown] = useState(0);

  useEffect(() => {
    if (emailCooldown <= 0 && phoneCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setEmailCooldown((v) => (v > 0 ? v - 1 : 0));
      setPhoneCooldown((v) => (v > 0 ? v - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [emailCooldown, phoneCooldown]);

  if (!user) return null;

  const hasPhone = Boolean(user.phone && user.phone.trim());

  const handleSendEmailChange = async () => {
    const target = newEmail.trim();
    if (!target || !isValidEmail(target)) {
      setEmailError('Enter a valid email address.');
      return;
    }
    setEmailBusy(true);
    setEmailError(null);
    try {
      const res = await customerApi.sendContactChangeCode('email', target);
      const destination = res.data.sent_to || user.email || target;
      setEmailCodeSentTo(destination);
      setEmailCode('');
      setEmailCooldown(60);
      showToast(res.message || `Verification code sent to ${destination}.`);
    } catch (err) {
      setEmailError(
        err instanceof ApiError
          ? err.message
          : 'Unable to send verification code.',
      );
    } finally {
      setEmailBusy(false);
    }
  };

  const handleConfirmEmailChange = async () => {
    if (!/^\d{6}$/.test(emailCode.trim())) {
      setEmailError('Enter the 6-digit verification code.');
      return;
    }
    setEmailBusy(true);
    setEmailError(null);
    try {
      const res = await customerApi.confirmContactChangeCode('email', emailCode);
      await refreshUser();
      setEditingEmail(false);
      setNewEmail('');
      setEmailCodeSentTo(null);
      setEmailCode('');
      setEmailCooldown(0);
      showToast(res.message || 'Email address updated.');
    } catch (err) {
      setEmailError(
        err instanceof ApiError
          ? err.message
          : 'Invalid verification code.',
      );
    } finally {
      setEmailBusy(false);
    }
  };

  const handleSendPhoneChange = async () => {
    const target = newPhone.trim();
    if (!target || !isValidPhoneNumber(target)) {
      setPhoneError('Enter a valid phone number (e.g. 012 345 678).');
      return;
    }
    setPhoneBusy(true);
    setPhoneError(null);
    try {
      const res = await customerApi.sendContactChangeCode('phone', target);
      setPhoneCodeSentTo(res.data.target);
      setPhoneCode('');
      setPhoneCooldown(60);
      showToast(res.message || `Verification code sent to ${res.data.target}.`);
    } catch (err) {
      setPhoneError(
        err instanceof ApiError
          ? err.message
          : 'Unable to send SMS verification code.',
      );
    } finally {
      setPhoneBusy(false);
    }
  };

  const handleConfirmPhoneChange = async () => {
    if (!/^\d{6}$/.test(phoneCode.trim())) {
      setPhoneError('Enter the 6-digit verification code.');
      return;
    }
    setPhoneBusy(true);
    setPhoneError(null);
    try {
      const res = await customerApi.confirmContactChangeCode('phone', phoneCode);
      await refreshUser();
      setEditingPhone(false);
      setNewPhone('');
      setPhoneCodeSentTo(null);
      setPhoneCode('');
      setPhoneCooldown(0);
      showToast(res.message || 'Phone number updated.');
    } catch (err) {
      setPhoneError(
        err instanceof ApiError
          ? err.message
          : 'Invalid verification code.',
      );
    } finally {
      setPhoneBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <AccountSecuritySubNav active="security" />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <SellerCard padding="md" className="flex flex-col gap-3.5">
            <h2 className="text-[15px] font-semibold text-[#111111]">
              Contact &amp; sign-in
            </h2>

            <div className="bg-[#FAFAFB] border border-[#EAEAEA] rounded-[10px] p-3.5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                    <FigmaIcon name="mail" className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#111111]">
                      Email address
                    </p>
                    <p className="text-[12px] text-[#71717A] truncate">
                      {user.email || 'Not linked'}
                    </p>
                  </div>
                </div>
                <SellerToolbarButton
                  active={editingEmail}
                  onClick={() => {
                    setEditingEmail((v) => !v);
                    setEmailError(null);
                    setEmailCodeSentTo(null);
                    setEmailCode('');
                  }}
                >
                  {editingEmail
                    ? 'Cancel'
                    : user.email
                      ? 'Change email'
                      : 'Add email'}
                </SellerToolbarButton>
              </div>

              {editingEmail && (
                <div className="pt-2.5 border-t border-[#EFEFEF] flex flex-col gap-2.5">
                  {emailError && (
                    <p className="text-[12px] font-medium text-[#e5322d] bg-[#fdecec] px-3 py-2 rounded-[10px]">
                      {emailError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="email"
                      value={newEmail}
                      onChange={(e) => {
                        setNewEmail(e.target.value);
                        if (emailError) setEmailError(null);
                      }}
                      placeholder="New email address"
                      className="flex-1 min-w-[200px] h-[38px] bg-white border border-[#EAEAEA] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] text-[#111111] outline-none"
                    />
                    <button
                      type="button"
                      disabled={emailBusy || emailCooldown > 0 || !newEmail.trim()}
                      onClick={() => void handleSendEmailChange()}
                      className="h-[38px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-50 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer shrink-0"
                    >
                      {emailBusy && !emailCodeSentTo
                        ? 'Sending...'
                        : emailCooldown > 0
                          ? `Resend (${emailCooldown}s)`
                          : emailCodeSentTo
                            ? 'Resend code'
                            : 'Send 6-digit code'}
                    </button>
                  </div>
                  {emailCodeSentTo && (
                    <div className="flex flex-col gap-2">
                      <p className="text-[12px] text-[#737373]">
                        Enter the 6-digit code sent to{' '}
                        <span className="font-semibold text-[#111111]">
                          {emailCodeSentTo}
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <OtpInputBlocks
                          value={emailCode}
                          onChange={(next) => {
                            setEmailCode(next);
                            if (emailError) setEmailError(null);
                          }}
                          disabled={emailBusy}
                          error={Boolean(emailError)}
                          ariaLabel="Email verification code"
                        />
                        <SellerPrimaryButton
                          disabled={emailBusy || emailCode.length !== 6}
                          onClick={() => void handleConfirmEmailChange()}
                          className="h-[42px] px-4"
                        >
                          {emailBusy ? 'Verifying...' : 'Verify & update'}
                        </SellerPrimaryButton>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className="bg-[#FAFAFB] border border-[#EAEAEA] rounded-[10px] p-3.5 flex flex-col gap-3">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="w-9 h-9 rounded-[8px] kova-seller-stat-badge-green bg-[#EAF7EE] text-[#15803D] flex items-center justify-center shrink-0">
                    <FigmaIcon name="phone" className="w-4 h-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold text-[#111111]">
                      Phone number
                    </p>
                    <p className="text-[12px] text-[#71717A] truncate">
                      {user.phone || 'Not linked'}
                    </p>
                  </div>
                </div>
                <SellerToolbarButton
                  active={editingPhone}
                  onClick={() => {
                    setEditingPhone((v) => !v);
                    setPhoneError(null);
                    setPhoneCodeSentTo(null);
                    setPhoneCode('');
                  }}
                >
                  {editingPhone
                    ? 'Cancel'
                    : hasPhone
                      ? 'Change phone'
                      : 'Add phone'}
                </SellerToolbarButton>
              </div>

              {editingPhone && (
                <div className="pt-2.5 border-t border-[#EFEFEF] flex flex-col gap-2.5">
                  {phoneError && (
                    <p className="text-[12px] font-medium text-[#e5322d] bg-[#fdecec] px-3 py-2 rounded-[10px]">
                      {phoneError}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="tel"
                      value={newPhone}
                      onChange={(e) => {
                        setNewPhone(e.target.value);
                        if (phoneError) setPhoneError(null);
                      }}
                      placeholder="+855 12 345 678"
                      className="flex-1 min-w-[200px] h-[38px] bg-white border border-[#EAEAEA] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] text-[#111111] outline-none"
                    />
                    <button
                      type="button"
                      disabled={phoneBusy || phoneCooldown > 0 || !newPhone.trim()}
                      onClick={() => void handleSendPhoneChange()}
                      className="h-[38px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-50 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer shrink-0"
                    >
                      {phoneBusy && !phoneCodeSentTo
                        ? 'Sending...'
                        : phoneCooldown > 0
                          ? `Resend (${phoneCooldown}s)`
                          : phoneCodeSentTo
                            ? 'Resend SMS'
                            : 'Send SMS code'}
                    </button>
                  </div>
                  {phoneCodeSentTo && (
                    <div className="flex flex-col gap-2">
                      <p className="text-[12px] text-[#737373]">
                        Enter the 6-digit code sent to{' '}
                        <span className="font-semibold text-[#111111]">
                          {phoneCodeSentTo}
                        </span>
                      </p>
                      <div className="flex flex-wrap items-center gap-3">
                        <OtpInputBlocks
                          value={phoneCode}
                          onChange={(next) => {
                            setPhoneCode(next);
                            if (phoneError) setPhoneError(null);
                          }}
                          disabled={phoneBusy}
                          error={Boolean(phoneError)}
                          ariaLabel="Phone verification code"
                        />
                        <SellerPrimaryButton
                          disabled={phoneBusy || phoneCode.length !== 6}
                          onClick={() => void handleConfirmPhoneChange()}
                          className="h-[42px] px-4"
                        >
                          {phoneBusy ? 'Verifying...' : 'Verify & update'}
                        </SellerPrimaryButton>
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </SellerCard>

          <SellerCard padding="md">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-[10px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                  <KeyRound size={16} strokeWidth={1} absoluteStrokeWidth />
                </span>
                <div className="min-w-0">
                  <p className="text-[14px] font-semibold text-[#111111]">
                    Password
                  </p>
                  <p className="text-[12px] text-[#71717A]">
                    Update your password or send a reset link to your email.
                  </p>
                </div>
              </div>
              <Link
                to="/account/password"
                className="kova-seller-toolbar-btn h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] px-3.5 text-[12.5px] font-medium text-[#27272A] inline-flex items-center gap-1.5 transition-colors"
              >
                <span>Change password</span>
                <FigmaIcon name="chevron-right" className="w-3.5 h-3.5" />
              </Link>
            </div>
          </SellerCard>
        </div>

        <div className="flex flex-col gap-2.5 min-w-0">
          <SellerCard padding="md" className="flex flex-col gap-2">
            <div className="flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                <ShieldCheck size={16} strokeWidth={1} absoluteStrokeWidth />
              </span>
              <h2 className="text-[14.5px] font-semibold text-[#111111]">
                Security status
              </h2>
            </div>

            <dl className="flex flex-col divide-y divide-[#EFEFEF] text-[12.5px] mt-1">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#71717A]">Account</dt>
                <dd>
                  <SellerStatusBadge label="Active" tone="green" />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#71717A]">Email</dt>
                <dd>
                  <SellerStatusBadge
                    label={user.email_verified_at ? 'Verified' : 'Unverified'}
                    tone={user.email_verified_at ? 'green' : 'amber'}
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#71717A]">Phone</dt>
                <dd>
                  <SellerStatusBadge
                    label={
                      user.phone_verified_at
                        ? 'Verified'
                        : hasPhone
                          ? 'Unverified'
                          : 'Not linked'
                    }
                    tone={
                      user.phone_verified_at
                        ? 'green'
                        : hasPhone
                          ? 'amber'
                          : 'neutral'
                    }
                  />
                </dd>
              </div>
            </dl>
          </SellerCard>

          <SellerCard padding="md" className="flex flex-col gap-2.5">
            <h2 className="text-[14.5px] font-semibold text-[#111111]">
              Account closure
            </h2>

            <Link
              to="/account/deactivate"
              className="bg-[#FAFAFB] hover:bg-[#EFEFF1] rounded-[10px] p-3 flex items-center justify-between gap-2.5 transition-colors"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                  <PauseCircle size={16} strokeWidth={1} absoluteStrokeWidth />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#111111]">
                    Deactivate account
                  </p>
                  <p className="text-[11.5px] text-[#71717A] truncate">
                    Pause temporarily · reversible
                  </p>
                </div>
              </div>
              <FigmaIcon
                name="chevron-right"
                className="w-3.5 h-3.5 text-[#71717A] shrink-0"
              />
            </Link>

            <Link
              to="/account/delete"
              className="bg-[#FAFAFB] hover:bg-[#fdecec] rounded-[10px] p-3 flex items-center justify-between gap-2.5 transition-colors group"
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="w-8 h-8 rounded-[8px] bg-[#fdecec] text-[#e5322d] flex items-center justify-center shrink-0">
                  <Trash2 size={16} strokeWidth={1} absoluteStrokeWidth />
                </span>
                <div className="min-w-0">
                  <p className="text-[13px] font-semibold text-[#e5322d]">
                    Delete account
                  </p>
                  <p className="text-[11.5px] text-[#71717A] truncate">
                    Permanent after 30 days
                  </p>
                </div>
              </div>
              <FigmaIcon
                name="chevron-right"
                className="w-3.5 h-3.5 text-[#71717A] group-hover:text-[#e5322d] shrink-0"
              />
            </Link>
          </SellerCard>
        </div>
      </div>
    </div>
  );
}

export function ChangePasswordPage() {
  const { user, changePassword } = useStore();
  const navigate = useNavigate();

  const [currentPassword, setCurrentPassword] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [fieldErrors, setFieldErrors] = useState<{
    current?: string;
    password?: string;
    confirm?: string;
  }>({});
  const [shakeKey, setShakeKey] = useState(0);
  const [saving, setSaving] = useState(false);
  const [sendingReset, setSendingReset] = useState(false);
  const [resetCooldown, setResetCooldown] = useState(0);
  const [resetFeedback, setResetFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  useEffect(() => {
    if (resetCooldown <= 0) return;
    const timer = window.setInterval(() => {
      setResetCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resetCooldown]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const nextErrors: {
      current?: string;
      password?: string;
      confirm?: string;
    } = {};

    if (!currentPassword) {
      nextErrors.current = 'Enter your current password.';
    }
    if (password.length < 8) {
      nextErrors.password = 'New password must be at least 8 characters.';
    }
    if (password !== confirm) {
      nextErrors.confirm = 'Passwords do not match.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setFieldErrors(nextErrors);
      setShakeKey((k) => k + 1);
      return;
    }

    setFieldErrors({});
    setSaving(true);
    try {
      await changePassword({
        current_password: currentPassword,
        password,
        password_confirmation: confirm,
      });
      setCurrentPassword('');
      setPassword('');
      setConfirm('');
      navigate('/account/security');
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to update password.';
      if (
        err instanceof ApiError &&
        (err.errors?.current_password || /current password/i.test(msg))
      ) {
        setFieldErrors({ current: msg });
      } else if (err instanceof ApiError && err.errors?.password) {
        setFieldErrors({ password: msg });
      } else {
        setFieldErrors({ current: msg });
      }
      setShakeKey((k) => k + 1);
    } finally {
      setSaving(false);
    }
  };

  const handleForgotPassword = async () => {
    if (!user?.email || sendingReset || resetCooldown > 0) return;
    setSendingReset(true);
    setResetFeedback(null);
    try {
      const res = await authApi.forgotPassword(user.email);
      setResetFeedback({
        ok: true,
        message: res.message || `Reset link sent to ${user.email}.`,
      });
      setResetCooldown(60);
    } catch (err) {
      const msg =
        err instanceof ApiError
          ? err.message
          : 'Unable to send reset link right now.';
      const waitMatch = msg.match(/wait (\d+) seconds?/i);
      if (waitMatch) setResetCooldown(Number(waitMatch[1]));
      setResetFeedback({ ok: false, message: msg });
    } finally {
      setSendingReset(false);
    }
  };

  const hasMinLen = password.length >= 8;
  const matchesConfirm = confirm.length > 0 && password === confirm;

  return (
    <div className="flex flex-col gap-2.5">
      <AccountSecuritySubNav active="password" />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] gap-2.5 items-start">
        <SellerCard padding="md">
          <form onSubmit={handleSubmit} noValidate className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <span className="w-9 h-9 rounded-[10px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                  <KeyRound size={16} strokeWidth={1} absoluteStrokeWidth />
                </span>
                <h2 className="text-[15px] font-semibold text-[#111111] truncate">
                  Change password
                </h2>
              </div>

              <SellerToolbarButton
                disabled={sendingReset || resetCooldown > 0 || !user?.email}
                onClick={() => void handleForgotPassword()}
              >
                {sendingReset && (
                  <Loader2 size={14} strokeWidth={1.5} className="animate-spin" />
                )}
                <span>
                  {sendingReset
                    ? 'Sending...'
                    : resetCooldown > 0
                      ? `Resend (${resetCooldown}s)`
                      : 'Send reset link'}
                </span>
              </SellerToolbarButton>
            </div>

            {resetFeedback && (
              <div
                className={`text-[12.5px] font-medium px-3.5 py-2.5 rounded-[10px] ${
                  resetFeedback.ok
                    ? 'bg-[#e7f6e7] text-[#029500]'
                    : 'bg-[#fdecec] text-[#e5322d]'
                }`}
              >
                {resetFeedback.message}
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <PasswordInput
                variant="seller"
                label="Current password"
                required
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => {
                  setCurrentPassword(e.target.value);
                  if (fieldErrors.current) {
                    setFieldErrors((prev) => ({ ...prev, current: undefined }));
                  }
                }}
                placeholder="Current password"
                error={fieldErrors.current}
                shakeKey={shakeKey}
                containerClassName="sm:col-span-2"
              />

              <PasswordInput
                variant="seller"
                label="New password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) {
                    setFieldErrors((prev) => ({ ...prev, password: undefined }));
                  }
                }}
                placeholder="Minimum 8 characters"
                error={fieldErrors.password}
                shakeKey={shakeKey}
              />

              <PasswordInput
                variant="seller"
                label="Confirm new password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => {
                  setConfirm(e.target.value);
                  if (fieldErrors.confirm) {
                    setFieldErrors((prev) => ({ ...prev, confirm: undefined }));
                  }
                }}
                placeholder="Re-enter new password"
                error={fieldErrors.confirm}
                shakeKey={shakeKey}
              />
            </div>

            <div className="flex justify-end gap-2 pt-3 border-t border-[#EFEFEF]">
              <SellerPrimaryButton
                type="submit"
                disabled={saving}
                className="h-[38px] px-4"
              >
                {saving ? 'Updating...' : 'Update password'}
              </SellerPrimaryButton>
            </div>
          </form>
        </SellerCard>

        <SellerCard padding="md" className="flex flex-col gap-2.5">
          <h2 className="text-[14.5px] font-semibold text-[#111111]">
            Password checks
          </h2>
          <ul className="flex flex-col gap-2 text-[12.5px]">
            <li
              className={`flex items-center gap-2 ${
                hasMinLen ? 'text-[#029500] font-medium' : 'text-[#71717A]'
              }`}
            >
              <FigmaIcon
                name={hasMinLen ? 'check-circle' : 'alert-circle'}
                className="w-4 h-4 shrink-0"
              />
              <span>At least 8 characters</span>
            </li>
            <li
              className={`flex items-center gap-2 ${
                matchesConfirm ? 'text-[#029500] font-medium' : 'text-[#71717A]'
              }`}
            >
              <FigmaIcon
                name={matchesConfirm ? 'check-circle' : 'alert-circle'}
                className="w-4 h-4 shrink-0"
              />
              <span>Confirmation matches</span>
            </li>
            <li className="flex items-center gap-2 text-[#71717A]">
              <FigmaIcon name="shield" className="w-4 h-4 shrink-0" />
              <span>Other devices will be signed out</span>
            </li>
          </ul>
        </SellerCard>
      </div>
    </div>
  );
}

export function DeactivateAccountPage() {
  const { user, deactivateAccount, showToast } = useStore();
  const navigate = useNavigate();

  const [channel, setChannel] = useState<'email' | 'phone'>(() =>
    user?.email?.trim() ? 'email' : 'phone',
  );
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [sending, setSending] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((v) => (v > 0 ? v - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (!user) return null;

  const hasEmail = Boolean(user.email && user.email.trim());
  const hasPhone = Boolean(user.phone && user.phone.trim());
  const activeChannel: 'email' | 'phone' =
    channel === 'email' && !hasEmail && hasPhone
      ? 'phone'
      : channel === 'phone' && !hasPhone && hasEmail
        ? 'email'
        : channel;

  const handleSendCode = async () => {
    if (!hasEmail && !hasPhone) {
      setError('Link an email or phone in Security before deactivating.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await customerApi.sendSecurityActionCode(
        'deactivate',
        activeChannel,
      );
      setSentTo(res.data.target);
      setCode('');
      setCooldown(60);
      showToast(res.message || `Verification code sent to ${res.data.target}.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to send verification code.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleConfirmDeactivate = async () => {
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await deactivateAccount(code.trim());
      navigate('/login', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to deactivate account.',
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <AccountSecuritySubNav active="deactivate" />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <SellerCard padding="md" className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-[10px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                  <PauseCircle size={18} strokeWidth={1} absoluteStrokeWidth />
                </span>
                <h2 className="text-[15px] font-semibold text-[#111111]">
                  Deactivate account
                </h2>
              </div>
              <SellerStatusBadge label="Reversible anytime" tone="amber" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="bg-[#FAFAFB] rounded-[10px] p-3 flex flex-col gap-1">
                <p className="text-[12.5px] font-semibold text-[#111111]">
                  Paused immediately
                </p>
                <p className="text-[12px] text-[#71717A] leading-snug">
                  Active sessions are signed out right away.
                </p>
              </div>
              <div className="bg-[#FAFAFB] rounded-[10px] p-3 flex flex-col gap-1">
                <p className="text-[12.5px] font-semibold text-[#111111]">
                  Data preserved
                </p>
                <p className="text-[12px] text-[#71717A] leading-snug">
                  Orders, addresses, wishlist, and reviews stay safe.
                </p>
              </div>
              <div className="bg-[#FAFAFB] rounded-[10px] p-3 flex flex-col gap-1">
                <p className="text-[12.5px] font-semibold text-[#111111]">
                  Instant reactivation
                </p>
                <p className="text-[12px] text-[#71717A] leading-snug">
                  Sign back in anytime to restore full access.
                </p>
              </div>
            </div>
          </SellerCard>

          <SellerCard padding="md" className="flex flex-col gap-3.5">
            <h2 className="text-[14.5px] font-semibold text-[#111111]">
              Identity verification
            </h2>

            {!hasEmail && !hasPhone ? (
              <div className="bg-[#FAFAFB] rounded-[10px] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12.5px] text-[#52525B]">
                  Add an email address or phone number before deactivating.
                </p>
                <Link
                  to="/account/security"
                  className="h-[34px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-3.5 rounded-[10px] inline-flex items-center transition-colors"
                >
                  Open Security
                </Link>
              </div>
            ) : (
              <>
                {error && (
                  <p className="text-[12px] font-medium text-[#e5322d] bg-[#fdecec] px-3.5 py-2.5 rounded-[10px]">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {hasEmail && (
                    <SellerToolbarButton
                      active={activeChannel === 'email'}
                      onClick={() => {
                        setChannel('email');
                        setSentTo(null);
                        setError(null);
                      }}
                    >
                      <FigmaIcon name="mail" className="w-3.5 h-3.5" />
                      <span>{user.email}</span>
                    </SellerToolbarButton>
                  )}
                  {hasPhone && (
                    <SellerToolbarButton
                      active={activeChannel === 'phone'}
                      onClick={() => {
                        setChannel('phone');
                        setSentTo(null);
                        setError(null);
                      }}
                    >
                      <FigmaIcon name="phone" className="w-3.5 h-3.5" />
                      <span>{user.phone}</span>
                    </SellerToolbarButton>
                  )}
                  <button
                    type="button"
                    disabled={sending || cooldown > 0}
                    onClick={() => void handleSendCode()}
                    className="h-[34px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-50 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer sm:ml-auto"
                  >
                    {sending
                      ? 'Sending...'
                      : cooldown > 0
                        ? `Resend (${cooldown}s)`
                        : sentTo
                          ? 'Resend code'
                          : 'Send 6-digit code'}
                  </button>
                </div>

                {sentTo && (
                  <div className="pt-3 border-t border-[#EFEFEF] flex flex-col gap-2.5">
                    <p className="text-[12.5px] text-[#737373]">
                      Enter the 6-digit code sent to{' '}
                      <span className="font-semibold text-[#111111]">
                        {sentTo}
                      </span>
                    </p>
                    <div className="flex flex-wrap items-center gap-3">
                      <OtpInputBlocks
                        value={code}
                        onChange={(next) => {
                          setCode(next);
                          if (error) setError(null);
                        }}
                        disabled={submitting}
                        error={Boolean(error)}
                        ariaLabel="Deactivation verification code"
                      />
                      <button
                        type="button"
                        disabled={submitting || code.length !== 6}
                        onClick={() => void handleConfirmDeactivate()}
                        className="h-[42px] px-5 rounded-[10px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-50 text-white text-[13px] font-semibold transition-colors cursor-pointer sm:ml-auto"
                      >
                        {submitting ? 'Deactivating...' : 'Deactivate account'}
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </SellerCard>
        </div>

        <SellerCard padding="md" className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-[8px] bg-[#fdecec] text-[#e5322d] flex items-center justify-center shrink-0">
              <Trash2 size={16} strokeWidth={1} absoluteStrokeWidth />
            </span>
            <h2 className="text-[14.5px] font-semibold text-[#111111]">
              Permanent removal
            </h2>
          </div>
          <p className="text-[12.5px] text-[#71717A] leading-relaxed">
            Deactivation preserves your account indefinitely. To erase your data
            after a 30-day grace period, use Delete Account instead.
          </p>
          <Link
            to="/account/delete"
            className="h-[36px] rounded-[10px] bg-[#fdecec] hover:bg-[#e5322d] text-[#e5322d] hover:text-white text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Go to Delete Account</span>
            <FigmaIcon name="chevron-right" className="w-3.5 h-3.5" />
          </Link>
        </SellerCard>
      </div>
    </div>
  );
}

export function DeleteAccountPage() {
  const { user, deleteAccount, showToast } = useStore();
  const navigate = useNavigate();

  const [channel, setChannel] = useState<'email' | 'phone'>(() =>
    user?.email?.trim() ? 'email' : 'phone',
  );
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [confirmText, setConfirmText] = useState('');
  const [sending, setSending] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown((v) => (v > 0 ? v - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  if (!user) return null;

  const hasEmail = Boolean(user.email && user.email.trim());
  const hasPhone = Boolean(user.phone && user.phone.trim());
  const activeChannel: 'email' | 'phone' =
    channel === 'email' && !hasEmail && hasPhone
      ? 'phone'
      : channel === 'phone' && !hasPhone && hasEmail
        ? 'email'
        : channel;

  const handleSendCode = async () => {
    if (!hasEmail && !hasPhone) {
      setError('Link an email or phone in Security before deleting.');
      return;
    }
    setSending(true);
    setError(null);
    try {
      const res = await customerApi.sendSecurityActionCode(
        'delete',
        activeChannel,
      );
      setSentTo(res.data.target);
      setCode('');
      setCooldown(60);
      showToast(res.message || `Verification code sent to ${res.data.target}.`);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to send verification code.',
      );
    } finally {
      setSending(false);
    }
  };

  const handleScheduleDelete = async () => {
    if (!/^\d{6}$/.test(code.trim())) {
      setError('Enter the 6-digit verification code.');
      return;
    }
    if (confirmText.trim().toUpperCase() !== 'DELETE') {
      setError('Type DELETE to confirm.');
      return;
    }
    setDeleting(true);
    setError(null);
    try {
      await deleteAccount(code.trim());
      navigate('/login', { replace: true });
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : 'Unable to schedule account deletion.',
      );
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-2.5">
      <AccountSecuritySubNav active="delete" />

      <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(290px,1fr)] gap-2.5 items-start">
        <div className="flex flex-col gap-2.5 min-w-0">
          <SellerCard padding="md" className="flex flex-col gap-3.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2.5">
                <span className="w-9 h-9 rounded-[10px] bg-[#fdecec] text-[#e5322d] flex items-center justify-center shrink-0">
                  <AlertTriangle size={18} strokeWidth={1} absoluteStrokeWidth />
                </span>
                <h2 className="text-[15px] font-semibold text-[#e5322d]">
                  Delete account
                </h2>
              </div>
              <SellerStatusBadge label="30-day grace period" tone="red" />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <div className="bg-[#FAFAFB] rounded-[10px] p-3 flex flex-col gap-1">
                <p className="text-[12.5px] font-semibold text-[#111111]">
                  30-day recovery
                </p>
                <p className="text-[12px] text-[#71717A] leading-snug">
                  Sign back in within 30 days to cancel deletion automatically.
                </p>
              </div>
              <div className="bg-[#FAFAFB] rounded-[10px] p-3 flex flex-col gap-1">
                <p className="text-[12.5px] font-semibold text-[#111111]">
                  Permanent erasure
                </p>
                <p className="text-[12px] text-[#71717A] leading-snug">
                  After 30 days, profile, addresses, and saved items are purged.
                </p>
              </div>
              <div className="bg-[#FAFAFB] rounded-[10px] p-3 flex flex-col gap-1">
                <p className="text-[12.5px] font-semibold text-[#111111]">
                  Immediate sign-out
                </p>
                <p className="text-[12px] text-[#71717A] leading-snug">
                  All active sessions are revoked right away.
                </p>
              </div>
            </div>
          </SellerCard>

          <SellerCard padding="md" className="flex flex-col gap-3.5">
            <h2 className="text-[14.5px] font-semibold text-[#111111]">
              Verification &amp; confirmation
            </h2>

            {!hasEmail && !hasPhone ? (
              <div className="bg-[#FAFAFB] rounded-[10px] p-3.5 flex flex-wrap items-center justify-between gap-3">
                <p className="text-[12.5px] text-[#52525B]">
                  Add an email address or phone number before deleting.
                </p>
                <Link
                  to="/account/security"
                  className="h-[34px] bg-[#ff6e20] hover:bg-[#e85d12] text-white text-[12.5px] font-semibold px-3.5 rounded-[10px] inline-flex items-center transition-colors"
                >
                  Open Security
                </Link>
              </div>
            ) : (
              <>
                {error && (
                  <p className="text-[12px] font-medium text-[#e5322d] bg-[#fdecec] px-3.5 py-2.5 rounded-[10px]">
                    {error}
                  </p>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  {hasEmail && (
                    <SellerToolbarButton
                      active={activeChannel === 'email'}
                      onClick={() => {
                        setChannel('email');
                        setSentTo(null);
                        setError(null);
                      }}
                    >
                      <FigmaIcon name="mail" className="w-3.5 h-3.5" />
                      <span>{user.email}</span>
                    </SellerToolbarButton>
                  )}
                  {hasPhone && (
                    <SellerToolbarButton
                      active={activeChannel === 'phone'}
                      onClick={() => {
                        setChannel('phone');
                        setSentTo(null);
                        setError(null);
                      }}
                    >
                      <FigmaIcon name="phone" className="w-3.5 h-3.5" />
                      <span>{user.phone}</span>
                    </SellerToolbarButton>
                  )}
                  <button
                    type="button"
                    disabled={sending || cooldown > 0}
                    onClick={() => void handleSendCode()}
                    className="h-[34px] bg-[#ff6e20] hover:bg-[#e85d12] disabled:opacity-50 text-white text-[12.5px] font-semibold px-4 rounded-[10px] transition-colors cursor-pointer sm:ml-auto"
                  >
                    {sending
                      ? 'Sending...'
                      : cooldown > 0
                        ? `Resend (${cooldown}s)`
                        : sentTo
                          ? 'Resend code'
                          : 'Send 6-digit code'}
                  </button>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pt-3 border-t border-[#EFEFEF]">
                  <div className="flex flex-col gap-1.5">
                    <span className="text-[12px] font-semibold text-[#111111]">
                      {sentTo
                        ? `Verification code sent to ${sentTo}`
                        : 'Verification code'}
                    </span>
                    <OtpInputBlocks
                      value={code}
                      disabled={!sentTo}
                      error={Boolean(error)}
                      onChange={(next) => {
                        setCode(next);
                        if (error) setError(null);
                      }}
                      ariaLabel="Account deletion verification code"
                    />
                  </div>

                  <label className="flex flex-col gap-1.5 flex-1 max-w-[220px]">
                    <span className="text-[12px] font-semibold text-[#111111]">
                      Confirmation
                    </span>
                    <input
                      type="text"
                      value={confirmText}
                      onChange={(e) => {
                        setConfirmText(e.target.value);
                        if (error) setError(null);
                      }}
                      placeholder='Type "DELETE"'
                      className="h-[42px] bg-white border border-[#EAEAEA] focus:border-[#e5322d] rounded-[10px] px-3.5 text-[13px] text-[#111111] outline-none"
                    />
                  </label>
                </div>

                <div className="flex justify-end pt-2 border-t border-[#EFEFEF]">
                  <button
                    type="button"
                    disabled={
                      confirmText.trim().toUpperCase() !== 'DELETE' ||
                      code.length !== 6 ||
                      deleting
                    }
                    onClick={() => void handleScheduleDelete()}
                    className="h-[38px] bg-[#e5322d] hover:bg-[#c8231e] disabled:opacity-45 text-white text-[12.5px] font-semibold px-5 rounded-[10px] transition-colors cursor-pointer disabled:cursor-not-allowed"
                  >
                    {deleting ? 'Scheduling...' : 'Schedule 30-day deletion'}
                  </button>
                </div>
              </>
            )}
          </SellerCard>
        </div>

        <SellerCard padding="md" className="flex flex-col gap-3">
          <div className="flex items-center gap-2.5">
            <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
              <PauseCircle size={16} strokeWidth={1} absoluteStrokeWidth />
            </span>
            <h2 className="text-[14.5px] font-semibold text-[#111111]">
              Just need a break?
            </h2>
          </div>
          <p className="text-[12.5px] text-[#71717A] leading-relaxed">
            Deactivating pauses your account without scheduling data erasure.
            You can reactivate anytime by signing back in.
          </p>
          <Link
            to="/account/deactivate"
            className="kova-seller-toolbar-btn h-[36px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] text-[#111111] text-[12.5px] font-semibold inline-flex items-center justify-center gap-1.5 transition-colors"
          >
            <span>Deactivate instead</span>
            <FigmaIcon name="chevron-right" className="w-3.5 h-3.5" />
          </Link>
        </SellerCard>
      </div>
    </div>
  );
}
