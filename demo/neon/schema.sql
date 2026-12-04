-- The tables of the Scribe demo backend (ADR 0014). `load.ts` runs this file, then
-- LOG_MIGRATION of @scribe-ts/server and SEARCH_MIGRATION of @scribe-ts/postgrest.
CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
-- Neon BM25: https://neon.com/docs/extensions/lakebase-text
CREATE EXTENSION IF NOT EXISTS lakebase_text;

-- Public-domain books from the Project Gutenberg catalog (https://gutendex.com), with
-- all-MiniLM-L6-v2 vectors of the title, the author and the summary.
CREATE TABLE IF NOT EXISTS books (
  id text PRIMARY KEY,
  title text NOT NULL,
  author text NOT NULL,
  genre text NOT NULL,
  born integer,
  downloads integer NOT NULL,
  summary text NOT NULL,
  embedding vector(384) NOT NULL
);

-- The shelf of each visitor. Only the Neon Function writes it.
CREATE TABLE IF NOT EXISTS shelf_items (
  id bigserial PRIMARY KEY,
  visitor text NOT NULL,
  book_id text NOT NULL REFERENCES books (id),
  title text NOT NULL,
  note text NOT NULL DEFAULT '',
  version integer NOT NULL DEFAULT 1
);
CREATE INDEX IF NOT EXISTS shelf_items_visitor ON shelf_items (visitor);
