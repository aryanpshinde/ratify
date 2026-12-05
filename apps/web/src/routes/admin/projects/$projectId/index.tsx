import { useState } from 'react';
import { createFileRoute, Link } from '@tanstack/react-router';
import { ArrowLeft, Banknote, Calendar, UserPlus } from 'lucide-react';
import { useProject } from '@/hooks/projects/use-project';
import { ApiError } from '@/lib/api';
import { QueryError } from '@/components/query-error';
import { useUpdateProject } from '@/hooks/projects/use-update-project';
import { ProjectDeliverablesSection } from '@/components/deliverables/project-deliverables-section';
import { PortalActivityFeed } from '@/components/portal/portal-activity-feed';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { PROJECT_STATUS_GROUPS } from '@/lib/constants';
import { cn, linkFocusRing } from '@/lib/utils';
import { formatDeadline } from '@/lib/format';
import { useInvitations } from '@/hooks/projects/use-invitations';
import { InviteClientDialog } from '@/components/projects/invite-client-dialog';
import { PendingInvitationsList } from '@/components/projects/pending-invitations-list';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';

export const Route = createFileRoute('/admin/projects/$projectId/')({
  component: ProjectDetailPage,
});

function ProjectDetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-4 w-40" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          <Skeleton className="h-32 w-full" />
        </div>
        <div className="space-y-4">
          <Skeleton className="h-24 w-full" />
          <Skeleton className="h-24 w-full" />
        </div>
      </div>
    </div>
  );
}

function ProjectDetailPage() {
  const { projectId } = Route.useParams();
  const { data: project, isPending, isError, error, isFetching, refetch } = useProject(projectId);
  const {
    data: invitations,
    isPending: invitesPending,
    isError: invitesError,
    refetch: refetchInvitations,
  } = useInvitations(projectId);
  const [inviteOpen, setInviteOpen] = useState(false);
  const updateProject = useUpdateProject();

  const statusOptions = PROJECT_STATUS_GROUPS.map((group) => ({
    value: group.status,
    label: group.label,
  }));

  if (isPending) return <ProjectDetailSkeleton />;

  if (isError || !project) {
    if (isError && !(error instanceof ApiError && error.status === 404)) {
      return (
        <QueryError
          title="Could not load this project"
          description="Something went wrong on our end. Try again in a moment."
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      );
    }
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <p className="text-body text-muted-foreground">Project not found.</p>
        <Link to="/admin">
          <Button variant="outline" className="mt-4">
            Back to dashboard
          </Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Breadcrumb>
        <BreadcrumbList>
          <BreadcrumbItem>
            <BreadcrumbLink
              render={<Link to="/admin" />}
              className={cn('max-w-48 truncate', linkFocusRing)}
            >
              Dashboard
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage>{project.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex items-center gap-3">
        <Link to="/admin" className="shrink-0">
          <Tooltip>
            <TooltipTrigger
              render={
                <Button variant="ghost" size="sm" aria-label="Back to dashboard">
                  <ArrowLeft />
                  <span className="hidden sm:inline">Back</span>
                </Button>
              }
            />
            <TooltipContent>Back to dashboard</TooltipContent>
          </Tooltip>
        </Link>
        <div className="flex min-w-0 flex-wrap items-center gap-2 sm:gap-3">
          <h1 className="min-w-0 text-h1 break-words text-foreground">{project.title}</h1>
          <Select
            value={project.status}
            items={statusOptions}
            onValueChange={(value) => {
              if (value === null || value === project.status) return;
              updateProject.mutate({
                id: project.id,
                data: { status: value },
                successMessage: 'Project status updated',
              });
            }}
          >
            <SelectTrigger className="w-fit" disabled={updateProject.isPending}>
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {statusOptions.map((option) => (
                <SelectItem key={option.value} value={option.value}>
                  {option.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-6">
          {project.description && (
            <Card>
              <CardHeader>
                <CardTitle className="text-h3">Description</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-body text-muted-foreground">{project.description}</p>
              </CardContent>
            </Card>
          )}

          <ProjectDeliverablesSection projectId={projectId} projectTitle={project.title} />

          <Card>
            <CardHeader>
              <CardTitle className="text-h3">Activity</CardTitle>
            </CardHeader>
            <CardContent>
              <PortalActivityFeed projectId={projectId} viewerRole="admin" />
            </CardContent>
          </Card>
        </div>

        <div className="space-y-4">
          {(project.deadline || project.budgetDisplay) && (
            <Card>
              <CardHeader>
                <CardTitle className="text-h3">Details</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="space-y-3 text-body">
                  {project.deadline && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Calendar size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span className="tabular-nums">Due {formatDeadline(project.deadline)}</span>
                    </div>
                  )}
                  {project.budgetDisplay && (
                    <div className="flex items-center gap-2 text-muted-foreground">
                      <Banknote size={16} strokeWidth={1.5} aria-hidden="true" />
                      <span className="tabular-nums">{project.budgetDisplay}</span>
                    </div>
                  )}
                </div>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader>
              <CardTitle className="text-h3">Client</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-body font-medium text-foreground">{project.clientName}</p>
              {project.clientCompany && (
                <p className="text-caption text-muted-foreground">{project.clientCompany}</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-h3">Client access</CardTitle>
            <Button size="sm" onClick={() => setInviteOpen(true)}>
              <UserPlus />
              Invite client
            </Button>
          </div>
        </CardHeader>
        <CardContent>
          <PendingInvitationsList
            invitations={invitations}
            isPending={invitesPending}
            isError={invitesError}
            onRetry={() => refetchInvitations()}
            projectId={projectId}
          />
        </CardContent>
      </Card>

      {project && (
        <InviteClientDialog open={inviteOpen} onOpenChange={setInviteOpen} project={project} />
      )}
    </div>
  );
}
