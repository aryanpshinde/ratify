import { createFileRoute } from '@tanstack/react-router';
import { usePortalProjects } from '@/hooks/portal/use-portal-projects';
import { PortalProjectCard } from '@/components/portal/portal-project-card';
import { PortalProjectsEmptyState } from '@/components/portal/portal-projects-empty-state';
import { PortalGridSkeleton } from '@/components/portal/portal-grid-skeleton';
import { QueryError } from '@/components/query-error';

export const Route = createFileRoute('/portal/')({
  component: PortalHome,
});

function PortalHome() {
  const { data: projects, isPending, isError, isFetching, refetch } = usePortalProjects();

  return (
    <div className="space-y-6">
      <h1 className="text-h1 text-foreground">Your projects</h1>

      {isPending && <PortalGridSkeleton />}

      {isError && !projects && (
        <QueryError
          title="Could not load your projects"
          description="Something went wrong on our end. Try again in a moment."
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      )}

      {!isPending && !isError && projects?.length === 0 && <PortalProjectsEmptyState />}

      {!isPending && !isError && projects && projects.length > 0 && (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects.map((project) => (
            <PortalProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}
