import { useState } from 'react';
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Pencil, Trash2, Link as LinkIcon, Upload, Send } from 'lucide-react';
import { useDeliverable } from '@/hooks/deliverables/use-deliverable';
import { ApiError } from '@/lib/api';
import { QueryError } from '@/components/query-error';
import { useProject } from '@/hooks/projects/use-project';
import { useDownloadVersion } from '@/hooks/deliverables/use-download-version';
import { useSubmitDeliverable } from '@/hooks/deliverables/use-submit-deliverable';
import { useDeliverableFeedback } from '@/hooks/deliverables/use-deliverable-feedback';
import { useRespondToFeedback } from '@/hooks/deliverables/use-respond-feedback';
import { canReceiveFeedback, canSubmitDeliverable } from '@ratify/shared';
import { FeedbackSection } from '@/components/feedback/feedback-section';
import { DeliverableStatusBadge } from '@/components/deliverables/deliverable-status-badge';
import { DeliverableVersionsList } from '@/components/deliverables/deliverable-versions-list';
import { LinkVersionDialog } from '@/components/deliverables/link-version-dialog';
import { FileVersionDialog } from '@/components/deliverables/file-version-dialog';
import { UpdateDeliverableDialog } from '@/components/deliverables/update-deliverable-dialog';
import { DeleteDeliverableDialog } from '@/components/deliverables/delete-deliverable-dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { Button } from '@/components/ui/button';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, linkFocusRing } from '@/lib/utils';
import {
  Breadcrumb,
  BreadcrumbList,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@/components/ui/breadcrumb';
import type { DeliverableVersionResponse } from '@ratify/shared';

function EmptyFeedbackNote({ reviewInProgress }: { reviewInProgress: boolean }) {
  return (
    <p className="text-caption text-muted-foreground">
      No feedback yet.{' '}
      {reviewInProgress
        ? 'Client comments and decisions will appear here.'
        : 'Feedback opens when the delivery is submitted for review.'}
    </p>
  );
}

export const Route = createFileRoute('/admin/projects/$projectId/deliverables/$deliverableId')({
  component: DeliverableDetailPage,
});

function DeliverableDetailSkeleton() {
  return (
    <div className="space-y-6">
      <Skeleton className="h-8 w-64" />
      <Skeleton className="h-32 w-full" />
      <Skeleton className="h-48 w-full" />
    </div>
  );
}

function DeliverableDetailPage() {
  const { deliverableId, projectId } = Route.useParams();
  const navigate = useNavigate();
  const {
    data: deliverable,
    isPending,
    isError,
    error,
    isFetching,
    refetch,
  } = useDeliverable(deliverableId);
  const { data: project } = useProject(projectId);
  const downloadVersion = useDownloadVersion();
  const submitDeliverable = useSubmitDeliverable();
  const feedback = useDeliverableFeedback(deliverableId);
  const respondToFeedback = useRespondToFeedback();
  const [editOpen, setEditOpen] = useState(false);
  const [linkOpen, setLinkOpen] = useState(false);
  const [fileOpen, setFileOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const handleDownload = (version: DeliverableVersionResponse) => {
    downloadVersion.mutate(version.id);
  };

  if (isPending) return <DeliverableDetailSkeleton />;

  if (isError || !deliverable) {
    if (isError && !(error instanceof ApiError && error.status === 404)) {
      return (
        <QueryError
          title="Could not load this deliverable"
          description="Something went wrong on our end. Try again in a moment."
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      );
    }
    return (
      <div className="flex flex-col items-center justify-center py-24">
        <p className="text-body text-muted-foreground">Deliverable not found.</p>
        <Button variant="outline" className="mt-4" onClick={() => navigate({ to: '/admin' })}>
          Back to dashboard
        </Button>
      </div>
    );
  }

  const locked = deliverable.status === 'approved';
  const reviewInProgress = canReceiveFeedback(deliverable.status);
  const backProjectId = deliverable.projectId;
  const nextVersionNumber = (deliverable.versions[0]?.versionNumber ?? 0) + 1;
  const threads = (feedback.data?.pages ?? []).flatMap((page) => page.items);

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
            <BreadcrumbLink
              render={<Link to="/admin/projects/$projectId" params={{ projectId }} />}
              className={cn('max-w-48 truncate', linkFocusRing)}
              title={project?.title}
            >
              {project?.title ?? 'Project'}
            </BreadcrumbLink>
          </BreadcrumbItem>
          <BreadcrumbSeparator />
          <BreadcrumbItem>
            <BreadcrumbPage title={deliverable.title}>{deliverable.title}</BreadcrumbPage>
          </BreadcrumbItem>
        </BreadcrumbList>
      </Breadcrumb>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <Link
          to="/admin/projects/$projectId"
          params={{ projectId: backProjectId }}
          className="shrink-0"
        >
          <Tooltip>
            <TooltipTrigger
              render={
                <Button variant="ghost" size="sm" aria-label="Back to project">
                  <ArrowLeft />
                  <span className="hidden sm:inline">Back</span>
                </Button>
              }
            />
            <TooltipContent>Back to project</TooltipContent>
          </Tooltip>
        </Link>
        <h1 className="min-w-0 flex-1 basis-48 break-words text-h1 text-foreground">
          {deliverable.title}
        </h1>
        <DeliverableStatusBadge status={deliverable.status} />
        {!locked && (
          <div className="flex w-full flex-wrap items-center justify-end gap-2 sm:ml-auto sm:w-auto">
            <Button
              size="sm"
              variant="outline"
              disabled={submitDeliverable.isPending || !canSubmitDeliverable(deliverable.status)}
              onClick={() =>
                submitDeliverable.mutate({
                  deliverableId: deliverable.id,
                  projectId: deliverable.projectId,
                })
              }
            >
              <Send />
              Submit for review
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Edit deliverable ${deliverable.title}`}
              onClick={() => setEditOpen(true)}
            >
              <Pencil />
              Edit
            </Button>
            <Button
              variant="ghost"
              size="sm"
              aria-label={`Delete deliverable ${deliverable.title}`}
              className="text-error hover:text-error"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 />
              Delete
            </Button>
          </div>
        )}
      </div>

      {deliverable.description && (
        <Card>
          <CardHeader>
            <CardTitle className="text-h3">Description</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-body text-muted-foreground">{deliverable.description}</p>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-h3">Version history</CardTitle>
            <div className="grid w-full grid-cols-2 gap-2 sm:flex sm:w-auto sm:items-center">
              <Button size="sm" onClick={() => setFileOpen(true)} disabled={locked}>
                <Upload />
                Upload file
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => setLinkOpen(true)}
                disabled={locked}
              >
                <LinkIcon />
                Add link
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          {locked && (
            <p className="mb-3 text-caption text-muted-foreground">
              Approved deliverables are locked. Create a new deliverable if more work is needed.
            </p>
          )}
          <DeliverableVersionsList
            versions={deliverable.versions}
            isPending={isPending}
            onDownload={handleDownload}
          />
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-h3">Feedback</CardTitle>
          {!reviewInProgress && (
            <p className="text-caption text-muted-foreground">
              Feedback is open only while review is in progress.
            </p>
          )}
        </CardHeader>
        <CardContent>
          <FeedbackSection
            reviewInProgress={reviewInProgress}
            versions={deliverable.versions.map((version) => ({
              id: version.id,
              versionNumber: version.versionNumber,
            }))}
            composerSubmitLabel="Post feedback"
            createPending={respondToFeedback.isPending}
            onCreate={(input, onDone) =>
              respondToFeedback.mutate(
                {
                  deliverableId: deliverable.id,
                  projectId: deliverable.projectId,
                  data: input,
                },
                { onSuccess: () => onDone(true), onError: () => onDone(false) },
              )
            }
            threads={threads}
            feedPending={feedback.isPending}
            feedError={feedback.isError}
            onRetryFeed={() => feedback.refetch()}
            hasNextPage={feedback.hasNextPage}
            isFetchingNextPage={feedback.isFetchingNextPage}
            fetchNextPage={feedback.fetchNextPage}
            emptyState={<EmptyFeedbackNote reviewInProgress={reviewInProgress} />}
          />
        </CardContent>
      </Card>

      <UpdateDeliverableDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        deliverable={deliverable}
      />
      <LinkVersionDialog
        open={linkOpen}
        onOpenChange={setLinkOpen}
        deliverableId={deliverable.id}
        projectId={deliverable.projectId}
        deliverableTitle={deliverable.title}
        nextVersionNumber={nextVersionNumber}
      />
      <FileVersionDialog
        open={fileOpen}
        onOpenChange={setFileOpen}
        deliverableId={deliverable.id}
        projectId={deliverable.projectId}
        deliverableTitle={deliverable.title}
        nextVersionNumber={nextVersionNumber}
      />
      <DeleteDeliverableDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        deliverable={deliverable}
        onDeleted={() =>
          navigate({ to: '/admin/projects/$projectId', params: { projectId: backProjectId } })
        }
      />
    </div>
  );
}
