import { z } from 'zod';

// Zod 4 applies defaults even inside optional fields. PATCH must not turn an
// omitted field into a write (e.g. reset discounts, descriptions or ordering).
// Keep the create schema's validation and transforms, but only return keys that
// the caller explicitly supplied in the JSON object.
/**
 * @template {import('zod').ZodObject} S
 * @param {S} schema
 * @param {unknown} input
 * @returns {Partial<import('zod').output<S>>}
 */
export function parsePatch(schema, input) {
  const parsed = schema.partial().parse(input);
  return Object.fromEntries(Object.entries(parsed).filter(([key]) => Object.hasOwn(input, key)));
}

export const contactSchema = z.discriminatedUnion('mode', [
  z.object({ mode: z.literal('inherit') }).strict(),
  z.object({ mode: z.literal('disabled') }).strict(),
  z.object({ mode: z.literal('custom'),
    phone: z.string().regex(/^\+[1-9][0-9]{6,14}$/).optional(),
    url: z.string().max(2048).url().refine(value => {
      try {
        const u = new URL(value);
        return u.protocol === 'https:' && !u.username && !u.password && !/[\\\s]/.test(value);
      } catch { return false; }
    }, 'Usa un enlace HTTPS sin credenciales.').optional(),
    label: z.string().trim().min(1).max(100).optional(),
  }).strict(),
]).superRefine((value, ctx) => {
  if (value.mode === 'custom' && !value.phone && !value.url) ctx.addIssue({ code: 'custom', message: 'Configura un teléfono o enlace.' });
});

export const establishmentFields = {
  business_type: z.enum(['gastronomy','products','services','mixed','other']).optional(),
  industry: z.string().trim().min(1).max(100).nullable().optional(),
  contact: contactSchema.optional(),
};
export const catalogFields = {
  catalogType: z.enum(['gastronomy','products','services','mixed']).optional(),
  contact: contactSchema.optional(),
};
export const gallerySchema = z.array(z.string().uuid()).max(5).refine(ids => new Set(ids).size === ids.length, 'Selecciona imágenes distintas.');
export const itemFields = {
  itemType: z.enum(['dish','product','service']).optional(),
  priceMode: z.enum(['fixed','from','free','quote']).optional(),
  price: z.number().finite().min(0).max(99999999).nullable().optional(),
  contact: contactSchema.optional(),
  sku: z.string().trim().min(1).max(100).nullable().optional(),
  brand: z.string().trim().min(1).max(150).nullable().optional(),
  unit: z.string().trim().min(1).max(100).nullable().optional(),
  durationMinutes: z.number().int().positive().max(2147483647).nullable().optional(),
  serviceModality: z.enum(['in_person','remote','hybrid']).nullable().optional(),
  status: z.enum(['available','unavailable','hidden']).optional(),
  imageAssetIds: gallerySchema.optional(),
};

// Validate the effective item, not just PATCH fields, so a partial price update
// cannot accidentally turn "consultar" into zero or leave incompatible attributes.
export function validateItemState(data, previous = {}) {
  const state = { item_type: 'dish', price_mode: 'fixed', price: null, discount: 0, ...previous, ...data };
  const issues = [];
  if (['fixed','from'].includes(state.price_mode)) {
    if (state.price === null || state.price === undefined || !Number.isFinite(Number(state.price)) || Number(state.price) < 0)
      issues.push('Ingresa un precio válido.');
  } else if (state.price !== null || Number(state.discount) !== 0) issues.push('Gratuito y consultar no admiten monto ni descuento.');
  if (state.item_type !== 'product' && [state.sku,state.brand,state.unit].some(v => v != null)) issues.push('SKU, marca y unidad son atributos de productos.');
  if (state.item_type !== 'service' && [state.duration_minutes,state.service_modality].some(v => v != null)) issues.push('Duración y modalidad son atributos de servicios.');
  if (state.item_type !== 'dish' && (state.calories != null || state.prep_time != null || state.is_vegetarian || state.is_spicy)) issues.push('Los atributos gastronómicos requieren un plato.');
  return issues;
}
