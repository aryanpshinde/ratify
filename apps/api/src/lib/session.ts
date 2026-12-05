import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { auth } from './auth.js';
import { withDbRetry } from './db-retry.js';

export async function getSession(c: Context) {
  try {
    return await withDbRetry(() => auth.api.getSession({ headers: c.req.raw.headers }));
  } catch (error) {
    console.warn(
      '[getSession] Failed to resolve session:',
      error instanceof Error ? error.message : error,
    );
    return null;
  }
}

export async function requireSession(c: Context) {
  const session = await getSession(c);
  if (!session) {
    throw new HTTPException(401, {
      res: c.json({ status: 'error', message: 'Unauthorized' }, 401),
    });
  }
  return session;
}
