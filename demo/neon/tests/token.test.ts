import { createPublicKey, generateKeyPairSync, verify } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { anonymousToken, publicJwks } from '../src/token.ts'

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
const jwk = JSON.stringify({ ...privateKey.export({ format: 'jwk' }), kid: 'demo-1' })
const part = (token: string, i: number) =>
  JSON.parse(Buffer.from(token.split('.')[i] as string, 'base64url').toString()) as Record<
    string,
    unknown
  >

describe('the anonymous Data API token', () => {
  it('is an ES256 JWT with no role claim, an audience and a short life', () => {
    const { token, expiresAt } = anonymousToken(jwk, {
      now: 1_000_000,
      audience: 'scribe-demo',
      seconds: 600,
    })
    expect(part(token, 0)).toEqual({ alg: 'ES256', typ: 'JWT', kid: 'demo-1' })
    expect(part(token, 1)).toEqual({
      sub: 'demo-visitor',
      aud: 'scribe-demo',
      iat: 1000,
      exp: 1600,
    })
    expect(expiresAt).toBe(new Date(1_600_000).toISOString())
  })

  it('has a signature that the public key of the JWKS verifies', () => {
    const { token } = anonymousToken(jwk, { audience: 'scribe-demo' })
    const [key] = publicJwks(jwk).keys
    const [header, payload, signature] = token.split('.') as [string, string, string]
    const ok = verify(
      'sha256',
      Buffer.from(`${header}.${payload}`),
      { key: createPublicKey({ key: key as never, format: 'jwk' }), dsaEncoding: 'ieee-p1363' },
      Buffer.from(signature, 'base64url'),
    )
    expect(ok).toBe(true)
  })

  it('gives only the public part of the key in the JWKS', () => {
    const [key] = publicJwks(jwk).keys
    expect(key).toMatchObject({ kty: 'EC', crv: 'P-256', kid: 'demo-1', alg: 'ES256', use: 'sig' })
    expect(key).not.toHaveProperty('d')
  })
})
