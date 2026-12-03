// Scoped search keys (ADR 0002). Web Crypto, so the fake server also runs in the browser.
//
// - Typesense: https://typesense.org/docs/latest/api/api-keys.html#generate-scoped-search-key
// - Meilisearch: https://www.meilisearch.com/docs/learn/security/generate_tenant_token_scratch
// - Algolia: https://www.algolia.com/doc/libraries/sdk/methods/search/generate-secured-api-key
import type { Filter } from '@scribe-ts/core'
import type { FakeTokenConfig, TokenProvider } from './types'

const encoder = new TextEncoder()

async function hmac(key: string, message: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    encoder.encode(key),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(message)))
}

function base64(bytes: Uint8Array): string {
  let binary = ''
  for (const byte of bytes) binary += String.fromCharCode(byte)
  return btoa(binary)
}

const base64Text = (text: string) => base64(encoder.encode(text))
const base64Url = (bytes: Uint8Array) =>
  base64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
const hex = (bytes: Uint8Array) => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')

/** The `eq` terms of a policy filter. A policy filter has only `eq` terms, joined with `and`. */
function terms(filter: Filter): { field: string; value: string | number | boolean }[] {
  if ('and' in filter) return filter.and.flatMap(terms)
  if ('field' in filter && filter.op === 'eq') return [{ field: filter.field, value: filter.value }]
  throw new Error('A policy filter has only eq terms, joined with and.')
}

/** The policy filter in the filter syntax of each engine. */
export function engineFilter(provider: TokenProvider, filter: Filter): string {
  const list = terms(filter)
  if (provider === 'typesense')
    return list
      .map(t => `${t.field}:=${typeof t.value === 'string' ? `\`${t.value}\`` : t.value}`)
      .join(' && ')
  if (provider === 'meilisearch')
    return list.map(t => `${t.field} = ${JSON.stringify(t.value)}`).join(' AND ')
  return list.map(t => `${t.field}:${JSON.stringify(t.value)}`).join(' AND ')
}

/**
 * Mints a scoped key for one user and one index. The caller checks the provider, the index and
 * the policy first. `expiresAt` is in seconds since the epoch.
 */
export async function mintToken(
  config: FakeTokenConfig,
  provider: TokenProvider,
  index: string,
  user: string,
  expiresAt: number,
): Promise<string> {
  const filter = engineFilter(provider, config.filter(user))
  if (provider === 'typesense') {
    const key = config.keys.typesense ?? ''
    const json = JSON.stringify({ filter_by: filter, expires_at: expiresAt })
    const digest = base64(await hmac(key, json))
    return base64Text(`${digest}${key.slice(0, 4)}${json}`)
  }
  if (provider === 'meilisearch') {
    const { key = '', uid = '' } = config.keys.meilisearch ?? {}
    const header = base64Url(encoder.encode(JSON.stringify({ alg: 'HS256', typ: 'JWT' })))
    const payload = base64Url(
      encoder.encode(
        JSON.stringify({ searchRules: { [index]: { filter } }, apiKeyUid: uid, exp: expiresAt }),
      ),
    )
    return `${header}.${payload}.${base64Url(await hmac(key, `${header}.${payload}`))}`
  }
  const key = config.keys.algolia ?? ''
  const query = new URLSearchParams({
    filters: filter,
    validUntil: String(expiresAt),
    restrictIndices: index,
  }).toString()
  return base64Text(`${hex(await hmac(key, query))}${query}`)
}
