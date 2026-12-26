import test from 'node:test';
import assert from 'node:assert/strict';
import { allowedItemTypes, catalogPrice, contactPayload } from '../src/lib/catalog-ui.mjs';

test('catalog types constrain item choices while mixed includes all',()=>{
  assert.deepEqual(allowedItemTypes('products'),['product']);
  assert.deepEqual(allowedItemTypes('services'),['service']);
  assert.deepEqual(allowedItemTypes('gastronomy'),['dish']);
  assert.deepEqual(allowedItemTypes('mixed'),['dish','product','service']);
});
test('price labels distinguish zero, amount, free and quote',()=>{
  assert.equal(catalogPrice({priceMode:'free',price:null}),'Gratis');
  assert.equal(catalogPrice({priceMode:'quote',price:null}),'Consultar');
  assert.equal(catalogPrice({priceMode:'fixed',price:0}),'$0');
  assert.match(catalogPrice({priceMode:'from',price:1500}),/^Desde /);
});
test('contact payload strips stale fields from inheritance and disabled modes',()=>{
  assert.deepEqual(contactPayload({mode:'inherit',phone:'+56912345678'}),{mode:'inherit'});
  assert.deepEqual(contactPayload({mode:'disabled',url:'https://example.com'}),{mode:'disabled'});
  assert.deepEqual(contactPayload({mode:'custom',phone:' +56912345678 ',url:'',label:''}),{mode:'custom',phone:'+56912345678'});
});
