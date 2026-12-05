import { Hono } from 'hono';
import { db } from '../db/index.js';
import { requireSession } from '../lib/session.js';
import { and, eq, isNull } from 'drizzle-orm';
import { projects, clients, projectMembers, invitations } from '../db/schema.js';
import {
  emailsMatch,
  hashInvitationToken,
  isInviteExpired,
  isTokenShapeValid,
} from '../lib/invitation-guards.js';

const invitationTokenRoutes = new Hono();

// Unauthenticated preview enumeration guard: 10 lookups/min per IP.
// In-memory is fine for the single-process deployment; resets on restart.
const previewHits = new Map<string, { count: number; start: number }>();

function isPreviewRateLimited(key: string): boolean {
  const now = Date.now();
  const hit = previewHits.get(key);
  if (!hit || now - hit.start > 60_000) {
    if (!hit) {
      // Bound memory even under a flood of distinct keys: evict oldest first.
      while (previewHits.size >= 1000) {
        const oldest = previewHits.keys().next().value;
        if (oldest === undefined) break;
        previewHits.delete(oldest);
      }
    }
    previewHits.set(key, { count: 1, start: now });
    return false;
  }
  hit.count += 1;
  return hit.count > 10;
}

type InvitationRow = typeof invitations.$inferSelect;

async function findInviteByToken(raw: string): Promise<InvitationRow | null> {
  const [invite] = await db
    .select()
    .from(invitations)
    .where(eq(invitations.token, hashInvitationToken(raw)))
    .limit(1);
  return invite ?? null;
}

invitationTokenRoutes.get('/:token', async (c) => {
  // Rightmost entry is appended by the nearest proxy (Render edge); earlier
  // entries are client-controlled and must not be trusted for keying.
  const ipKey = c.req.header('x-forwarded-for')?.split(',').pop()?.trim() || 'unknown';
  if (isPreviewRateLimited(ipKey)) {
    return c.json({ status: 'error', message: 'Too many requests' }, 429);
  }

  const { token } = c.req.param();

  const raw = token?.trim() ?? '';
  if (!isTokenShapeValid(raw)) {
    return c.json({ status: 'error', message: 'Invalid invitation' }, 400);
  }

  const invite = await findInviteByToken(raw);
  if (!invite) {
    return c.json({ status: 'error', message: 'Invalid invitation' }, 404);
  }

  if (invite.acceptedAt !== null) {
    return c.json({ status: 'error', message: 'Invitation already accepted' }, 410);
  }
  if (invite.revokedAt !== null) {
    return c.json({ status: 'error', message: 'Invitation revoked' }, 410);
  }
  if (isInviteExpired(invite.expiresAt)) {
    return c.json({ status: 'error', message: 'Invitation expired' }, 410);
  }

  const [project] = await db
    .select({ id: projects.id, title: projects.title })
    .from(projects)
    .where(eq(projects.id, invite.projectId))
    .limit(1);

  if (!project) {
    return c.json({ status: 'error', message: 'Invalid invitation' }, 404);
  }

  return c.json({
    status: 'ok',
    data: {
      email: invite.email,
      expiresAt: invite.expiresAt,
      projectId: project.id,
      projectTitle: project.title,
    },
  });
});

invitationTokenRoutes.post('/:token/accept', async (c) => {
  const session = await requireSession(c);

  const { token } = c.req.param();

  const raw = token?.trim() ?? '';
  if (!isTokenShapeValid(raw)) {
    return c.json({ status: 'error', message: 'Invalid invitation' }, 400);
  }

  const invite = await findInviteByToken(raw);
  if (!invite) {
    return c.json({ status: 'error', message: 'Invalid invitation' }, 404);
  }

  if (invite.acceptedAt !== null) {
    return c.json({ status: 'error', message: 'Invitation already accepted' }, 410);
  }
  if (invite.revokedAt !== null) {
    return c.json({ status: 'error', message: 'Invitation revoked' }, 410);
  }
  if (isInviteExpired(invite.expiresAt)) {
    return c.json({ status: 'error', message: 'Invitation expired' }, 410);
  }

  if (!emailsMatch(session.user.email, invite.email)) {
    return c.json(
      { status: 'error', message: 'Invitation email does not match your account' },
      403,
    );
  }

  const [project] = await db
    .select({ id: projects.id, clientId: projects.clientId })
    .from(projects)
    .where(eq(projects.id, invite.projectId))
    .limit(1);

  if (!project) {
    return c.json({ status: 'error', message: 'Invalid invitation' }, 404);
  }

  const [client] = await db
    .select({ id: clients.id, userId: clients.userId })
    .from(clients)
    .where(eq(clients.id, project.clientId))
    .limit(1);

  if (!client) {
    return c.json({ status: 'error', message: 'Invalid invitation' }, 404);
  }

  if (client.userId !== null && client.userId !== session.user.id) {
    return c.json({ status: 'error', message: 'Client is already linked to another account' }, 409);
  }

  const result = await db.transaction(async (tx) => {
    const [lockedInvite] = await tx
      .select({
        acceptedAt: invitations.acceptedAt,
        revokedAt: invitations.revokedAt,
        expiresAt: invitations.expiresAt,
      })
      .from(invitations)
      .where(eq(invitations.id, invite.id))
      .limit(1)
      .for('update');

    if (
      !lockedInvite ||
      lockedInvite.acceptedAt !== null ||
      lockedInvite.revokedAt !== null ||
      isInviteExpired(lockedInvite.expiresAt)
    ) {
      return { conflict: 'gone' as const };
    }

    if (client.userId === null) {
      const linked = await tx
        .update(clients)
        .set({ userId: session.user.id })
        .where(and(eq(clients.id, client.id), isNull(clients.userId)))
        .returning({ id: clients.id });
      if (!linked[0]) {
        return { conflict: 'linked' as const };
      }
    }

    const [existing] = await tx
      .select({ role: projectMembers.role })
      .from(projectMembers)
      .where(
        and(
          eq(projectMembers.projectId, invite.projectId),
          eq(projectMembers.userId, session.user.id),
        ),
      )
      .limit(1);

    if (!existing) {
      await tx
        .insert(projectMembers)
        .values({
          projectId: invite.projectId,
          userId: session.user.id,
          role: 'client',
        })
        .onConflictDoNothing();
    }

    const accepted = await tx
      .update(invitations)
      .set({ acceptedAt: new Date() })
      .where(
        and(
          eq(invitations.id, invite.id),
          isNull(invitations.acceptedAt),
          isNull(invitations.revokedAt),
        ),
      )
      .returning({ id: invitations.id });

    if (!accepted[0]) {
      return { conflict: 'gone' as const };
    }

    return { projectId: invite.projectId };
  });

  if ('conflict' in result) {
    if (result.conflict === 'linked') {
      return c.json(
        { status: 'error', message: 'Client is already linked to another account' },
        409,
      );
    }
    return c.json({ status: 'error', message: 'Invitation is no longer valid' }, 410);
  }

  return c.json({ status: 'ok', data: result }, 200);
});

export default invitationTokenRoutes;
