import { describe, it, expect } from 'vitest';
import { z } from 'zod';
import { zodToJsonSchema } from './schema.js';

describe('zodToJsonSchema', () => {
  it('converts a simple object schema', () => {
    const schema = z.object({
      name: z.string().describe('The name'),
      age: z.number().describe('The age'),
    });

    const json = zodToJsonSchema(schema);
    expect(json.type).toBe('object');
    expect(json.required).toEqual(['name', 'age']);
    expect((json.properties as Record<string, any>).name).toEqual({
      type: 'string',
      description: 'The name',
    });
    expect((json.properties as Record<string, any>).age).toEqual({
      type: 'number',
      description: 'The age',
    });
  });

  it('handles optional fields', () => {
    const schema = z.object({
      required_field: z.string(),
      optional_field: z.string().optional(),
    });

    const json = zodToJsonSchema(schema);
    expect(json.required).toEqual(['required_field']);
  });

  it('handles default values', () => {
    const schema = z.object({
      field: z.boolean().default(false).describe('A flag'),
    });

    const json = zodToJsonSchema(schema);
    // Fields with defaults are treated as optional
    expect(json.required).toBeUndefined();
  });

  it('handles enum fields', () => {
    const schema = z.object({
      mode: z.enum(['fast', 'slow']).describe('The mode'),
    });

    const json = zodToJsonSchema(schema);
    const modeProp = (json.properties as Record<string, any>).mode;
    expect(modeProp.type).toBe('string');
    expect(modeProp.enum).toEqual(['fast', 'slow']);
  });
});
