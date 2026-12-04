import { LogOut } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '@/app/providers/AuthProvider';
import { cn } from '@/shared/lib/cn';
import { Button } from '@/shared/ui/button';

interface LogoutButtonProps {
  className?: string;
}

export function LogoutButton({ className }: LogoutButtonProps) {
  const { logout } = useAuth();
  const navigate = useNavigate();

  return (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn(className)}
      onClick={async () => {
        await logout();
        navigate('/login', { replace: true });
      }}
    >
      <LogOut className="h-4 w-4" aria-hidden="true" />
      Chiqish
    </Button>
  );
}
