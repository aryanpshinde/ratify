import type { DeliverableResponse } from '@ratify/shared';
import { useDeleteDeliverable } from '@/hooks/deliverables/use-delete-deliverable';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface DeleteDeliverableDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  deliverable: DeliverableResponse | null;
  onDeleted?: () => void;
}

export function DeleteDeliverableDialog({
  open,
  onOpenChange,
  deliverable,
  onDeleted,
}: DeleteDeliverableDialogProps) {
  const deleteDeliverable = useDeleteDeliverable();

  const handleDelete = () => {
    if (!deliverable) return;
    deleteDeliverable.mutate(
      { deliverableId: deliverable.id, projectId: deliverable.projectId },
      {
        onSuccess: () => {
          onOpenChange(false);
          onDeleted?.();
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-h2">Delete deliverable</DialogTitle>
          <DialogDescription>
            {deliverable?.title ? `"${deliverable.title}"` : 'This deliverable'} will be permanently
            deleted, along with its full version history. This cannot be undone.
          </DialogDescription>
        </DialogHeader>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={deleteDeliverable.isPending}
          >
            Cancel
          </Button>
          <Button
            type="button"
            variant="destructive"
            onClick={handleDelete}
            disabled={deleteDeliverable.isPending}
          >
            {deleteDeliverable.isPending ? 'Deleting…' : 'Delete deliverable'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
