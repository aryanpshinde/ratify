import { useState } from 'react';
import { useForm, useWatch, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from '@tanstack/react-router';
import { CalendarIcon, XIcon } from 'lucide-react';
import { createProjectSchema, type CreateProjectInput } from '@ratify/shared';
import { ApiError } from '@/lib/api';
import { applyValidationIssues } from '@/lib/form-errors';
import { formatDDMMYY, isISODate, isoToDDMMYY, parseDDMMYYtoISO, toISODate } from '@/lib/format';
import { useCreateProject } from '@/hooks/projects/use-create-project';
import { useClients } from '@/hooks/clients/use-clients';
import { Button } from '@/components/ui/button';
import { Calendar } from '@/components/ui/calendar';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

interface CreateProjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function CreateProjectDialog({ open, onOpenChange }: CreateProjectDialogProps) {
  const createProject = useCreateProject();
  const { data: clients, isPending: clientsPending } = useClients();
  const navigate = useNavigate();
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [deadlineText, setDeadlineText] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    control,
    setValue,
    setError,
    formState: { errors },
  } = useForm<CreateProjectInput>({
    resolver: zodResolver(createProjectSchema),
    defaultValues: {
      title: '',
      description: '',
      clientId: '',
      deadline: '',
      budgetDisplay: '',
    },
  });

  const clientId = useWatch({ control, name: 'clientId' });
  const hasClients = (clients?.length ?? 0) > 0;

  const clientOptions = (clients ?? []).map((client) => ({
    value: client.id,
    label: client.company ? `${client.name} · ${client.company}` : client.name,
  }));

  const onSubmit = (values: CreateProjectInput) => {
    createProject.mutate(values, {
      onSuccess: () => {
        reset();
        setDeadlineText('');
        onOpenChange(false);
      },
      onError: (error) => {
        if (error instanceof ApiError && error.status === 404) {
          setError('clientId', { message: 'Client not found. It may have been deleted.' });
          return;
        }
        applyValidationIssues(error, setError);
      },
    });
  };

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      reset();
      setDeadlineText('');
    }
    onOpenChange(nextOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="text-h2">New project</DialogTitle>
          <DialogDescription>
            Create a project for one of your clients. You can invite them to review deliverables
            later.
          </DialogDescription>
        </DialogHeader>

        {clientsPending ? (
          <div className="flex flex-col gap-4" aria-busy="true">
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-8 w-full" />
            <Skeleton className="h-9 w-full" />
          </div>
        ) : hasClients ? (
          <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Label htmlFor="project-title">Title</Label>
              <Input
                id="project-title"
                aria-invalid={!!errors.title}
                aria-describedby={errors.title ? 'project-title-error' : undefined}
                placeholder="Website Redesign"
                autoFocus
                {...register('title')}
              />
              {errors.title && (
                <p id="project-title-error" className="text-caption text-error">
                  {errors.title.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="project-client">Client</Label>
              <Select
                value={clientId || null}
                items={clientOptions}
                onValueChange={(value) => {
                  if (value === null) return;
                  setValue('clientId', value, { shouldValidate: true });
                }}
              >
                <SelectTrigger
                  id="project-client"
                  aria-describedby={errors.clientId ? 'project-client-error' : undefined}
                  className="w-full"
                  aria-invalid={!!errors.clientId}
                >
                  <SelectValue placeholder="Select a client" />
                </SelectTrigger>
                <SelectContent>
                  {clientOptions.map((option) => (
                    <SelectItem key={option.value} value={option.value}>
                      {option.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {errors.clientId && (
                <p id="project-client-error" className="text-caption text-error">
                  {errors.clientId.message}
                </p>
              )}
            </div>

            <div className="flex flex-col gap-2">
              <Label htmlFor="project-description">
                Description <span className="text-muted-foreground">(optional)</span>
              </Label>
              <Input
                id="project-description"
                aria-invalid={!!errors.description}
                aria-describedby={errors.description ? 'project-description-error' : undefined}
                placeholder="Full rebrand and marketing site"
                {...register('description')}
              />
              {errors.description && (
                <p id="project-description-error" className="text-caption text-error">
                  {errors.description.message}
                </p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="flex flex-col gap-2">
                <Label htmlFor="project-deadline">
                  Deadline <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Controller
                  control={control}
                  name="deadline"
                  render={({ field }) => (
                    <div className="flex gap-2">
                      <Input
                        id="project-deadline"
                        aria-describedby={errors.deadline ? 'project-deadline-error' : undefined}
                        placeholder="DD-MM-YYYY"
                        inputMode="numeric"
                        autoComplete="off"
                        maxLength={10}
                        value={deadlineText}
                        onChange={(e) => {
                          const digits = e.target.value.replace(/\D/g, '').slice(0, 8);
                          setDeadlineText(formatDDMMYY(digits));
                          if (digits.length === 0) {
                            field.onChange(undefined);
                          } else {
                            field.onChange(parseDDMMYYtoISO(digits) ?? formatDDMMYY(digits));
                          }
                        }}
                        onBlur={field.onBlur}
                        aria-invalid={!!errors.deadline}
                        className="font-mono tabular-nums"
                      />
                      <Popover open={datePickerOpen} onOpenChange={setDatePickerOpen}>
                        <PopoverTrigger
                          render={
                            <Button
                              type="button"
                              variant="outline"
                              size="icon"
                              aria-label="Choose deadline from calendar"
                            />
                          }
                        >
                          <CalendarIcon aria-hidden="true" />
                        </PopoverTrigger>
                        <PopoverContent align="end" className="w-auto max-w-[calc(100vw-2rem)] p-0">
                          <Calendar
                            mode="single"
                            fixedWeeks
                            selected={
                              isISODate(field.value)
                                ? new Date(`${field.value}T00:00:00`)
                                : undefined
                            }
                            onSelect={(day) => {
                              if (day) {
                                field.onChange(toISODate(day));
                                setDeadlineText(isoToDDMMYY(toISODate(day)));
                                setDatePickerOpen(false);
                              } else {
                                field.onChange(undefined);
                              }
                            }}
                          />
                          <div className="border-t border-border p-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              className="w-full"
                              disabled={!field.value}
                              onClick={() => {
                                field.onChange(undefined);
                                setDeadlineText('');
                              }}
                            >
                              <XIcon aria-hidden="true" />
                              Clear date
                            </Button>
                          </div>
                        </PopoverContent>
                      </Popover>
                    </div>
                  )}
                />
                {errors.deadline && (
                  <p id="project-deadline-error" className="text-caption text-error">
                    {errors.deadline.message}
                  </p>
                )}
              </div>
              <div className="flex flex-col gap-2">
                <Label htmlFor="project-budget">
                  Budget <span className="text-muted-foreground">(optional)</span>
                </Label>
                <Input
                  id="project-budget"
                  aria-invalid={!!errors.budgetDisplay}
                  aria-describedby={errors.budgetDisplay ? 'project-budget-error' : undefined}
                  placeholder="$5,000"
                  {...register('budgetDisplay')}
                />
                {errors.budgetDisplay && (
                  <p id="project-budget-error" className="text-caption text-error">
                    {errors.budgetDisplay.message}
                  </p>
                )}
              </div>
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button type="submit" disabled={createProject.isPending}>
                {createProject.isPending ? 'Creating…' : 'Create project'}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            <p className="text-body text-muted-foreground">
              You need at least one client before you can create a project.
            </p>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => handleOpenChange(false)}>
                Cancel
              </Button>
              <Button
                type="button"
                onClick={() => {
                  handleOpenChange(false);
                  navigate({ to: '/admin/clients' });
                }}
              >
                Add a Client
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
