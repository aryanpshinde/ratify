import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ApiError, apiFetch, apiErrorMessage } from '@/lib/api';
import { toast } from 'sonner';

interface DeleteDeliverableVariables {
  deliverableId: string;
  projectId: string;
}

async function deleteDeliverable({ deliverableId }: DeleteDeliverableVariables): Promise<string> {
  return apiFetch<string>(`/deliverables/${deliverableId}`, {
    method: 'DELETE',
  });
}

export function useDeleteDeliverable() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteDeliverable,
    onSuccess: (_result, variables) => {
      queryClient.invalidateQueries({
        queryKey: ['projects', variables.projectId, 'deliverables'],
      });
      toast.success('Deliverable deleted');
    },
    onError: (error) => {
      if (error instanceof ApiError && error.status === 404) return;
      const message = apiErrorMessage(error, 'Failed to delete deliverable. Try again');
      toast.error('Failed to delete deliverable', { description: message });
    },
  });
}
