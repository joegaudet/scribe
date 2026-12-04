// Postgres search for `POST /search-results` (ADR 0003). This file is the reference SQL: the
// Rails, Python and Laravel servers copy it.
//
// - Full text search: https://www.postgresql.org/docs/current/textsearch-controls.html
// - ts_headline: https://www.postgresql.org/docs/current/textsearch-controls.html#TEXTSEARCH-HEADLINE
// - pg_trgm word_similarity: https://www.postgresql.org/docs/current/pgtrgm.html
// - pgvector distance operators: https://github.com/pgvector/pgvector#querying
// - ParadeDB match operators: https://www.paradedb.com/docs/reference/full-text/match.md
// - ParadeDB score: https://www.paradedb.com/docs/reference/full-text/score.md
// - ParadeDB fuzzy: https://www.paradedb.com/docs/reference/full-text/fuzzy.md
// - Neon lakebase_text (<@>, to_bm25query): https://neon.com/docs/extensions/lakebase-text
// - Reciprocal rank fusion: https://plg.uwaterloo.ca/~gvcormac/cormacksigir09-rrf.pdf
import {
  SearchError,
  type Doc,
  type Feature,
  type Filter,
  type HighlightPart,
  type SearchProvider,
  type SearchQuery,
  type SearchResult,
} from '@scribe-ts/core'
import type { Queryable } from '../postgres-store'

/**
 * The SQL strategy of an index (ADR 0003).
 * - `fts`: tsvector and `ts_rank_cd`, with pg_trgm `word_similarity` for typos.
 * - `bm25-paradedb`: the ParadeDB index (`pg_search`) and `pdb.score`.
 * - `bm25-lakebase`: the `fts` match, ranked by the Neon `lakebase_bm25` index (`<@>`).
 * - `vector`: pgvector cosine distance.
 * - `hybrid`: `fts` (or `keyword`) and `vector`, mixed with reciprocal rank fusion.
 */
export type Strategy = 'fts' | 'bm25-paradedb' | 'bm25-lakebase' | 'vector' | 'hybrid'

export interface PostgresIndex {
  /** The table or view, for example `books` or `public.books`. It has a text column `id`. */
  table: string
  strategy: Strategy
  /** The fields of the index. Each field is a column of the table. */
  schema: {
    searchable: readonly string[]
    facets?: readonly string[]
    sortable?: readonly string[]
    /** The pgvector column, for `vector` and `hybrid`. */
    vector?: string
    /**
     * Columns that only a filter of the server uses, for example the `owner` of a policy filter.
     * The search endpoint checks the query of the client without them.
     */
    filterable?: readonly string[]
  }
  /** The keyword strategy of `hybrid`. The default is `fts`. */
  keyword?: 'fts' | 'bm25-paradedb' | 'bm25-lakebase'
  /** The text search configuration of `fts`. The default is `simple` (no stemming). */
  language?: string
  /**
   * A stored tsvector column of the searchable fields (`tsvectorColumnSql`). `fts` uses it,
   * and its GIN index, when the query searches all the searchable fields.
   */
  tsvector?: string
  /**
   * `bm25-lakebase`: the name of the `lakebase_bm25` index on the `tsvector` column, for
   * example `CREATE INDEX books_search_bm25 ON books USING lakebase_bm25 (search)`.
   */
  bm25Index?: string
}

const PLAIN = /^[a-z_][a-z0-9_]*$/

/**
 * The Postgres indexer (plan decision 9): SQL that adds a stored tsvector column of the
 * searchable fields, and a GIN index on it. Postgres updates a generated column on each write,
 * so no trigger is necessary, and bulk updates also keep it up to date.
 */
export function tsvectorColumnSql(options: {
  table: string
  fields: readonly string[]
  column?: string
  language?: string
}): string {
  const column = options.column ?? 'search'
  const language = options.language ?? 'simple'
  const names = [...options.table.split('.'), ...options.fields, column, language]
  if (!names.every(name => PLAIN.test(name)))
    throw new TypeError('tsvectorColumnSql: each name must be a plain lower-case identifier.')
  const weights = ['A', 'B', 'C', 'D']
  const expression = options.fields
    .map(
      (field, i) =>
        `setweight(to_tsvector('${language}'::regconfig, coalesce(${ident(field)}::text, '')), '${weights[Math.min(i, 3)]}')`,
    )
    .join(' || ')
  const bare = options.table.split('.').pop() as string
  return [
    `ALTER TABLE ${table(options.table)} ADD COLUMN IF NOT EXISTS ${ident(column)} tsvector`,
    `  GENERATED ALWAYS AS (${expression}) STORED;`,
    `CREATE INDEX IF NOT EXISTS ${ident(`${bare}_${column}_idx`)} ON ${table(options.table)} USING gin (${ident(column)});`,
  ].join('\n')
}

