import { Loader2, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

interface LogoutButtonProps {
  className?: string;
  /** Visible label; defaults to the existing dashboard wording. */
  label?: string;
}

export function LogoutButton({ className, label = 'Chiqish' }: LogoutButtonProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const [isPending, setIsPending] = useState(false);

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(className)}
      disabled={isPending}
      aria-busy={isPending || undefined}
      onClick={async () => {
        if (isPending) {
          return;
        }
        setIsPending(true);
        try {
          await logout();
          navigate('/login', { replace: true });
        } finally {
          setIsPending(false);
        }
      }}
    >
      {isPending ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : (
        <LogOut className="h-4 w-4" aria-hidden="true" />
      )}
      {label}
    </Button>
  );
}
