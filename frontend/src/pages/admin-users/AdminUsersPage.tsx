import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  RefreshCw,
  Search,
  ShieldCheck,
  UserPlus,
  UserRound,
  X,
} from 'lucide-react';
import {
  ACCOUNT_STATUS_LABELS,
  ROLE_LABELS,
  adminUserName,
  adminUserQueryKeys,
  DEFAULT_ADMIN_USERS_SORT,
  fetchAdminUser,
  fetchAdminUsers,
  type AdminUserAction,
  type AdminUsersSort,
  type AdminUserSummary,
} from '@/entities/admin-user';
import { AdminUserModerationDialog } from '@/features/admin-user-moderation';
import { CreateAdminUserDialog } from '@/features/admin-user-create';
import { AdminUserRolesDialog } from '@/features/admin-user-roles';
import { AdminUserPasswordResetDialog } from '@/features/admin-user-password-reset';
import { ApiClientError } from '@/shared/api/apiClient';
import type { AccountStatus, RoleName } from '@/shared/types/auth';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { TableSkeleton } from '@/shared/ui/loading';

const DEFAULT_PAGE_SIZE = 10;
const PAGE_SIZE_OPTIONS = [10, 20, 50] as const;
const SEARCH_DEBOUNCE_MS = 300;
const dateFormatter = new Intl.DateTimeFormat('uz-UZ', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});

const SORT_OPTIONS: { value: AdminUsersSort; label: string }[] = [
  { value: DEFAULT_ADMIN_USERS_SORT, label: "Eng yangi ro'yxatdan o'tganlar" },
  { value: 'createdAt,asc', label: "Eng eski ro'yxatdan o'tganlar" },
  { value: 'firstName,asc', label: 'Ism (A–Z)' },
  { value: 'lastName,asc', label: 'Familiya (A–Z)' },
  { value: 'phoneNumber,asc', label: 'Telefon raqami' },
];

interface DialogState {
  action: AdminUserAction;
  user: AdminUserSummary;
}

