import { useState } from 'react';
import { Menu, LogOut } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';

export function AdminTopbar({ onMenu }: { onMenu: () => void }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
      <div className="flex items-center gap-3">
        <button onClick={onMenu} className="rounded-lg p-2 text-muted-foreground hover:bg-subtle lg:hidden" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <h1 className="text-base font-bold text-ink">Admin Dashboard</h1>
      </div>
      <div className="relative">
        <button onClick={() => setOpen((v) => !v)} className="rounded-full bg-mint px-3 py-1.5 text-xs font-semibold text-primary">
          {user?.firstName ?? 'Admin'}
        </button>
        {open && (
          <div className="absolute right-0 mt-2 w-44 rounded-xl border border-line bg-white p-1 shadow-lg">
            <button onClick={() => { setOpen(false); logout(); }} className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#3d4b43] hover:bg-subtle">
              <LogOut className="h-4 w-4" /> Logout
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
