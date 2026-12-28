import test from 'node:test';
import assert from 'node:assert/strict';
import { buildCatalogPdf } from '../src/lib/catalog-pdf.mjs';
test('PDF uses all price modes and type-specific details, excludes hidden items, paginates long content',async()=>{
  const menu={name:'Catalogo de prueba',catalogType:'mixed',sections:[{name:'Oferta',items:[
    {id:'1',name:'Producto',price:1000,priceMode:'fixed',itemType:'product',sku:'A123'},
    {id:'2',name:'Servicio',priceMode:'from',price:5000,itemType:'service',durationMinutes:30},
    {id:'3',name:'Asesoria',priceMode:'free',price:null,itemType:'service'},
    {id:'4',name:'Personalizado',priceMode:'quote',price:null,itemType:'product',isActive:false},
    {id:'5',name:'NUNCA_IMPRIMIR',price:1,isVisible:false},
    {id:'6',name:'Largo',price:100,itemType:'product',description:'Contenido detallado y descripción larga. '.repeat(170)},
  ]}]};
  const doc=await buildCatalogPdf(menu,{restaurantName:'Negocio de prueba'});
  const pdf=doc.output();
  assert.ok(pdf.startsWith('%PDF'));
  assert.ok(doc.getNumberOfPages()>1);
  for(const value of ['Desde','Gratis','Consultar','A123','30 min','Agotado','Negocio de prueba'])assert.ok(pdf.includes(value),value);
  assert.ok(!pdf.includes('NUNCA_IMPRIMIR'));
});