/** `/admin/users` — ADMIN-only user directory with search, filters and moderation. */
export function AdminUsersPage() {
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [role, setRole] = useState<RoleName | 'ALL'>('ALL');
  const [status, setStatus] = useState<AccountStatus | 'ALL'>('ALL');
  const [sort, setSort] = useState<AdminUsersSort>(DEFAULT_ADMIN_USERS_SORT);
  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PAGE_SIZE);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [rolesUser, setRolesUser] = useState<AdminUserSummary | null>(null);
  const [resetUser, setResetUser] = useState<AdminUserSummary | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Debounced free-text search: the server is queried after typing settles,
  // and submitting the form applies the term immediately.
  useEffect(() => {
    const timer = window.setTimeout(() => setQuery(searchInput.trim()), SEARCH_DEBOUNCE_MS);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  // Any filter, search or page-size change starts from the first page.
  useEffect(() => {
    setPage(0);
  }, [query, role, status, sort, pageSize]);

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const filters = { query, role, status };
  const listQuery = useQuery({
    queryKey: adminUserQueryKeys.list(filters, page, pageSize, sort),
    queryFn: () => fetchAdminUsers(filters, page, pageSize, sort),
    placeholderData: keepPreviousData,
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.totalElements ?? 0;
  const totalPages = listQuery.data?.totalPages ?? 0;
  const hasActiveFilters = Boolean(query) || role !== 'ALL' || status !== 'ALL';

  const submitSearch = (event: React.FormEvent) => {
    event.preventDefault();
    setQuery(searchInput.trim());
  };

  const resetFilters = () => {
    setSearchInput('');
    setQuery('');
    setRole('ALL');
    setStatus('ALL');
  };

  return (
    <div className="w-full space-y-5">
      <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
            Foydalanuvchilar
          </h1>
          <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
            Platformadagi hisoblarni qidiring, filtrlang va bloklashingiz mumkin.
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-2 self-start">
          {listQuery.data && !listQuery.isLoading ? (
            <p className="rounded-full border border-line bg-white px-3 py-1.5 text-[12px] font-semibold text-ink">
              {hasActiveFilters ? `${total} ta natija` : `Jami ${total} ta foydalanuvchi`}
            </p>
          ) : null}
          <Button type="button" onClick={() => setCreateOpen(true)}>
            <UserPlus className="mr-1.5 h-4 w-4" aria-hidden="true" /> Yangi foydalanuvchi
          </Button>
        </div>
      </header>

      {notice ? (
        <div
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-primary/20 bg-mint px-4 py-3 text-sm font-medium text-primary"
        >
          <span className="flex items-center gap-2">
            <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
            {notice}
          </span>
          <button
            type="button"
            aria-label="Bildirishnomani yopish"
            className="rounded p-0.5 hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => setNotice(null)}
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      ) : null}

      <section
        aria-label="Filtrlar"
        className="rounded-2xl border border-line bg-white p-4 sm:p-5"
      >
        <form onSubmit={submitSearch} className="flex flex-col gap-3 sm:flex-row sm:items-end">
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="admin-user-search">Qidirish</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="admin-user-search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Ism, email yoki telefon…"
                className="pl-9"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">Qidirish</Button>
            {hasActiveFilters ? (
              <Button type="button" variant="outline" onClick={resetFilters}>
                <X className="mr-1 h-4 w-4" aria-hidden="true" /> Filtrlarni tozalash
              </Button>
            ) : null}
          </div>
        </form>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1.5">
            <Label htmlFor="role-filter">Rol</Label>
            <select
              id="role-filter"
              className={selectClassName}
              value={role}
              onChange={(event) => setRole(event.target.value as RoleName | 'ALL')}
            >
              <option value="ALL">Barcha rollar</option>
              <option value="USER">Foydalanuvchi</option>
              <option value="PROVIDER">Provayder</option>
              <option value="ADMIN">Administrator</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="status-filter">Holat</Label>
            <select
              id="status-filter"
              className={selectClassName}
              value={status}
              onChange={(event) => setStatus(event.target.value as AccountStatus | 'ALL')}
            >
              <option value="ALL">Barcha holatlar</option>
              <option value="ACTIVE">Faol</option>
              <option value="BLOCKED">Bloklangan</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sort-filter">Tartiblash</Label>
            <select
              id="sort-filter"
              className={selectClassName}
              value={sort}
              onChange={(event) => setSort(event.target.value as AdminUsersSort)}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="page-size-filter">Sahifa hajmi</Label>
            <select
              id="page-size-filter"
              className={selectClassName}
              value={pageSize}
              onChange={(event) => setPageSize(Number(event.target.value))}
            >
              {PAGE_SIZE_OPTIONS.map((size) => (
                <option key={size} value={size}>
                  {size} tadan
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="admin-users-list-heading"
        className="overflow-hidden rounded-2xl border border-line bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2 id="admin-users-list-heading" className="text-[15px] font-bold tracking-tight text-ink">
              Foydalanuvchilar ro&apos;yxati
            </h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              {listQuery.isLoading
                ? 'Yuklanmoqda…'
                : `${total} ta foydalanuvchi topildi`}
            </p>
          </div>
          {listQuery.isFetching && !listQuery.isLoading ? (
            <span className="text-[11.5px] font-medium text-muted-foreground">Yangilanmoqda…</span>
          ) : null}
        </div>

        {listQuery.isLoading ? (
          <div className="p-4 sm:p-5">
            <TableSkeleton rows={5} />
          </div>
        ) : listQuery.isError ? (
          <div role="alert" className="px-6 py-12 text-center">
            <AlertTriangle className="mx-auto h-8 w-8 text-danger" aria-hidden="true" />
            <p className="mt-3 text-sm font-semibold text-ink">
              Foydalanuvchilar ro&apos;yxatini yuklab bo&apos;lmadi.
            </p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Server bilan aloqa uzildi yoki so&apos;rov rad etildi.
            </p>
            <Button variant="outline" className="mt-4" onClick={() => listQuery.refetch()}>
              <RefreshCw className="mr-1.5 h-4 w-4" aria-hidden="true" /> Qayta urinish
            </Button>
          </div>
        ) : items.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-subtle text-muted-foreground">
              <UserRound className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">Foydalanuvchi topilmadi.</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Qidiruv yoki filtrlarni o&apos;zgartirib ko&apos;ring.
            </p>
          </div>
        ) : (
          <>
            {/* Desktop table; mobile renders the card list below. */}
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-line bg-subtle/50 text-[11.5px] uppercase tracking-wide text-muted-foreground">
                  <tr>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Foydalanuvchi</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Telefon</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Rol</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Holat</th>
                    <th scope="col" className="px-4 py-2.5 font-semibold">Ro&apos;yxatdan o&apos;tgan</th>
                    <th scope="col" className="px-4 py-2.5 text-right font-semibold">Amallar</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {items.map((user) => (
                    <tr key={user.id} className="align-top hover:bg-subtle/30">
                      <td className="px-4 py-3">
                        <p className="font-semibold text-ink">{adminUserName(user)}</p>
                        <p className="mt-0.5 break-all text-[11.5px] text-muted-foreground">
                          {user.email ?? 'Email yo‘q'} · {shortId(user.id)}
                        </p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[13px] text-ink">
                        {user.phoneNumber}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap gap-1">
                          {user.roles.map((item) => (
                            <Badge key={item} className="px-2 py-0.5 text-[10.5px]">
                              {ROLE_LABELS[item] ?? item}
                            </Badge>
                          ))}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge status={user.accountStatus} />
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-[12.5px] text-muted-foreground">
                        {dateFormatter.format(new Date(user.createdAt))}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap justify-end gap-1.5">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setSelectedId(user.id)}
                          >
                            Batafsil
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setRolesUser(user)}
                          >
                            Rollar
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setResetUser(user)}
                          >
                            Parolni tiklash
                          </Button>
                          <ModerationButton
                            user={user}
                            onAction={(action) => setDialog({ action, user })}
                          />
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Mobile card list keeps every field readable without page overflow. */}
            <ul className="divide-y divide-line md:hidden">
              {items.map((user) => (
                <li key={user.id} className="space-y-2 p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="font-semibold text-ink">{adminUserName(user)}</p>
                      <p className="mt-0.5 break-all text-[11.5px] text-muted-foreground">
                        {user.email ?? 'Email yo‘q'}
                      </p>
                    </div>
                    <StatusBadge status={user.accountStatus} />
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[13px] text-ink">{user.phoneNumber}</span>
                    {user.roles.map((item) => (
                      <Badge key={item} className="px-2 py-0.5 text-[10.5px]">
                        {ROLE_LABELS[item] ?? item}
                      </Badge>
                    ))}
                  </div>
                  <p className="text-[11.5px] text-muted-foreground">
                    Ro‘yxatdan o‘tgan: {dateFormatter.format(new Date(user.createdAt))}
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    <Button variant="outline" size="sm" onClick={() => setSelectedId(user.id)}>
                      Batafsil
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setRolesUser(user)}>
                      Rollar
                    </Button>
                    <Button variant="outline" size="sm" onClick={() => setResetUser(user)}>
                      Parolni tiklash
                    </Button>
                    <ModerationButton
                      user={user}
                      onAction={(action) => setDialog({ action, user })}
                    />
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}

        {items.length > 0 ? (
          <nav
            aria-label="Sahifalash"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5"
          >
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                disabled={page === 0 || listQuery.isFetching}
                onClick={() => setPage((value) => Math.max(0, value - 1))}
              >
                <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" /> Oldingi
              </Button>
              <Button
                variant="outline"
                size="sm"
                disabled={!listQuery.data?.hasNext || listQuery.isFetching}
                onClick={() => setPage((value) => value + 1)}
              >
                Keyingi <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
              </Button>
            </div>
            <p className="text-[12px] font-medium text-muted-foreground">
              {page * pageSize + 1}–{Math.min((page + 1) * pageSize, total)} / {total} ·{' '}
              {page + 1} / {Math.max(totalPages, 1)}-sahifa
            </p>
            <p className="text-[12px] text-muted-foreground">
              Har sahifada {pageSize} ta
            </p>
          </nav>
        ) : null}
      </section>

      {selectedId ? (
        <UserDetailDrawer
          userId={selectedId}
          onClose={() => setSelectedId(null)}
          onAction={(action, user) => setDialog({ action, user })}
          onRoles={(user) => setRolesUser(user)}
          onReset={(user) => setResetUser(user)}
        />
      ) : null}

      <AdminUserModerationDialog
        open={dialog !== null}
        action={dialog?.action ?? 'block'}
        user={dialog?.user ?? null}
        onClose={() => setDialog(null)}
        onSuccess={(message) => setNotice(message)}
      />

      <CreateAdminUserDialog
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        onSuccess={(message) => setNotice(message)}
      />

      <AdminUserRolesDialog
        user={rolesUser}
        onClose={() => setRolesUser(null)}
        onSuccess={(message) => setNotice(message)}
      />

      <AdminUserPasswordResetDialog
        user={resetUser}
        onClose={() => setResetUser(null)}
        onSuccess={(message) => setNotice(message)}
      />
    </div>
  );
}

function ModerationButton({
  user,
  onAction,
}: {
  user: AdminUserSummary;
  onAction: (action: AdminUserAction) => void;
}) {
  if (user.accountStatus === 'BLOCKED') {
    return (
      <Button variant="outline" size="sm" onClick={() => onAction('unblock')}>
        <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Blokdan chiqarish
      </Button>
    );
  }
  const isAdmin = user.roles.includes('ADMIN');
  return (
    <Button
      variant="outline"
      size="sm"
      disabled={isAdmin}
      title={isAdmin ? 'Administrator hisobini bloklash mumkin emas' : undefined}
      onClick={() => onAction('block')}
    >
      <Ban className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Bloklash
    </Button>
  );
}

function StatusBadge({ status }: { status: AccountStatus }) {
  return (
    <span
      className={
        status === 'ACTIVE'
          ? 'inline-flex items-center gap-1 rounded-full border border-primary/20 bg-mint px-2.5 py-1 text-[11px] font-semibold text-primary'
          : 'inline-flex items-center gap-1 rounded-full border border-danger/20 bg-danger-soft px-2.5 py-1 text-[11px] font-semibold text-danger'
      }
    >
      {status === 'ACTIVE' ? (
        <ShieldCheck className="h-3 w-3" aria-hidden="true" />
      ) : (
        <Ban className="h-3 w-3" aria-hidden="true" />
      )}
      {ACCOUNT_STATUS_LABELS[status]}
    </span>
  );
}

function UserDetailDrawer({
  userId,
  onClose,
  onAction,
  onRoles,
  onReset,
}: {
  userId: string;
  onClose: () => void;
  onAction: (action: AdminUserAction, user: AdminUserSummary) => void;
  onRoles: (user: AdminUserSummary) => void;
  onReset: (user: AdminUserSummary) => void;
}) {
  const detailQuery = useQuery({
    queryKey: adminUserQueryKeys.detail(userId),
    queryFn: () => fetchAdminUser(userId),
  });

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [onClose]);

  const detailNotFound =
    detailQuery.error instanceof ApiClientError && detailQuery.error.status === 404;

  return (
    <div className="fixed inset-0 z-40 flex justify-end">
      <button
        type="button"
        aria-label="Yopish"
        className="absolute inset-0 bg-ink/30"
        onClick={onClose}
      />
      <aside
        role="dialog"
        aria-modal="true"
        aria-labelledby="admin-user-detail-title"
        className="relative z-50 h-full w-full max-w-md overflow-y-auto border-l border-line bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="admin-user-detail-title" className="text-lg font-bold text-ink">
            Foydalanuvchi ma&apos;lumotlari
          </h2>
          <Button variant="ghost" size="sm" onClick={onClose} aria-label="Yopish">
            <X className="h-4 w-4" aria-hidden="true" />
          </Button>
        </div>

        {detailQuery.isLoading ? (
          <div className="mt-4">
            <TableSkeleton rows={4} />
          </div>
        ) : detailQuery.isError ? (
          <div role="alert" className="mt-6 text-center">
            <p className="text-sm font-semibold text-ink">
              {detailNotFound
                ? 'Foydalanuvchi topilmadi.'
                : 'Ma’lumotni yuklab bo‘lmadi.'}
            </p>
            {detailNotFound ? (
              <p className="mt-1 text-[12.5px] text-muted-foreground">
                Hisob o‘chirilgan yoki ID noto‘g‘ri bo‘lishi mumkin.
              </p>
            ) : (
              <Button variant="outline" className="mt-3" onClick={() => detailQuery.refetch()}>
                Qayta urinish
              </Button>
            )}
          </div>
        ) : detailQuery.data ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-line bg-subtle/40 p-4">
              <p className="text-base font-bold text-ink">
                {adminUserName(detailQuery.data)}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={detailQuery.data.accountStatus} />
                {detailQuery.data.roles.map((item) => (
                  <Badge key={item} className="px-2 py-0.5 text-[10.5px]">
                    {ROLE_LABELS[item] ?? item}
                  </Badge>
                ))}
              </div>
            </div>

            <dl className="grid gap-3 text-sm">
              <Detail label="ID" value={detailQuery.data.id} mono />
              <Detail label="Telefon" value={detailQuery.data.phoneNumber} />
              <Detail label="Email" value={detailQuery.data.email ?? '—'} />
              <Detail
                label="Ro'yxatdan o'tgan"
                value={dateFormatter.format(new Date(detailQuery.data.createdAt))}
              />
              <Detail
                label="Yangilangan"
                value={dateFormatter.format(new Date(detailQuery.data.updatedAt))}
              />
            </dl>

            <div className="flex flex-wrap gap-2 border-t border-line pt-4">
              <Button
                variant="outline"
                size="sm"
                onClick={() => onRoles(detailQuery.data)}
              >
                Rollarni boshqarish
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => onReset(detailQuery.data)}
              >
                Parolni tiklash
              </Button>
              <ModerationButton
                user={detailQuery.data}
                onAction={(action) => onAction(action, detailQuery.data)}
              />
            </div>
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[120px_1fr] gap-3">
      <dt className="text-[12px] font-medium text-muted-foreground">{label}</dt>
      <dd className={mono ? 'break-all font-mono text-[12px] text-ink' : 'break-all text-[13px] text-ink'}>
        {value}
      </dd>
    </div>
  );
}

function shortId(id: string): string {
  return id.slice(0, 8);
}

const selectClassName =
  'flex h-10 w-full rounded-md border border-input bg-background px-3 py-2 text-sm ring-offset-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2';
