import type { DonatedToken, DonationOutcome, GitHubToken } from "@/lib/types";

interface TokenRow {
  user_id: number;
  login: string;
  name: string | null;
  access_token: string;
  scopes: string;
  donated_at: string;
}

// Upserts by GitHub user id: donating again replaces the stored token (e.g. with new scopes)
export async function saveToken(db: D1Database, token: GitHubToken): Promise<DonationOutcome> {
  const existed =
    (await db.prepare("SELECT 1 FROM tokens WHERE user_id = ?").bind(token.user.id).first()) !==
    null;

  await db
    .prepare(
      `INSERT INTO tokens (user_id, login, name, access_token, scopes, profile, donated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT (user_id) DO UPDATE SET
         login = excluded.login,
         name = excluded.name,
         access_token = excluded.access_token,
         scopes = excluded.scopes,
         profile = excluded.profile,
         donated_at = excluded.donated_at`,
    )
    .bind(
      token.user.id,
      token.user.login,
      token.user.name ?? null,
      token.access_token,
      JSON.stringify(token.scopes ?? []),
      JSON.stringify(token.user),
      token.donated_at.toISOString(),
    )
    .run();

  return existed ? "updated" : "created";
}

// Leaves `profile` out: parsing it for every token would eat the free plan's 10 ms of CPU
export async function listTokens(db: D1Database): Promise<DonatedToken[]> {
  const { results } = await db
    .prepare(
      "SELECT user_id, login, name, access_token, scopes, donated_at FROM tokens ORDER BY donated_at DESC",
    )
    .all<TokenRow>();

  return results.map((row) => ({
    user: { id: row.user_id, login: row.login, name: row.name },
    access_token: row.access_token,
    scopes: JSON.parse(row.scopes) as string[],
    donated_at: row.donated_at,
  }));
}
