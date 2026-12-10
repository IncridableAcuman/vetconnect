import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock3,
  FileText,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from 'lucide-react';
import {
  applicantName,
  DEFAULT_PROVIDER_APPLICATION_SORT,
  fetchAdminProviderApplication,
  fetchAdminProviderApplications,
  PROVIDER_APPLICATION_STATUS_LABELS,
  providerApplicationQueryKeys,
  type AdminProviderApplicationSummary,
  type ProviderApplicationFilters,
  type ProviderApplicationSort,
  type ProviderApplicationStatus,
} from '@/entities/provider-application';
import {
  ProviderApplicationReviewDialog,
  type ProviderApplicationReviewAction,
} from '@/features/provider-application-review';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';
import { Input } from '@/shared/ui/input';
import { Label } from '@/shared/ui/label';
import { TableSkeleton } from '@/shared/ui/loading';

const PAGE_SIZE = 10;
const dateFormatter = new Intl.DateTimeFormat('uz-UZ', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
});
const dateTimeFormatter = new Intl.DateTimeFormat('uz-UZ', {
  day: 'numeric',
  month: 'short',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

const SORT_OPTIONS: { value: ProviderApplicationSort; label: string }[] = [
  { value: DEFAULT_PROVIDER_APPLICATION_SORT, label: 'Eng eski arizalar' },
  { value: 'createdAt,desc', label: 'Eng yangi arizalar' },
  { value: 'reviewedAt,desc', label: 'Oxirgi ko‘rib chiqilganlar' },
  { value: 'status,asc', label: 'Holat bo‘yicha' },
];

interface ReviewDialogState {
  action: ProviderApplicationReviewAction;
  application: AdminProviderApplicationSummary;
}

/** `/admin/provider-applications` — ADMIN review queue for provider applications. */
export function AdminProviderApplicationsPage() {
  const [searchInput, setSearchInput] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<ProviderApplicationStatus | 'ALL'>('ALL');
  const [sort, setSort] = useState<ProviderApplicationSort>(DEFAULT_PROVIDER_APPLICATION_SORT);
  const [page, setPage] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dialog, setDialog] = useState<ReviewDialogState | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const filters: ProviderApplicationFilters = { query, status };
  const listQuery = useQuery({
    queryKey: providerApplicationQueryKeys.adminList(filters, page, PAGE_SIZE, sort),
    queryFn: () => fetchAdminProviderApplications(filters, page, PAGE_SIZE, sort),
    placeholderData: keepPreviousData,
  });

  const items = listQuery.data?.items ?? [];
  const total = listQuery.data?.totalElements ?? 0;
  const totalPages = listQuery.data?.totalPages ?? 0;

  const resetPage = () => setPage(0);

  return (
    <div className="w-full space-y-5">
      <header className="min-w-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[28px]">
          Provayder arizalari
        </h1>
        <p className="mt-1 max-w-2xl text-sm text-muted-foreground">
          Provayder maqomi uchun yuborilgan arizalarni ko‘rib chiqing, tasdiqlang yoki
          sabab bilan rad eting.
        </p>
      </header>

      {successMessage ? (
        <p
          role="status"
          className="flex items-start justify-between gap-3 rounded-xl border border-success/25 bg-success-soft px-4 py-3 text-[13px] font-medium text-ink"
        >
          <span className="flex items-start gap-2">
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" aria-hidden="true" />
            {successMessage}
          </span>
          <button
            type="button"
            onClick={() => setSuccessMessage(null)}
            aria-label="Xabarnomani yopish"
            className="rounded p-0.5 text-muted-foreground hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </p>
      ) : null}

      <section aria-label="Filtrlar" className="rounded-2xl border border-line bg-white p-4 sm:p-5">
        <form
          onSubmit={(event) => {
            event.preventDefault();
            setQuery(searchInput.trim());
            resetPage();
          }}
          className="flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="min-w-0 flex-1 space-y-1.5">
            <Label htmlFor="provider-application-search">Qidirish</Label>
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                aria-hidden="true"
              />
              <Input
                id="provider-application-search"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Arizachi ismi, telefon yoki email…"
                className="pl-9"
              />
            </div>
          </div>
          <div className="flex gap-2">
            <Button type="submit">Qidirish</Button>
            {query ? (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  setSearchInput('');
                  setQuery('');
                  resetPage();
                }}
              >
                <X className="mr-1 h-4 w-4" aria-hidden="true" /> Tozalash
              </Button>
            ) : null}
          </div>
        </form>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="provider-application-status">Holat</Label>
            <select
              id="provider-application-status"
              className={selectClassName}
              value={status}
              onChange={(event) => {
                setStatus(event.target.value as ProviderApplicationStatus | 'ALL');
                resetPage();
              }}
            >
              <option value="ALL">Barcha holatlar</option>
              <option value="PENDING">Kutilmoqda</option>
              <option value="APPROVED">Tasdiqlangan</option>
              <option value="REJECTED">Rad etilgan</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="provider-application-sort">Tartiblash</Label>
            <select
              id="provider-application-sort"
              className={selectClassName}
              value={sort}
              onChange={(event) => {
                setSort(event.target.value as ProviderApplicationSort);
                resetPage();
              }}
            >
              {SORT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="provider-applications-heading"
        className="overflow-hidden rounded-2xl border border-line bg-white"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-4 sm:px-5">
          <div className="min-w-0">
            <h2
              id="provider-applications-heading"
              className="text-[15px] font-bold tracking-tight text-ink"
            >
              Arizalar ro&apos;yxati
            </h2>
            <p className="mt-0.5 text-[12px] text-muted-foreground">
              {listQuery.isLoading ? 'Yuklanmoqda…' : `${total} ta ariza topildi`}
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
              Arizalar ro&apos;yxatini yuklab bo&apos;lmadi.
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
              <FileText className="h-6 w-6" aria-hidden="true" />
            </span>
            <p className="mt-3 text-sm font-semibold text-ink">Ariza topilmadi.</p>
            <p className="mt-1 text-[12.5px] text-muted-foreground">
              Qidiruv yoki holat filtrini o&apos;zgartirib ko&apos;ring.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-line bg-subtle/50 text-[11.5px] uppercase tracking-wide text-muted-foreground">
                <tr>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Arizachi</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Aloqa</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Ariza turi</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Yuborilgan</th>
                  <th scope="col" className="px-4 py-2.5 font-semibold">Holat</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold">Amallar</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {items.map((application) => (
                  <tr key={application.id} className="align-top hover:bg-subtle/30">
                    <td className="px-4 py-3">
                      <p className="font-semibold text-ink">
                        {applicantName(application.applicant)}
                      </p>
                      <p className="mt-0.5 break-all text-[11.5px] text-muted-foreground">
                        {shortId(application.id)}
                      </p>
                    </td>
                    <td className="px-4 py-3 text-[12.5px] text-ink">
                      <p>{application.applicant.phoneNumber}</p>
                      <p className="mt-0.5 break-all text-[11.5px] text-muted-foreground">
                        {application.applicant.email ?? 'Email yo‘q'}
                      </p>
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[12.5px] text-ink">
                      Provayder maqomi
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-[12.5px] text-muted-foreground">
                      {dateFormatter.format(new Date(application.createdAt))}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={application.status} />
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap justify-end gap-1.5">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => setSelectedId(application.id)}
                        >
                          Batafsil
                        </Button>
                        {application.status === 'PENDING' ? (
                          <ReviewButtons
                            onAction={(action) =>
                              setDialog({ action, application })
                            }
                          />
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {totalPages > 1 ? (
          <nav
            aria-label="Sahifalash"
            className="flex flex-wrap items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-5"
          >
            <Button
              variant="outline"
              size="sm"
              disabled={page === 0 || listQuery.isFetching}
              onClick={() => setPage((value) => Math.max(0, value - 1))}
            >
              <ChevronLeft className="mr-1 h-4 w-4" aria-hidden="true" /> Oldingi
            </Button>
            <p className="text-[12px] font-medium text-muted-foreground">
              {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} / {total} ·{' '}
              {page + 1}-sahifa
            </p>
            <Button
              variant="outline"
              size="sm"
              disabled={!listQuery.data?.hasNext || listQuery.isFetching}
              onClick={() => setPage((value) => value + 1)}
            >
              Keyingi <ChevronRight className="ml-1 h-4 w-4" aria-hidden="true" />
            </Button>
          </nav>
        ) : null}
      </section>

      {selectedId ? (
        <ApplicationDetailDrawer
          applicationId={selectedId}
          onClose={() => setSelectedId(null)}
          onAction={(action, application) => setDialog({ action, application })}
        />
      ) : null}

      <ProviderApplicationReviewDialog
        open={dialog !== null}
        action={dialog?.action ?? 'approve'}
        application={
          dialog
            ? {
                id: dialog.application.id,
                applicantName: applicantName(dialog.application.applicant),
              }
            : null
        }
        onClose={() => setDialog(null)}
        onSuccess={(message) => setSuccessMessage(message)}
      />
    </div>
  );
}

function ReviewButtons({
  onAction,
}: {
  onAction: (action: ProviderApplicationReviewAction) => void;
}) {
  return (
    <>
      <Button size="sm" onClick={() => onAction('approve')}>
        <CheckCircle2 className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Tasdiqlash
      </Button>
      <Button variant="outline" size="sm" onClick={() => onAction('reject')}>
        <XCircle className="mr-1 h-3.5 w-3.5" aria-hidden="true" /> Rad etish
      </Button>
    </>
  );
}

function StatusBadge({ status }: { status: ProviderApplicationStatus }) {
  const styles: Record<ProviderApplicationStatus, string> = {
    PENDING: 'border-warning/25 bg-warning-soft text-warning',
    APPROVED: 'border-primary/20 bg-mint text-primary',
    REJECTED: 'border-danger/20 bg-danger-soft text-danger',
  };
  const Icon =
    status === 'PENDING' ? Clock3 : status === 'APPROVED' ? CheckCircle2 : XCircle;
  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold',
        styles[status],
      )}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {PROVIDER_APPLICATION_STATUS_LABELS[status]}
    </span>
  );
}

