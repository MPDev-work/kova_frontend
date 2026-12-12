import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useStore } from '../../context/StoreContext';
import { useConfirmDelete } from '../../context/ConfirmDeleteContext';
import { ApiError } from '../../services/api';
import {
  adminApi,
  type AdminBakongAccount,
  type AdminBakongOverview,
  type AdminCategoryItem,
  type AdminDisputeItem,
  type AdminUserItem,
  type AuditLogItem,
  type BakongTxItem,
  type PlatformSettingItem,
} from '../../services/dashboardApi';
import { formatShortDate } from '../../utils/currency';
import { exportRowsToCsv } from '../../utils/csv';
import { runOptimisticMutation } from '../../utils/optimisticSync';
import {
  DashboardModal,
  SlideOverDrawer,
  TableBadgePill,
} from '../../components/DashboardPrimitives';
import {
  SellerCard,
  SellerCustomerAvatar,
  SellerPagination,
  SellerPrimaryButton,
  SellerStatsStrip,
  SellerStatusBadge,
  SellerTableFrame,
  SellerToolbar,
  SellerToolbarButton,
  type SellerStatItem,
} from '../../components/SellerUiPrimitives';
import { FigmaIcon } from '../../components/FigmaIcon';
import { ToggleSwitch } from '../../components/ToggleSwitch';
import { PasswordInput } from '../../components/PasswordInput';
import { telegramApi } from '../../services/telegramApi';
import {
  SellerStatsStripSkeleton,
  SellerTableSkeleton,
} from '../../components/Skeleton';
import { SkeletonReveal } from '../../components/TransitionPrimitives';

const TOOLBAR_SELECT_CLASS =
  'kova-seller-select h-[34px] rounded-[10px] border border-[#ececec] bg-white px-2.5 text-[12.5px] font-medium text-[#111111] outline-none focus:border-[#ff6e20] cursor-pointer w-full sm:w-auto';

const FIELD_INPUT_CLASS =
  'h-[40px] border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] px-3.5 text-[13px] bg-white text-black outline-none transition-colors';

const FIELD_TEXTAREA_CLASS =
  'border border-[#ececec] focus:border-[#ff6e20] rounded-[10px] p-3 text-[13px] bg-white text-black outline-none transition-colors';

type UserFilterTab = 'all' | 'customer' | 'store_owner' | 'admin' | 'suspended';

