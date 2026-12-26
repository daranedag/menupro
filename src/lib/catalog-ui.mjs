export const catalogTypes = {
  gastronomy: { label: 'Carta gastronómica', icon: '🍽️', example: 'Restaurantes, cafeterías y bares', sections: ['Entradas', 'Principales', 'Bebidas'], itemType: 'dish' },
  products: { label: 'Productos', icon: '🛍️', example: 'Tiendas, artesanía y comercio', sections: ['Destacados', 'Productos'], itemType: 'product' },
  services: { label: 'Servicios', icon: '📅', example: 'Profesionales, estética y talleres', sections: ['Servicios principales', 'Otros servicios'], itemType: 'service' },
  mixed: { label: 'Mixto', icon: '📚', example: 'Combina platos, productos y servicios', sections: ['Productos', 'Servicios'], itemType: 'product' },
};
export const itemLabels = { dish: 'Plato', product: 'Producto', service: 'Servicio' };
export const priceModes = { fixed: 'Fijo', from: 'Desde', free: 'Gratuito', quote: 'Consultar' };
export function catalogPrice(item, amount = item.price) {
  if (item.priceMode === 'free') return 'Gratis';
  if (item.priceMode === 'quote' || amount == null) return 'Consultar';
  const value = new Intl.NumberFormat('es-CL', { style: 'currency', currency: 'CLP', maximumFractionDigits: 0 }).format(Number(amount));
  return item.priceMode === 'from' ? 'Desde ' + value : value;
}
export function allowedItemTypes(type) {
  return type === 'mixed' ? Object.keys(itemLabels) : [catalogTypes[type]?.itemType ?? 'dish'];
}
export function contactPayload(value) {
  if (value.mode !== 'custom') return { mode: value.mode };
  return { mode: 'custom', ...Object.fromEntries(['phone','url','label'].filter(k => value[k]?.trim()).map(k => [k,value[k].trim()])) };
}
