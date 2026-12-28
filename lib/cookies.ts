export const OAUTH_STATE_COOKIE = "gh_oauth_state";
export const DONATION_COOKIE = "donation";
export const SESSION_COOKIE = "admin_session";

export interface DonationCookie {
  login: string;
  name: string | null;
}

// Reads a cookie from a `Cookie` header or from `document.cookie`
export function readCookie(cookies: string | null, name: string): string | undefined {
  const pair = cookies?.split("; ").find((cookie) => cookie.startsWith(`${name}=`));
  try {
    return pair && decodeURIComponent(pair.slice(name.length + 1));
  } catch {
    return undefined;
  }
}

// `Secure` also works on http://localhost (except in Safari)
export function serverCookie(name: string, value: string, maxAge: number, path = "/"): string {
  return `${name}=${encodeURIComponent(value)}; Path=${path}; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
}
