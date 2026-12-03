import type { JsonSchema } from '@scribe-ts/protocol'

/** One problem of a value against a schema: the JSON pointer below the arguments, and why. */
export interface SchemaProblem {
  path: string
  detail: string
}

/**
 * A small JSON Schema check for the fake server: `type`, `properties`, `required`,
 * `minLength`, `maxLength`, `enum`, `minimum` and `maximum`. The real servers use a full
 * validator (Ajv, json_schemer, jsonschema, opis).
 */
export function checkSchema(schema: JsonSchema, value: unknown, path = ''): SchemaProblem[] {
  const problems: SchemaProblem[] = []
  const type = schema['type']
  if (type === 'object') {
    if (!value || typeof value !== 'object' || Array.isArray(value))
      return [{ path, detail: 'must be an object' }]
    const record = value as Record<string, unknown>
    for (const name of (schema['required'] as string[] | undefined) ?? [])
      if (record[name] === undefined)
        problems.push({ path: `${path}/${name}`, detail: 'is required' })
    const properties = (schema['properties'] as Record<string, JsonSchema> | undefined) ?? {}
    for (const [name, sub] of Object.entries(properties))
      if (record[name] !== undefined)
        problems.push(...checkSchema(sub, record[name], `${path}/${name}`))
    return problems
  }
  if (type === 'string') {
    if (typeof value !== 'string') return [{ path, detail: 'must be a string' }]
    const min = schema['minLength'] as number | undefined
    const max = schema['maxLength'] as number | undefined
    if (min !== undefined && value.length < min)
      problems.push({ path, detail: `must have ${min} or more characters` })
    if (max !== undefined && value.length > max)
      problems.push({ path, detail: `must have ${max} or fewer characters` })
  }
  if (type === 'number' || type === 'integer') {
    if (typeof value !== 'number' || (type === 'integer' && !Number.isInteger(value)))
      return [{ path, detail: `must be an ${type === 'integer' ? 'integer' : 'number'}` }]
    const min = schema['minimum'] as number | undefined
    const max = schema['maximum'] as number | undefined
    if (min !== undefined && value < min) problems.push({ path, detail: `must be ${min} or more` })
    if (max !== undefined && value > max) problems.push({ path, detail: `must be ${max} or less` })
  }
  if (type === 'boolean' && typeof value !== 'boolean')
    return [{ path, detail: 'must be a boolean' }]
  const choices = schema['enum'] as unknown[] | undefined
  if (choices && !choices.includes(value))
    problems.push({ path, detail: 'must be one of the listed values' })
  return problems
}
