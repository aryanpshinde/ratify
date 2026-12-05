import { useState } from 'react';
import { toast } from 'sonner';
import { ApiError } from '@/lib/api';
import { useCreateInvitation } from '@/hooks/projects/use-create-invitation';
import type { ProjectListItem } from '@ratify/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface InviteClientDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  project: ProjectListItem;
}

export function InviteClientDialog({ open, onOpenChange, project }: InviteClientDialogProps) {
  const createInvitation = useCreateInvitation();
  const [createdLink, setCreatedLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setCreatedLink(null);
      setCopied(false);
    }
    onOpenChange(nextOpen);
  };

  const handleConfirm = () => {
    createInvitation.mutate(
      { projectId: project.id, data: { email: project.clientEmail } },
      {
        onSuccess: (data) => {
          setCreatedLink(`${window.location.origin}/invite/${data.token}`);
        },
        onError: (error) => {
          if (error instanceof ApiError && (error.status === 409 || error.status === 400)) {
            handleOpenChange(false);
          }
        },
      },
    );
  };

  const handleCopy = async () => {
    if (!createdLink) return;
    try {
      await navigator.clipboard.writeText(createdLink);
      setCopied(true);
      toast.success('Invitation link copied');
    } catch {
      toast.error('Failed to copy link. Try again.');
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        {createdLink ? (
          <>
            <DialogHeader>
              <DialogTitle className="text-h2">Invitation created</DialogTitle>
              <DialogDescription>
                Copy this link and send it to{' '}
                <span className="font-medium text-foreground">{project.clientName}</span> at{' '}
                <span className="font-mono font-medium text-foreground">{project.clientEmail}</span>
                . It expires in 7 days and won't be shown again.
              </DialogDescription>
            </DialogHeader>
            <div className="flex items-center gap-2">
              <Input
                readOnly
                value={createdLink}
                aria-label="Invitation link"
                onFocus={(event) => event.currentTarget.select()}
              />
              <Button type="button" variant="outline" onClick={handleCopy} className="shrink-0">
                {copied ? 'Copied' : 'Copy link'}
              </Button>
            </div>
            <DialogFooter>
              <Button type="button" onClick={() => handleOpenChange(false)}>
                Done
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="text-h2">Invite client</DialogTitle>
              <DialogDescription>
                Send a portal access invite to{' '}
                <span className="font-medium text-foreground">{project.clientName}</span> at{' '}
                <span className="font-mono font-medium text-foreground">{project.clientEmail}</span>
                ?
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button onClick={handleConfirm} disabled={createInvitation.isPending}>
                {createInvitation.isPending ? 'Sending…' : 'Send invite'}
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
