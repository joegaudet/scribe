// The demo backend on Neon (demo/neon, ADR 0014). The Function URL comes from
// `neon functions get scribe` after the deploy.
// VITE_SCRIBE_DEMO_URL points a local build at a local server of demo/neon.
export const FUNCTION_URL =
  (import.meta.env['VITE_SCRIBE_DEMO_URL'] as string | undefined) ??
  'https://br-restless-surf-bdngs3z7-scribe.compute.c-8.us-east-2.aws.neon.tech'
export const DATA_API_URL =
  'https://ep-small-hall-bdafvy7p.apirest.c-8.us-east-2.aws.neon.tech/neondb/rest/v1'
/** The model of the book vectors (demo/neon/README.md). The browser embeds a query with it. */
export const MODEL = 'Xenova/all-MiniLM-L6-v2'
export const TRANSFORMERS = 'https://cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1'
