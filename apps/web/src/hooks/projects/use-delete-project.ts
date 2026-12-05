import { apiFetch, apiErrorMessage } from '@/lib/api';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';

async function deleteProject(id: string): Promise<string> {
  return apiFetch<string>(`/projects/${id}`, {
    method: 'DELETE',
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: deleteProject,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Project deleted');
    },
    onError: (error) => {
      const message = apiErrorMessage(error, 'Failed to delete project. Try again');
      toast.error('Failed to delete project', {
        description: message,
      });
    },
  });
}