export interface PostgresSearchOptions {
  pool: Queryable
  indexes: Record<string, PostgresIndex>
}

const NAME = 'postgres'
const FEATURES: Record<Strategy, Feature[]> = {
  fts: ['text', 'facets', 'highlight', 'typo', 'sort', 'filters'],
  'bm25-paradedb': ['text', 'facets', 'highlight', 'typo', 'sort', 'filters'],
  'bm25-lakebase': ['text', 'facets', 'highlight', 'typo', 'sort', 'filters'],
  vector: ['vector', 'facets', 'sort', 'filters'],
  hybrid: ['text', 'facets', 'highlight', 'typo', 'sort', 'filters', 'vector', 'hybrid'],
}
/** pg_trgm `word_similarity` from this value is a typo match. It is the pg_trgm default. */
const TYPO_SIMILARITY = 0.6
/** The RRF constant k of Cormack et al. */
const RRF_K = 60
/** The depth of each ranked list that RRF mixes. */
const RRF_DEPTH = 200
// Markers for ts_headline. They cannot be in a document: they are control characters.
const START = '\u0002'
const STOP = '\u0003'

/** Quotes an identifier. The names come from the index config, not from the client. */
const ident = (name: string) => `"${name.replace(/"/g, '""')}"`
const table = (name: string) => name.split('.').map(ident).join('.')

/** The words of a query: letters and digits, in lower case. */
const words = (q: string) => q.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** The words as one tsquery: all words, the last one as a prefix. */
const prefixed = (terms: string[]) =>
  terms.map((term, i) => (i === terms.length - 1 ? `${term}:*` : term)).join(' & ')

/** Collects the parameters of one statement. `p(value)` gives its placeholder. */
class Params {
  readonly values: unknown[] = []
  p = (value: unknown) => {
    this.values.push(value)
    return `$${this.values.length}`
  }
}

/** A search provider on Postgres tables. The server serves it on `POST /search-results`. */
export function postgresSearch(options: PostgresSearchOptions): SearchProvider {
  const features = [
    ...new Set(Object.values(options.indexes).flatMap(index => FEATURES[index.strategy])),
  ]
  const provider: SearchProvider = {
    name: NAME,
    supports: features,
    async search<T extends Doc = Doc>(name: string, query: SearchQuery) {
      const index = options.indexes[name]
      if (!index)
        throw new SearchError('not-found', `Index ${name} does not exist`, { provider: NAME })
      try {
        return (await run(options.pool, index, query)) as SearchResult<T>
      } catch (caught) {
        if (caught instanceof SearchError) throw caught
        const message = caught instanceof Error ? caught.message : String(caught)
        throw new SearchError('engine', message, { provider: NAME, cause: caught })
      }
    },
    multiSearch: requests => Promise.all(requests.map(r => provider.search(r.index, r.query))),
  }
  return provider
}

/** The SQL of a filter. Each value is a parameter. Each field must be a field of the index. */
function filterSql(filter: Filter, fields: Set<string>, params: Params): string {
  if ('and' in filter)
    return `(${filter.and.map(f => filterSql(f, fields, params)).join(' AND ') || 'true'})`
  if ('or' in filter)
    return `(${filter.or.map(f => filterSql(f, fields, params)).join(' OR ') || 'false'})`
  if ('not' in filter) return `(NOT ${filterSql(filter.not, fields, params)})`
  if (!fields.has(filter.field))
    throw new SearchError('bad-query', `The index has no field ${filter.field}`, { provider: NAME })
  const column = `t.${ident(filter.field)}`
  switch (filter.op) {
    case 'eq':
      return `${column} = ${params.p(filter.value)}`
    case 'neq':
      return `${column} IS DISTINCT FROM ${params.p(filter.value)}`
    case 'in':
      return `${column} = ANY(${params.p(filter.value)})`
    case 'nin':
      return `NOT (${column} = ANY(${params.p(filter.value)}))`
    case 'lt':
      return `${column} < ${params.p(filter.value)}`
    case 'lte':
      return `${column} <= ${params.p(filter.value)}`
    case 'gt':
      return `${column} > ${params.p(filter.value)}`
    case 'gte':
      return `${column} >= ${params.p(filter.value)}`
  }
}

