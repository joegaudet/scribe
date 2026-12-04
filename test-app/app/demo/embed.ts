// The vector of a query, in the browser, with the model of the book vectors. The model (about
// 23 MB) loads on the first call only, so the page stays small until a visitor asks for it.
// https://huggingface.co/docs/transformers.js
import { MODEL, TRANSFORMERS } from './config.ts'

type Extractor = (
  text: string,
  options: { pooling: 'mean'; normalize: boolean },
) => Promise<{ data: Float32Array }>
interface Transformers {
  pipeline(task: 'feature-extraction', model: string, options: { dtype: 'q8' }): Promise<Extractor>
}

let extractor: Promise<Extractor> | undefined

export async function embed(text: string): Promise<number[]> {
  extractor ??= (import(/* @vite-ignore */ TRANSFORMERS) as Promise<Transformers>).then(module =>
    module.pipeline('feature-extraction', MODEL, { dtype: 'q8' }),
  )
  const output = await (await extractor)(text, { pooling: 'mean', normalize: true })
  return Array.from(output.data)
}
