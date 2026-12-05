import { Button } from '@/components/ui/button';

interface QueryErrorProps {
  title: string;
  description: string;
  onRetry: () => void;
  isRetrying?: boolean;
}

export function QueryError({ title, description, onRetry, isRetrying = false }: QueryErrorProps) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-lg border border-dashed border-border bg-card p-6 text-center sm:p-12"
    >
      <p className="text-h3 text-foreground">{title}</p>
      <p className="mt-2 max-w-sm text-body text-muted-foreground">{description}</p>
      <Button className="mt-6" variant="outline" onClick={onRetry} disabled={isRetrying}>
        {isRetrying ? 'Retrying…' : 'Try again'}
      </Button>
    </div>
  );
}
