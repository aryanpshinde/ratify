import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { CalendarClock, Mail } from 'lucide-react';
import { signOut, useSession } from '@/lib/auth-client';
import { useInvitation } from '@/hooks/invitations/use-invitation';
import { ApiError } from '@/lib/api';
import { useAcceptInvitation } from '@/hooks/invitations/use-accept-invitation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/lib/format';
import { useQueryClient } from '@tanstack/react-query';

export const Route = createFileRoute('/invite/$token')({
  component: InvitePage,
});

function InvitePage() {
  const queryClient = useQueryClient();

  const { token } = Route.useParams();
  const navigate = useNavigate();
  const { data: session, isPending: sessionPending } = useSession();
  const { data: invitation, isPending, isError, error, isFetching, refetch } = useInvitation(token);

  const inviteError = error instanceof ApiError ? error : null;
  const goneTitle =
    inviteError?.status === 410
      ? inviteError.message.toLowerCase().includes('accepted')
        ? 'This invitation was already accepted'
        : inviteError.message.toLowerCase().includes('revoked')
          ? 'This invitation was revoked'
          : 'This invitation has expired'
      : null;
  const accept = useAcceptInvitation();

  const sessionEmail = session?.user.email ?? '';
  const emailMismatch =
    !!session && !!invitation && sessionEmail.toLowerCase() !== invitation.email.toLowerCase();

  const handleAccept = () => {
    accept.mutate(token, {
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: ['portal', 'projects'] });
        navigate({ to: '/portal' });
      },
    });
  };

  return (
    <main className="min-h-screen bg-background flex items-center justify-center p-4 sm:p-6">
      <Card className="w-full max-w-md">
        {isPending || sessionPending ? (
          <CardContent className="p-6">
            <p className="text-body text-muted-foreground">Checking invitation…</p>
          </CardContent>
        ) : isError ? (
          <CardContent className="p-6">
            {inviteError?.status === 410 ? (
              <>
                <CardTitle className="text-h2 text-foreground">{goneTitle}</CardTitle>
                <p className="mt-2 text-body text-muted-foreground">
                  Ask the person who invited you to send a new invitation.
                </p>
                <Button
                  variant="outline"
                  className="mt-6 w-full"
                  onClick={() => navigate({ to: '/login' })}
                >
                  Go to sign in
                </Button>
              </>
            ) : inviteError?.status === 404 || inviteError?.status === 400 ? (
              <>
                <CardTitle className="text-h2 text-foreground">Invitation not found</CardTitle>
                <p className="mt-2 text-body text-muted-foreground">
                  This link may be incorrect or incomplete. Check the link and try again.
                </p>
                <div className="mt-6 space-y-2">
                  <Button className="w-full" onClick={() => refetch()} disabled={isFetching}>
                    {isFetching ? 'Retrying…' : 'Try again'}
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate({ to: '/login' })}
                  >
                    Go to sign in
                  </Button>
                </div>
              </>
            ) : (
              <>
                <CardTitle className="text-h2 text-foreground">
                  This invitation could not be loaded
                </CardTitle>
                <p className="mt-2 text-body text-muted-foreground">
                  Unable to load this invitation. Check your connection and try again.
                </p>
                <div className="mt-6 space-y-2">
                  <Button className="w-full" onClick={() => refetch()} disabled={isFetching}>
                    {isFetching ? 'Retrying…' : 'Try again'}
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() => navigate({ to: '/login' })}
                  >
                    Go to sign in
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        ) : (
          <>
            <CardHeader>
              <CardTitle className="text-h2">Project access</CardTitle>
              <CardDescription>
                Accepting gives this account access to this project only — you can review
                deliverables, leave feedback, and approve or reject them.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <p className="text-caption text-muted-foreground">Project</p>
                <p className="text-h3 text-foreground">{invitation.projectTitle}</p>
              </div>
              <div>
                <p className="text-caption text-muted-foreground">Invited email</p>
                <p className="flex items-start gap-1.5 font-mono text-body-sm break-all text-foreground">
                  <Mail
                    size={14}
                    strokeWidth={1.5}
                    aria-hidden="true"
                    className="mt-0.5 shrink-0"
                  />
                  {invitation.email}
                </p>
              </div>
              <div>
                <p className="text-caption text-muted-foreground">Expires</p>
                <p className="flex items-center gap-1.5 text-body-sm text-foreground">
                  <CalendarClock size={14} strokeWidth={1.5} aria-hidden="true" />
                  {formatDate(invitation.expiresAt)}
                </p>
              </div>

              {emailMismatch ? (
                <div className="space-y-3 rounded-lg border border-border bg-muted/40 p-4">
                  <p className="text-body-sm font-medium text-error">Wrong account</p>
                  <p className="text-caption text-muted-foreground">
                    This invitation was sent to{' '}
                    <span className="font-mono break-all text-foreground">{invitation.email}</span>,
                    but you are signed in as{' '}
                    <span className="font-mono break-all text-foreground">{sessionEmail}</span>.
                  </p>
                  <Button variant="outline" className="w-full" onClick={() => signOut()}>
                    Sign in with a different account
                  </Button>
                </div>
              ) : !session ? (
                <div className="space-y-2 pt-2">
                  <Button
                    className="w-full"
                    onClick={() =>
                      navigate({ to: '/signup', search: { redirect: `/invite/${token}` } })
                    }
                  >
                    Create an account
                  </Button>
                  <Button
                    variant="outline"
                    className="w-full"
                    onClick={() =>
                      navigate({ to: '/login', search: { redirect: `/invite/${token}` } })
                    }
                  >
                    I already have an account
                  </Button>
                </div>
              ) : (
                <Button className="w-full" onClick={handleAccept} disabled={accept.isPending}>
                  {accept.isPending ? 'Accepting…' : 'Accept invitation'}
                </Button>
              )}
            </CardContent>
          </>
        )}
      </Card>
    </main>
  );
}
