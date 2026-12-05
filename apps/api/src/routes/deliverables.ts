import { Hono } from 'hono';
import { db } from '../db/index.js';
import { deliverables, deliverableVersions } from '../db/schema.js';
import { requireSession } from '../lib/session.js';
import { userCanManageProject } from '../lib/access.js';
import { getDeliverableAccess } from '../lib/deliverable-access.js';
import { requireUuidParam } from '../lib/params.js';
import { logActivity } from '../lib/activity.js';
import { canSubmitDeliverable, isDeliverableLocked, updateDeliverableSchema } from '@ratify/shared';
import { deliverableColumns, versionColumns } from '../lib/deliverable-columns.js';
import { registerFeedbackRoutes } from '../lib/feedback-routes.js';
import { sweepFileKeys } from '../lib/storage.js';
import { and, desc, eq, isNotNull, ne } from 'drizzle-orm';

const deliverableRoutes = new Hono();

deliverableRoutes.get('/:id', async (c) => {
  const session = await requireSession(c);

  const id = requireUuidParam(c, 'id');

  const result = await getDeliverableAccess(id, session.user.id);
  if (!result) {
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  if (result.forbidden) {
    return c.json({ status: 'error', message: 'Forbidden' }, 403);
  }

  const versions = await db
    .select({ ...versionColumns })
    .from(deliverableVersions)
    .where(eq(deliverableVersions.deliverableId, id))
    .orderBy(desc(deliverableVersions.versionNumber));

  return c.json({ status: 'ok', data: { ...result.deliverable, versions } });
});

deliverableRoutes.patch('/:id', async (c) => {
  const session = await requireSession(c);

  const id = requireUuidParam(c, 'id');

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ status: 'error', message: 'Invalid JSON body' }, 400);
  }

  const parsed = updateDeliverableSchema.safeParse(body);
  if (!parsed.success) {
    return c.json(
      { status: 'error', message: 'Validation Failed', error: parsed.error.issues },
      400,
    );
  }

  const result = await getDeliverableAccess(id, session.user.id);
  if (!result) {
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  if (result.forbidden) {
    return c.json({ status: 'error', message: 'Forbidden' }, 403);
  }

  if (isDeliverableLocked(result.deliverable.status)) {
    return c.json({ status: 'error', message: 'Approved deliverables cannot be edited' }, 403);
  }

  const data = parsed.data;

  const payload: Record<string, unknown> = {};

  if (data.title !== undefined) payload['title'] = data.title;
  if (data.description !== undefined)
    payload['description'] = data.description === '' ? null : data.description;

  const updated = await db
    .update(deliverables)
    .set(payload)
    .where(
      and(
        eq(deliverables.id, id),
        ne(deliverables.status, 'approved'),
        userCanManageProject(deliverables.projectId, session.user.id),
      ),
    )
    .returning();

  const [row] = updated;

  if (!row) {
    const [current] = await db
      .select({ status: deliverables.status })
      .from(deliverables)
      .where(eq(deliverables.id, id))
      .limit(1);
    if (current && isDeliverableLocked(current.status)) {
      return c.json({ status: 'error', message: 'Approved deliverables cannot be edited' }, 403);
    }
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  return c.json({ status: 'ok', data: row });
});

deliverableRoutes.delete('/:id', async (c) => {
  const session = await requireSession(c);

  const id = requireUuidParam(c, 'id');

  const result = await getDeliverableAccess(id, session.user.id);
  if (!result) {
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  if (result.forbidden) {
    return c.json({ status: 'error', message: 'Forbidden' }, 403);
  }

  if (isDeliverableLocked(result.deliverable.status)) {
    return c.json({ status: 'error', message: 'Approved deliverables cannot be deleted' }, 403);
  }

  const keyRows = await db
    .select({ fileKey: deliverableVersions.fileKey })
    .from(deliverableVersions)
    .where(and(eq(deliverableVersions.deliverableId, id), isNotNull(deliverableVersions.fileKey)));

  const fileKeys = keyRows.flatMap((row) => (row.fileKey ? [row.fileKey] : []));

  const deleted = await db
    .delete(deliverables)
    .where(
      and(
        eq(deliverables.id, id),
        ne(deliverables.status, 'approved'),
        userCanManageProject(deliverables.projectId, session.user.id),
      ),
    )
    .returning({ id: deliverables.id });

  if (!deleted[0]) {
    const [current] = await db
      .select({ status: deliverables.status })
      .from(deliverables)
      .where(eq(deliverables.id, id))
      .limit(1);
    if (current && isDeliverableLocked(current.status)) {
      return c.json({ status: 'error', message: 'Approved deliverables cannot be deleted' }, 403);
    }
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  await sweepFileKeys(fileKeys);

  return c.json({ status: 'ok', data: id });
});

async function resolveAdminFeedbackAccess(deliverableId: string, userId: string) {
  const result = await getDeliverableAccess(deliverableId, userId);
  if (!result) {
    return null;
  }
  if (result.forbidden) {
    return { forbidden: true as const };
  }
  return {
    deliverableId,
    projectId: result.deliverable.projectId,
    status: result.deliverable.status,
  };
}

registerFeedbackRoutes(deliverableRoutes, '', resolveAdminFeedbackAccess, 'admin');

deliverableRoutes.post('/:id/submit', async (c) => {
  const session = await requireSession(c);

  const id = requireUuidParam(c, 'id');

  const result = await getDeliverableAccess(id, session.user.id);
  if (!result) {
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  if (result.forbidden) {
    return c.json({ status: 'error', message: 'Forbidden' }, 403);
  }

  const updated = await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ id: deliverables.id, status: deliverables.status })
      .from(deliverables)
      .where(eq(deliverables.id, id))
      .limit(1)
      .for('update');

    if (!current) {
      return null;
    }

    if (!canSubmitDeliverable(current.status)) {
      return { invalid: true as const };
    }

    const [version] = await tx
      .select({ id: deliverableVersions.id })
      .from(deliverableVersions)
      .where(eq(deliverableVersions.deliverableId, id))
      .limit(1);
    if (!version) {
      return { empty: true as const };
    }

    const [row] = await tx
      .update(deliverables)
      .set({ status: 'submitted' })
      .where(eq(deliverables.id, id))
      .returning({ ...deliverableColumns });

    if (row) {
      await logActivity(
        {
          projectId: result.deliverable.projectId,
          actorId: session.user.id,
          action: 'deliverable_submitted',
          targetType: 'deliverable',
          targetId: row.id,
        },
        tx,
      );
    }

    return row;
  });

  if (!updated) {
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  if ('invalid' in updated && updated.invalid) {
    return c.json(
      { status: 'error', message: 'Only draft or rejected deliverables can be submitted' },
      403,
    );
  }

  if ('empty' in updated && updated.empty) {
    return c.json({ status: 'error', message: 'Add a version before submitting for review' }, 400);
  }

  return c.json({ status: 'ok', data: updated });
});

export default deliverableRoutes;
