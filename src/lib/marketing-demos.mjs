import { solutionBySlug } from './marketing.mjs';

const disabled = { mode: 'disabled' };
const simulated = (...kinds) => ({ mode: 'custom', demoKinds: kinds });
const item = (id, name, description, attributes) => ({ id, name, description, isActive: true, isVisible: true, priceMode: 'fixed', effectiveContact: disabled, ...attributes });
const section = (id, name, items) => ({ id, name, items });

const sections = {
  gastronomy: [section('cafe','Café y desayuno',[
    item('filtrado','Café filtrado','Café de especialidad preparado al momento.',{itemType:'dish',price:2900,isVegetarian:true}),
    item('tostadas','Tostadas de campo','Pan de masa madre, palta y tomates asados.',{itemType:'dish',price:5900,isVegetarian:true}),
  ]),section('dulces','Dulces',[
    item('tarta','Tarta de temporada','Porción de tarta con fruta de estación.',{itemType:'dish',price:3500,isVegetarian:true}),
    item('roll','Roll de canela','Masa suave y canela.',{itemType:'dish',price:3200,isActive:false}),
  ])],
  products: [section('ceramica','Cerámica artesanal',[
    item('taza','Taza de cerámica','Esmalte natural, elaborada a mano.',{itemType:'product',price:12900,unit:'300 ml',sku:'TR-01',effectiveContact:simulated('whatsapp'),longDescription:'Cada pieza presenta pequeñas variaciones de color y textura.'}),
    item('cuenco','Cuenco artesanal','Pieza utilitaria de gres.',{itemType:'product',price:16000,unit:'Unidad',isActive:false}),
  ]),section('hogar','Aromas para el hogar',[
    item('vela','Vela de soja','Aroma de bosque y cedro.',{itemType:'product',price:8500,unit:'180 g',effectiveContact:simulated('whatsapp','external')}),
  ])],
  services: [section('bienestar','Bienestar',[
    item('sesion','Sesión de relajación','Una pausa guiada adaptada a tus necesidades.',{itemType:'service',price:25000,priceMode:'from',durationMinutes:60,serviceModality:'in_person',effectiveContact:simulated('external','whatsapp')}),
    item('asesoria','Asesoría inicial','Conoce las modalidades de atención.',{itemType:'service',priceMode:'free',durationMinutes:20,serviceModality:'remote',effectiveContact:simulated('whatsapp')}),
  ]),section('personalizado','Atención a medida',[
    item('atencion','Atención personalizada','Consulta las opciones disponibles.',{itemType:'service',priceMode:'quote',serviceModality:'hybrid',effectiveContact:simulated('external')}),
  ])],
  mixed: [section('tienda','Tienda',[
    item('kit','Kit de cultivo','Semillas y herramientas para comenzar.',{itemType:'product',price:14900,unit:'Kit',effectiveContact:simulated('whatsapp')}),
  ]),section('talleres','Talleres y asesorías',[
    item('huerto','Taller de huerto','Aprende a cultivar en espacios pequeños.',{itemType:'service',price:18000,priceMode:'from',durationMinutes:90,serviceModality:'in_person',effectiveContact:simulated('external')}),
    item('plantas','Asesoría de plantas','Orientación personalizada.',{itemType:'service',priceMode:'quote',serviceModality:'remote',effectiveContact:simulated('whatsapp')}),
  ]),section('cafeteria','Cafetería',[
    item('infusion','Infusión de hierbas','Mezcla de hierbas de temporada.',{itemType:'dish',price:2500,isVegetarian:true}),
  ])],
};

export function marketingDemo(slug) {
  const solution = solutionBySlug(slug);
  if (!solution) return null;
  return { solution, restaurant: { name: solution.example, no_physical_location: true, theme: { colors: { primary: solution.color } } }, menu: { name: solution.catalog, catalogType: solution.type, description: 'Catálogo de ejemplo. Los nombres, precios y disponibilidad son ficticios.', contact: disabled, effectiveContact: simulated('whatsapp'), sections: sections[solution.type] } };
}

export function demoContactLinks(contact) {
  return (contact?.demoKinds ?? []).filter(kind => ['whatsapp','external'].includes(kind)).map(kind => ({ kind, label: kind === 'whatsapp' ? 'WhatsApp' : 'Abrir enlace de ejemplo' }));
}
