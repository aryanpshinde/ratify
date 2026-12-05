import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { CreateInvitationInput, CreatedInvitationResponse } from '@ratify/shared';
import { apiFetch, ApiError, apiErrorMessage } from '@/lib/api';
import { toast } from 'sonner';

interface CreateInvitationVariables {
  projectId: string;
  data: CreateInvitationInput;
}

async function createInvitation({
  projectId,
  data,
}: CreateInvitationVariables): Promise<CreatedInvitationResponse> {
  return apiFetch<CreatedInvitationResponse>(`/projects/${projectId}/invitations`, {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function useCreateInvitation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createInvitation,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({ queryKey: ['projects', variables.projectId, 'invitations'] });
      toast.success('Invitation created');
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 409) {
        toast.error('An active invitation already exists for this client.');
        return;
      }
      if (error instanceof ApiError && error.status === 400) {
        toast.error('Failed to create invitation', { description: error.message });
        return;
      }
      if (error instanceof ApiError && error.status === 404) return;
      const message = apiErrorMessage(error, 'Failed to create invitation. Try again');
      toast.error('Failed to create invitation', { description: message });
    },
  });
}
