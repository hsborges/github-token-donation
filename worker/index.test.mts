import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { after, before, test } from "node:test";
import { createTestHarness } from "wrangler";

const TOKEN = "gho_test_token";
const server = createTestHarness({
  workers: [
    {
      configPath: "./wrangler.jsonc",
      vars: {
        APP_URL: "https://donate.test",
        GH_CLIENT_ID: "client",
        GH_SCOPES: "public_repo",
        SMTP: "false",
      },
      secrets: {
        GH_CLIENT_SECRET: "client-secret",
        ADMIN_EMAIL_SECRET: "admin@donate.test",
        ADMIN_PASSWORD_SECRET: "s3cret",
      },
    },
  ],
});

// The harness sends the Worker's outbound requests through this process' `fetch`
const realFetch = globalThis.fetch;
let githubStatus = 200;
const mockedFetch: typeof fetch = async (input, init) => {
  const { url, headers } = new Request(input, init);
  if (url === "https://github.com/login/oauth/access_token") {
    return Response.json({ access_token: TOKEN });
  }
  if (url === "https://api.github.com/user") {
    // Like the real API. Workers, unlike Node, send no User-Agent by default
    if (!headers.get("User-Agent")) return new Response(null, { status: 403 });
    return Response.json(
      { id: 42, login: "octocat", name: "Octó; cat", email: null, avatar_url: "https://x" },
      { status: githubStatus, headers: { "X-OAuth-Scopes": "public_repo, read:user" } },
    );
  }
  return realFetch(input, init);
};

before(async () => {
  globalThis.fetch = mockedFetch;
  await server.listen();
  await server.getWorker<{ DB: D1Database }>().applyD1Migrations("DB");
});
after(async () => {
  await server.close();
  globalThis.fetch = realFetch;
});

const get = (path: string, cookie = "") =>
  server.fetch(path, { headers: { Cookie: cookie }, redirect: "manual" });

const post = (path: string, fields: Record<string, string> = {}, headers = {}) =>
  server.fetch(path, {
    method: "POST",
    body: new URLSearchParams(fields).toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded", ...headers },
  });

// `name=value` pairs of the cookies set by a response
const cookies = (response: { headers: { getSetCookie(): string[] } }) =>
  response.headers.getSetCookie().map((cookie) => cookie.split(";")[0]);

async function donate() {
  const start = await get("/api/github/authorize");
  const state = new URL(start.headers.get("Location") ?? "").searchParams.get("state");
  return get(`/api/github?code=abc&state=${state}`, cookies(start).join("; "));
}

test("a donation is stored, never sent to the donor, and listed only to the admin", async () => {
  const created = await donate();
  assert.equal(created.headers.get("Location"), "https://donate.test/?donation=created");
  assert.ok(!JSON.stringify([...created.headers]).includes(TOKEN));
  assert.ok(created.headers.getSetCookie().every((cookie) => /; HttpOnly; Secure;/.test(cookie)));

  const donor = cookies(created).find((cookie) => cookie.startsWith("donation="));
  assert.deepEqual(await (await get("/api/me", donor)).json(), {
    admin: false,
    donor: { login: "octocat", name: "Octó; cat" },
    clientId: "client",
    scopes: ["public_repo"],
  });

  const updated = await donate();
  assert.equal(updated.headers.get("Location"), "https://donate.test/?donation=updated");

  const login = await post("/api/login", { email: "Admin@donate.test", password: "s3cret" });
  assert.equal(login.status, 204);
  const tokens = (await (await get("/api/admin", cookies(login)[0])).json()) as unknown[];
  assert.equal(tokens.length, 1);
  assert.deepEqual(
    { ...(tokens[0] as object), donated_at: "" },
    {
      user: { id: 42, login: "octocat", name: "Octó; cat" },
      access_token: TOKEN,
      scopes: ["public_repo", "read:user"],
      donated_at: "",
    },
  );
});

test("the callback rejects a missing or wrong state and tokens GitHub does not accept", async () => {
  for (const path of [
    "/api/github?code=abc&state=x",
    "/api/github?code=abc",
    `/api/github?token=${TOKEN}`,
  ]) {
    const response = await get(path, "gh_oauth_state=y");
    assert.equal(response.headers.get("Location"), "https://donate.test/?error=state");
  }

  githubStatus = 401;
  const response = await donate();
  githubStatus = 200;
  assert.equal(response.headers.get("Location"), "https://donate.test/?error=github");
});

test("the admin API rejects wrong passwords and missing, forged or expired sessions", async () => {
  assert.equal(
    (await post("/api/login", { email: "admin@donate.test", password: "nope" })).status,
    401,
  );
  assert.equal(
    (await post("/api/login", { email: "x@donate.test", password: "s3cret" })).status,
    401,
  );
  assert.equal((await post("/api/login")).status, 401);

  const login = await post("/api/login", { email: "Admin@donate.test", password: "s3cret" });
  const [expires, signature] = cookies(login)[0].replace("admin_session=", "").split(".");
  const oldPassword = createHmac("sha256", "old").update(`session:${expires}`).digest("base64url");
  const forged = [
    `${expires}.${oldPassword}`,
    "",
    `${Number(expires) + 1}.${signature}`,
    `${expires}.`,
    `${expires}`,
    `1.${signature}`,
  ];
  for (const session of forged) {
    assert.equal((await get("/api/admin", `admin_session=${session}`)).status, 401, session);
  }
});

test("other sites can't post to the API, and unknown routes are not found", async () => {
  const headers = { "Sec-Fetch-Site": "cross-site" };
  assert.equal((await post("/api/logout", {}, headers)).status, 403);
  assert.equal((await get("/api/login")).status, 404);
});
