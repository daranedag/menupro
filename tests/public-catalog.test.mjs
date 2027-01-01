import test from 'node:test';
import assert from 'node:assert/strict';
import {filterCatalog,contactLinks,itemImages,imageDelivery,itemDetails,catalogTheme,publicDescription} from '../src/lib/public-catalog.mjs';
const menu={catalogType:'mixed',sections:[
  {id:'a',name:'Cafetería',items:[
    {id:'1',name:'Café de grano',itemType:'dish',isVegetarian:true,tags:[{label:'Especial'}]},
    {id:'2',name:'Tazón azul',itemType:'product',brand:'Sur',sku:'MP-10',isActive:false},
    {id:'3',name:'Secreto',itemType:'service',isVisible:false},
  ]},
  {id:'b',name:'Reservas',items:[{id:'4',name:'Sesión remota',itemType:'service',durationMinutes:30,serviceModality:'remote'}]},
  {id:'c',name:'Ocultos',isVisible:false,items:[{id:'5',name:'Oculto'}]},
]};
const ids=sections=>sections.flatMap(s=>s.items.map(i=>i.id));
test('public catalog filters preserve order and exclude hidden content before search',()=>{
  assert.deepEqual(ids(filterCatalog(menu)),['1','2','4']);
  assert.deepEqual(ids(filterCatalog(menu,{query:'cafe especial'})),['1']);
  assert.deepEqual(ids(filterCatalog(menu,{query:'mp-10'})),['2']);
  assert.deepEqual(ids(filterCatalog(menu,{type:'product',availableOnly:true})),[]);
  assert.deepEqual(ids(filterCatalog(menu,{vegetarianOnly:true})),['1']);
  assert.deepEqual(ids(filterCatalog(menu,{query:'secreto'})),[]);
  assert.deepEqual(ids(filterCatalog(menu,{type:'service',query:'remota'})),['4']);
});
test('contact respects disabled mode, safe destinations and legacy calling',()=>{
  assert.deepEqual(contactLinks({mode:'disabled',phone:'+56912345678'}),[]);
  assert.deepEqual(contactLinks({mode:'custom',phone:'+56912345678',url:'javascript:alert(1)'}),[{kind:'whatsapp',label:'WhatsApp',url:'https://wa.me/56912345678'}]);
  assert.equal(contactLinks({mode:'custom',phone:'912345678'},{legacy:true})[0].url,'tel:+56912345678');
  assert.deepEqual(contactLinks({mode:'custom',url:'https://secret@evil.example/'}),[]);
  assert.equal(contactLinks({mode:'custom',url:'https://example.com/book',label:'Agendar'})[0].label,'Agendar');
});
test('provider responsive sources use the historical asset snapshot, manual URLs stay unchanged',()=>{
  const asset={url:'https://ik.imagekit.io/business/photo.jpg',deliveryProvider:'imagekit',deliveryBaseUrl:'https://ik.imagekit.io/business'};
  const delivery=imageDelivery(asset);
  assert.match(delivery.src,/tr:w-640/);
  assert.match(delivery.srcSet,/160w/);
  assert.match(delivery.srcSet,/960w/);
  const original=imageDelivery({url:'https://example.com/photo.jpg'});
  assert.equal(original.src,'https://example.com/photo.jpg');
  assert.equal(original.srcSet,undefined);
  assert.deepEqual(itemImages({images:[{url:'javascript:x'},{url:'https://example.com/cover.jpg'}]}),[{url:'https://example.com/cover.jpg'}]);
});
test('type-specific details and contrast for customer-chosen colors',()=>{
  assert.deepEqual(itemDetails({itemType:'service',durationMinutes:30,serviceModality:'remote'}),['30 min','Remoto']);
  assert.deepEqual(itemDetails({itemType:'product',sku:'ABC',unit:'Caja'}),['Caja','SKU ABC']);
  assert.equal(catalogTheme({colors:{primary:'#ffffff'}})['--menu-on-primary'],'#000000');
  assert.equal(catalogTheme({colors:{primary:'#234d3c'}})['--menu-on-primary'],'#ffffff');
  assert.equal(publicDescription('  Hola\n mundo  '),'Hola mundo');
});
