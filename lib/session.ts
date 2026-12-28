import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_MAX_AGE = 60 * 60 * 8;

export function safeEqual(value: string | undefined, expected: string | undefined) {
  if (!value || !expected) return false;
  const a = Buffer.from(value);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

function sign(expires: string) {
  // Keyed by the password, so changing it ends every session. An empty key would make them forgeable
  if (!process.env.ADMIN_PASSWORD_SECRET) throw new Error("ADMIN_PASSWORD_SECRET is not set");
  return createHmac("sha256", process.env.ADMIN_PASSWORD_SECRET)
    .update(`session:${expires}`)
    .digest("base64url");
}

// There is a single admin, so the session only carries its expiry: `<expires>.<signature>`
export function createSession() {
  const expires = String(Date.now() + SESSION_MAX_AGE * 1000);
  return `${expires}.${sign(expires)}`;
}

export function isValidSession(session: string | undefined) {
  const [expires, signature] = (session ?? "").split(".");
  return Number(expires) > Date.now() && safeEqual(signature, sign(expires));
}
