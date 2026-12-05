import { useEffect, useState } from 'react';
import { Skeleton } from '@/components/ui/skeleton';

export function LoadingShell() {
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 8000);
    return () => clearTimeout(timer);
  }, []);

  return (
    <main
      className="flex min-h-screen items-center justify-center bg-background p-4"
      aria-busy="true"
      tabIndex={-1}
    >
      <div className="flex w-full max-w-md flex-col items-center gap-4" role="status">
        <Skeleton className="h-8 w-40" aria-hidden="true" />
        <Skeleton className="h-24 w-full" aria-hidden="true" />
        <p className="text-body text-muted-foreground">Loading…</p>
        {slow && (
          <p className="text-center text-caption text-muted-foreground">
            Still connecting — the server may be waking up. Free-tier hosting can take a minute to
            start.
          </p>
        )}
      </div>
    </main>
  );
}
