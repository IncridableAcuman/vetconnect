import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, ChevronRight, Info } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { fetchMyLivestockDetail, livestockQueryKeys } from '@/entities/livestock';
import { LivestockForm, LivestockPhotoManager } from '@/features/manage-livestock';
import { Button } from '@/shared/ui/button';

/** Owner edit page: listing content + photo management for one owned listing. */
export function LivestockEditPage() {
  const { id = '' } = useParams();
  const navigate = useNavigate();

  const listingQuery = useQuery({
    queryKey: livestockQueryKeys.myListing(id),
    queryFn: () => fetchMyLivestockDetail(id),
    enabled: Boolean(id),
  });
  const listing = listingQuery.data;

  if (listingQuery.isLoading) {
    return <p role="status" className="py-12 text-center text-muted-foreground">Yuklanmoqda…</p>;
  }
  if (listingQuery.isError || !listing) {
    return (
      <div role="alert" className="py-12 text-center">
        <p className="text-destructive">E’lon topilmadi yoki yuklashda xatolik.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate('/profile/listings')}>E’lonlarimga qaytish</Button>
      </div>
    );
  }

  return (
    <div className="w-full space-y-5">
      <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[12px] font-medium text-muted-foreground">
        <Link to="/profile" className="transition-colors hover:text-primary">Bosh panel</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <Link to="/profile/listings" className="transition-colors hover:text-primary">Mening e’lonlarim</Link>
        <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
        <span className="truncate font-semibold text-ink">Tahrirlash</span>
      </nav>

      <header className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-2xl font-extrabold tracking-tight text-ink sm:text-[26px]">E’lonni tahrirlash</h1>
          <p className="mt-1 truncate text-sm text-muted-foreground">{listing.title}</p>
        </div>
        <Button variant="outline" onClick={() => navigate(`/profile/listings/${listing.id}`)} className="h-10 rounded-xl border-line bg-white">
          <ArrowLeft className="mr-2 h-4 w-4" aria-hidden="true" /> Ortga
        </Button>
      </header>

      {listing.moderationStatus === 'APPROVED' ? (
        <div role="note" className="flex items-start gap-2 rounded-xl border border-warning/20 bg-warning-soft px-4 py-3 text-[12.5px] font-medium text-warning">
          <Info className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            E’lon tasdiqlangan. Muhim ma’lumotlar (sarlavha, tavsif, narx, joylashuv, rasm va boshqalar)
            o‘zgartirilsa, u qayta moderatsiyaga tushadi va tasdiqlanmaguncha ommaga ko‘rinmaydi.
          </span>
        </div>
      ) : null}
      {listing.moderationStatus === 'REJECTED' ? (
        <div role="note" className="rounded-xl border border-danger/20 bg-danger-soft px-4 py-3 text-[12.5px] font-medium text-danger">
          E’lon rad etilgan{listing.rejectionReason ? `: ${listing.rejectionReason}` : '.'} Tahrirlagandan so‘ng
          “Qayta yuborish” orqali yana moderatsiyaga topshiring.
        </div>
      ) : null}

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_330px] xl:items-start">
        <div className="min-w-0 space-y-5">
          <section className="overflow-hidden rounded-2xl border border-line bg-white">
            <h2 className="border-b border-line/70 px-5 py-4 text-[15px] font-bold text-ink">E’lon ma’lumotlari</h2>
            <div className="px-5 py-5">
              <LivestockForm
                mode="edit"
                existing={listing}
                onSaved={() => navigate(`/profile/listings/${listing.id}`)}
                onCancel={() => navigate(`/profile/listings/${listing.id}`)}
              />
            </div>
          </section>

          <section className="overflow-hidden rounded-2xl border border-line bg-white p-5">
            <h2 className="mb-3 text-[15px] font-bold text-ink">Rasmlar</h2>
            <LivestockPhotoManager listingId={listing.id} photos={listing.photos} />
          </section>
        </div>

        <aside className="space-y-4 xl:sticky xl:top-5">
          <div className="rounded-2xl border border-line bg-white p-4">
            <h2 className="text-[13px] font-bold text-ink">Tahrirlash qoidalari</h2>
            <ul className="mt-2 space-y-2 text-[12px] leading-relaxed text-muted-foreground">
              <li>• Faqat o‘zingizga tegishli e’lonni tahrirlashingiz mumkin.</li>
              <li>• Tasdiqlangan e’lon muhim o‘zgarishdan keyin qayta moderatsiyaga tushadi.</li>
              <li>• Narx yoki holat o‘zgarishi moderatsiyaga tushishi haqida backend qaror qiladi.</li>
              <li>• Rad etilgan e’lonni tuzatib, qayta yuboring.</li>
            </ul>
          </div>
        </aside>
      </div>
    </div>
  );
}