/** The SQL parts of a keyword query on one statement. */
interface Keyword {
  /** True when the row matches each word. */
  match: string
  // The parts below add their parameters only when a statement uses them.
  /** The score of the row. Higher is better. */
  score(): string
  /** The tsquery, for ts_headline. */
  tsquery(): string
  /** The text search configuration, for ts_headline. */
  config(): string
}

/**
 * `fts`: each word must match. A word matches the weighted tsvector of the searchable fields
 * (the last word as a prefix, because the user is still typing). With typos on, a word of four
 * or more letters also matches by pg_trgm `word_similarity`.
 */
function fts(
  index: PostgresIndex,
  fields: string[],
  terms: string[],
  typo: boolean,
  params: Params,
): Keyword {
  const config = `${params.p(index.language ?? 'simple')}::regconfig`
  const weights = ['A', 'B', 'C', 'D']
  const stored = index.tsvector && fields.join() === index.schema.searchable.join()
  const vector = stored
    ? `t.${ident(index.tsvector as string)}`
    : fields
        .map(
          (f, i) =>
            `setweight(to_tsvector(${config}, coalesce(t.${ident(f)}::text, '')), '${weights[Math.min(i, 3)]}')`,
        )
        .join(' || ')
  const text = `concat_ws(' ', ${fields.map(f => `t.${ident(f)}::text`).join(', ')})`
  const tsTerm = (term: string, last: boolean) =>
    `to_tsquery(${config}, ${params.p(last ? `${term}:*` : term)})`
  const match = terms
    .map((term, i) => {
      const exact = `(${vector}) @@ ${tsTerm(term, i === terms.length - 1)}`
      if (!typo || term.length <= 3) return `(${exact})`
      return `(${exact} OR word_similarity(${params.p(term)}, ${text}) >= ${TYPO_SIMILARITY})`
    })
    .join(' AND ')
  const tsquery = () => `to_tsquery(${config}, ${params.p(prefixed(terms))})`
  // ts_rank_cd ranks the exact words. word_similarity orders the typo matches after them.
  const score = () =>
    `(ts_rank_cd(${vector}, ${tsquery()}) + 0.01 * word_similarity(${params.p(terms.join(' '))}, ${text}))`
  return { match, score, tsquery, config: () => config }
}

/**
 * `bm25-paradedb`: each word must match one searchable field (`|||`), with `pdb.fuzzy` for
 * typos and a prefix on the last word. The table needs a ParadeDB index on its id and its
 * searchable fields: `CREATE INDEX ON books USING paradedb (id, title, author)`.
 */
function bm25(
  fields: string[],
  terms: string[],
  typo: boolean,
  params: Params,
  language: string,
): Keyword {
  const match = terms
    .map((term, i) => {
      const last = i === terms.length - 1
      const distance = typo && term.length > 3 ? 1 : 0
      const value = `${params.p(term)}::pdb.fuzzy(${distance}${last ? ', t' : ''})`
      return `(${fields.map(f => `t.${ident(f)} ||| ${value}`).join(' OR ')})`
    })
    .join(' AND ')
  const config = () => `${params.p(language)}::regconfig`
  const tsquery = () => `to_tsquery(${config()}, ${params.p(prefixed(terms))})`
  return { match, score: () => 'pdb.score(t.id)', tsquery, config }
}

/**
 * `bm25-lakebase`: the Neon docs give no prefix or typo matching for `lakebase_bm25`, so the
 * match is the `fts` match. The score is the BM25 score of the index. `<@>` gives a negative
 * score (lower is better), so the score here is its negation.
 */