export function AdminUsersPage() {
  const [searchParams] = useSearchParams();
  const { showToast } = useStore();

  const [tab, setTab] = useState<UserFilterTab>('all');
  const [search, setSearch] = useState(searchParams.get('search') || '');
  const [debouncedSearch, setDebouncedSearch] = useState(
    (searchParams.get('search') || '').trim(),
  );
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [perPage, setPerPage] = useState(15);
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);
  const busyIdRef = useRef<number | null>(null);
  const usersReqIdRef = useRef(0);

  const [selectedUser, setSelectedUser] = useState<AdminUserItem | null>(null);
  const [draftRoles, setDraftRoles] = useState<string[]>([]);
  const [confirmUserAction, setConfirmUserAction] = useState<
    | { kind: 'toggle_status'; user: AdminUserItem }
    | { kind: 'save_roles'; user: AdminUserItem; roles: string[] }
    | null
  >(null);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadUsers = useCallback(async () => {
    const reqId = ++usersReqIdRef.current;
    try {
      const res = await adminApi.getUsers({
        role:
          tab === 'customer' || tab === 'store_owner' || tab === 'admin'
            ? tab
            : undefined,
        status: tab === 'suspended' ? 'suspended' : undefined,
        search: debouncedSearch || undefined,
        page,
      });
      if (reqId !== usersReqIdRef.current) return;
      setUsers(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
      setPerPage(res.per_page || 15);
      setSelectedUser((prev) =>
        prev ? (res.data.find((u) => u.id === prev.id) ?? prev) : null,
      );
    } catch (err) {
      if (reqId !== usersReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load users.',
      );
    } finally {
      if (reqId === usersReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [showToast, tab, debouncedSearch, page]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadUsers();
    });
    return () => {
      active = false;
    };
  }, [loadUsers]);

  const filtered = users;
  const safePage = Math.min(page, Math.max(1, lastPage));
  const paged = users;

  const openDrawer = (u: AdminUserItem) => {
    setSelectedUser(u);
    setDraftRoles(u.roles.map((r) => r.slug));
  };

  const commitSaveRoles = async (targetUser: AdminUserItem, roles: string[]) => {
    if (busyIdRef.current !== null) return;
    if (roles.length === 0) {
      showToast('A user must keep at least one role.');
      return;
    }
    busyIdRef.current = targetUser.id;
    setBusyId(targetUser.id);
    const nextSlugs = [...roles];
    const prevUsers = users;
    const optimisticRoles = nextSlugs.map((slug, idx) => {
      const existing = targetUser.roles.find((r) => r.slug === slug);
      return (
        existing ?? {
          id: -(idx + 1),
          name: slug.replace(/_/g, ' '),
          slug,
        }
      );
    });
    try {
      const res = await runOptimisticMutation({
        label: 'Update user roles',
        applyOptimistic: () => {
          setUsers((prev) =>
            prev.map((u) =>
              u.id === targetUser.id ? { ...u, roles: optimisticRoles } : u,
            ),
          );
          setSelectedUser((prev) =>
            prev && prev.id === targetUser.id
              ? { ...prev, roles: optimisticRoles }
              : prev,
          );
        },
        commit: () => adminApi.updateUserRoles(targetUser.id, nextSlugs),
        onSuccess: () => {
          setConfirmUserAction(null);
          showToast('User roles updated.');
          void loadUsers();
        },
        rollback: () => {
          setUsers(prevUsers);
          setSelectedUser(targetUser);
        },
        offlineRequest: {
          path: `/admin/users/${targetUser.id}/roles`,
          method: 'PUT',
          body: { roles: nextSlugs },
          dedupeKey: `admin-user-roles-${targetUser.id}`,
        },
        onReconcileAfterOffline: () => {
          void loadUsers();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to save roles.',
      });
      if (res.status === 'queued') {
        setConfirmUserAction(null);
      }
    } finally {
      busyIdRef.current = null;
      setBusyId(null);
    }
  };

  const handleSaveRoles = () => {
    if (!selectedUser) return;
    if (draftRoles.length === 0) {
      showToast('A user must keep at least one role.');
      return;
    }
    setConfirmUserAction({
      kind: 'save_roles',
      user: selectedUser,
      roles: [...draftRoles],
    });
  };

  const commitToggleStatus = async (u: AdminUserItem) => {
    if (busyIdRef.current !== null) return;
    busyIdRef.current = u.id;
    setBusyId(u.id);
    const next = u.status === 'suspended' ? 'active' : 'suspended';
    const prevUsers = users;
    try {
      const res = await runOptimisticMutation({
        label: 'Update user status',
        applyOptimistic: () => {
          setUsers((prev) =>
            prev.map((item) =>
              item.id === u.id ? { ...item, status: next } : item,
            ),
          );
          setSelectedUser((prev) =>
            prev && prev.id === u.id ? { ...prev, status: next } : prev,
          );
        },
        commit: () => adminApi.toggleUserStatus(u.id, next),
        onSuccess: () => {
          setConfirmUserAction(null);
          showToast(`User status set to ${next}.`);
          void loadUsers();
        },
        rollback: () => {
          setUsers(prevUsers);
          setSelectedUser((prev) =>
            prev && prev.id === u.id ? { ...prev, status: u.status } : prev,
          );
        },
        offlineRequest: {
          path: `/admin/users/${u.id}/toggle-status`,
          method: 'POST',
          body: { status: next },
          dedupeKey: `admin-user-status-${u.id}`,
        },
        onReconcileAfterOffline: () => {
          void loadUsers();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to update status.',
      });
      if (res.status === 'queued') {
        setConfirmUserAction(null);
      }
    } finally {
      busyIdRef.current = null;
      setBusyId(null);
    }
  };

  const handleExport = () => {
    exportRowsToCsv(
      `kova-users-${new Date().toISOString().slice(0, 10)}.csv`,
      ['ID', 'Name', 'Email', 'Phone', 'Roles', 'Store', 'Status', 'Joined'],
      filtered.map((u) => [
        u.id,
        u.name,
        u.email,
        u.phone || '',
        u.roles.map((r) => r.slug).join(' | '),
        u.store?.name || '',
        u.status,
        formatShortDate(u.created_at),
      ]),
    );
    showToast('Users CSV exported.');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter users by role or status"
              value={tab}
              onChange={(e) => {
                setTab(e.target.value as UserFilterTab);
                setPage(1);
              }}
              className={TOOLBAR_SELECT_CLASS}
            >
              <option value="all">
                All users{tab === 'all' ? ` (${total})` : ''}
              </option>
              <option value="customer">
                Customers{tab === 'customer' ? ` (${total})` : ''}
              </option>
              <option value="store_owner">
                Store owners{tab === 'store_owner' ? ` (${total})` : ''}
              </option>
              <option value="admin">
                Admins{tab === 'admin' ? ` (${total})` : ''}
              </option>
              <option value="suspended">
                Suspended{tab === 'suspended' ? ` (${total})` : ''}
              </option>
            </select>

            <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#ececec] focus-within:border-[#ff6e20] rounded-[10px] px-3 h-[34px] flex-1 sm:flex-none sm:w-[230px] min-w-0 transition-colors">
              <FigmaIcon
                name="search"
                className="w-3.5 h-3.5 text-[#979797] shrink-0"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search name, email, phone..."
                className="flex-1 bg-transparent text-[12.5px] text-black placeholder:text-[#979797] outline-none min-w-0"
              />
            </div>
          </div>
        }
        right={
          <>
            <SellerToolbarButton
              active={tab === 'suspended'}
              onClick={() => {
                setTab(tab === 'suspended' ? 'all' : 'suspended');
                setPage(1);
              }}
            >
              <span>View suspended</span>
            </SellerToolbarButton>
            <SellerToolbarButton onClick={handleExport}>
              <FigmaIcon name="download" className="w-3.5 h-3.5" />
              <span>Export CSV</span>
            </SellerToolbarButton>
          </>
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={<SellerTableSkeleton rows={6} />}
      >
        {paged.length === 0 ? (
        <SellerCard className="py-12 text-center">
          <p className="text-[13.5px] text-[#767676]">
            No matching user accounts found.
          </p>
        </SellerCard>
      ) : (
        <SellerTableFrame>
          <table>
            <thead>
              <tr>
                <th>User</th>
                <th>Contact</th>
                <th>Roles</th>
                <th>Store</th>
                <th>Registered</th>
                <th>Status</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {paged.map((u) => (
                <tr
                  key={u.id}
                  onClick={() => openDrawer(u)}
                  className="cursor-pointer"
                >
                  <td>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <SellerCustomerAvatar name={u.name} avatar={u.avatar} />
                      <div className="min-w-0">
                        <p className="font-medium text-black leading-snug truncate max-w-[185px]">
                          {u.name}
                        </p>
                        <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[205px]">
                          {u.email}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="text-[#555555] whitespace-nowrap">
                    {u.phone || '—'}
                  </td>
                  <td>
                    <div className="flex flex-wrap gap-1.5">
                      {u.roles.map((r) => (
                        <TableBadgePill
                          key={r.slug}
                          label={r.slug}
                          tone={
                            r.slug === 'admin'
                              ? 'blue'
                              : r.slug === 'store_owner'
                                ? 'orange'
                                : 'neutral'
                          }
                        />
                      ))}
                    </div>
                  </td>
                  <td className="text-black font-medium">
                    {u.store ? u.store.name : '—'}
                  </td>
                  <td className="text-[#8a8a8a] whitespace-nowrap">
                    {formatShortDate(u.created_at)}
                  </td>
                  <td>
                    <SellerStatusBadge label={u.status} />
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openDrawer(u);
                      }}
                      className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer rounded-[8px] px-2 py-1"
                    >
                      Manage
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </SellerTableFrame>
      )}
      </SkeletonReveal>

      <SellerPagination
        page={safePage}
        lastPage={lastPage}
        total={total}
        perPage={perPage}
        itemLabel="users"
        onPageChange={setPage}
      />

      <SlideOverDrawer
        open={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
        title={selectedUser ? selectedUser.name : ''}
        subtitle={selectedUser?.email}
        footer={
          selectedUser && (
            <>
              {!selectedUser.roles.some((r) => r.slug === 'admin') && (
                <button
                  type="button"
                  disabled={busyId === selectedUser.id}
                  onClick={() =>
                    setConfirmUserAction({
                      kind: 'toggle_status',
                      user: selectedUser,
                    })
                  }
                  className={`mr-auto border text-[12.5px] font-semibold px-3.5 h-[34px] rounded-[10px] transition-colors disabled:opacity-60 cursor-pointer ${
                    selectedUser.status === 'suspended'
                      ? 'bg-[#ecfdf3] border-[#029500]/30 text-[#029500] hover:bg-[#dcfce7]'
                      : 'bg-[#fdecec] border-[#e5322d]/30 text-[#e5322d] hover:bg-[#fad8d8]'
                  }`}
                >
                  {selectedUser.status === 'suspended'
                    ? 'Activate account'
                    : 'Suspend account'}
                </button>
              )}
              <SellerPrimaryButton
                disabled={busyId === selectedUser.id}
                onClick={handleSaveRoles}
              >
                {busyId === selectedUser.id ? 'Saving...' : 'Save roles'}
              </SellerPrimaryButton>
            </>
          )
        }
      >
        {selectedUser && (
          <div className="flex flex-col gap-4">
            <div className="bg-[#f7f7f7] border border-[#ececec] p-3 flex items-center justify-between rounded-[10px]">
              <div>
                <p className="text-[12px] text-[#767676]">Account status</p>
                <p className="text-[13.5px] font-semibold text-black mt-0.5">
                  Joined {formatShortDate(selectedUser.created_at)}
                </p>
              </div>
              <SellerStatusBadge label={selectedUser.status} />
            </div>

            <SellerCard padding="sm" className="flex flex-col gap-3">
              <div>
                <h3 className="text-[14px] font-semibold text-black">
                  Assigned role
                </h3>
                <p className="text-[12px] text-[#767676] mt-0.5">
                  Each user has one active workspace role. Switching a customer
                  to Store Owner permanently moves them to Seller Center.
                </p>
              </div>
              <div className="flex flex-col gap-2">
                {[
                  {
                    slug: 'customer',
                    title: 'Customer',
                    desc: 'Browse marketplace, place orders, and manage personal profile.',
                  },
                  {
                    slug: 'store_owner',
                    title: 'Store Owner',
                    desc: 'Access Seller Center to manage products, inventory, orders, and payouts.',
                  },
                  {
                    slug: 'admin',
                    title: 'Root Administrator',
                    desc: 'Full platform governance across stores, users, Bakong, and settings.',
                  },
                ].map((r) => {
                  const checked = draftRoles.includes(r.slug);
                  return (
                    <div
                      key={r.slug}
                      className={`flex items-center justify-between gap-3 border rounded-[10px] p-3 transition-colors ${
                        checked
                          ? 'border-[#ff6e20] bg-[#fff9f5]'
                          : 'border-[#ececec] hover:border-[#cccccc]'
                      }`}
                    >
                      <div>
                        <p className="text-[13px] font-semibold text-black">
                          {r.title}
                        </p>
                        <p className="text-[11.5px] text-[#767676] mt-0.5">
                          {r.desc}
                        </p>
                      </div>
                      <ToggleSwitch
                        checked={checked}
                        onChange={() => setDraftRoles([r.slug])}
                        ariaLabel={`Assign ${r.title} role`}
                      />
                    </div>
                  );
                })}
              </div>
            </SellerCard>

            {selectedUser.store && (
              <SellerCard
                padding="sm"
                className="flex items-center justify-between"
              >
                <div>
                  <p className="text-[11.5px] text-[#8a8a8a]">Linked store</p>
                  <p className="text-[13.5px] font-semibold text-black mt-0.5">
                    {selectedUser.store.name}
                  </p>
                </div>
                <SellerStatusBadge label={selectedUser.store.status} />
              </SellerCard>
            )}
          </div>
        )}
      </SlideOverDrawer>

      <DashboardModal
        open={Boolean(confirmUserAction)}
        onClose={() => setConfirmUserAction(null)}
        title={
          confirmUserAction?.kind === 'toggle_status'
            ? confirmUserAction.user.status === 'suspended'
              ? `Activate "${confirmUserAction.user.name}"?`
              : `Suspend "${confirmUserAction.user.name}"?`
            : confirmUserAction?.kind === 'save_roles'
              ? confirmUserAction.roles.includes('admin')
                ? `Grant Root Admin role to "${confirmUserAction.user.name}"?`
                : `Update roles for "${confirmUserAction.user.name}"?`
              : 'Confirm action'
        }
        subtitle={
          confirmUserAction?.kind === 'save_roles' &&
          confirmUserAction.roles.includes('admin')
            ? 'Root Administrator grants full platform governance across stores, users, Bakong, and settings.'
            : confirmUserAction?.kind === 'toggle_status' &&
                confirmUserAction.user.status !== 'suspended'
              ? 'Suspending blocks this user from signing in or placing orders.'
              : undefined
        }
        widthClass="max-w-[440px]"
        footer={
          confirmUserAction && (
            <div className="flex items-center justify-end">
              {confirmUserAction.kind === 'toggle_status' &&
              confirmUserAction.user.status !== 'suspended' ? (
                <button
                  type="button"
                  disabled={busyId !== null}
                  onClick={() =>
                    void commitToggleStatus(confirmUserAction.user)
                  }
                  className="bg-[#e5322d] hover:bg-[#c8231e] disabled:opacity-60 text-white text-[12.5px] font-semibold px-4 h-[34px] rounded-[10px] cursor-pointer"
                >
                  {busyId !== null ? 'Processing...' : 'Confirm'}
                </button>
              ) : (
                <SellerPrimaryButton
                  disabled={busyId !== null}
                  onClick={() => {
                    if (confirmUserAction.kind === 'toggle_status') {
                      void commitToggleStatus(confirmUserAction.user);
                    } else {
                      void commitSaveRoles(
                        confirmUserAction.user,
                        confirmUserAction.roles,
                      );
                    }
                  }}
                >
                  {busyId !== null ? 'Processing...' : 'Confirm'}
                </SellerPrimaryButton>
              )}
            </div>
          )
        }
      >
        <p className="text-[13.5px] text-[#555555] leading-relaxed">
          {confirmUserAction?.kind === 'toggle_status'
            ? confirmUserAction.user.status === 'suspended'
              ? `Restore account access for ${confirmUserAction.user.email}?`
              : `Suspend account ${confirmUserAction.user.email}?`
            : confirmUserAction?.kind === 'save_roles'
              ? `Assign role(s): ${confirmUserAction.roles.join(', ')} to ${confirmUserAction.user.email}?`
              : ''}
        </p>
      </DashboardModal>
    </div>
  );
}

export function AdminCatalogPage() {
  const { showToast, refreshCatalog } = useStore();
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'hidden'>(
    'all',
  );
  const { confirmDelete } = useConfirmDelete();
  const [search, setSearch] = useState('');
  const [categories, setCategories] = useState<AdminCategoryItem[]>([]);
  const [loading, setLoading] = useState(true);

  const [quickName, setQuickName] = useState('');
  const [quickCommission, setQuickCommission] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);
  const quickSavingRef = useRef(false);

  const [catDrawerOpen, setCatDrawerOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<AdminCategoryItem | null>(null);
  const [catName, setCatName] = useState('');
  const [catDesc, setCatDesc] = useState('');
  const [catCommission, setCatCommission] = useState('');
  const [catOrder, setCatOrder] = useState('0');
  const [catActive, setCatActive] = useState(true);
  const [savingCat, setSavingCat] = useState(false);
  const savingCatRef = useRef(false);

  const loadCatalog = useCallback(async () => {
    try {
      const cats = await adminApi.getCategories();
      setCategories(cats);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load categories.',
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadCatalog();
    });
    return () => {
      active = false;
    };
  }, [loadCatalog]);

  const handleQuickAddCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (quickSavingRef.current) return;
    if (!quickName.trim()) {
      showToast('Category name is required.');
      return;
    }
    let parsedCommission: number | null = null;
    if (quickCommission.trim() !== '') {
      const c = Number(quickCommission);
      if (!Number.isFinite(c) || c < 0 || c > 100) {
        showToast('Commission rate must be between 0% and 100%.');
        return;
      }
      parsedCommission = c;
    }
    const payload = {
      name: quickName.trim(),
      commission_rate: parsedCommission,
      order: categories.length + 1,
      is_active: true,
    };
    const prevCategories = categories;
    const optimisticCat: AdminCategoryItem = {
      id: -Date.now(),
      name: payload.name,
      slug: payload.name
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, ''),
      description: null,
      commission_rate: payload.commission_rate,
      order: payload.order,
      is_active: true,
    };
    quickSavingRef.current = true;
    setQuickSaving(true);
    try {
      const res = await runOptimisticMutation({
        label: 'Create category',
        applyOptimistic: () => {
          setCategories((prev) => [...prev, optimisticCat]);
        },
        commit: () => adminApi.createCategory(payload),
        onSuccess: () => {
          setQuickName('');
          setQuickCommission('');
          showToast('Category added.');
          void Promise.all([loadCatalog(), refreshCatalog()]);
        },
        rollback: () => {
          setCategories(prevCategories);
        },
        offlineRequest: {
          path: '/admin/categories',
          method: 'POST',
          body: payload,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadCatalog(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to add category.',
      });
      if (res.status === 'queued') {
        setQuickName('');
        setQuickCommission('');
      }
    } finally {
      quickSavingRef.current = false;
      setQuickSaving(false);
    }
  };

  const openNewCategory = () => {
    setEditingCat(null);
    setCatName('');
    setCatDesc('');
    setCatCommission('');
    setCatOrder(String(categories.length + 1));
    setCatActive(true);
    setCatDrawerOpen(true);
  };

  const openEditCategory = (c: AdminCategoryItem) => {
    setEditingCat(c);
    setCatName(c.name);
    setCatDesc(c.description || '');
    setCatCommission(
      c.commission_rate !== null && c.commission_rate !== undefined
        ? String(c.commission_rate)
        : '',
    );
    setCatOrder(String(c.order ?? 0));
    setCatActive(Boolean(c.is_active));
    setCatDrawerOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (savingCatRef.current) return;
    if (!catName.trim()) {
      showToast('Category name is required.');
      return;
    }
    let parsedCommission: number | null = null;
    if (catCommission.trim() !== '') {
      const c = Number(catCommission);
      if (!Number.isFinite(c) || c < 0 || c > 100) {
        showToast('Commission rate must be between 0% and 100%.');
        return;
      }
      parsedCommission = c;
    }
    const parsedOrder = catOrder.trim() === '' ? 0 : Number(catOrder);
    if (
      !Number.isFinite(parsedOrder) ||
      !Number.isInteger(parsedOrder) ||
      parsedOrder < 0
    ) {
      showToast('Sort order must be a non-negative whole number.');
      return;
    }

    const editingTarget = editingCat;
    const payload = {
      name: catName.trim(),
      description: catDesc.trim() || null,
      commission_rate: parsedCommission,
      order: parsedOrder,
      is_active: catActive,
    };
    const prevCategories = categories;
    const optimisticCat: AdminCategoryItem = {
      id: editingTarget ? editingTarget.id : -Date.now(),
      name: payload.name,
      slug:
        editingTarget?.slug ||
        payload.name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-|-$/g, ''),
      description: payload.description,
      commission_rate: payload.commission_rate,
      order: payload.order,
      is_active: payload.is_active,
    };

    savingCatRef.current = true;
    setSavingCat(true);
    try {
      const res = await runOptimisticMutation({
        label: editingTarget ? 'Update category' : 'Create category',
        applyOptimistic: () => {
          setCategories((prev) =>
            editingTarget
              ? prev.map((c) => (c.id === editingTarget.id ? optimisticCat : c))
              : [...prev, optimisticCat],
          );
        },
        commit: () =>
          editingTarget
            ? adminApi.updateCategory(editingTarget.id, payload)
            : adminApi.createCategory(payload),
        onSuccess: () => {
          setCatDrawerOpen(false);
          showToast(editingTarget ? 'Category updated.' : 'Category created.');
          void Promise.all([loadCatalog(), refreshCatalog()]);
        },
        rollback: () => {
          setCategories(prevCategories);
        },
        offlineRequest: {
          path: editingTarget
            ? `/admin/categories/${editingTarget.id}`
            : '/admin/categories',
          method: editingTarget ? 'PUT' : 'POST',
          body: payload,
          dedupeKey: editingTarget
            ? `admin-cat-${editingTarget.id}`
            : undefined,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadCatalog(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to save category.',
      });
      if (res.status === 'queued') {
        setCatDrawerOpen(false);
      }
    } finally {
      savingCatRef.current = false;
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = (c: AdminCategoryItem) => {
    confirmDelete({
      title: 'Delete category?',
      description: `Category "${c.name}" will be permanently removed from the marketplace.`,
      itemLabel: c.name,
      onOptimisticRemove: () => {
        setCategories((prev) => prev.filter((item) => item.id !== c.id));
      },
      onUndo: () => {
        void loadCatalog();
      },
      onCommit: async () => {
        await adminApi.deleteCategory(c.id);
        showToast(`Deleted "${c.name}".`);
        await Promise.all([loadCatalog(), refreshCatalog()]);
      },
    });
  };

  const q = search.trim().toLowerCase();
  const filteredCats = categories.filter((c) => {
    if (statusFilter === 'active' && !c.is_active) return false;
    if (statusFilter === 'hidden' && c.is_active) return false;
    return (
      !q || c.name.toLowerCase().includes(q) || c.slug.toLowerCase().includes(q)
    );
  });

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter categories by status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'active' | 'hidden')
              }
              className={TOOLBAR_SELECT_CLASS}
            >
              <option value="all">All categories ({categories.length})</option>
              <option value="active">
                Active ({categories.filter((c) => c.is_active).length})
              </option>
              <option value="hidden">
                Hidden ({categories.filter((c) => !c.is_active).length})
              </option>
            </select>

            <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#ececec] focus-within:border-[#ff6e20] rounded-[10px] px-3 h-[34px] flex-1 sm:flex-none sm:w-[230px] min-w-0 transition-colors">
              <FigmaIcon
                name="search"
                className="w-3.5 h-3.5 text-[#979797] shrink-0"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search categories..."
                className="flex-1 bg-transparent text-[12.5px] text-black placeholder:text-[#979797] outline-none min-w-0"
              />
            </div>
          </div>
        }
        right={
          <SellerPrimaryButton onClick={openNewCategory}>
            <FigmaIcon name="plus" className="w-3.5 h-3.5" />
            <span>Add category</span>
          </SellerPrimaryButton>
        }
      />

      <SellerCard padding="sm">
        <form
          onSubmit={handleQuickAddCategory}
          className="flex flex-col sm:flex-row sm:items-end gap-3"
        >
          <label className="flex-1 flex flex-col gap-1.5 min-w-0">
            <span className="text-[12px] font-semibold text-black">
              Quick add category
            </span>
            <input
              type="text"
              required
              value={quickName}
              onChange={(e) => setQuickName(e.target.value)}
              placeholder="Type a new category name (e.g. Fashion & Apparel, Phones & Audio)..."
              className={FIELD_INPUT_CLASS}
            />
          </label>
          <label className="w-full sm:w-[170px] flex flex-col gap-1.5 shrink-0">
            <span className="text-[12px] font-semibold text-black">
              Commission % (optional)
            </span>
            <input
              type="number"
              step="0.1"
              min={0}
              max={100}
              value={quickCommission}
              onChange={(e) => setQuickCommission(e.target.value)}
              placeholder="Default"
              className={FIELD_INPUT_CLASS}
            />
          </label>
          <SellerPrimaryButton
            type="submit"
            disabled={quickSaving || !quickName.trim()}
            className="h-[40px] px-5 shrink-0"
          >
            <FigmaIcon name="plus" className="w-3.5 h-3.5" />
            <span>{quickSaving ? 'Adding...' : 'Add category'}</span>
          </SellerPrimaryButton>
        </form>
      </SellerCard>

      <SkeletonReveal
        loading={loading}
        skeleton={<SellerTableSkeleton rows={6} />}
      >
        {filteredCats.length === 0 ? (
        <SellerCard className="py-12 text-center flex flex-col items-center gap-3">
          <p className="text-[13.5px] text-[#767676]">No categories found.</p>
          <SellerPrimaryButton onClick={openNewCategory}>
            <FigmaIcon name="plus" className="w-3.5 h-3.5" />
            <span>Create first category</span>
          </SellerPrimaryButton>
        </SellerCard>
      ) : (
        <SellerTableFrame>
          <table>
            <thead>
              <tr>
                <th>Category</th>
                <th>Sort order</th>
                <th>SEO slug</th>
                <th>Commission</th>
                <th>Status</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {filteredCats.map((c, idx) => (
                <tr key={c.id}>
                  <td>
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="w-8 h-8 rounded-[8px] bg-[#ffefe6] text-[#ff6e20] flex items-center justify-center shrink-0">
                        <FigmaIcon name="tag" className="w-3.5 h-3.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="font-medium text-black leading-snug">
                          {c.name}
                        </p>
                        {c.description && (
                          <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate max-w-[260px]">
                            {c.description}
                          </p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td>
                    <TableBadgePill
                      label={`#${c.order ?? idx + 1}`}
                      tone="neutral"
                    />
                  </td>
                  <td className="font-mono text-[12px] text-[#8a8a8a]">
                    /c/{c.slug}
                  </td>
                  <td className="text-[#555555] tabular-nums">
                    {c.commission_rate !== null &&
                    c.commission_rate !== undefined
                      ? `${c.commission_rate}%`
                      : 'Platform default'}
                  </td>
                  <td>
                    <SellerStatusBadge
                      label={c.is_active ? 'Active' : 'Hidden'}
                      tone={c.is_active ? 'green' : 'neutral'}
                    />
                  </td>
                  <td className="text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEditCategory(c)}
                        title="Edit category"
                        aria-label={`Edit ${c.name}`}
                        className="w-7 h-7 rounded-[8px] bg-[#ffefe6] hover:bg-[#ff6e20] border border-[#ffd8c2] hover:border-[#ff6e20] text-[#ff6e20] hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
                      >
                        <FigmaIcon name="edit-2" className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteCategory(c)}
                        title="Delete category"
                        aria-label={`Delete ${c.name}`}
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
      </SkeletonReveal>

      <SlideOverDrawer
        open={catDrawerOpen}
        onClose={() => setCatDrawerOpen(false)}
        title={
          editingCat
            ? `Edit category · ${editingCat.name}`
            : 'Add global category'
        }
        subtitle="Marketplace categories are available to all approved store owners."
        footer={
          <SellerPrimaryButton
            type="submit"
            form="admin-category-form"
            disabled={savingCat}
          >
            {savingCat
              ? 'Saving...'
              : editingCat
                ? 'Save changes'
                : 'Create category'}
          </SellerPrimaryButton>
        }
      >
        <form
          id="admin-category-form"
          onSubmit={handleSaveCategory}
          className="flex flex-col gap-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Category name
            </span>
            <input
              type="text"
              required
              maxLength={100}
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              placeholder="e.g. Electronics & Audio"
              className={FIELD_INPUT_CLASS}
            />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Commission % (optional)
              </span>
              <input
                type="number"
                step="0.1"
                min={0}
                max={100}
                value={catCommission}
                onChange={(e) => setCatCommission(e.target.value)}
                placeholder="Platform default"
                className={FIELD_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Sort order
              </span>
              <input
                type="number"
                min={0}
                value={catOrder}
                onChange={(e) => setCatOrder(e.target.value)}
                className={FIELD_INPUT_CLASS}
              />
            </label>
          </div>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Description
            </span>
            <textarea
              rows={3}
              value={catDesc}
              onChange={(e) => setCatDesc(e.target.value)}
              placeholder="Short summary of products in this category..."
              className={FIELD_TEXTAREA_CLASS}
            />
          </label>
          <div className="flex flex-col gap-1.5">
            <span className="text-[12px] font-semibold text-black">
              Visibility
            </span>
            <div className="h-[40px] bg-white border border-[#ececec] rounded-[10px] px-3.5 flex items-center justify-between gap-3">
              <span
                className={`text-[13px] font-medium ${
                  catActive ? 'text-[#ff6e20]' : 'text-[#767676]'
                }`}
              >
                {catActive ? 'Visible on marketplace' : 'Hidden'}
              </span>
              <ToggleSwitch
                checked={catActive}
                onChange={setCatActive}
                ariaLabel="Visible on Kova Marketplace"
              />
            </div>
          </div>
        </form>
      </SlideOverDrawer>
    </div>
  );
}

type BakongTab = 'all' | 'successful' | 'pending' | 'expired' | 'merchants';

export function AdminBakongPage() {
  const { showToast } = useStore();
  const [overview, setOverview] = useState<AdminBakongOverview | null>(null);
  const [accounts, setAccounts] = useState<AdminBakongAccount[]>([]);
  const [accPage, setAccPage] = useState(1);
  const [accLastPage, setAccLastPage] = useState(1);
  const [accTotal, setAccTotal] = useState(0);
  const [accPerPage, setAccPerPage] = useState(15);
  const [txs, setTxs] = useState<BakongTxItem[]>([]);
  const [txPage, setTxPage] = useState(1);
  const [txLastPage, setTxLastPage] = useState(1);
  const [txTotal, setTxTotal] = useState(0);
  const [txPerPage, setTxPerPage] = useState(15);
  const [tab, setTab] = useState<BakongTab>('all');
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const bakongReqIdRef = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(t);
  }, [search]);

  const loadBakong = useCallback(async () => {
    const reqId = ++bakongReqIdRef.current;
    try {
      const [ov, accs, txRes] = await Promise.all([
        adminApi.getBakongOverview(),
        adminApi.getBakongAccounts(accPage),
        adminApi.getBakongTransactions({
          payment_status:
            tab === 'successful' || tab === 'pending' ? tab : undefined,
          search: tab !== 'merchants' ? debouncedSearch || undefined : undefined,
          page: txPage,
        }),
      ]);
      if (reqId !== bakongReqIdRef.current) return;
      setOverview(ov);
      setAccounts(accs.data);
      setAccLastPage(accs.last_page);
      setAccTotal(accs.total);
      setAccPerPage(accs.per_page || 15);
      setTxs(txRes.data);
      setTxLastPage(txRes.last_page);
      setTxTotal(txRes.total);
      setTxPerPage(txRes.per_page || 15);
    } catch (err) {
      if (reqId !== bakongReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load Bakong data.',
      );
    } finally {
      if (reqId === bakongReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [showToast, accPage, txPage, tab, debouncedSearch]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadBakong();
    });
    return () => {
      active = false;
    };
  }, [loadBakong]);

  const filteredTxs = useMemo(() => {
    if (tab !== 'expired') return txs;
    return txs.filter(
      (t) => t.payment_status === 'expired' || t.payment_status === 'failed',
    );
  }, [txs, tab]);

  const handleExportLedger = () => {
    exportRowsToCsv(
      `kova-bakong-ledger-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Bill #', 'Order #', 'Store', 'Currency', 'Amount', 'Status', 'Created'],
      filteredTxs.map((t) => [
        t.bill_number,
        t.child_order?.order_number || '',
        t.store?.name || `Store #${t.store_id}`,
        t.currency,
        Number(t.amount).toFixed(2),
        t.payment_status,
        formatShortDate(t.created_at),
      ]),
    );
    showToast('Bakong transactions ledger exported.');
  };

  const statItems: SellerStatItem[] = overview
    ? [
        {
          label: 'Total KHQR Paid',
          value: `$${overview.transactions.total_volume.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
          sub: `${overview.transactions.successful_count} settled transactions`,
          badge: 'Paid',
          badgeTone: 'green',
        },
        {
          label: 'Connected Merchants',
          value: String(overview.stores.connected),
          sub: `${overview.stores.not_configured} ${overview.stores.not_configured === 1 ? 'store' : 'stores'} not configured`,
          badge: overview.environment.toUpperCase(),
          badgeTone: 'orange',
        },
        {
          label: 'Pending KHQR',
          value: String(overview.transactions.pending_count),
          sub: 'Awaiting customer scan',
          badge: overview.transactions.pending_count > 0 ? 'Pending' : 'Clear',
          badgeTone:
            overview.transactions.pending_count > 0 ? 'orange' : 'neutral',
        },
        {
          label: 'Expired / Failed',
          value: String(overview.transactions.failed_count),
          sub: `${overview.stores.disconnected_or_expired} expired merchant tokens`,
          badge:
            overview.transactions.failed_count > 0 ? 'Investigate' : 'Clean',
          badgeTone: overview.transactions.failed_count > 0 ? 'red' : 'green',
        },
      ]
    : [];

  const totalTxCount = overview
    ? overview.transactions.successful_count +
      overview.transactions.pending_count +
      overview.transactions.failed_count
    : 0;

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter Bakong ledger"
              value={tab}
              onChange={(e) => {
                setTab(e.target.value as BakongTab);
                setTxPage(1);
              }}
              className={TOOLBAR_SELECT_CLASS}
            >
              <option value="all">
                All transactions{overview ? ` (${totalTxCount})` : ''}
              </option>
              <option value="successful">
                Successful
                {overview ? ` (${overview.transactions.successful_count})` : ''}
              </option>
              <option value="pending">
                Pending
                {overview ? ` (${overview.transactions.pending_count})` : ''}
              </option>
              <option value="expired">
                Failed / Expired
                {overview ? ` (${overview.transactions.failed_count})` : ''}
              </option>
              <option value="merchants">
                Connected merchants
                {overview ? ` (${accTotal || accounts.length})` : ''}
              </option>
            </select>

            {tab !== 'merchants' && (
              <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#ececec] focus-within:border-[#ff6e20] rounded-[10px] px-3 h-[34px] flex-1 sm:flex-none sm:w-[230px] min-w-0 transition-colors">
                <FigmaIcon
                  name="search"
                  className="w-3.5 h-3.5 text-[#979797] shrink-0"
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setTxPage(1);
                  }}
                  placeholder="Search bill # or store..."
                  className="flex-1 bg-transparent text-[12.5px] text-black placeholder:text-[#979797] outline-none min-w-0"
                />
              </div>
            )}
          </div>
        }
        right={
          <SellerToolbarButton onClick={handleExportLedger}>
            <FigmaIcon name="download" className="w-3.5 h-3.5" />
            <span>Export ledger</span>
          </SellerToolbarButton>
        }
      />

      <SkeletonReveal
        loading={loading || !overview}
        skeleton={
          <div className="flex flex-col gap-2.5">
            <SellerStatsStripSkeleton count={4} />
            <SellerTableSkeleton rows={6} />
          </div>
        }
      >
        <div className="flex flex-col gap-2.5">
          <SellerStatsStrip items={statItems} />

          {tab === 'merchants' ? (
            <>
              {accounts.length === 0 ? (
                <SellerCard className="py-12 text-center">
                  <p className="text-[13.5px] text-[#767676]">
                    No stores have connected a Bakong account yet.
                  </p>
                </SellerCard>
              ) : (
                <SellerTableFrame>
                  <table>
                    <thead>
                      <tr>
                        <th>Store</th>
                        <th>Bakong Account ID</th>
                        <th>Merchant Name</th>
                        <th>Status</th>
                        <th>Last Checked</th>
                      </tr>
                    </thead>
                    <tbody>
                      {accounts.map((a) => (
                        <tr key={a.id}>
                          <td className="font-medium text-black">
                            {a.store?.name || `Store #${a.store_id}`}
                          </td>
                          <td className="font-mono text-[12px] text-black">
                            {a.bakong_account_id}
                          </td>
                          <td className="text-[#555555]">{a.merchant_name}</td>
                          <td>
                            <SellerStatusBadge label={a.connection_status} />
                          </td>
                          <td className="text-[#8a8a8a] whitespace-nowrap">
                            {a.last_checked_at
                              ? formatShortDate(a.last_checked_at)
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </SellerTableFrame>
              )}

              <SellerPagination
                page={Math.min(accPage, Math.max(1, accLastPage))}
                lastPage={accLastPage}
                total={accTotal}
                perPage={accPerPage}
                itemLabel="merchants"
                onPageChange={setAccPage}
              />
            </>
          ) : (
            <>
              {filteredTxs.length === 0 ? (
                <SellerCard className="py-12 text-center">
                  <p className="text-[13.5px] text-[#767676]">
                    No Bakong transactions match this filter.
                  </p>
                </SellerCard>
              ) : (
                <SellerTableFrame>
                  <table>
                    <thead>
                      <tr>
                        <th>Bill #</th>
                        <th>Order #</th>
                        <th>Store / Buyer</th>
                        <th>Amount</th>
                        <th>Status</th>
                        <th>Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredTxs.map((t) => (
                        <tr key={t.id}>
                          <td className="font-mono text-[12px] font-medium text-black whitespace-nowrap">
                            {t.bill_number}
                          </td>
                          <td className="text-[#555555] whitespace-nowrap">
                            {t.child_order?.order_number
                              ? `#${t.child_order.order_number}`
                              : '—'}
                          </td>
                          <td>
                            <p className="font-medium text-black leading-snug">
                              {t.store?.name || `Store #${t.store_id}`}
                            </p>
                            {t.child_order?.customer_name && (
                              <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                                {t.child_order.customer_name}
                              </p>
                            )}
                          </td>
                          <td className="font-semibold text-[#ff6e20] tabular-nums whitespace-nowrap">
                            {t.currency} {Number(t.amount).toFixed(2)}
                          </td>
                          <td>
                            <SellerStatusBadge
                              label={t.payment_status}
                              tone={
                                t.payment_status === 'successful'
                                  ? 'green'
                                  : undefined
                              }
                            />
                          </td>
                          <td className="text-[#8a8a8a] whitespace-nowrap">
                            {formatShortDate(t.created_at)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </SellerTableFrame>
              )}

              <SellerPagination
                page={Math.min(txPage, Math.max(1, txLastPage))}
                lastPage={txLastPage}
                total={txTotal}
                perPage={txPerPage}
                itemLabel="transactions"
                onPageChange={setTxPage}
              />
            </>
          )}
        </div>
      </SkeletonReveal>
    </div>
  );
}

export function AdminDisputesPage() {
  const { showToast } = useStore();
  const [disputes, setDisputes] = useState<AdminDisputeItem[]>([]);
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [perPage, setPerPage] = useState(15);
  const [filter, setFilter] = useState<'all' | 'open' | 'resolved'>('all');
  const [loading, setLoading] = useState(true);
  const [activeDispute, setActiveDispute] = useState<AdminDisputeItem | null>(
    null,
  );
  const [resolutionStatus, setResolutionStatus] = useState<
    'resolved_customer' | 'resolved_store' | 'closed'
  >('resolved_customer');
  const [resolutionText, setResolutionText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const submittingRef = useRef(false);
  const [confirmResolveOpen, setConfirmResolveOpen] = useState(false);
  const disputesReqIdRef = useRef(0);

  const loadDisputes = useCallback(async () => {
    const reqId = ++disputesReqIdRef.current;
    try {
      const res = await adminApi.getDisputes({
        status: filter === 'open' ? 'open' : undefined,
        page,
      });
      if (reqId !== disputesReqIdRef.current) return;
      setDisputes(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
      setPerPage(res.per_page || 15);
    } catch (err) {
      if (reqId !== disputesReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load disputes.',
      );
    } finally {
      if (reqId === disputesReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [showToast, filter, page]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadDisputes();
    });
    return () => {
      active = false;
    };
  }, [loadDisputes]);

  const openCount = disputes.filter(
    (d) => d.status === 'open' || d.status === 'under_review',
  ).length;
  const resolvedCustomer = disputes.filter(
    (d) => d.status === 'resolved_customer',
  ).length;
  const resolvedStore = disputes.filter(
    (d) => d.status === 'resolved_store' || d.status === 'closed',
  ).length;

  const filtered = disputes.filter((d) => {
    if (filter === 'open') {
      return d.status === 'open' || d.status === 'under_review';
    }
    if (filter === 'resolved') {
      return d.status !== 'open' && d.status !== 'under_review';
    }
    return true;
  });

  const commitResolve = async () => {
    if (!activeDispute || !resolutionText.trim() || submittingRef.current) {
      return;
    }
    submittingRef.current = true;
    setSubmitting(true);
    const targetDispute = activeDispute;
    const payload = {
      status: resolutionStatus,
      admin_resolution: resolutionText.trim(),
    };
    const prevDisputes = disputes;
    try {
      const res = await runOptimisticMutation({
        label: 'Resolve dispute',
        applyOptimistic: () => {
          setDisputes((prev) =>
            prev.map((d) =>
              d.id === targetDispute.id
                ? {
                    ...d,
                    status: payload.status,
                    admin_resolution: payload.admin_resolution,
                  }
                : d,
            ),
          );
        },
        commit: () => adminApi.resolveDispute(targetDispute.id, payload),
        onSuccess: () => {
          setConfirmResolveOpen(false);
          setActiveDispute(null);
          setResolutionText('');
          showToast('Dispute resolution recorded.');
          void loadDisputes();
        },
        rollback: () => {
          setDisputes(prevDisputes);
        },
        offlineRequest: {
          path: `/admin/disputes/${targetDispute.id}/resolve`,
          method: 'POST',
          body: payload,
          dedupeKey: `admin-dispute-${targetDispute.id}`,
        },
        onReconcileAfterOffline: () => {
          void loadDisputes();
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to resolve dispute.',
      });
      if (res.status === 'queued') {
        setConfirmResolveOpen(false);
        setActiveDispute(null);
        setResolutionText('');
      }
    } finally {
      submittingRef.current = false;
      setSubmitting(false);
    }
  };

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeDispute || !resolutionText.trim() || submittingRef.current) {
      showToast('Please enter admin resolution notes.');
      return;
    }
    setConfirmResolveOpen(true);
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <select
              aria-label="Filter disputes by status"
              value={filter}
              onChange={(e) => {
                setFilter(e.target.value as 'all' | 'open' | 'resolved');
                setPage(1);
              }}
              className={TOOLBAR_SELECT_CLASS}
            >
              <option value="all">
                All disputes{filter === 'all' ? ` (${total})` : ''}
              </option>
              <option value="open">Open ({openCount})</option>
              <option value="resolved">
                Resolved ({resolvedCustomer + resolvedStore})
              </option>
            </select>
          </div>
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={
          <div className="flex flex-col gap-2.5">
            <SellerStatsStripSkeleton count={4} />
            <SellerTableSkeleton rows={5} />
          </div>
        }
      >
        <div className="flex flex-col gap-2.5">
          <SellerStatsStrip
            items={[
              {
                label: 'Total Cases',
                value: String(disputes.length),
                sub: 'All recorded disputes',
                badge: 'Desk',
                badgeTone: 'neutral',
              },
              {
                label: 'Active Disputes',
                value: String(openCount),
                sub: 'Requires Root Admin mediation',
                badge: openCount > 0 ? 'Urgent' : 'Clear',
                badgeTone: openCount > 0 ? 'red' : 'green',
              },
              {
                label: 'Customer Favored',
                value: String(resolvedCustomer),
                sub: 'Refunds approved',
                badge: 'Refunded',
                badgeTone: 'orange',
              },
              {
                label: 'Store Favored / Closed',
                value: String(resolvedStore),
                sub: 'Settled cases',
                badge: 'Resolved',
                badgeTone: 'green',
              },
            ]}
          />

          {filtered.length === 0 ? (
            <SellerCard className="py-12 text-center">
              <p className="text-[13.5px] text-[#767676]">
                No customer disputes found for this filter.
              </p>
            </SellerCard>
          ) : (
            <SellerTableFrame>
              <table>
                <thead>
                  <tr>
                    <th>Case ID</th>
                    <th>Customer / Store</th>
                    <th>Order #</th>
                    <th>Reason</th>
                    <th>Status</th>
                    <th className="text-right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {filtered.map((d) => (
                    <tr
                      key={d.id}
                      onClick={() => {
                        setActiveDispute(d);
                        setResolutionText(d.admin_resolution || '');
                      }}
                      className="cursor-pointer"
                    >
                      <td className="font-mono text-[12px] font-medium text-black whitespace-nowrap">
                        DIS-{d.id}
                      </td>
                      <td>
                        <p className="font-medium text-black leading-snug">
                          {d.user?.name || 'Customer'} vs{' '}
                          {d.store?.name || 'Store'}
                        </p>
                        <p className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5">
                          {formatShortDate(d.created_at)}
                        </p>
                      </td>
                      <td className="text-[#555555] whitespace-nowrap">
                        {d.refund?.child_order?.order_number
                          ? `#${d.refund.child_order.order_number}`
                          : '—'}
                      </td>
                      <td className="text-[#555555] max-w-[220px] truncate">
                        {d.reason || 'Refund dispute'}
                      </td>
                      <td>
                        <SellerStatusBadge label={d.status} />
                      </td>
                      <td className="text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveDispute(d);
                            setResolutionText(d.admin_resolution || '');
                          }}
                          className="text-[12.5px] font-semibold text-[#ff6e20] hover:underline cursor-pointer rounded-[8px] px-2 py-1"
                        >
                          Mediate
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </SellerTableFrame>
          )}
        </div>
      </SkeletonReveal>

      <SellerPagination
        page={Math.min(page, Math.max(1, lastPage))}
        lastPage={lastPage}
        total={total}
        perPage={perPage}
        itemLabel="disputes"
        onPageChange={setPage}
      />

      <SlideOverDrawer
        open={Boolean(activeDispute)}
        onClose={() => setActiveDispute(null)}
        title={activeDispute ? `Mediate Dispute #DIS-${activeDispute.id}` : ''}
        subtitle={
          activeDispute
            ? `${activeDispute.user?.name || 'Customer'} vs ${activeDispute.store?.name || 'Store'}`
            : undefined
        }
        footer={
          <SellerPrimaryButton
            type="submit"
            form="admin-dispute-form"
            disabled={submitting}
          >
            {submitting ? 'Submitting...' : 'Submit resolution'}
          </SellerPrimaryButton>
        }
      >
        {activeDispute && (
          <form
            id="admin-dispute-form"
            onSubmit={handleResolve}
            className="flex flex-col gap-4"
          >
            <div className="bg-[#f7f7f7] border border-[#ececec] p-3 flex flex-col gap-1.5 text-[12.5px] rounded-[10px]">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-black">
                  {activeDispute.reason || 'Refund Dispute'}
                </span>
                <SellerStatusBadge label={activeDispute.status} />
              </div>
              <p className="text-[#555555] leading-relaxed">
                {activeDispute.description || 'No additional description.'}
              </p>
              {activeDispute.refund?.amount && (
                <p className="font-semibold text-[#ff6e20] pt-1 tabular-nums">
                  Disputed amount: $
                  {Number(activeDispute.refund.amount).toFixed(2)}
                </p>
              )}
            </div>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Mediation decision
              </span>
              <select
                value={resolutionStatus}
                onChange={(e) =>
                  setResolutionStatus(
                    e.target.value as
                      | 'resolved_customer'
                      | 'resolved_store'
                      | 'closed',
                  )
                }
                className={FIELD_INPUT_CLASS}
              >
                <option value="resolved_customer">
                  Approve refund (favor customer)
                </option>
                <option value="resolved_store">
                  Reject refund (favor store)
                </option>
                <option value="closed">Close dispute</option>
              </select>
            </label>

            <label className="flex flex-col gap-1.5">
              <span className="text-[12px] font-semibold text-black">
                Admin resolution notes
              </span>
              <textarea
                rows={4}
                required
                value={resolutionText}
                onChange={(e) => setResolutionText(e.target.value)}
                placeholder="Document the evidence reviewed and final settlement decision..."
                className={FIELD_TEXTAREA_CLASS}
              />
            </label>
          </form>
        )}
      </SlideOverDrawer>

      <DashboardModal
        open={confirmResolveOpen}
        onClose={() => setConfirmResolveOpen(false)}
        title={
          activeDispute
            ? `Confirm resolution for #DIS-${activeDispute.id}?`
            : 'Confirm resolution?'
        }
        subtitle="Dispute resolutions finalize refund liability between customer and store."
        widthClass="max-w-[440px]"
        footer={
          <div className="flex items-center justify-end">
            <SellerPrimaryButton
              disabled={submitting}
              onClick={() => void commitResolve()}
            >
              {submitting ? 'Submitting...' : 'Confirm decision'}
            </SellerPrimaryButton>
          </div>
        }
      >
        <p className="text-[13.5px] text-[#555555] leading-relaxed">
          Record decision{' '}
          <strong className="text-black">
            {resolutionStatus.replace(/_/g, ' ')}
          </strong>{' '}
          for dispute #DIS-{activeDispute?.id}
          {activeDispute?.refund?.amount
            ? ` ($${Number(activeDispute.refund.amount).toFixed(2)})`
            : ''}
          ?
        </p>
      </DashboardModal>
    </div>
  );
}

const CURRENCY_OPTIONS = [
  { code: 'USD', symbol: '$', label: 'US Dollar' },
  { code: 'KHR', symbol: '៛', label: 'Cambodian Riel' },
] as const;

const SOCIAL_LINK_FIELDS = [
  {
    key: 'facebook',
    label: 'Facebook',
    placeholder: 'https://facebook.com/kovaglobal',
  },
  {
    key: 'telegram',
    label: 'Telegram',
    placeholder: 'https://t.me/kovaglobal',
  },
  {
    key: 'instagram',
    label: 'Instagram',
    placeholder: 'https://instagram.com/kovaglobal',
  },
  {
    key: 'tiktok',
    label: 'TikTok',
    placeholder: 'https://tiktok.com/@kovaglobal',
  },
  {
    key: 'youtube',
    label: 'YouTube',
    placeholder: 'https://youtube.com/@kovaglobal',
  },
] as const;

const BOOLEAN_SETTING_KEYS = new Set([
  'commission_enabled',
  'allow_store_registration',
  'auto_approve_stores',
  'maintenance_mode',
  'telegram_notifications_enabled',
]);

const BRANDING_FILE_KEYS = new Set(['site_logo', 'site_favicon']);

function parseBoolSetting(val: string | undefined): boolean {
  const normalized = (val ?? '').trim().toLowerCase();
  return normalized === 'true' || normalized === '1' || normalized === 'yes';
}

function parseSupportedCurrencies(raw: string | undefined): string[] {
  if (!raw) return ['USD', 'KHR'];
  try {
    const parsed = JSON.parse(raw);
    if (Array.isArray(parsed)) {
      const codes = parsed
        .map((c) => String(c).trim().toUpperCase())
        .filter(Boolean);
      return codes.length > 0 ? Array.from(new Set(codes)) : ['USD'];
    }
  } catch {
    const split = raw
      .split(',')
      .map((c) => c.trim().toUpperCase())
      .filter(Boolean);
    if (split.length > 0) return Array.from(new Set(split));
  }
  return ['USD', 'KHR'];
}

function parseSocialLinks(raw: string | undefined): Record<string, string> {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      Object.entries(parsed as Record<string, unknown>).forEach(([k, v]) => {
        if (typeof v === 'string') out[k.toLowerCase()] = v;
      });
      return out;
    }
  } catch {
    if (/^https?:\/\//i.test(raw.trim())) {
      return { facebook: raw.trim() };
    }
  }
  return {};
}

export function AdminSettingsPage() {
  const {
    showToast,
    refreshCatalog,
    khrRate,
    settings: publicSettings,
  } = useStore();
  const [grouped, setGrouped] = useState<Record<string, PlatformSettingItem[]>>(
    {},
  );
  const [initialValues, setInitialValues] = useState<Record<string, string>>(
    {},
  );
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [activeGroup, setActiveGroup] = useState<string>('all');
  const [loading, setLoading] = useState(true);
  const [savingGroup, setSavingGroup] = useState<string | null>(null);
  const savingGroupRef = useRef<string | null>(null);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const savingKeyRef = useRef<string | null>(null);
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [syncingWebhook, setSyncingWebhook] = useState(false);

  const loadSettings = useCallback(async () => {
    try {
      const data = await adminApi.getSettings();
      setGrouped(data);
      const map: Record<string, string> = {};
      Object.values(data)
        .flat()
        .forEach((item) => {
          map[item.key] = item.value ?? '';
        });
      setInitialValues(map);
      setDraftValues(map);
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load settings.',
      );
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  const handleSyncTelegramWebhook = async () => {
    setSyncingWebhook(true);
    try {
      const res = await telegramApi.syncWebhook();
      showToast(
        res.bot?.username
          ? `Telegram webhook synced for @${res.bot.username}.`
          : 'Telegram webhook & bot commands synced.',
      );
      void loadSettings();
    } catch (err) {
      showToast(
        err instanceof ApiError
          ? err.message
          : 'Unable to sync Telegram webhook.',
      );
    } finally {
      setSyncingWebhook(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadSettings();
    });
    return () => {
      active = false;
    };
  }, [loadSettings]);

  const groupKeys = Object.keys(grouped);
  const visibleEntries = Object.entries(grouped).filter(
    ([g]) => activeGroup === 'all' || g === activeGroup,
  );

  const isInstantSettingItem = (item: PlatformSettingItem) =>
    item.type === 'boolean' ||
    BOOLEAN_SETTING_KEYS.has(item.key) ||
    BRANDING_FILE_KEYS.has(item.key) ||
    item.key === 'supported_currencies';

  const saveKeysImmediate = async (
    entries: Record<string, string>,
    primaryKey: string,
    successMsg?: string,
  ) => {
    if (savingKeyRef.current !== null) return;
    savingKeyRef.current = primaryKey;
    setSavingKey(primaryKey);
    const prevDraft: Record<string, string> = {};
    const prevInit: Record<string, string> = {};
    Object.keys(entries).forEach((k) => {
      prevDraft[k] = draftValues[k] ?? '';
      prevInit[k] = initialValues[k] ?? '';
    });
    const payload = Object.entries(entries).map(([key, value]) => ({
      key,
      value,
    }));

    try {
      await runOptimisticMutation({
        label: `Update setting (${primaryKey})`,
        applyOptimistic: () => {
          setDraftValues((prev) => ({ ...prev, ...entries }));
          setInitialValues((prev) => ({ ...prev, ...entries }));
        },
        commit: () => adminApi.updateSettings(payload),
        onSuccess: () => {
          if (successMsg) showToast(successMsg);
          void refreshCatalog();
        },
        rollback: () => {
          setDraftValues((prev) => ({ ...prev, ...prevDraft }));
          setInitialValues((prev) => ({ ...prev, ...prevInit }));
        },
        offlineRequest: {
          path: '/admin/settings',
          method: 'PUT',
          body: { settings: payload },
          dedupeKey: `admin-setting-${primaryKey}`,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadSettings(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to update setting.',
      });
    } finally {
      savingKeyRef.current = null;
      setSavingKey(null);
    }
  };

  const handleSaveGroup = async (
    groupName: string,
    items: PlatformSettingItem[],
  ) => {
    if (savingGroupRef.current !== null) return;
    const editableItems = items.filter((item) => !isInstantSettingItem(item));
    for (const item of editableItems) {
      if (item.type === 'number') {
        const raw = (draftValues[item.key] ?? '').trim();
        if (raw === '' || !Number.isFinite(Number(raw)) || Number(raw) < 0) {
          showToast(
            `${item.key.replace(/_/g, ' ')} must be a valid non-negative number.`,
          );
          return;
        }
      }
    }

    const payload = editableItems.map((item) => ({
      key: item.key,
      value: draftValues[item.key] ?? '',
    }));

    if (payload.length === 0) return;

    const prevInit: Record<string, string> = {};
    const nextInit: Record<string, string> = {};
    payload.forEach(({ key, value }) => {
      prevInit[key] = initialValues[key] ?? '';
      nextInit[key] = value;
    });

    savingGroupRef.current = groupName;
    setSavingGroup(groupName);
    try {
      await runOptimisticMutation({
        label: `Save ${groupName} settings`,
        applyOptimistic: () => {
          setInitialValues((prev) => ({ ...prev, ...nextInit }));
        },
        commit: () => adminApi.updateSettings(payload),
        onSuccess: () => {
          showToast(
            groupName === 'bakong'
              ? 'Bakong settings saved.'
              : `${groupName.replace(/_/g, ' ')} settings saved.`,
          );
          void Promise.all([loadSettings(), refreshCatalog()]);
        },
        rollback: () => {
          setInitialValues((prev) => ({ ...prev, ...prevInit }));
        },
        offlineRequest: {
          path: '/admin/settings',
          method: 'PUT',
          body: { settings: payload },
          dedupeKey: `admin-settings-group-${groupName}`,
        },
        onReconcileAfterOffline: () => {
          void Promise.all([loadSettings(), refreshCatalog()]);
        },
        onToast: showToast,
        errorToast: (err) =>
          err instanceof ApiError ? err.message : 'Unable to save settings.',
      });
    } finally {
      savingGroupRef.current = null;
      setSavingGroup(null);
    }
  };

  const handleBrandingFileUpload = async (key: string, file: File | null) => {
    if (!file) return;
    setUploadingKey(key);
    try {
      const uploaded = await adminApi.uploadBrandingAsset(file);
      await saveKeysImmediate(
        { [key]: uploaded.secure_url },
        key,
        key === 'site_logo'
          ? 'Site logo updated and saved.'
          : 'Site favicon updated and saved.',
      );
    } catch (err) {
      showToast(
        err instanceof ApiError ? err.message : 'Unable to upload file.',
      );
    } finally {
      setUploadingKey(null);
    }
  };

  const supportedCurrencies = parseSupportedCurrencies(
    draftValues.supported_currencies,
  );
  const bakongTokenItem = (grouped.bakong || []).find(
    (item) => item.key === 'bakong_api_token',
  );
  const bakongEnv = (
    publicSettings.services?.bakong_environment || 'production'
  ).toUpperCase();
  const allowStoreReg = parseBoolSetting(draftValues.allow_store_registration);
  const autoApproveStores = parseBoolSetting(draftValues.auto_approve_stores);
  const maintenanceMode = parseBoolSetting(draftValues.maintenance_mode);

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          !loading && groupKeys.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <SellerToolbarButton
                active={activeGroup === 'all'}
                onClick={() => setActiveGroup('all')}
              >
                All settings
              </SellerToolbarButton>
              {groupKeys.map((g) => (
                <SellerToolbarButton
                  key={g}
                  active={activeGroup === g}
                  onClick={() => setActiveGroup(g)}
                  className="capitalize"
                >
                  {g.replace(/_/g, ' ')}
                </SellerToolbarButton>
              ))}
            </div>
          ) : undefined
        }
        right={
          <Link
            to="/admin/audit-logs"
            className="kova-seller-toolbar-btn h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] px-3 text-[12.5px] font-medium text-[#27272A] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
          >
            <FigmaIcon name="clock" className="w-3.5 h-3.5" />
            <span>Audit Logs</span>
          </Link>
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={<SellerTableSkeleton rows={6} />}
      >
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)] gap-2.5 items-start">
          <div className="flex flex-col gap-2.5">
            {visibleEntries.map(([groupName, items]) => {
              const editableItems = items.filter(
                (item) => !isInstantSettingItem(item),
              );
              const isGroupDirty = editableItems.some((item) => {
                if (item.is_secret || item.key === 'bakong_api_token') {
                  return (draftValues[item.key] ?? '').trim().length > 0;
                }
                return (
                  (draftValues[item.key] ?? '') !==
                  (initialValues[item.key] ?? '')
                );
              });
              const isThisGroupSaving = savingGroup === groupName;

              return (
                <SellerCard
                  key={groupName}
                  padding="md"
                  className="flex flex-col gap-4"
                >
                  <div>
                    <h2 className="text-[15px] font-semibold text-black capitalize">
                      {groupName === 'bakong'
                        ? 'Bakong Open API & KHQR settings'
                        : `${groupName.replace(/_/g, ' ')} settings`}
                    </h2>
                    {groupName === 'bakong' && (
                      <p className="text-[12px] text-[#8a8a8a] mt-0.5">
                        Manage the single platform-wide NBC Bakong Open API JWT
                        token used to generate and verify KHQR payments for
                        every store on Kova. Bakong environment &amp; API URL
                        are configured in <code className="font-mono">.env</code>{' '}
                        (default:{' '}
                        <span className="font-semibold">production</span>).
                      </p>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    {items.map((item) => {
                      if (item.is_secret || item.key === 'bakong_api_token') {
                        return (
                          <label
                            key={item.key}
                            className="flex flex-col gap-1.5 sm:col-span-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-black">
                                Bakong Open API JWT token
                              </span>
                              {item.has_value ? (
                                <span className="text-[11px] font-semibold text-[#029500] font-mono">
                                  Saved in DB: {item.masked_value || 'Stored'}
                                  {item.expires_at
                                    ? ` · Exp ${formatShortDate(item.expires_at)}`
                                    : ''}
                                </span>
                              ) : (
                                <span className="text-[11px] font-semibold text-[#ff6e20]">
                                  Not configured yet
                                </span>
                              )}
                            </div>
                            <PasswordInput
                              mono
                              value={draftValues[item.key] ?? ''}
                              onChange={(e) =>
                                setDraftValues((prev) => ({
                                  ...prev,
                                  [item.key]: e.target.value,
                                }))
                              }
                              placeholder={
                                item.has_value
                                  ? 'Stored encrypted in database — leave blank to keep saved token'
                                  : 'Paste platform NBC Bakong Open API JWT token'
                              }
                            />
                            {item.description && (
                              <span className="text-[11px] text-[#8a8a8a]">
                                {item.description}
                              </span>
                            )}
                          </label>
                        );
                      }

                      if (BRANDING_FILE_KEYS.has(item.key)) {
                        const currentUrl = (draftValues[item.key] ?? '').trim();
                        const isLogo = item.key === 'site_logo';
                        const isUploading =
                          uploadingKey === item.key || savingKey === item.key;
                        return (
                          <div
                            key={item.key}
                            className="flex flex-col gap-2 bg-[#f7f7f7] border border-[#ececec] p-3.5 rounded-[10px]"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12.5px] font-semibold text-black capitalize">
                                {item.key.replace(/_/g, ' ')}
                              </span>
                              {currentUrl && (
                                <button
                                  type="button"
                                  disabled={isUploading}
                                  onClick={() =>
                                    void saveKeysImmediate(
                                      { [item.key]: '' },
                                      item.key,
                                      `${item.key.replace(/_/g, ' ')} removed.`,
                                    )
                                  }
                                  className="text-[11px] font-semibold text-[#e5322d] hover:underline disabled:opacity-50 cursor-pointer"
                                >
                                  Remove
                                </button>
                              )}
                            </div>

                            <div className="flex items-center gap-3">
                              <div
                                className={`${
                                  isLogo ? 'w-24 h-14' : 'w-14 h-14'
                                } rounded-[8px] border border-[#ececec] bg-white overflow-hidden shrink-0 flex items-center justify-center p-1.5`}
                              >
                                {currentUrl ? (
                                  <img
                                    src={currentUrl}
                                    alt={item.key}
                                    className="max-w-full max-h-full object-contain"
                                  />
                                ) : (
                                  <FigmaIcon
                                    name="image"
                                    className="w-5 h-5 text-[#ababab]"
                                  />
                                )}
                              </div>

                              <div className="flex flex-col gap-1.5 min-w-0">
                                <label className="kova-seller-toolbar-btn inline-flex items-center justify-center self-start bg-white border border-[#ececec] hover:border-[#ff6e20] text-[12px] font-medium text-black px-3 h-[30px] rounded-[8px] cursor-pointer transition-colors">
                                  <input
                                    type="file"
                                    accept={isLogo ? 'image/*' : 'image/*,.ico'}
                                    disabled={isUploading}
                                    className="hidden"
                                    onChange={(e) => {
                                      const file = e.target.files?.[0] || null;
                                      void handleBrandingFileUpload(
                                        item.key,
                                        file,
                                      );
                                      e.target.value = '';
                                    }}
                                  />
                                  <span>
                                    {isUploading
                                      ? 'Saving...'
                                      : currentUrl
                                        ? 'Replace file'
                                        : 'Choose file'}
                                  </span>
                                </label>
                                <span className="text-[11px] text-[#8a8a8a]">
                                  {isLogo
                                    ? 'PNG, JPG, WebP, or SVG'
                                    : 'PNG, ICO, SVG, or WebP (square)'}
                                </span>
                              </div>
                            </div>
                          </div>
                        );
                      }

                      if (
                        item.type === 'boolean' ||
                        BOOLEAN_SETTING_KEYS.has(item.key)
                      ) {
                        const isOn = parseBoolSetting(draftValues[item.key]);
                        const isToggleSaving = savingKey === item.key;
                        const labelText = item.key.replace(/_/g, ' ');
                        return (
                          <div key={item.key} className="flex flex-col gap-1.5">
                            <span className="text-[12px] font-semibold text-black capitalize">
                              {labelText}
                            </span>
                            <div className="h-[40px] bg-white border border-[#ececec] rounded-[10px] pl-3.5 pr-2 flex items-center justify-between gap-3">
                              <span
                                className={`text-[13px] font-medium ${
                                  isOn ? 'text-[#ff6e20]' : 'text-[#767676]'
                                }`}
                              >
                                {isToggleSaving
                                  ? 'Updating...'
                                  : isOn
                                    ? 'Enabled'
                                    : 'Disabled'}
                              </span>
                              <ToggleSwitch
                                checked={isOn}
                                disabled={isToggleSaving}
                                onChange={(next) =>
                                  void saveKeysImmediate(
                                    { [item.key]: next ? 'true' : 'false' },
                                    item.key,
                                    `${labelText} ${next ? 'enabled' : 'disabled'}.`,
                                  )
                                }
                                ariaLabel={`Toggle ${labelText}`}
                              />
                            </div>
                            {item.description && (
                              <span className="text-[11px] text-[#8a8a8a]">
                                {item.description}
                              </span>
                            )}
                          </div>
                        );
                      }

                      if (item.key === 'default_currency') {
                        const currentVal = (
                          draftValues[item.key] || 'USD'
                        ).toUpperCase();
                        const selectableCodes = Array.from(
                          new Set([...supportedCurrencies, currentVal]),
                        );
                        return (
                          <label
                            key={item.key}
                            className="flex flex-col gap-1.5"
                          >
                            <span className="text-[12px] font-semibold text-black capitalize">
                              Default currency
                            </span>
                            <select
                              value={currentVal}
                              onChange={(e) =>
                                setDraftValues((prev) => ({
                                  ...prev,
                                  [item.key]: e.target.value,
                                }))
                              }
                              className={FIELD_INPUT_CLASS}
                            >
                              {selectableCodes.map((code) => {
                                const meta = CURRENCY_OPTIONS.find(
                                  (c) => c.code === code,
                                );
                                return (
                                  <option key={code} value={code}>
                                    {meta
                                      ? `${meta.code} (${meta.symbol}) — ${meta.label}`
                                      : code}
                                  </option>
                                );
                              })}
                            </select>
                            {item.description && (
                              <span className="text-[11px] text-[#8a8a8a]">
                                {item.description}
                              </span>
                            )}
                          </label>
                        );
                      }

                      if (item.key === 'supported_currencies') {
                        const toggleCurrency = (code: string) => {
                          const active = supportedCurrencies.includes(code);
                          if (active && supportedCurrencies.length <= 1) {
                            showToast(
                              'At least one currency must stay enabled.',
                            );
                            return;
                          }
                          const nextList = active
                            ? supportedCurrencies.filter((c) => c !== code)
                            : [...supportedCurrencies, code];
                          const updates: Record<string, string> = {
                            supported_currencies: JSON.stringify(nextList),
                          };
                          if (
                            draftValues.default_currency &&
                            !nextList.includes(
                              draftValues.default_currency.toUpperCase(),
                            )
                          ) {
                            updates.default_currency = nextList[0];
                          }
                          void saveKeysImmediate(
                            updates,
                            item.key,
                            `${code} ${active ? 'disabled' : 'enabled'}.`,
                          );
                        };

                        return (
                          <div
                            key={item.key}
                            className="flex flex-col gap-2 sm:col-span-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="text-[12px] font-semibold text-black">
                                Supported currencies
                              </span>
                              <span className="text-[11px] text-[#8a8a8a]">
                                Changes apply immediately at checkout
                              </span>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                              {CURRENCY_OPTIONS.map((curr) => {
                                const isSelected = supportedCurrencies.includes(
                                  curr.code,
                                );
                                return (
                                  <button
                                    key={curr.code}
                                    type="button"
                                    disabled={savingKey === item.key}
                                    onClick={() => toggleCurrency(curr.code)}
                                    className={`flex items-center justify-between gap-3 px-3 py-2.5 rounded-[10px] border text-left transition-colors disabled:opacity-60 cursor-pointer ${
                                      isSelected
                                        ? 'bg-[#fff9f5] border-[#ff6e20]/70 text-black'
                                        : 'bg-[#f7f7f7] border-[#ececec] text-[#555555] hover:border-[#cccccc]'
                                    }`}
                                  >
                                    <div className="flex items-center gap-2.5 min-w-0">
                                      <span
                                        className={`w-8 h-8 rounded-[8px] flex items-center justify-center text-[14px] font-bold shrink-0 ${
                                          isSelected
                                            ? 'bg-[#ff6e20] text-white'
                                            : 'bg-white border border-[#ececec] text-black'
                                        }`}
                                      >
                                        {curr.symbol}
                                      </span>
                                      <div className="min-w-0">
                                        <p className="text-[13px] font-semibold text-black">
                                          {curr.code}
                                        </p>
                                        <p className="text-[11.5px] text-[#767676] truncate">
                                          {curr.label}
                                        </p>
                                      </div>
                                    </div>
                                    <SellerStatusBadge
                                      label={
                                        isSelected ? 'Enabled' : 'Disabled'
                                      }
                                      tone={isSelected ? 'green' : 'neutral'}
                                    />
                                  </button>
                                );
                              })}
                            </div>
                          </div>
                        );
                      }

                      if (item.key === 'social_links') {
                        const linksMap = parseSocialLinks(
                          draftValues[item.key],
                        );
                        const updateSocialLink = (
                          platform: string,
                          urlValue: string,
                        ) => {
                          const nextMap: Record<string, string> = {
                            ...linksMap,
                            [platform]: urlValue,
                          };
                          const cleaned: Record<string, string> = {};
                          Object.entries(nextMap).forEach(([k, v]) => {
                            if (v.trim()) cleaned[k] = v.trim();
                          });
                          setDraftValues((prev) => ({
                            ...prev,
                            social_links: JSON.stringify(cleaned),
                          }));
                        };

                        return (
                          <div
                            key={item.key}
                            className="flex flex-col gap-3 sm:col-span-2 bg-[#f7f7f7] border border-[#ececec] p-3.5 rounded-[10px]"
                          >
                            <div>
                              <span className="text-[12.5px] font-semibold text-black">
                                Social links
                              </span>
                              <p className="text-[11px] text-[#8a8a8a] mt-0.5">
                                Paste normal profile URLs — filled links appear
                                automatically in the marketplace footer.
                              </p>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                              {SOCIAL_LINK_FIELDS.map((social) => (
                                <label
                                  key={social.key}
                                  className="flex flex-col gap-1"
                                >
                                  <span className="text-[11.5px] font-semibold text-[#555555]">
                                    {social.label}
                                  </span>
                                  <input
                                    type="text"
                                    inputMode="url"
                                    value={linksMap[social.key] ?? ''}
                                    onChange={(e) =>
                                      updateSocialLink(
                                        social.key,
                                        e.target.value,
                                      )
                                    }
                                    placeholder={social.placeholder}
                                    className={FIELD_INPUT_CLASS}
                                  />
                                </label>
                              ))}
                            </div>
                          </div>
                        );
                      }

                      return (
                        <label key={item.key} className="flex flex-col gap-1.5">
                          <span className="text-[12px] font-semibold text-black capitalize">
                            {item.key.replace(/_/g, ' ')}
                          </span>
                          <input
                            type={item.type === 'number' ? 'number' : 'text'}
                            step={item.type === 'number' ? 'any' : undefined}
                            value={draftValues[item.key] ?? ''}
                            onChange={(e) =>
                              setDraftValues((prev) => ({
                                ...prev,
                                [item.key]: e.target.value,
                              }))
                            }
                            className={FIELD_INPUT_CLASS}
                          />
                          {item.description && (
                            <span className="text-[11px] text-[#8a8a8a]">
                              {item.description}
                            </span>
                          )}
                        </label>
                      );
                    })}
                  </div>

                  {editableItems.length > 0 && (
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t border-[#f1f1f1]">
                      {groupName === 'notification' && (
                        <SellerToolbarButton
                          disabled={syncingWebhook || isGroupDirty}
                          onClick={() => void handleSyncTelegramWebhook()}
                          title={
                            isGroupDirty
                              ? 'Save your Telegram settings first before syncing the webhook'
                              : 'Register webhook URL & /login /logout /status commands with Telegram'
                          }
                        >
                          <span>
                            {syncingWebhook
                              ? 'Syncing webhook...'
                              : 'Sync Telegram Webhook'}
                          </span>
                        </SellerToolbarButton>
                      )}
                      {isGroupDirty ? (
                        <SellerPrimaryButton
                          disabled={isThisGroupSaving}
                          onClick={() => void handleSaveGroup(groupName, items)}
                        >
                          {isThisGroupSaving ? 'Saving...' : 'Save'}
                        </SellerPrimaryButton>
                      ) : (
                        <button
                          type="button"
                          disabled
                          className="inline-flex items-center gap-1.5 text-[12.5px] font-semibold px-3.5 h-[34px] rounded-[10px] bg-[#e7f6e7] text-[#029500] cursor-default"
                        >
                          <FigmaIcon name="check" className="w-3.5 h-3.5" />
                          <span>Saved</span>
                        </button>
                      )}
                    </div>
                  )}
                </SellerCard>
              );
            })}
          </div>

          <SellerCard padding="md" className="flex flex-col gap-3">
            <h2 className="text-[15px] font-semibold text-black">
              Live platform controls
            </h2>
            <dl className="flex flex-col divide-y divide-[#f1f1f1] text-[12.5px]">
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#767676]">Display KHR Rate</dt>
                <dd className="font-semibold text-black tabular-nums">
                  {khrRate.toLocaleString('en-US')} KHR / USD
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#767676]">Store registrations</dt>
                <dd
                  className={`font-semibold ${
                    allowStoreReg ? 'text-[#029500]' : 'text-[#767676]'
                  }`}
                >
                  {allowStoreReg
                    ? autoApproveStores
                      ? 'Open (Auto-approve)'
                      : 'Open (Review required)'
                    : 'Closed'}
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#767676]">Maintenance mode</dt>
                <dd>
                  <SellerStatusBadge
                    label={maintenanceMode ? 'Active' : 'Off'}
                    tone={maintenanceMode ? 'red' : 'green'}
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#767676]">KHQR environment</dt>
                <dd className="font-semibold text-[#029500]">
                  {bakongEnv} (.env)
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#767676]">Bakong API token</dt>
                <dd>
                  <SellerStatusBadge
                    label={
                      bakongTokenItem?.has_value ? 'Configured' : 'Not set'
                    }
                    tone={bakongTokenItem?.has_value ? 'green' : 'amber'}
                  />
                </dd>
              </div>
              <div className="flex items-center justify-between py-2.5">
                <dt className="text-[#767676]">Setting groups</dt>
                <dd className="font-semibold text-black tabular-nums">
                  {groupKeys.length} groups
                </dd>
              </div>
            </dl>
          </SellerCard>
        </div>
      </SkeletonReveal>
    </div>
  );
}

export function AdminAuditLogsPage() {
  const { showToast } = useStore();
  const [logs, setLogs] = useState<AuditLogItem[]>([]);
  const [actionFilter, setActionFilter] = useState('');
  const [debouncedAction, setDebouncedAction] = useState('');
  const [page, setPage] = useState(1);
  const [lastPage, setLastPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const logsReqIdRef = useRef(0);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setDebouncedAction(actionFilter.trim());
    }, 250);
    return () => window.clearTimeout(t);
  }, [actionFilter]);

  const loadLogs = useCallback(async () => {
    const reqId = ++logsReqIdRef.current;
    try {
      const res = await adminApi.getAuditLogs({
        action: debouncedAction || undefined,
        page,
        per_page: 20,
      });
      if (reqId !== logsReqIdRef.current) return;
      setLogs(res.data);
      setLastPage(res.last_page);
      setTotal(res.total);
    } catch (err) {
      if (reqId !== logsReqIdRef.current) return;
      showToast(
        err instanceof ApiError ? err.message : 'Unable to load audit logs.',
      );
    } finally {
      if (reqId === logsReqIdRef.current) {
        setLoading(false);
      }
    }
  }, [debouncedAction, page, showToast]);

  useEffect(() => {
    let active = true;
    Promise.resolve().then(() => {
      if (active) void loadLogs();
    });
    return () => {
      active = false;
    };
  }, [loadLogs]);

  const handleExport = () => {
    exportRowsToCsv(
      `kova-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
      ['Timestamp', 'Actor', 'Email', 'Action', 'Store', 'IP Address'],
      logs.map((l) => [
        formatShortDate(l.created_at),
        l.user?.name || 'System',
        l.user?.email || '',
        l.action,
        l.store?.name || '',
        l.ip_address || '',
      ]),
    );
    showToast('Audit log CSV exported.');
  };

  return (
    <div className="flex flex-col gap-2.5">
      <SellerToolbar
        left={
          <div className="flex flex-col sm:flex-row sm:flex-wrap items-stretch sm:items-center gap-2 w-full sm:w-auto">
            <div className="flex items-center gap-1.5">
              <Link
                to="/admin/settings"
                className="kova-seller-toolbar-btn h-[34px] rounded-[10px] border border-[#E6E6E8] bg-white hover:bg-[#F7F7F8] px-3 text-[12.5px] font-medium text-[#27272A] inline-flex items-center justify-center gap-1.5 transition-colors whitespace-nowrap"
              >
                Platform Settings
              </Link>
              <SellerToolbarButton active>Audit Logs</SellerToolbarButton>
            </div>

            <div className="kova-seller-search-box flex items-center gap-2 bg-white border border-[#ececec] focus-within:border-[#ff6e20] rounded-[10px] px-3 h-[34px] flex-1 sm:flex-none sm:w-[230px] min-w-0 transition-colors">
              <FigmaIcon
                name="search"
                className="w-3.5 h-3.5 text-[#979797] shrink-0"
              />
              <input
                type="text"
                value={actionFilter}
                onChange={(e) => {
                  setActionFilter(e.target.value);
                  setPage(1);
                }}
                placeholder="Filter by action..."
                className="flex-1 bg-transparent text-[12.5px] text-black placeholder:text-[#979797] outline-none min-w-0"
              />
            </div>
          </div>
        }
        right={
          <SellerToolbarButton onClick={handleExport}>
            <FigmaIcon name="download" className="w-3.5 h-3.5" />
            <span>Export audit CSV</span>
          </SellerToolbarButton>
        }
      />

      <SkeletonReveal
        loading={loading}
        skeleton={<SellerTableSkeleton rows={6} />}
      >
        {logs.length === 0 ? (
        <SellerCard className="py-12 text-center">
          <p className="text-[13.5px] text-[#767676]">
            No audit log entries recorded yet.
          </p>
        </SellerCard>
      ) : (
        <SellerTableFrame>
          <table>
            <thead>
              <tr>
                <th>Timestamp</th>
                <th>Actor</th>
                <th>Action</th>
                <th>Target</th>
                <th>IP Address</th>
                <th className="text-right">Result</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((log) => {
                const isNegative =
                  log.action.includes('suspend') ||
                  log.action.includes('reject') ||
                  log.action.includes('delete');
                const actorName = log.user?.name || 'System';
                return (
                  <tr key={log.id}>
                    <td className="text-[#8a8a8a] whitespace-nowrap">
                      {formatShortDate(log.created_at)}
                    </td>
                    <td className="max-w-[230px]">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <SellerCustomerAvatar name={actorName} />
                        <div className="min-w-0">
                          <p
                            className="font-medium text-black leading-snug truncate"
                            title={actorName}
                          >
                            {actorName}
                          </p>
                          <p
                            className="text-[11.5px] text-[#8a8a8a] leading-tight mt-0.5 truncate"
                            title={log.user?.email || 'Automated'}
                          >
                            {log.user?.email || 'Automated'}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td
                      className="max-w-[190px] truncate"
                      title={log.action}
                    >
                      <TableBadgePill
                        label={log.action}
                        tone={isNegative ? 'red' : 'neutral'}
                        className="font-mono !normal-case"
                      />
                    </td>
                    <td
                      className="text-[#555555] max-w-[190px] truncate"
                      title={
                        log.store?.name ||
                        (log.entity_type
                          ? `${log.entity_type} #${log.entity_id ?? ''}`
                          : 'Platform')
                      }
                    >
                      {log.store?.name ||
                        (log.entity_type
                          ? `${log.entity_type} #${log.entity_id ?? ''}`
                          : 'Platform')}
                    </td>
                    <td className="font-mono text-[12px] text-[#8a8a8a] whitespace-nowrap">
                      {log.ip_address || '—'}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <SellerStatusBadge
                        label={isNegative ? 'Enforced' : 'Success'}
                        tone={isNegative ? 'red' : 'green'}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </SellerTableFrame>
      )}
      </SkeletonReveal>

      <SellerPagination
        page={Math.min(page, Math.max(1, lastPage))}
        lastPage={lastPage}
        total={total}
        perPage={20}
        itemLabel="events"
        onPageChange={setPage}
      />
    </div>
  );
}
