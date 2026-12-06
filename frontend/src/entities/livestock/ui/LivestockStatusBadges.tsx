import { cn } from '@/shared/lib/cn';
import {
  LIVESTOCK_APPROVAL_LABELS,
  LIVESTOCK_STATUS_LABELS,
  type LivestockApprovalStatus,
  type LivestockListingStatus,
} from '../model';

const APPROVAL_TONE: Record<LivestockApprovalStatus, string> = {
  PENDING: 'bg-warning-soft text-warning ring-warning/15',
  APPROVED: 'bg-success-soft text-success ring-success/15',
  REJECTED: 'bg-danger-soft text-danger ring-danger/15',
};

const STATUS_TONE: Record<LivestockListingStatus, string> = {
  ACTIVE: 'bg-mint text-primary ring-primary/15',
  SOLD: 'bg-info-soft text-info ring-info/15',
  INACTIVE: 'bg-subtle text-[#4c5a51] ring-line',
};

function Pill({ label, className }: { label: string; className: string }) {
  return (
    <span className={cn('inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ring-1', className)}>
      {label}
    </span>
  );
}

/** Moderation and listing status are independent - always show them separately. */
export function LivestockStatusBadges({
  moderationStatus,
  listingStatus,
}: {
  moderationStatus: LivestockApprovalStatus;
  listingStatus: LivestockListingStatus;
}) {
  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <Pill label={LIVESTOCK_APPROVAL_LABELS[moderationStatus]} className={APPROVAL_TONE[moderationStatus]} />
      <Pill label={LIVESTOCK_STATUS_LABELS[listingStatus]} className={STATUS_TONE[listingStatus]} />
    </div>
  );
}
