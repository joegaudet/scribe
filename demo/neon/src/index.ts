// The entry of the Neon Function. Neon gives `DATABASE_URL`.
import pg from 'pg'
import { createApp } from './app.ts'

const pool = new pg.Pool({ connectionString: process.env['DATABASE_URL'], max: 5 })

// DEMO_JWK is the private ES256 key of the Data API tokens, as a JWK with a `kid`.
export default createApp(pool, { jwk: process.env['DEMO_JWK'] })
