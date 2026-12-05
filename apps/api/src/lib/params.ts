import type { Context } from 'hono';
import { HTTPException } from 'hono/http-exception';
import { z } from 'zod';

const uuidParamSchema = z.uuid();

export function getUuidParam(c: Context, name: string): string | null {
  const parsed = uuidParamSchema.safeParse(c.req.param(name));
  return parsed.success ? parsed.data : null;
}

export function requireUuidParam(c: Context, name: string): string {
  const value = getUuidParam(c, name);
  if (!value) {
    throw new HTTPException(400, {
      res: c.json({ status: 'error', message: `Invalid ${name}` }, 400),
    });
  }
  return value;
}
