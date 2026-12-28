import { randomUUID } from "node:crypto";
import { getGithubProfile, ghClientId, ghScopes } from "@/helpers/github";
import {
  DONATION_COOKIE,
  type DonationCookie,
  OAUTH_STATE_COOKIE,
  readCookie,
  SESSION_COOKIE,
  serverCookie,
} from "@/lib/cookies";
import { listTokens, saveToken } from "@/lib/db";
import { createSession, isValidSession, SESSION_MAX_AGE, safeEqual } from "@/lib/session";
import type { DonationOutcome, GitHubToken, GitHubUser, Me } from "@/lib/types";
import { sendEmail } from "@/worker/email";

interface Env {
  DB: D1Database;
}

const OAUTH_PATH = "/api/github";

function redirect(url: URL, ...cookies: string[]) {
  const headers = new Headers({ Location: url.toString() });
  for (const cookie of cookies) headers.append("Set-Cookie", cookie);
  return new Response(null, { status: 307, headers });
}

function isAdmin(req: Request) {
  return isValidSession(readCookie(req.headers.get("Cookie"), SESSION_COOKIE));
}

function readDonor(req: Request): DonationCookie | null {
  try {
    const donor = JSON.parse(readCookie(req.headers.get("Cookie"), DONATION_COOKIE) ?? "null");
    return typeof donor?.login === "string" ? donor : null;
  } catch {
    return null;
  }
}

// Starts the GitHub OAuth flow with a random `state` to protect the callback against CSRF
function authorize() {
  const state = randomUUID();
  const url = new URL("https://github.com/login/oauth/authorize");
  url.search = new URLSearchParams({
    client_id: ghClientId,
    scope: ghScopes.join(","),
    state,
  }).toString();
  return redirect(url, serverCookie(OAUTH_STATE_COOKIE, state, 60 * 10, OAUTH_PATH));
}

// OAuth callback: exchanges the code, validates the token with GitHub, stores it and emails the admins
async function donate(req: Request, env: Env) {
  const url = new URL(req.url);
  const home = new URL("/", process.env.APP_URL || url.origin);
  const clearState = serverCookie(OAUTH_STATE_COOKIE, "", 0, OAUTH_PATH);
  const fail = (error: string) => {
    home.searchParams.set("error", error);
    return redirect(home, clearState);
  };

  const state = url.searchParams.get("state");
  if (!state || state !== readCookie(req.headers.get("Cookie"), OAUTH_STATE_COOKIE)) {
    return fail("state");
  }

  const code = url.searchParams.get("code");
  if (!code) return fail("github");

  let donation: GitHubToken;
  try {
    const authResponse = await fetch("https://github.com/login/oauth/access_token", {
      method: "POST",
      headers: { Accept: "application/json" },
      body: new URLSearchParams({
        client_id: ghClientId,
        client_secret: process.env.GH_CLIENT_SECRET as string,
        code,
      }),
    });
    const { access_token } = await authResponse.json<{ access_token?: string }>();
    if (!access_token) return fail("github");

    const { user, scopes } = await getGithubProfile(access_token);
    donation = {
      user: Object.fromEntries(
        Object.entries(user).filter(([key]) => !key.endsWith("_url")),
      ) as GitHubUser,
      access_token,
      scopes,
      donated_at: new Date(),
    };
  } catch {
    return fail("github");
  }

  let outcome: DonationOutcome;
  try {
    outcome = await saveToken(env.DB, donation);
  } catch {
    return fail("database");
  }

  if (process.env.SMTP === "true") await sendEmail(donation, outcome);

  home.searchParams.set("donation", outcome);
  const donor: DonationCookie = { login: donation.user.login, name: donation.user.name };
  return redirect(
    home,
    clearState,
    serverCookie("access_token", "", 0), // legacy cookie that exposed the token to the browser
    serverCookie(DONATION_COOKIE, JSON.stringify(donor), 60 * 60 * 24 * 365),
  );
}

function me(req: Request) {
  return Response.json({
    admin: isAdmin(req),
    donor: readDonor(req),
    clientId: ghClientId,
    scopes: ghScopes,
  } satisfies Me);
}

async function login(req: Request) {
  const form = await req.formData().catch(() => null);
  const field = (name: string) => form?.get(name)?.toString();
  if (
    !safeEqual(field("email")?.toLowerCase(), process.env.ADMIN_EMAIL_SECRET?.toLowerCase()) ||
    !safeEqual(field("password"), process.env.ADMIN_PASSWORD_SECRET)
  ) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": serverCookie(SESSION_COOKIE, createSession(), SESSION_MAX_AGE) },
  });
}

function logout() {
  return new Response(null, {
    status: 204,
    headers: { "Set-Cookie": serverCookie(SESSION_COOKIE, "", 0) },
  });
}

async function admin(req: Request, env: Env) {
  if (!isAdmin(req)) return Response.json({ error: "unauthorized" }, { status: 401 });
  try {
    return Response.json(await listTokens(env.DB));
  } catch {
    return Response.json({ error: "database_unavailable" }, { status: 500 });
  }
}

const routes: Record<string, (req: Request, env: Env) => Response | Promise<Response>> = {
  "GET /api/github/authorize": authorize,
  "GET /api/github": donate,
  "GET /api/me": me,
  "POST /api/login": login,
  "POST /api/logout": logout,
  "GET /api/admin": admin,
};

export default {
  async fetch(req, env) {
    // Forms on other sites can't log the admin in or out
    if (req.method === "POST" && req.headers.get("Sec-Fetch-Site") === "cross-site") {
      return Response.json({ error: "forbidden" }, { status: 403 });
    }

    const handler = routes[`${req.method} ${new URL(req.url).pathname}`];
    const response = handler
      ? await handler(req, env)
      : Response.json({ error: "not_found" }, { status: 404 });
    // public/_headers only applies to static files
    response.headers.set("Cache-Control", "no-store");
    response.headers.set("X-Content-Type-Options", "nosniff");
    return response;
  },
} satisfies ExportedHandler<Env>;
