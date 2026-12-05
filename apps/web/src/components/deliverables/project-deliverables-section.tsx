import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ChevronRight } from 'lucide-react';
import type { DeliverableListItem } from '@ratify/shared';
import { formatDate } from '@/lib/format';
import { useProjectDeliverables } from '@/hooks/deliverables/use-project-deliverables';
import { DeliverableStatusBadge } from '@/components/deliverables/deliverable-status-badge';
import { CreateDeliverableDialog } from '@/components/deliverables/create-deliverable-dialog';
import { LinkVersionDialog } from '@/components/deliverables/link-version-dialog';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

function DeliverablesSkeleton() {
  return (
    <div className="space-y-3">
      {[1, 2].map((i) => (
        <div
          key={i}
          className="flex items-center justify-between rounded-lg border border-border bg-card p-3"
        >
          <div className="space-y-1.5">
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-3 w-28" />
          </div>
          <Skeleton className="h-6 w-16" />
        </div>
      ))}
    </div>
  );
}

interface ProjectDeliverablesSectionProps {
  projectId: string;
  projectTitle: string;
}

export function ProjectDeliverablesSection({
  projectId,
  projectTitle,
}: ProjectDeliverablesSectionProps) {
  const {
    data: deliverables,
    isPending,
    isError,
    isFetching,
    refetch,
  } = useProjectDeliverables(projectId);
  const [createOpen, setCreateOpen] = useState(false);
  const [linkTarget, setLinkTarget] = useState<DeliverableListItem | null>(null);

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-h3">Deliverables</CardTitle>
          <Button size="sm" onClick={() => setCreateOpen(true)}>
            New deliverable
          </Button>
        </div>
      </CardHeader>
      <CardContent>
        {isPending ? (
          <DeliverablesSkeleton />
        ) : isError ? (
          <div>
            <p className="text-body text-error">Failed to load deliverables.</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => refetch()}
              disabled={isFetching}
            >
              {isFetching ? 'Retrying…' : 'Try again'}
            </Button>
          </div>
        ) : !deliverables || deliverables.length === 0 ? (
          <p className="text-body text-muted-foreground">
            No deliverables yet. Click "New deliverable" to create your first one.
          </p>
        ) : (
          <div className="divide-y divide-border-subtle">
            {deliverables.map((deliverable) => {
              const meta = `${
                deliverable.latestVersion ? `v${deliverable.latestVersion.versionNumber} · ` : ''
              }${
                deliverable.versionCount === 1
                  ? '1 version'
                  : `${deliverable.versionCount} versions`
              } · Updated ${formatDate(deliverable.updatedAt)}`;
              return (
                <div
                  key={deliverable.id}
                  className="flex flex-col gap-2 py-3 transition-colors first:pt-0 last:pb-0 hover:bg-muted/50 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                >
                  <Link
                    to="/admin/projects/$projectId/deliverables/$deliverableId"
                    params={{ projectId, deliverableId: deliverable.id }}
                    className="min-w-0 flex-1 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  >
                    <p
                      className="truncate text-body font-medium text-foreground"
                      title={deliverable.title}
                    >
                      {deliverable.title}
                    </p>
                    <p
                      className="truncate text-caption text-muted-foreground tabular-nums"
                      title={meta}
                    >
                      {meta}
                    </p>
                  </Link>
                  <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-subtle pt-2 sm:justify-end sm:border-0 sm:pt-0">
                    <DeliverableStatusBadge status={deliverable.status} />
                    <div className="flex items-center gap-2">
                      {deliverable.status !== 'approved' && (
                        <Button
                          type="button"
                          variant="outline"
                          size="sm"
                          onClick={() => setLinkTarget(deliverable)}
                        >
                          Add link
                        </Button>
                      )}
                      <ChevronRight
                        size={18}
                        strokeWidth={1.5}
                        aria-hidden="true"
                        className="text-muted-foreground"
                      />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </CardContent>

      <CreateDeliverableDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        projectId={projectId}
        projectTitle={projectTitle}
      />
      <LinkVersionDialog
        open={linkTarget !== null}
        onOpenChange={(open) => {
          if (!open) setLinkTarget(null);
        }}
        deliverableId={linkTarget?.id ?? ''}
        projectId={projectId}
        deliverableTitle={linkTarget?.title ?? ''}
        nextVersionNumber={(linkTarget?.latestVersion?.versionNumber ?? 0) + 1}
      />
    </Card>
  );
}