function lakebase(
  index: PostgresIndex,
  fields: string[],
  terms: string[],
  typo: boolean,
  params: Params,
): Keyword {
  if (!index.tsvector || !index.bm25Index)
    throw new SearchError(
      'unsupported',
      'bm25-lakebase needs the index options tsvector and bm25Index',
      { provider: NAME },
    )
  const base = fts(index, fields, terms, typo, params)
  const column = `t.${ident(index.tsvector)}`
  return {
    ...base,
    score: () =>
      `-(${column} <@> to_bm25query(to_tsvector(${base.config()}, ${params.p(terms.join(' '))}), ${params.p(index.bm25Index)}))`,
  }
}

/** Splits the text of ts_headline into parts at the markers. */
function parts(text: string): HighlightPart[] {
  const result: HighlightPart[] = []
  for (const [n, piece] of text.split(START).entries()) {
    if (n === 0) {
      if (piece) result.push({ text: piece, match: false })
      continue
    }
    const [matched = '', rest = ''] = piece.split(STOP)
    if (matched) result.push({ text: matched, match: true })
    if (rest) result.push({ text: rest, match: false })
  }
  return result
}

async function run(
  pool: Queryable,
  index: PostgresIndex,
  query: SearchQuery,
): Promise<SearchResult> {
  const started = Date.now()
  const supported = FEATURES[index.strategy]
  const vector = query.semantic?.vector
  const terms = words(query.q)
  if (terms.length > 0 && !supported.includes('text')) throw SearchError.unsupported(NAME, 'text')
  if (vector && !supported.includes('vector')) throw SearchError.unsupported(NAME, 'vector')
  if (vector && terms.length > 0 && !supported.includes('hybrid'))
    throw SearchError.unsupported(NAME, 'hybrid')
  if (vector && !index.schema.vector)
    throw new SearchError('unsupported', 'The index has no vector column', { provider: NAME })

  const { searchable, facets = [], sortable = [], filterable = [] } = index.schema
  const known = new Set(['id', ...searchable, ...facets, ...sortable, ...filterable])
  const fields = (query.fields ?? searchable).filter(f => searchable.includes(f))
  const typo = query.typo ?? true
  const page = query.page ?? 1
  const perPage = query.perPage ?? 20
  const keywordStrategy = index.strategy === 'hybrid' ? (index.keyword ?? 'fts') : index.strategy
  const language = index.language ?? 'simple'

  /** The WHERE clause and the score of one statement. */
  const parts_ = (params: Params) => {
    const conditions = query.filter ? [filterSql(query.filter, known, params)] : []
    let keyword: Keyword | null = null
    if (terms.length > 0)
      keyword =
        keywordStrategy === 'bm25-paradedb'
          ? bm25(fields, terms, typo, params, language)
          : keywordStrategy === 'bm25-lakebase'
            ? lakebase(index, fields, terms, typo, params)
            : fts(index, fields, terms, typo, params)
    return { conditions, keyword }
  }
  const where = (conditions: string[]) =>
    conditions.length ? `WHERE ${conditions.join(' AND ')}` : ''
  const from = `${table(index.table)} t`
  const vectorColumn = index.schema.vector ? `t.${ident(index.schema.vector)}` : ''
  // The document leaves out the vector: it is large, and the client does not show it.
  // The document leaves out the stored tsvector too.
  const hidden = [index.schema.vector, index.tsvector].filter((name): name is string => !!name)
  const doc = `to_jsonb(t)${hidden.map(name => ` - '${name.replace(/'/g, "''")}'`).join('')}`

  // 1. The hits of the page.
  const params = new Params()
  const { conditions, keyword } = parts_(params)
  const highlight = query.highlight === false ? [] : (query.highlight ?? fields)
  const headlines = keyword
    ? highlight.map(
        f =>
          `ts_headline(${keyword.config()}, coalesce(t.${ident(f)}::text, ''), ${keyword.tsquery()}, ${params.p(`StartSel=${START}, StopSel=${STOP}, HighlightAll=true`)}) AS ${ident(`_h_${f}`)}`,
      )
    : []
  const order = (score: string) =>
    query.sort?.length
      ? [
          ...query.sort.map(s => `t.${ident(s.field)} ${s.direction === 'desc' ? 'DESC' : 'ASC'}`),
          't.id',
        ].join(', ')
      : score
        ? `${score} DESC, t.id`
        : 't.id'
  let sql: string
  if (vector && keyword) {
    // Hybrid: reciprocal rank fusion of the keyword list and the vector list (ADR 0003).
    const ratio = query.semantic?.ratio ?? 0.5
    const vec = `${vectorColumn} <=> ${params.p(JSON.stringify(vector))}::vector`
    const filter = conditions.length ? `AND ${conditions.join(' AND ')}` : ''
    sql = `WITH kw AS (
        SELECT t.id, row_number() OVER (ORDER BY ${keyword.score()} DESC, t.id) AS r
          FROM ${from} WHERE ${keyword.match} ${filter}
          ORDER BY r LIMIT ${RRF_DEPTH}
      ), vec AS (
        SELECT t.id, row_number() OVER (ORDER BY ${vec}, t.id) AS r
          FROM ${from} ${where(conditions)}
          ORDER BY r LIMIT ${RRF_DEPTH}
      ), fused AS (
        SELECT id, sum(w / (${RRF_K} + r)) AS score FROM (
          SELECT id, r, ${params.p(1 - ratio)}::float8 AS w FROM kw
          UNION ALL SELECT id, r, ${params.p(ratio)}::float8 AS w FROM vec
        ) u GROUP BY id
      )
      SELECT ${doc} AS doc, f.score AS score, count(*) OVER () AS total ${headlines.map(h => `, ${h}`).join('')}
        FROM fused f JOIN ${from} ON t.id = f.id
       ORDER BY ${query.sort?.length ? order('') : 'f.score DESC, t.id'}
       LIMIT ${params.p(perPage)} OFFSET ${params.p((page - 1) * perPage)}`
  } else {
    let score = ''
    const all = [...conditions]
    if (keyword) {
      all.push(keyword.match)
      score = keyword.score()
    } else if (vector)
      score = `(1 - (${vectorColumn} <=> ${params.p(JSON.stringify(vector))}::vector))`
    sql = `SELECT ${doc} AS doc, ${score || 'NULL::float8'} AS score ${headlines.map(h => `, ${h}`).join('')}
             FROM ${from} ${where(all)}
            ORDER BY ${order(score)}
            LIMIT ${params.p(perPage)} OFFSET ${params.p((page - 1) * perPage)}`
  }
  const hits = await pool.query(sql, params.values)

  // 2. The total of the filtered set.
  const countParams = new Params()
  const counted = parts_(countParams)
  const countConditions = [
    ...counted.conditions,
    ...(counted.keyword && !vector ? [counted.keyword.match] : []),
  ]
  let total: number
  if (vector && keyword) total = Number(hits.rows[0]?.['total'] ?? (page === 1 ? 0 : NaN))
  else {
    const { rows } = await pool.query(
      `SELECT count(*) AS n FROM ${from} ${where(countConditions)}`,
      countParams.values,
    )
    total = Number(rows[0]?.['n'] ?? 0)
  }
  if (Number.isNaN(total)) {
    // A page after the last one of a hybrid query: count the fused list on page 1.
    const first = await run(pool, index, { ...query, page: 1, perPage: 1, facets: [] })
    total = first.total
  }

  // 3. The facet counts over the filtered set: one GROUP BY for each facet.
  const facetCounts: SearchResult['facets'] = {}
  for (const facet of query.facets ?? []) {
    const facetParams = new Params()
    const f = parts_(facetParams)
    // A hybrid query ranks the whole filtered set, so its facets count the whole filtered set.
    const conds = [...f.conditions, ...(f.keyword && !vector ? [f.keyword.match] : [])]
    const { rows } = await pool.query(
      `SELECT t.${ident(facet)}::text AS value, count(*) AS count FROM ${from} ${where(conds)}
        GROUP BY 1 ORDER BY 2 DESC, 1`,
      facetParams.values,
    )
    facetCounts[facet] = rows
      .filter(row => row['value'] !== null)
      .map(row => ({ value: String(row['value']), count: Number(row['count']) }))
  }

  return {
    hits: hits.rows.map(row => {
      const document = row['doc'] as Doc
      const highlights: Record<string, HighlightPart[]> = {}
      if (keyword) for (const f of highlight) highlights[f] = parts(String(row[`_h_${f}`] ?? ''))
      return {
        id: String(document.id),
        document: { ...document, id: String(document.id) },
        score: row['score'] === null ? null : Number(row['score']),
        highlights,
        raw: row,
      }
    }),
    total,
    totalExact: true,
    page,
    perPage,
    facets: facetCounts,
    tookMs: Date.now() - started,
    raw: { rows: hits.rows },
  }
}
