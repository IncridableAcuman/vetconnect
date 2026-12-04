import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import {
  fetchMyPharmacyBranches,
  pharmacyQueryKeys,
  PHARMACY_APPROVAL_STATUS_LABELS,
  resubmitMyPharmacyBranch,
  type PharmacyBranch,
} from '@/entities/pharmacy';
import { PharmacyBranchForm } from '@/features/manage-pharmacy';
import { Badge } from '@/shared/ui/badge';
import { Button } from '@/shared/ui/button';
import { Card, CardContent } from '@/shared/ui/card';

/** PROVIDER self-service: manage any number of own pharmacy branches. */
export function ProviderPharmaciesPage() {
  const queryClient = useQueryClient();
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);

  const branchesQuery = useQuery({
    queryKey: pharmacyQueryKeys.myBranches,
    queryFn: fetchMyPharmacyBranches,
  });

  const branches = branchesQuery.data?.items ?? [];
  const total = branchesQuery.data?.totalElements ?? branches.length;
  const pendingCount = branches.filter((b) => b.approvalStatus === 'PENDING').length;
  const rejectedCount = branches.filter((b) => b.approvalStatus === 'REJECTED').length;

  const resubmitMutation = useMutation({
    mutationFn: (id: string) => resubmitMyPharmacyBranch(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.myBranches });
      await queryClient.invalidateQueries({ queryKey: pharmacyQueryKeys.all });
    },
  });

  return (
    <div className="container mx-auto max-w-4xl px-4 py-8">
      <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold">Dorixona filiallari</h1>
          <p className="text-sm text-muted-foreground">
            Bir hisob ostida istalgancha filial yaratishingiz va boshqarishingiz mumkin.
          </p>
        </div>
        <Button
          onClick={() => {
            setCreating((v) => !v);
            setEditingId(null);
          }}
        >
          {creating ? 'Bekor qilish' : 'Filial yaratish'}
        </Button>
      </header>

      {!branchesQuery.isLoading && !branchesQuery.isError ? (
        <section aria-label="Statistika" className="mb-6 grid gap-3 sm:grid-cols-3">
          <StatCard label="Jami filiallar" value={total} />
          <StatCard label="Kutilayotgan" value={pendingCount} />
          <StatCard label="Rad etilgan" value={rejectedCount} />
        </section>
      ) : null}

      {creating ? (
        <Card className="mb-6">
          <CardContent className="p-6">
            <h2 className="mb-4 text-lg font-semibold">Yangi filial</h2>
            <PharmacyBranchForm
              mode="create"
              onSaved={() => setCreating(false)}
              onCancel={() => setCreating(false)}
            />
          </CardContent>
        </Card>
      ) : null}

      {branchesQuery.isLoading ? (
        <p role="status" className="py-12 text-center text-muted-foreground">Yuklanmoqda…</p>
      ) : branchesQuery.isError ? (
        <div role="alert" className="py-12 text-center">
          <p className="text-destructive">Filiallarni yuklashda xatolik yuz berdi.</p>
          <Button variant="outline" className="mt-4" onClick={() => branchesQuery.refetch()}>
            Qayta urinish
          </Button>
        </div>
      ) : branches.length === 0 ? (
        <p className="py-12 text-center text-muted-foreground">
          Hozircha filiallar yo'q. Birinchi filialni yarating.
        </p>
      ) : (
        <div className="grid gap-4">
          {branches.map((branch) => (
            <BranchCard
              key={branch.id}
              branch={branch}
              editing={editingId === branch.id}
              onToggleEdit={() => setEditingId((id) => (id === branch.id ? null : branch.id))}
              onResubmit={() => resubmitMutation.mutate(branch.id)}
              resubmitting={resubmitMutation.isPending && resubmitMutation.variables === branch.id}
              onCancelEdit={() => setEditingId(null)}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-xl border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-xl font-bold">{value}</p>
    </div>
  );
}

function BranchCard({
  branch,
  editing,
  onToggleEdit,
  onResubmit,
  resubmitting,
  onCancelEdit,
}: {
  branch: PharmacyBranch;
  editing: boolean;
  onToggleEdit: () => void;
  onResubmit: () => void;
  resubmitting: boolean;
  onCancelEdit: () => void;
}) {
  const location = [branch.address].filter(Boolean).join(', ');

  return (
    <Card>
      <CardContent className="space-y-3 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p className="font-semibold">{branch.name}</p>
            <p className="text-sm text-muted-foreground">{location}</p>
            <p className="text-sm text-muted-foreground">Tel: {branch.phone} · {branch.workingHours}</p>
          </div>
          <Badge>{PHARMACY_APPROVAL_STATUS_LABELS[branch.approvalStatus]}</Badge>
        </div>

        {branch.approvalStatus === 'REJECTED' && branch.rejectionReason ? (
          <p role="alert" className="rounded-md border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
            Rad etish sababi: {branch.rejectionReason}
          </p>
        ) : null}

        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={onToggleEdit}>
            {editing ? 'Tahrirni yopish' : 'Tahrirlash'}
          </Button>
          {branch.approvalStatus === 'REJECTED' ? (
            <Button size="sm" onClick={onResubmit} disabled={resubmitting}>
              {resubmitting ? 'Yuborilmoqda…' : 'Qayta yuborish'}
            </Button>
          ) : null}
        </div>

        {editing ? (
          <div className="rounded-md border p-4">
            <PharmacyBranchForm
              mode="edit"
              existing={branch}
              onSaved={onCancelEdit}
              onCancel={onCancelEdit}
            />
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
