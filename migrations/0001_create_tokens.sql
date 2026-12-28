CREATE TABLE IF NOT EXISTS tokens (
  user_id      INTEGER PRIMARY KEY,
  login        TEXT NOT NULL,
  name         TEXT,
  access_token TEXT NOT NULL,
  scopes       TEXT NOT NULL DEFAULT '[]',
  profile      TEXT NOT NULL,
  donated_at   TEXT NOT NULL
) STRICT;
CREATE INDEX IF NOT EXISTS tokens_donated_at ON tokens (donated_at);
