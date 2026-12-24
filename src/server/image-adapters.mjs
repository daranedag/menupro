import { imageWithinSource } from '../lib/image-library.mjs';
import { createHash, createHmac, randomUUID, timingSafeEqual } from 'node:crypto';

export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;
export const IMAGE_MIME = ['image/jpeg','image/png','image/webp','image/avif'];
const formats = {'image/jpeg':'jpg','image/png':'png','image/webp':'webp','image/avif':'avif'};
const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
const hmac = (secret, value) => createHmac('sha256',secret).update(value).digest('base64url');

export function normalizeFolder(value) {
  const clean = value.replace(/\/+$/,'') || '/';
  if (!/^\/(?:[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*)?$/.test(clean)) throw new Error('Usa una carpeta sin espacios ni rutas relativas.');
  return clean;
}
export function providerCredentials(value, provider) {
  if (provider === 'imagekit' && value.startsWith('private_')) return {privateKey:value,publicKey:null};
  try {
    const data = JSON.parse(value);
    if (provider === 'imagekit' && /^private_[\w+=/-]+$/.test(data.privateKey) &&
       (data.publicKey == null || /^public_[\w+=/-]+$/.test(data.publicKey))) return data;
    if (provider === 'cloudinary' && /^[a-z0-9_-]{1,100}$/.test(data.cloudName) &&
       /^[A-Za-z0-9_-]{1,100}$/.test(data.apiKey) && /^[A-Za-z0-9_-]{1,200}$/.test(data.apiSecret)) return data;
  } catch {}
  throw new Error('Vuelve a guardar las credenciales del proveedor.');
}
export function cloudinaryBase(cloudName) {
  if (!/^[a-z0-9_-]{1,100}$/.test(cloudName)) throw new Error('Cloud name inválido.');
  return 'https://res.cloudinary.com/'+cloudName+'/image/upload';
}
export function sourceFingerprint(source) {
  return createHash('sha256').update(JSON.stringify([source.id,source.business_id,source.provider,source.base_url,source.folder,source.encrypted_key])).digest('hex');
}
function ticketKey() {
  const value=process.env.MENUPRO_IMAGE_ENCRYPTION_KEY || '';
  if(!/^[a-f0-9]{64}$/i.test(value)) throw new Error('Las cargas aún no están habilitadas.');
  return createHmac('sha256',Buffer.from(value,'hex')).update('menupro-upload-ticket-v1').digest();
}
export function signTicket(data) {
  const payload=encode(data);
  return payload+'.'+hmac(ticketKey(),payload);
}
export function verifyTicket(ticket, expected, now=Math.floor(Date.now()/1000)) {
  const [payload,signature,...rest]=ticket.split('.');
  if(!payload||!signature||rest.length) throw new Error('Autorización de carga inválida.');
  const sig=Buffer.from(signature), correct=Buffer.from(hmac(ticketKey(),payload));
  if(sig.length!==correct.length||!timingSafeEqual(sig,correct)) throw new Error('Autorización de carga inválida.');
  const data=JSON.parse(Buffer.from(payload,'base64url').toString('utf8'));
  if(!Number.isInteger(data.exp)||data.exp<=now||Object.entries(expected).some(([k,v])=>data[k]!==v)) throw new Error('La autorización de carga expiró o la conexión cambió.');
  return data;
}
export function createUpload(source, creds, actor, input, now=Math.floor(Date.now()/1000)) {
  if(!IMAGE_MIME.includes(input.mime)||!Number.isInteger(input.size)||input.size<1||input.size>MAX_UPLOAD_BYTES) throw new Error('Selecciona una imagen JPG, PNG, WebP o AVIF de hasta 5 MB.');
  const folder=normalizeFolder(source.folder);
  const filename='menupro-'+randomUUID()+'.'+formats[input.mime];
  const expectedPath=(folder==='/'?'':folder)+'/'+filename;
  const fields={};
  let uploadUrl, expectedId;
  if(source.provider==='imagekit') {
    if(!creds.publicKey) throw new Error('Agrega la clave pública de ImageKit para habilitar cargas.');
    const claims={fileName:filename,folder,useUniqueFileName:false,overwriteFile:false,isPrivateFile:false,
      checks:'"file.mime" IN ["'+input.mime+'"] AND "file.size" <= '+MAX_UPLOAD_BYTES};
    const unsigned=encode({alg:'HS256',typ:'JWT',kid:creds.publicKey})+'.'+encode({...claims,iat:now,exp:now+180});
    Object.assign(fields,Object.fromEntries(Object.entries(claims).map(([k,v])=>[k,String(v)])),{token:unsigned+'.'+hmac(creds.privateKey,unsigned)});
    uploadUrl='https://upload.imagekit.io/api/v2/files/upload';
  } else if(source.provider==='cloudinary') {
    expectedId=expectedPath.slice(1,expectedPath.lastIndexOf('.'));
    const params={allowed_formats:input.mime==='image/jpeg'?'jpg,jpeg':formats[input.mime],overwrite:'false',public_id:expectedId,timestamp:String(now)};
    const message=Object.keys(params).sort().map(k=>k+'='+params[k]).join('&');
    Object.assign(fields,params,{api_key:creds.apiKey,signature:createHash('sha256').update(message+creds.apiSecret).digest('hex')});
    uploadUrl='https://api.cloudinary.com/v1_1/'+creds.cloudName+'/image/upload';
  } else throw new Error('Este proveedor no admite carga directa.');
  return {uploadUrl,fields,expiresAt:now+(source.provider==='cloudinary'?3600:180),maxBytes:MAX_UPLOAD_BYTES,
    ticket:signTicket({actor,business:source.business_id,source:sourceFingerprint(source),provider:source.provider,
      expectedPath,expectedId,mime:input.mime,exp:now+1800})};
}

async function providerJson(url, auth, fetcher=fetch) {
  let response;
  try { response=await fetcher(url,{headers:{Authorization:'Basic '+Buffer.from(auth).toString('base64')},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)}); }
  catch { throw new Error('No se pudo contactar al proveedor de imágenes.'); }
  if(!response.ok) {
    if([401,403].includes(response.status)) throw new Error('El proveedor rechazó las credenciales o sus permisos.');
    if([420,429].includes(response.status)) throw new Error('Se alcanzó el límite de consultas del proveedor.');
    if(response.status===404) throw new Error('El proveedor no encontró el recurso solicitado.');
    throw new Error('El proveedor no pudo completar la operación.');
  }
  try { return await response.json(); } catch { throw new Error('Respuesta inesperada del proveedor.'); }
}
function cloudApi(creds, path) { return new URL('https://api.cloudinary.com/v1_1/'+creds.cloudName+'/'+path); }
export async function listCloudinary({creds,baseUrl,folder,cursor},fetcher=fetch) {
  const url=cloudApi(creds,'resources/image/upload');
  url.searchParams.set('max_results','48');
  if(folder!=='/') url.searchParams.set('prefix',folder.slice(1)+'/');
  if(cursor) url.searchParams.set('next_cursor',cursor);
  const data=await providerJson(url,creds.apiKey+':'+creds.apiSecret,fetcher);
  if(!Array.isArray(data.resources)) throw new Error('Respuesta inesperada de Cloudinary.');
  const images=data.resources.flatMap(r=>{
    if (r.access_control?.length || (r.type && r.type!=='upload')) return [];
    try { return [{externalId:r.public_id,name:String(r.public_id).split('/').pop(),url:imageWithinSource(r.secure_url,baseUrl)}]; } catch { return []; }
  });
  return {images,nextOffset:null,nextCursor:typeof data.next_cursor==='string'?data.next_cursor:null};
}
export async function verifyProviderAsset({source,creds,externalId,ticket},fetcher=fetch) {
  let row,url,name,size,mime;
  if(source.provider==='imagekit'){
    if(!/^[a-zA-Z0-9_-]{1,200}$/.test(externalId)) throw new Error('Identificador de imagen inválido.');
    row=await providerJson(new URL('https://api.imagekit.io/v1/files/'+encodeURIComponent(externalId)+'/details'),creds.privateKey+':',fetcher);
    if(row.fileId!==externalId||row.fileType!=='image'||row.isPrivateFile!==false) throw new Error('La imagen debe ser pública y válida.');
    if(ticket && row.filePath!==ticket.expectedPath) throw new Error('La imagen no corresponde a la carga autorizada.');
    if(source.folder!=='/' && !String(row.filePath).startsWith(source.folder+'/')) throw new Error('La imagen no pertenece a la carpeta conectada.');
    url=row.url; name=row.name; size=row.size; mime=row.mime;
  } else if(source.provider==='cloudinary'){
    if(!/^[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(externalId)) throw new Error('Identificador de imagen inválido.');
    if(ticket && externalId!==ticket.expectedId) throw new Error('La imagen no corresponde a la carga autorizada.');
    if(source.folder!=='/' && !externalId.startsWith(source.folder.slice(1)+'/')) throw new Error('La imagen no pertenece a la carpeta conectada.');
    const path=externalId.split('/').map(encodeURIComponent).join('%2F');
    row=await providerJson(cloudApi(creds,'resources/image/upload/'+path),creds.apiKey+':'+creds.apiSecret,fetcher);
    if(row.public_id!==externalId||row.resource_type!=='image'||row.type!=='upload'||row.access_control?.length) throw new Error('La imagen debe ser pública y válida.');
    url=row.secure_url; name=externalId.split('/').pop()+'.'+row.format; size=row.bytes; mime='image/'+(row.format==='jpg'?'jpeg':row.format);
  } else throw new Error('Este proveedor no permite verificar un identificador de imagen.');
  if(ticket && (!IMAGE_MIME.includes(mime)||mime!==ticket.mime||!Number.isInteger(size)||size<1||size>MAX_UPLOAD_BYTES)) throw new Error('La imagen cargada no cumple el formato o tamaño permitido.');
  return {externalId,name:String(name).slice(0,255),url:imageWithinSource(url,source.base_url)};
}
export async function providerUsage(source,creds,fetcher=fetch) {
  if(source.provider==='imagekit'){
    const end=new Date(), start=new Date(Date.UTC(end.getUTCFullYear(),end.getUTCMonth(),1));
    if(start.toISOString().slice(0,10)===end.toISOString().slice(0,10)) start.setUTCDate(start.getUTCDate()-1);
    const url=new URL('https://api.imagekit.io/v1/accounts/usage');
    url.search=new URLSearchParams({startDate:start.toISOString().slice(0,10),endDate:end.toISOString().slice(0,10)}).toString();
    const data=await providerJson(url,creds.privateKey+':',fetcher);
    return {period:{start:url.searchParams.get('startDate'),end:url.searchParams.get('endDate')},storageBytes:finite(data.mediaLibraryStorageBytes),bandwidthBytes:finite(data.bandwidthBytes),quota:null};
  }
  if(source.provider==='cloudinary'){
    const data=await providerJson(cloudApi(creds,'usage'),creds.apiKey+':'+creds.apiSecret,fetcher);
    const metric=value=>({usage:finite(value?.usage),limit:finite(value?.limit)});
    return {storage:metric(data.storage),bandwidth:metric(data.bandwidth),credits:metric(data.credits),quota:null};
  }
  return {supported:false};
}
const finite=value=>typeof value==='number'&&Number.isFinite(value)&&value>=0?value:null;

