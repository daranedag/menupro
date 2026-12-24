// Provider delivery URL builder. No network, private key, or Vercel optimization.
// The asset snapshot (not the current source) is authoritative.
import { imageWithinSource } from './image-library.mjs';
export function providerImageUrl(asset, {width=640,quality=80}={}) {
  const original=asset?.url ?? asset?.image_url ?? asset?.image;
  let parsed;
  try { parsed=new URL(original); if(!['http:','https:'].includes(parsed.protocol)||parsed.username||parsed.password) return ''; }
  catch { return ''; }
  const provider=asset.deliveryProvider??asset.delivery_provider;
  const base=asset.deliveryBaseUrl??asset.delivery_base_url;
  if(!base||!['imagekit','cloudinary'].includes(provider)) return original;
  const w=Math.max(64,Math.min(2400,Math.round(Number(width)||640)));
  const q=Math.max(20,Math.min(95,Math.round(Number(quality)||80)));
  try {
    const normalized=imageWithinSource(original,base), root=new URL(base);
    const prefix=root.href.replace(/\/$/,'')+'/';
    const path=normalized.slice(prefix.length);
    if(!path||path.match(/%2f|%5c|%2e/i)) return original;
    if(provider==='imagekit') return prefix+'tr:w-'+w+',q-'+q+',f-auto/'+path;
    if(root.origin!=='https://res.cloudinary.com'||!/^\/[a-z0-9_-]+\/image\/upload\/?$/.test(root.pathname)) return original;
    return prefix+'f_auto,q_'+q+',w_'+w+',c_limit/'+path;
  }catch{return original;}
}
