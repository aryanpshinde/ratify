import { Navigate, Outlet, createFileRoute } from '@tanstack/react-router';
import { useSession } from '@/lib/auth-client';
import { PortalShell } from '@/components/portal/portal-shell';
import { LoadingShell } from '@/components/loading-shell';

export const Route = createFileRoute('/portal')({
  component: PortalLayout,
});

function PortalLayout() {
  const { data: session, isPending } = useSession();

  if (isPending) {
    return <LoadingShell />;
  }

  if (!session) {
    return <Navigate to="/login" />;
  }

  return (
    <PortalShell session={session}>
      <Outlet />
    </PortalShell>
  );
}
