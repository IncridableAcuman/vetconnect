import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { AdminSidebar } from './AdminSidebar';
import { AdminTopbar } from './AdminTopbar';
import {
  readSidebarCollapsed,
  writeSidebarCollapsed,
} from '../model/sidebarPreference';

/**
 * Persistent admin shell.
 *
 * The outer element is viewport-height and never scrolls: the sidebar and the
 * topbar are fixed columns/rows, while `<main>` owns the only scroll container.
 * Long pages (livestock cards, user tables) therefore scroll without moving the
 * navigation. On small screens the sidebar moves into a drawer.
 */
export function AdminLayout() {
  const [collapsed, setCollapsed] = useState(readSidebarCollapsed);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const { pathname } = useLocation();

  const toggleCollapsed = () => {
    setCollapsed((value) => {
      const next = !value;
      writeSidebarCollapsed(next);
      return next;
    });
  };

  useEffect(() => {
    setDrawerOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setDrawerOpen(false);
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  return (
    <div className="flex h-[100dvh] min-h-0 overflow-hidden bg-surface text-ink">
      <a
        href="#admin-main"
        className="sr-only focus:not-sr-only focus:absolute focus:left-4 focus:top-4 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-primary focus:shadow-lg focus:ring-2 focus:ring-ring"
      >
        Asosiy kontentga o‘tish
      </a>

      <AdminSidebar collapsed={collapsed} onToggle={toggleCollapsed} />

      {drawerOpen ? (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Admin navigatsiyasi"
          className="fixed inset-0 z-50 lg:hidden"
        >
          <div
            className="animate-backdrop-in absolute inset-0 bg-forest/40 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <div className="animate-slide-in-left absolute inset-y-0 left-0 w-[268px] max-w-[85vw] bg-white shadow-xl">
            <AdminSidebar
              variant="drawer"
              collapsed={false}
              onToggle={() => setDrawerOpen(false)}
            />
          </div>
        </div>
      ) : null}

      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <AdminTopbar onMenu={() => setDrawerOpen(true)} onToggleSidebar={toggleCollapsed} />
        <main
          id="admin-main"
          className="min-h-0 min-w-0 flex-1 overflow-y-auto overflow-x-hidden px-4 py-6 sm:px-6 lg:px-8"
        >
          <div key={pathname} className="mx-auto w-full max-w-[1560px] animate-page-enter">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
