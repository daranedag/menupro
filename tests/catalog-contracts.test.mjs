import test from 'node:test';
import assert from 'node:assert/strict';
import { contactSchema, validateItemState, gallerySchema } from '../src/lib/catalog-schema.mjs';
import { toMenu, toDish } from '../src/lib/menu.mjs';
import { createDatabase } from '../src/lib/neon-database.mjs';
import { providerImageUrl } from '../src/lib/provider-image-loader.mjs';

test('contact accepts explicit inherit, disable and safe custom actions only',()=>{
  for(const value of [{mode:'inherit'},{mode:'disabled'},{mode:'custom',phone:'+56912345678'},
    {mode:'custom',url:'https://example.com/book?service=1'}]) assert.ok(contactSchema.safeParse(value).success);
  for(const value of [{mode:'custom'},{mode:'custom',url:'javascript:alert(1)'},{mode:'custom',url:'http://example.com'},
    {mode:'custom',url:'https://x:y@example.com'},{mode:'custom',url:'not a url'},{mode:'inherit',phone:'+56912345678'}]) assert.ok(!contactSchema.safeParse(value).success);
});
test('item price and attributes validate the merged state, not only PATCH fields',()=>{
  assert.deepEqual(validateItemState({price:0}),[]);
  assert.deepEqual(validateItemState({price_mode:'quote',price:null,item_type:'service',duration_minutes:30}),[]);
  assert.ok(validateItemState({price:0},{price_mode:'quote',price:null}).length);
  assert.ok(validateItemState({price_mode:'free',price:null,discount:10}).length);
  assert.ok(validateItemState({item_type:'product',price:100,calories:20}).length);
  assert.ok(validateItemState({item_type:'service',price:100,sku:'x'}).length);
  assert.deepEqual(validateItemState({price:'1200',item_type:'product',sku:'AB'}),[]);
  assert.ok(validateItemState({}).length);
});
test('ordered gallery validates five distinct assets and private/public DTOs preserve null prices',()=>{
  const ids=Array.from({length:6},(_,i)=>'00000000-0000-4000-8000-00000000000'+i);
  assert.ok(gallerySchema.safeParse(ids.slice(0,5)).success);
  assert.ok(!gallerySchema.safeParse(ids).success);
  assert.ok(!gallerySchema.safeParse([ids[0],ids[0]]).success);
  const item=toDish({price:null,price_mode:'quote',item_type:'service',visible:true,available:false,images:[
    {position:1,url:'b',asset:{delivery_provider:'imagekit',delivery_base_url:'https://ik.imagekit.io/shop'}},
    {position:0,url:'a',delivery_provider:'public'}]});
  assert.equal(item.price,null);assert.equal(item.priceMode,'quote');assert.equal(item.status,'unavailable');
  assert.equal(item.images[0].url,'a');assert.equal(item.images[1].deliveryProvider,'imagekit');
  const menu=toMenu({catalog_type:'mixed',contact:{mode:'inherit'},establishment:{contact:{mode:'custom',phone:'+56912345678'}},
    sections:[{items:[{price:100,contact:{mode:'inherit'}},{price:0,contact:{mode:'disabled'}}]}]});
  assert.equal(menu.effectiveContact.phone,'+56912345678');assert.equal(menu.sections[0].items[0].effectiveContact.phone,'+56912345678');
  assert.equal(menu.sections[0].items[1].effectiveContact.mode,'disabled');
});
test('SQL adapter nests galleries and asset delivery metadata, with parameterized contact and row locks',()=>{
  const db=createDatabase(async()=>({rows:[]}));
  const q=db.from('menupro_menus').select('id,sections:menupro_menu_sections(id,items:menupro_menu_items(id,images:menupro_item_images(position,asset:menupro_image_assets(delivery_provider))))').compile();
  assert.match(q.text,/menupro_item_images/); assert.match(q.text,/menupro_image_assets/);
  const write=db.from('menupro_menu_items').update({contact:{mode:'disabled'}}).eq('id','item').compile();
  assert.equal(write.values[1],'{"mode":"disabled"}');
  assert.match(db.from('menupro_menu_items').select('id').eq('id','item').forUpdate().compile().text,/FOR UPDATE OF t$/);
});
test('delivery uses the historical provider and never rewrites manual URLs or unrelated hosts',()=>{
  const imagekit={url:'https://ik.imagekit.io/shop/a.jpg',delivery_provider:'imagekit',delivery_base_url:'https://ik.imagekit.io/shop'};
  assert.equal(providerImageUrl(imagekit,{width:320,quality:75}),'https://ik.imagekit.io/shop/tr:w-320,q-75,f-auto/a.jpg');
  const cloudinary={url:'https://res.cloudinary.com/shop/image/upload/v2/a.jpg',delivery_provider:'cloudinary',delivery_base_url:'https://res.cloudinary.com/shop/image/upload'};
  assert.equal(providerImageUrl(cloudinary,{width:320,quality:75}),'https://res.cloudinary.com/shop/image/upload/f_auto,q_75,w_320,c_limit/v2/a.jpg');
  assert.equal(providerImageUrl({...imagekit,delivery_base_url:'https://example.com'}),imagekit.url);
  assert.equal(providerImageUrl({url:'https://example.com/image.jpg'}),'https://example.com/image.jpg');
  assert.equal(providerImageUrl({url:'javascript:alert(1)'}),'');
});
