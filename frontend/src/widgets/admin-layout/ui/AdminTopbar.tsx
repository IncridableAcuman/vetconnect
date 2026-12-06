import { useState } from 'react';
import { Menu, LogOut } from 'lucide-react';
import { useAuth } from '@/app/providers/AuthProvider';

export function AdminTopbar({ onMenu }: { onMenu: () => void }) {
  const { user, logout } = useAuth();
  const [open, setOpen] = useState(false);

  return (
    <header className="z-30 flex h-16 shrink-0 items-center justify-between border-b border-line bg-white/90 px-4 backdrop-blur sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={onMenu}
          className="rounded-lg p-2 text-muted-foreground transition-colors hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring lg:hidden"
          aria-label="Menyuni ochish"
        >
          <Menu className="h-5 w-5" aria-hidden="true" />
        </button>
        <h1 className="truncate text-base font-bold text-ink">Admin Dashboard</h1>
      </div>
      <div className="relative shrink-0">
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-expanded={open}
          aria-haspopup="menu"
          className="rounded-full bg-mint px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-mint-deep focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {user?.firstName ?? 'Admin'}
        </button>
        {open ? (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-44 rounded-xl border border-line bg-white p-1 shadow-lg"
          >
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setOpen(false);
                logout();
              }}
              className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-sm text-[#3d4b43] transition-colors hover:bg-subtle"
            >
              <LogOut className="h-4 w-4" aria-hidden="true" /> Logout
            </button>
          </div>
        ) : null}
      </div>
    </header>
  );
}
