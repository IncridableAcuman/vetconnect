import { useNavigate } from 'react-router-dom';
import { LivestockCreateWorkspace } from '@/features/manage-livestock';

/** Route wrapper for the premium creation workspace at /profile/listings/new. */
export function LivestockCreatePage() {
  const navigate = useNavigate();
  return (
    <LivestockCreateWorkspace
      onCancel={() => navigate('/profile/listings')}
      onCreated={(listing) => navigate(`/profile/listings/${listing.id}`)}
    />
  );
}
