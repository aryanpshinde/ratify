import { useEffect, useRef } from 'react';
import { createRootRouteWithContext, Outlet, useLocation } from '@tanstack/react-router';
import { QueryClientProvider } from '@tanstack/react-query';
import { ReactQueryDevtools } from '@tanstack/react-query-devtools';
import { TanStackRouterDevtools } from '@tanstack/react-router-devtools';
import type { QueryClient } from '@tanstack/react-query';
import { queryClient } from '@/lib/query-client';
import { Toaster } from '@/components/ui/sonner';

interface RouterContext {
  queryClient: QueryClient;
}

export const Route = createRootRouteWithContext<RouterContext>()({
  component: RootComponent,
});

function titleForPath(pathname: string): string {
  if (pathname === '/login') return 'Sign in · Ratify';
  if (pathname === '/signup') return 'Create an account · Ratify';
  if (pathname === '/admin') return 'Dashboard · Ratify';
  if (pathname === '/admin/clients') return 'Clients · Ratify';
  if (pathname.startsWith('/admin/projects/')) return 'Project · Ratify';
  if (pathname === '/portal') return 'Your projects · Ratify';
  if (pathname.startsWith('/portal/projects/')) return 'Project · Ratify';
  if (pathname.startsWith('/invite/')) return 'Project invitation · Ratify';
  return 'Ratify';
}

function RootComponent() {
  const pathname = useLocation().pathname;
  const isFirstRender = useRef(true);

  useEffect(() => {
    document.title = titleForPath(pathname);
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    window.scrollTo(0, 0);
    const heading = document.querySelector('main h1, main h2, main h3, main[tabindex="-1"]');
    if (heading instanceof HTMLElement) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    }
  }, [pathname]);

  return (
    <QueryClientProvider client={queryClient}>
      <Outlet />
      <Toaster richColors position="bottom-right" />
      {import.meta.env.DEV && (
        <>
          <TanStackRouterDevtools position="bottom-right" />
          <ReactQueryDevtools initialIsOpen={false} />
        </>
      )}
    </QueryClientProvider>
  );
}
