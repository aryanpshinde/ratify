import { Navigate, createFileRoute } from '@tanstack/react-router';
import { useSession } from '@/lib/auth-client';
import { useClients } from '@/hooks/clients/use-clients';
import { usePortalProjects } from '@/hooks/portal/use-portal-projects';
import { LoadingShell } from '@/components/loading-shell';

export const Route = createFileRoute('/')({
  component: RootDispatcher,
});

function RootDispatcher() {
  const { data: session, isPending } = useSession();
  const { data: clients, isPending: clientsPending } = useClients(!!session);
  const { data: portalProjects, isPending: portalPending } = usePortalProjects(!!session);

  if (isPending || (session && (clientsPending || portalPending))) {
    return <LoadingShell />;
  }

  if (!session) {
    return <Navigate to="/login" />;
  }

  if (!clients?.length && portalProjects?.length) {
    return <Navigate to="/portal" />;
  }

  return <Navigate to="/admin" />;
}
