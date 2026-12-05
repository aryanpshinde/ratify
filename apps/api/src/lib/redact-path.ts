export function redactSensitivePath(path: string): string {
  return path.replace(/\/(invite|invitations)\/[^/?#\s]+/g, '/$1/[redacted]');
}
