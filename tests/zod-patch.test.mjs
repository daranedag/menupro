import test from 'node:test';
import assert from 'node:assert/strict';
import { z } from 'zod';
import { parsePatch } from '../src/lib/catalog-schema.mjs';

const editor = z.object({
  name: z.string().trim().min(1),
  description: z.string().default(''),
  showCallToAction: z.boolean().default(true),
  discount: z.number().min(0).max(100).default(0),
  isVegetarian: z.boolean().default(false),
  isSpicy: z.boolean().default(false),
  order_index: z.number().int().min(0).default(0),
  tags: z.array(z.string()).default([]),
  price: z.number().nullable().optional(),
  image: z.string().nullable().optional(),
});

test('Zod 4 PATCH preserves omitted fields while creation keeps the defaults', () => {
  assert.deepEqual(parsePatch(editor, { name: ' Nuevo nombre ' }), {name: 'Nuevo nombre'});
  assert.deepEqual(parsePatch(editor, {}), {});
  assert.deepEqual(editor.parse({ name: 'Nuevo' }), {
    name:'Nuevo',description:'',showCallToAction:true,discount:0,isVegetarian:false,isSpicy:false,order_index:0,tags:[],
  });
});
test('PATCH preserves explicit false, zero, empty values and null without applying other defaults', () => {
  const explicit = {description:'',showCallToAction:false,discount:0,order_index:0,tags:[],price:null,image:null};
  assert.deepEqual(parsePatch(editor, explicit), explicit);
});
test('PATCH keeps field validation and strips unknown keys', () => {
  assert.deepEqual(parsePatch(editor, {name:'  válido  ',unknown:'ignored'}), {name:'válido'});
  for (const value of [{name:''},{discount:101},{order_index:-1}, {tags:[1]}, null, []]) {
    assert.throws(() => parsePatch(editor, value), z.ZodError);
  }
});
