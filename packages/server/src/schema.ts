import { Ajv2020, type ErrorObject as AjvError, type ValidateFunction } from 'ajv/dist/2020.js'
import type { ErrorObject, JsonSchema } from '@scribe-ts/protocol'
import { errorObject } from './errors'

const ajv = new Ajv2020({ allErrors: true, strict: false })
const cache = new WeakMap<JsonSchema, ValidateFunction>()

/** The pointer below `/data/attributes/arguments` of one Ajv error. */
function path(error: AjvError): string {
  const missing = (error.params as { missingProperty?: string }).missingProperty
  return missing ? `${error.instancePath}/${missing}` : error.instancePath
}

/** Checks the arguments of a run against the JSON Schema of the command (ADR 0011). */
export function checkArguments(schema: JsonSchema, args: unknown): ErrorObject[] {
  let validate = cache.get(schema)
  if (!validate) cache.set(schema, (validate = ajv.compile(schema)))
  if (validate(args)) return []
  return (validate.errors ?? []).map(error =>
    errorObject(422, 'invalid-arguments', 'Invalid argument', {
      detail: `${path(error).slice(1) || 'arguments'} ${error.message ?? 'is not valid'}`,
      source: { pointer: `/data/attributes/arguments${path(error)}` },
    }),
  )
}
