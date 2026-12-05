import { useQueryClient, useMutation } from '@tanstack/react-query';
import { toast } from 'sonner';
import { apiFetch, ApiError, apiErrorMessage } from '@/lib/api';
import type { CreateProjectInput, ProjectResponse } from '@ratify/shared';

async function createProject(data: CreateProjectInput): Promise<ProjectResponse> {
  return apiFetch<ProjectResponse>('/projects', {
    method: 'POST',
    body: JSON.stringify(data),
  });
}

export function useCreateProject() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createProject,

    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['projects'] });
      toast.success('Project created');
    },
    onError: (error) => {
      if (error instanceof ApiError && (error.status === 400 || error.status === 404)) return;
      const message = apiErrorMessage(error, 'Failed to create project. Try again');
      toast.error('Failed to create project', { description: message });
    },
  });
}
