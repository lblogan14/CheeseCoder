import type { z } from 'zod';

/**
 * Convert a Zod object schema to JSON Schema format.
 * This is a simplified conversion that handles the common cases
 * used by tool input schemas.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function zodToJsonSchema(schema: z.ZodObject<any>): Record<string, unknown> {
  const shape = schema.shape;
  const properties: Record<string, Record<string, unknown>> = {};
  const required: string[] = [];

  for (const [key, value] of Object.entries(shape)) {
    const zodType = value as z.ZodTypeAny;
    const prop = zodTypeToJsonSchema(zodType);
    properties[key] = prop;

    // Check if field is required (not optional, not having a default)
    if (!isOptional(zodType)) {
      required.push(key);
    }
  }

  return {
    type: 'object',
    properties,
    ...(required.length > 0 ? { required } : {}),
  };
}

function zodTypeToJsonSchema(zodType: z.ZodTypeAny): Record<string, unknown> {
  const description = zodType.description;
  const base: Record<string, unknown> = {};
  if (description) base['description'] = description;

  // Unwrap optionals and defaults
  const inner = unwrap(zodType);
  const typeName = inner._def?.typeName as string | undefined;

  switch (typeName) {
    case 'ZodString':
      return { ...base, type: 'string' };
    case 'ZodNumber':
      return { ...base, type: 'number' };
    case 'ZodBoolean':
      return { ...base, type: 'boolean' };
    case 'ZodArray':
      return {
        ...base,
        type: 'array',
        items: zodTypeToJsonSchema(inner._def.type),
      };
    case 'ZodEnum':
      return { ...base, type: 'string', enum: inner._def.values };
    case 'ZodLiteral':
      return { ...base, const: inner._def.value };
    case 'ZodObject':
      return { ...base, ...zodToJsonSchema(inner as z.ZodObject<z.ZodRawShape>) };
    default:
      return { ...base, type: 'string' };
  }
}

function unwrap(zodType: z.ZodTypeAny): z.ZodTypeAny {
  const typeName = zodType._def?.typeName as string | undefined;
  if (typeName === 'ZodOptional' || typeName === 'ZodNullable') {
    return unwrap(zodType._def.innerType);
  }
  if (typeName === 'ZodDefault') {
    return unwrap(zodType._def.innerType);
  }
  return zodType;
}

function isOptional(zodType: z.ZodTypeAny): boolean {
  const typeName = zodType._def?.typeName as string | undefined;
  if (typeName === 'ZodOptional' || typeName === 'ZodNullable') return true;
  if (typeName === 'ZodDefault') return true;
  return false;
}
