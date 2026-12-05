import type { ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { useLogout } from '@/hooks/use-logout';
import { Button } from '@/components/ui/button';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { getInitials } from '@/lib/utils';
import { LogOut } from 'lucide-react';

interface PortalShellProps {
  session: {
    user: {
      id: string;
      name: string;
      email: string;
      image?: string | null | undefined;
    };
  };
  children: ReactNode;
}

export function PortalShell({ session, children }: PortalShellProps) {
  const { loggingOut, handleLogout } = useLogout();

  return (
    <div className="min-h-screen bg-background">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-popover focus:px-3 focus:py-2 focus:text-body-sm focus:text-foreground"
      >
        Skip to content
      </a>
      <header className="border-b border-border bg-card">
        <div className="flex h-14 items-center justify-between gap-3 px-4 sm:px-6">
          <Link
            to="/portal"
            className="text-h2 font-bold tracking-tight text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            Ratify
          </Link>
          <div className="flex items-center gap-3">
            <Avatar>
              {session.user.image && (
                <AvatarImage src={session.user.image} alt={session.user.name} />
              )}
              <AvatarFallback>{getInitials(session.user.name, session.user.email)}</AvatarFallback>
            </Avatar>
            <div className="hidden flex-col items-end sm:flex">
              <span
                className="max-w-48 truncate text-body-sm font-medium text-foreground"
                title={session.user.name}
              >
                {session.user.name}
              </span>
              <span
                className="max-w-48 truncate font-mono text-caption text-muted-foreground"
                title={session.user.email}
              >
                {session.user.email}
              </span>
            </div>
            <Button
              variant="outline"
              size="icon-sm"
              onClick={handleLogout}
              disabled={loggingOut}
              className="sm:hidden"
              aria-label={loggingOut ? 'Logging out' : 'Log out'}
            >
              <LogOut />
            </Button>
            <Button
              variant="outline"
              onClick={handleLogout}
              disabled={loggingOut}
              className="hidden sm:inline-flex"
            >
              {loggingOut ? 'Logging out…' : 'Log out'}
            </Button>
          </div>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="mx-auto max-w-7xl p-4 sm:p-6">
        {children}
      </main>
    </div>
  );
}
