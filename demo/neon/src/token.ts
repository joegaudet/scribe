// Short ES256 tokens for anonymous Data API calls of the demo page (ADR 0014).
//
// The Data API needs a JWT on each request. A token with no `role` claim runs as the
// `anonymous` role, which may only read the book catalog and run `scribe_search`:
// https://neon.com/docs/data-api/access-control
// https://neon.com/docs/data-api/custom-authentication-providers
import { createPrivateKey, sign, type webcrypto } from 'node:crypto'

const base64url = (value: string | Buffer) => Buffer.from(value).toString('base64url')

interface PrivateJwk extends webcrypto.JsonWebKey {
  kid: string
}

/** A public key of the JWKS. */
export type PublicJwk = Omit<PrivateJwk, 'd'> & { alg: 'ES256'; use: 'sig' }

/** The JWKS of the signing key, with only its public part. */
export function publicJwks(privateJwk: string): { keys: PublicJwk[] } {
  // An EC public key is the private key without its `d` field.
  const { d: _private, ...pub } = JSON.parse(privateJwk) as PrivateJwk
  return { keys: [{ ...pub, alg: 'ES256', use: 'sig' }] }
}

/** A signed JWT with no `role` claim. `now` is in milliseconds. */
export function anonymousToken(
  privateJwk: string,
  options: { audience: string; now?: number; seconds?: number },
): { token: string; expiresAt: string } {
  const jwk = JSON.parse(privateJwk) as PrivateJwk
  const iat = Math.floor((options.now ?? Date.now()) / 1000)
  const exp = iat + (options.seconds ?? 600)
  const header = base64url(JSON.stringify({ alg: 'ES256', typ: 'JWT', kid: jwk.kid }))
  const payload = base64url(
    JSON.stringify({ sub: 'demo-visitor', aud: options.audience, iat, exp }),
  )
  const signature = sign('sha256', Buffer.from(`${header}.${payload}`), {
    key: createPrivateKey({ key: jwk, format: 'jwk' }),
    dsaEncoding: 'ieee-p1363',
  })
  return {
    token: `${header}.${payload}.${base64url(signature)}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  }
}
