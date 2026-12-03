// The same text as migrations/0001_scribe_log.sql. A unit test keeps the two the same.
/** The SQL of the log tables (ADR 0010). Run it once, or copy it into a migration of the host. */
export const LOG_MIGRATION = `-- The Scribe command log (ADR 0010). The application tables stay the source of truth.

-- The last sequence number of each scope. The row lock keeps the numbers gapless.
CREATE TABLE IF NOT EXISTS scribe_scopes (
  scope text PRIMARY KEY,
  seq bigint NOT NULL
);

-- One row for each logged command.
CREATE TABLE IF NOT EXISTS scribe_commands (
  id bigserial PRIMARY KEY,
  scope text NOT NULL,
  seq bigint NOT NULL,
  command_id text NOT NULL,
  actor jsonb,
  client_id uuid,
  group_id uuid,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (scope, seq)
);
CREATE INDEX IF NOT EXISTS scribe_commands_group ON scribe_commands (group_id);

-- One row for each change of a command. An update keeps only the changed fields.
CREATE TABLE IF NOT EXISTS scribe_changes (
  id bigserial PRIMARY KEY,
  command_pk bigint NOT NULL REFERENCES scribe_commands (id) ON DELETE CASCADE,
  model text NOT NULL,
  object_id text NOT NULL,
  op text NOT NULL CHECK (op IN ('create', 'update', 'delete')),
  before jsonb,
  after jsonb,
  version_before integer,
  version_after integer
);
CREATE INDEX IF NOT EXISTS scribe_changes_record ON scribe_changes (model, object_id, command_pk);

-- The undo state of each history entry (a group, or <scope>/<seq>).
CREATE TABLE IF NOT EXISTS scribe_entries (
  entry text PRIMARY KEY,
  undone boolean NOT NULL DEFAULT false,
  undo_versions jsonb NOT NULL DEFAULT '{}'
);

-- The first answer of a write with X-Command-Client-Id, for a retry.
CREATE TABLE IF NOT EXISTS scribe_replays (
  actor text NOT NULL,
  client_id uuid NOT NULL,
  status integer NOT NULL,
  body text NOT NULL,
  content_type text,
  seq bigint,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (actor, client_id)
);
`