function ApplicationDetailDrawer({
  applicationId,
  onClose,
  onAction,
}: {
  applicationId: string;
  onClose: () => void;
  onAction: (action: ProviderApplicationReviewAction, application: AdminProviderApplicationSummary) => void;
}) {
  const detailQuery = useQuery({
    queryKey: providerApplicationQueryKeys.adminDetail(applicationId),
    queryFn: () => fetchAdminProviderApplication(applicationId),
  });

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
        aria-labelledby="provider-application-detail-title"
        className="relative z-50 h-full w-full max-w-md overflow-y-auto border-l border-line bg-white p-5 shadow-xl"
      >
        <div className="flex items-start justify-between gap-3">
          <h2 id="provider-application-detail-title" className="text-lg font-bold text-ink">
            Ariza ma&apos;lumotlari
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
            <p className="text-sm font-semibold text-ink">Ma&apos;lumotni yuklab bo&apos;lmadi.</p>
            <Button variant="outline" className="mt-3" onClick={() => detailQuery.refetch()}>
              Qayta urinish
            </Button>
          </div>
        ) : detailQuery.data ? (
          <div className="mt-4 space-y-4">
            <div className="rounded-xl border border-line bg-subtle/40 p-4">
              <p className="text-base font-bold text-ink">
                {applicantName(detailQuery.data.applicant)}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                <StatusBadge status={detailQuery.data.status} />
                <span className="rounded-full border border-line bg-white px-2 py-0.5 text-[10.5px] font-medium text-muted-foreground">
                  Provayder maqomi
                </span>
              </div>
            </div>

            <section aria-labelledby="applicant-info-heading">
              <h3
                id="applicant-info-heading"
                className="text-[11.5px] font-bold uppercase tracking-wide text-muted-foreground"
              >
                Arizachi
              </h3>
              <dl className="mt-2 grid gap-2 text-sm">
                <Detail label="Telefon" value={detailQuery.data.applicant.phoneNumber} />
                <Detail label="Email" value={detailQuery.data.applicant.email ?? '—'} />
                <Detail label="Hisob holati" value={detailQuery.data.applicant.accountStatus} />
                <Detail
                  label="Rollar"
                  value={detailQuery.data.applicant.roles.join(', ') || '—'}
                />
                <Detail label="User ID" value={detailQuery.data.applicant.userId} mono />
              </dl>
            </section>

            <section aria-labelledby="application-info-heading">
              <h3
                id="application-info-heading"
                className="text-[11.5px] font-bold uppercase tracking-wide text-muted-foreground"
              >
                Ariza
              </h3>
              <dl className="mt-2 grid gap-2 text-sm">
                <Detail label="Ariza ID" value={detailQuery.data.id} mono />
                <Detail
                  label="Yuborilgan"
                  value={dateTimeFormatter.format(new Date(detailQuery.data.createdAt))}
                />
                <Detail
                  label="Yangilangan"
                  value={dateTimeFormatter.format(new Date(detailQuery.data.updatedAt))}
                />
                <Detail
                  label="Ko‘rib chiqilgan"
                  value={
                    detailQuery.data.reviewedAt
                      ? dateTimeFormatter.format(new Date(detailQuery.data.reviewedAt))
                      : '—'
                  }
                />
                <Detail label="Ko‘rib chiqqan admin" value={detailQuery.data.reviewedBy ?? '—'} mono />
              </dl>
              {detailQuery.data.applicationNote ? (
                <div className="mt-3 rounded-xl border border-line bg-subtle/40 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                    Ariza izohi
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">
                    {detailQuery.data.applicationNote}
                  </p>
                </div>
              ) : null}
              {detailQuery.data.rejectionReason ? (
                <div className="mt-3 rounded-xl border border-danger/20 bg-danger-soft p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wide text-danger">
                    Rad etish sababi
                  </p>
                  <p className="mt-1 whitespace-pre-wrap break-words text-[13px] leading-relaxed text-ink">
                    {detailQuery.data.rejectionReason}
                  </p>
                </div>
              ) : null}
            </section>

            {detailQuery.data.status === 'PENDING' ? (
              <div className="flex flex-wrap gap-2 border-t border-line pt-4">
                <ReviewButtons
                  onAction={(action) => onAction(action, detailQuery.data)}
                />
              </div>
            ) : (
              <p className="flex items-center gap-2 rounded-xl border border-line bg-subtle/40 px-3 py-2.5 text-[12.5px] text-muted-foreground">
                <ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" />
                Ariza ko‘rib chiqilgan. Qayta ko‘rib chiqish uchun yangi ariza kerak bo‘ladi.
              </p>
            )}
          </div>
        ) : null}
      </aside>
    </div>
  );
}

function Detail({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="grid grid-cols-[130px_1fr] gap-3">
      <dt className="text-[12px] font-medium text-muted-foreground">{label}</dt>
      <dd className={mono ? 'break-all font-mono text-[11.5px] text-ink' : 'break-all text-[13px] text-ink'}>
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
