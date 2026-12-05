import { Hono } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { desc, eq, sql } from 'drizzle-orm';
import { db } from '../db/index.js';
import { deliverables, deliverableVersions } from '../db/schema.js';
import { requireSession } from '../lib/session.js';
import { requireUuidParam } from '../lib/params.js';
import { logActivity } from '../lib/activity.js';
import { getDeliverableAccess } from '../lib/deliverable-access.js';
import {
  canUploadVersion,
  createLinkVersionSchema,
  isDeliverableLocked,
  MAX_FILE_SIZE_BYTES,
} from '@ratify/shared';
import { versionColumns } from '../lib/deliverable-columns.js';
import {
  sanitizeFileName,
  isFileNameTooLong,
  isFileTooLarge,
  resolveFileMimeType,
} from '../lib/file-validation.js';
import { buildFileKey, deleteObject, uploadObject } from '../lib/storage.js';

const deliverableVersionRoutes = new Hono();

const fileRequiredIssue = { path: ['file'], code: 'invalid_type', message: 'File is required' };

deliverableVersionRoutes.get('/:id/versions', async (c) => {
  const session = await requireSession(c);

  const id = requireUuidParam(c, 'id');

  const result = await getDeliverableAccess(id, session.user.id);
  if (!result) {
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  if (result.forbidden) {
    return c.json({ status: 'error', message: 'Forbidden' }, 403);
  }

  const rows = await db
    .select({ ...versionColumns })
    .from(deliverableVersions)
    .where(eq(deliverableVersions.deliverableId, id))
    .orderBy(desc(deliverableVersions.versionNumber));

  return c.json({ status: 'ok', data: rows });
});

deliverableVersionRoutes.post('/:id/versions/link', async (c) => {
  const session = await requireSession(c);

  const id = requireUuidParam(c, 'id');

  let body: unknown;
  try {
    body = await c.req.json();
  } catch {
    return c.json({ status: 'error', message: 'Invalid JSON body' }, 400);
  }

  const parsed = createLinkVersionSchema.safeParse(body);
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

  const created = await db.transaction(async (tx) => {
    const [locked] = await tx
      .select({ id: deliverables.id, status: deliverables.status })
      .from(deliverables)
      .where(eq(deliverables.id, id))
      .limit(1)
      .for('update');

    if (!locked) {
      return null;
    }

    if (isDeliverableLocked(locked.status)) {
      return { locked: true as const };
    }

    const [maxRow] = await tx
      .select({ maxVersion: sql<number | null>`max(${deliverableVersions.versionNumber})` })
      .from(deliverableVersions)
      .where(eq(deliverableVersions.deliverableId, id));

    const [row] = await tx
      .insert(deliverableVersions)
      .values({
        deliverableId: id,
        versionNumber: (maxRow?.maxVersion ?? 0) + 1,
        externalUrl: parsed.data.externalUrl,
        uploadedBy: session.user.id,
      })
      .returning();

    if (row) {
      await logActivity(
        {
          projectId: result.deliverable.projectId,
          actorId: session.user.id,
          action: 'version_uploaded',
          targetType: 'deliverable_version',
          targetId: row.id,
          metadata: { version_number: row.versionNumber },
        },
        tx,
      );
      await tx.update(deliverables).set({ updatedAt: new Date() }).where(eq(deliverables.id, id));
    }

    return row;
  });

  if (!created) {
    return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
  }

  if ('locked' in created && created.locked) {
    return c.json(
      { status: 'error', message: 'Approved deliverables cannot receive new versions' },
      403,
    );
  }

  return c.json({ status: 'ok', data: created }, 201);
});

const fileOversizeIssue = [
  { path: ['file'], code: 'custom', message: 'File exceeds the 10 MB limit' },
];

deliverableVersionRoutes.post(
  '/:id/versions/file',
  bodyLimit({
    maxSize: MAX_FILE_SIZE_BYTES + 1048576,
    onError: (c) =>
      c.json({ status: 'error', message: 'Validation Failed', error: fileOversizeIssue }, 400),
  }),
  async (c) => {
    const session = await requireSession(c);

    const id = requireUuidParam(c, 'id');

    if (Number(c.req.header('content-length')) > MAX_FILE_SIZE_BYTES + 1048576) {
      return c.json(
        { status: 'error', message: 'Validation Failed', error: fileOversizeIssue },
        400,
      );
    }

    let form: Record<string, string | File | File[]>;
    try {
      form = await c.req.parseBody();
    } catch {
      return c.json(
        { status: 'error', message: 'Validation Failed', error: [fileRequiredIssue] },
        400,
      );
    }

    const upload = form['file'];
    if (!(upload instanceof File)) {
      return c.json(
        { status: 'error', message: 'Validation Failed', error: [fileRequiredIssue] },
        400,
      );
    }

    const fileName = sanitizeFileName(upload.name);
    if (!fileName) {
      return c.json(
        {
          status: 'error',
          message: 'Validation Failed',
          error: [{ path: ['file'], code: 'custom', message: 'Invalid file name' }],
        },
        400,
      );
    }

    if (isFileNameTooLong(fileName)) {
      return c.json(
        {
          status: 'error',
          message: 'Validation Failed',
          error: [{ path: ['file'], code: 'custom', message: 'File name is too long' }],
        },
        400,
      );
    }

    if (upload.size < 1) {
      return c.json(
        {
          status: 'error',
          message: 'Validation Failed',
          error: [{ path: ['file'], code: 'custom', message: 'File is empty' }],
        },
        400,
      );
    }

    if (isFileTooLarge(upload.size)) {
      return c.json(
        { status: 'error', message: 'Validation Failed', error: fileOversizeIssue },
        400,
      );
    }

    const mimeType = resolveFileMimeType(fileName, upload.type);
    if (!mimeType) {
      return c.json(
        {
          status: 'error',
          message: 'Validation Failed',
          error: [{ path: ['file'], code: 'custom', message: 'File type is not allowed' }],
        },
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

    if (!canUploadVersion(result.deliverable.status)) {
      return c.json(
        { status: 'error', message: 'Approved deliverables cannot receive new versions' },
        403,
      );
    }

    const key = buildFileKey(id, fileName);

    try {
      await uploadObject({
        key,
        body: new Uint8Array(await upload.arrayBuffer()),
        contentType: mimeType,
      });
    } catch {
      return c.json({ status: 'error', message: 'Failed to store file' }, 500);
    }

    const created = await db
      .transaction(async (tx) => {
        const [locked] = await tx
          .select({ id: deliverables.id, status: deliverables.status })
          .from(deliverables)
          .where(eq(deliverables.id, id))
          .limit(1)
          .for('update');

        if (!locked) {
          return null;
        }

        if (isDeliverableLocked(locked.status)) {
          return { locked: true as const };
        }

        const [maxRow] = await tx
          .select({ maxVersion: sql<number | null>`max(${deliverableVersions.versionNumber})` })
          .from(deliverableVersions)
          .where(eq(deliverableVersions.deliverableId, id));

        const [row] = await tx
          .insert(deliverableVersions)
          .values({
            deliverableId: id,
            versionNumber: (maxRow?.maxVersion ?? 0) + 1,
            fileKey: key,
            fileName,
            fileSize: upload.size,
            mimeType,
            uploadedBy: session.user.id,
          })
          .returning();

        if (row) {
          await logActivity(
            {
              projectId: result.deliverable.projectId,
              actorId: session.user.id,
              action: 'version_uploaded',
              targetType: 'deliverable_version',
              targetId: row.id,
              metadata: { version_number: row.versionNumber },
            },
            tx,
          );
          await tx
            .update(deliverables)
            .set({ updatedAt: new Date() })
            .where(eq(deliverables.id, id));
        }

        return row;
      })
      .catch((err: unknown) => {
        console.error(
          '[file-version] transaction failed:',
          err instanceof Error ? err.message : err,
        );
        return { txFailed: true as const };
      });

    if (created && 'txFailed' in created) {
      await deleteObject(key).catch(() => undefined);
      return c.json({ status: 'error', message: 'Failed to store file' }, 500);
    }

    if (!created) {
      await deleteObject(key).catch(() => undefined);
      return c.json({ status: 'error', message: 'Deliverable not found' }, 404);
    }

    if ('locked' in created && created.locked) {
      await deleteObject(key).catch(() => undefined);
      return c.json(
        { status: 'error', message: 'Approved deliverables cannot receive new versions' },
        403,
      );
    }

    return c.json({ status: 'ok', data: created }, 201);
  },
);

export default deliverableVersionRoutes;
