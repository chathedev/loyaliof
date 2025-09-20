import Link from 'next/link';
import { ReactNode } from 'react';
import { useAuth } from '@/hooks/useAuth';

interface NavbarProps {
  rightSlot?: ReactNode;
}

export default function Navbar({ rightSlot }: NavbarProps) {
  const { logout } = useAuth({ redirectToLogin: false });

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200 bg-white/80 backdrop-blur">
      <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
        <Link href="/dashboard" className="text-xl font-semibold text-slate-900">
          Loyalio
        </Link>
        <div className="flex items-center gap-3">
          {rightSlot}
          <button
            type="button"
            onClick={logout}
            className="rounded-full bg-loyalio-blue px-4 py-2 text-sm font-medium text-white shadow-sm transition hover:bg-loyalio-blueDark"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
