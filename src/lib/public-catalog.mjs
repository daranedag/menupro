import { getVisibleMenu, getDishStatus } from './menu.mjs';
import { providerImageUrl } from './provider-image-loader.mjs';

export const catalogVocabulary = {
  gastronomy: { singular: 'plato', plural: 'platos', search: 'Buscar platos…' },
  products: { singular: 'producto', plural: 'productos', search: 'Buscar productos…' },
  services: { singular: 'servicio', plural: 'servicios', search: 'Buscar servicios…' },
  mixed: { singular: 'ítem', plural: 'ítems', search: 'Buscar en el catálogo…' },
};
export const serviceModalities = { in_person: 'Presencial', remote: 'Remoto', hybrid: 'Híbrido' };
export const availabilityLabel = item => item.itemType === 'product' ? 'Agotado' : 'No disponible';
const normalize = value => String(value ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
export function filterCatalog(menu, {query='',type='all',availableOnly=false,vegetarianOnly=false}={}) {
  const tokens=normalize(query).split(/\s+/).filter(Boolean);
  const visible=getVisibleMenu(menu);
  return visible.sections.map(section=>({...section,items:section.items.filter(item=>{
    const haystack=normalize([section.name,item.name,item.description,item.longDescription,item.brand,item.sku,item.unit,...(item.tags??[]).map(t=>t.label)].join(' '));
    return (type==='all'||(item.itemType??'dish')===type) && (!availableOnly||getDishStatus(item)==='available') && (!vegetarianOnly||item.isVegetarian) && tokens.every(token=>haystack.includes(token));
  })})).filter(section=>section.items.length);
}
export function safeExternalUrl(value) {
  try { const url=new URL(value); return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password ? url.href : ''; } catch { return ''; }
}
export function contactLinks(contact,{legacy=false}={}) {
  if(contact?.mode!=='custom')return [];
  const links=[];
  let digits=String(contact.phone??'').replace(/[^0-9]/g,'');
  if(/^9\d{8}$/.test(digits)) digits='56'+digits;
  if(/^[1-9]\d{6,14}$/.test(digits)) links.push(legacy?{kind:'phone',label:'Llamar',url:'tel:+'+digits}:{kind:'whatsapp',label:'WhatsApp',url:'https://wa.me/'+digits});
  const url=safeExternalUrl(contact.url);
  if(url)links.push({kind:'external',label:legacy?'Hacer un pedido':contact.label||'Más información',url});
  return links;
}
export function itemImages(item) {
  const images=(item.images?.length?item.images:item.image?[{url:item.image}]:[]).slice(0,5);
  return images.filter(asset=>safeExternalUrl(asset.url??asset.image_url??asset.image));
}
export function imageDelivery(asset, widths=[160,320,640,960]) {
  const original=safeExternalUrl(asset?.url??asset?.image_url??asset?.image);
  if(!original)return {original:'',src:'',srcSet:undefined};
  const variants=widths.map(width=>[providerImageUrl(asset,{width,quality:80}),width]);
  const src=variants[Math.floor(variants.length/2)][0]||original;
  const unique=new Set(variants.map(([url])=>url));
  return {original,src,srcSet:unique.size>1?variants.map(([url,width])=>url+' '+width+'w').join(', '):undefined};
}
export function itemDetails(item) {
  if(item.itemType==='product')return [item.brand,item.unit,item.sku&&'SKU '+item.sku].filter(Boolean);
  if(item.itemType==='service')return [item.durationMinutes&&item.durationMinutes+' min',serviceModalities[item.serviceModality]].filter(Boolean);
  return [item.calories!=null&&item.calories+' cal',item.prepTime!=null&&item.prepTime+' min',item.isVegetarian&&'Vegetariano',item.isSpicy&&'Picante'].filter(Boolean);
}
export function publicDescription(value,fallback) {
  return (String(value??'').trim()||String(fallback??'').trim()).replace(/\s+/g,' ').slice(0,160);
}
function luminance(hex){
  const values=hex.match(/[\da-f]{2}/gi).map(v=>parseInt(v,16)/255).map(v=>v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);
  return values[0]*0.2126+values[1]*0.7152+values[2]*0.0722;
}
export function catalogTheme(theme) {
  const primary=/^#[a-f\d]{6}$/i.test(theme?.colors?.primary??'')?theme.colors.primary:'#234d3c';
  const dark=theme?.mode==='dark';
  return {'--menu-primary':primary,'--menu-on-primary':luminance(primary)>0.179?'#000000':'#ffffff',
    ...(theme?.font?.fontFamily?{fontFamily:theme.font.fontFamily}:{}),
    ...(dark?{'--menu-text':'#e5e7eb','--menu-muted':'#adb5b0','--menu-line':'#343e38','--menu-bg':'#161a18','--menu-canvas':'#0f1211',colorScheme:'dark'}:{colorScheme:'light'})};
}
