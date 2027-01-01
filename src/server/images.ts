import 'server-only';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { businessSession, readJson, type BusinessClient } from './business';
import { check, HttpError, respond } from './http';
import { publicImageUrl, imageWithinSource } from '@/lib/image-library.mjs';
import { encryptImageKey, decryptImageKey, listImageKit } from './image-provider.mjs';
import { cloudinaryBase, normalizeFolder, providerCredentials, sourceFingerprint, createUpload, verifyTicket, verifyProviderAsset, listCloudinary, providerUsage, MAX_UPLOAD_BYTES, IMAGE_MIME } from './image-adapters.mjs';
import { enforceRequestLimit } from './security';

const columns = 'id,business_id,provider,name,base_url,folder';
const sourceSchema = z.object({ provider: z.enum(['imagekit','cloudinary','public']), name: z.string().trim().min(1).max(100),
  baseUrl: z.string().max(2048).optional(), folder: z.string().trim().max(500).regex(/^\/(?:[^\u0000-\u001f])*$/).default('/'),
  privateKey: z.string().trim().max(500).optional(), publicKey: z.string().trim().max(500).optional(),
  cloudName: z.string().regex(/^[a-z0-9_-]{1,100}$/).optional(), apiKey: z.string().trim().max(100).optional(), apiSecret: z.string().trim().max(200).optional(),
}).strict();

function invalid(error: unknown): never { throw new HttpError(error instanceof Error ? error.message : 'No se pudo consultar el servidor de imágenes.'); }
function credentials(source: any) {
  if (!source.encrypted_key) throw new HttpError('Vuelve a guardar las credenciales del proveedor.');
  try { return providerCredentials(decryptImageKey(source.encrypted_key,source.business_id),source.provider); }
  catch { throw new HttpError('Vuelve a guardar las credenciales del proveedor.'); }
}
function safeSource(source: any) {
  if(!source) return null;
  const {encrypted_key,...safe}=source; return safe;
}
// Best-effort, credential-free operational telemetry. Do not let diagnostics
// change the outcome of the tenant's actual provider request.
async function recordHealth(client:BusinessClient,source:any,status:'verified'|'error'|'manual',operation:'connect'|'catalog'|'usage'|'upload'){
  try {
    await client.database.rpc('menupro_record_image_health',{
      p_source_id:source.id,p_connection_hash:createHash('sha256').update(source.encrypted_key??'').digest('hex'),
      p_status:status,p_operation:operation,
    });
  } catch { /* Diagnostics are optional. */ }
}
async function register(client:BusinessClient,source:any,asset:{name:string,url:string,externalId?:string}) {
  const result=await client.database.rpc('menupro_register_verified_image',{
    p_source_id:source.id,p_url:asset.url,p_name:asset.name,p_provider:source.provider,p_base_url:source.base_url,p_folder:source.folder,
    p_connection_hash:createHash('sha256').update(source.encrypted_key ?? '').digest('hex'),p_external_id:asset.externalId ?? null,
  });
  check(result.error); return result.data;
}

export async function handleImagesApi(request: Request, path: string[], client: BusinessClient) {
  if (path[0] !== 'images') return null;
  const context = await businessSession(client);
  if (context.is_admin) throw new HttpError('Esta cuenta usa el panel de administración.',403);
  const access=await client.database.rpc('menupro_has_image_access',{p_business_id:context.business_id}); check(access.error);
  const eligible=access.data===true, manager=['owner','manager'].includes(context.business_role);
  const actor=(await client.auth.getCurrentUser()).data.user?.id;
  if(!actor) throw new HttpError('Debes iniciar sesión.',401);
  const method=request.method, route=path.join('/');
  const sourceResult=await client.database.from('menupro_image_sources').select(columns+',encrypted_key').eq('business_id',context.business_id).maybeSingle();
  check(sourceResult.error); const source=sourceResult.data;
  const ready=/^[a-f0-9]{64}$/i.test(process.env.MENUPRO_IMAGE_ENCRYPTION_KEY || '');
  let configuredUpload=false;
  if(ready && source?.provider && source.provider!=='public'){
    try { const c=credentials(source); configuredUpload=source.provider==='cloudinary'||!!c.publicKey; } catch {}
  }
  if(route==='images'&&method==='GET') return respond({
    eligible,canManage:eligible&&manager,canDisconnect:manager,source:safeSource(source),imagekitReady:ready,
    dashboardUrl:source?.provider==='imagekit'?'https://imagekit.io/dashboard':source?.provider==='cloudinary'?'https://console.cloudinary.com/':null,
    capabilities:{browse:eligible&&!!source&&source.provider!=='public',upload:eligible&&configuredUpload&&(source?.provider!=='cloudinary'||manager),usage:eligible&&manager&&!!source&&source.provider!=='public',
      manualLink:eligible&&!!source,maxUploadBytes:MAX_UPLOAD_BYTES,providerEnforcesSize:source?.provider==='imagekit'},
  });
  if(route==='images/source'&&method==='DELETE'){
    if(!manager) throw new HttpError('Solo el propietario o un encargado puede desconectar el servidor.',403);
    const result=await client.database.from('menupro_image_sources').delete().eq('business_id',context.business_id); check(result.error); return respond(null);
  }
  // Existing references are readable after expiration; no new registration.
  if(route==='images/assets'&&method==='GET'){
    const offset=z.coerce.number().int().min(0).max(100000).parse(new URL(request.url).searchParams.get('offset')??0);
    const result=await client.database.from('menupro_image_assets').select('id,name,url,original_url,delivery_provider,delivery_base_url,external_id,created_at')
      .eq('business_id',context.business_id).order('created_at',{ascending:false}).range(offset,offset+47);
    check(result.error);return respond({images:result.data,nextOffset:result.data?.length===48?offset+48:null});
  }
  if(!eligible) throw new HttpError('La biblioteca de imágenes requiere una demo activa o un período pagado vigente.',403);
  if(route==='images/source'&&method==='PUT'){
    if(!manager) throw new HttpError('Solo el propietario o un encargado puede conectar el servidor.',403);
    await enforceRequestLimit(request,'image_provider_connect',20);
    const input=sourceSchema.parse(await readJson(request));
    let baseUrl:string,folder=input.folder.replace(/\/+$/,'')||'/',encryptedKey:string|null=null;
    try {
      if(input.provider==='public'){
        baseUrl=publicImageUrl(input.baseUrl??'').replace(/\/$/,'');
      }else if(input.provider==='imagekit'){
        baseUrl=publicImageUrl(input.baseUrl??'').replace(/\/$/,'');
        const old=source?.provider==='imagekit'&&!input.privateKey?credentials(source):null;
        const privateKey=input.privateKey??old?.privateKey,publicKey=input.publicKey??old?.publicKey??null;
        if(!privateKey||!/^private_[\w+=/-]+$/.test(privateKey)||publicKey&&!/^public_[\w+=/-]+$/.test(publicKey)) throw new Error('Ingresa claves válidas de ImageKit.');
        if(publicKey) folder=normalizeFolder(folder);
        await listImageKit({privateKey,baseUrl,folder,offset:0});
        encryptedKey=encryptImageKey(JSON.stringify({privateKey,publicKey}),context.business_id);
      }else{
        folder=normalizeFolder(folder);
        const old=source?.provider==='cloudinary'&&!input.apiSecret?credentials(source):null;
        const creds=providerCredentials(JSON.stringify({cloudName:input.cloudName??old?.cloudName,apiKey:input.apiKey??old?.apiKey,apiSecret:input.apiSecret??old?.apiSecret}),'cloudinary');
        baseUrl=cloudinaryBase(creds.cloudName);
        if(input.baseUrl&&publicImageUrl(input.baseUrl).replace(/\/$/,'')!==baseUrl) throw new Error('La dirección debe coincidir con tu cloud name.');
        await listCloudinary({creds,baseUrl,folder,cursor:undefined});
        encryptedKey=encryptImageKey(JSON.stringify(creds),context.business_id);
      }
    }catch(error){invalid(error);}
    const values={provider:input.provider,name:input.name,base_url:baseUrl,folder,encrypted_key:encryptedKey};
    // Check the new connection before replacing the current one and avoid losing
    // a concurrent switch/disconnect while a provider request is in progress.
    const saved=await client.transaction(async db=>{
      const current=await db.from('menupro_image_sources').select(columns+',encrypted_key').eq('business_id',context.business_id).forUpdate().maybeSingle();
      check(current.error);
      if((source?sourceFingerprint(source):null)!==(current.data?sourceFingerprint(current.data):null)) throw new HttpError('La conexión cambió. Vuelve a intentarlo.',409);
      const result=current.data?await db.from('menupro_image_sources').update(values).eq('id',current.data.id).select(columns).single()
        :await db.from('menupro_image_sources').insert([{...values,business_id:context.business_id}]).select(columns).single();
      check(result.error);return result.data;
    });
    await recordHealth(client,{...saved,encrypted_key:encryptedKey},input.provider==='public'?'manual':'verified','connect');
    return respond(saved);
  }
  if(!source) throw new HttpError('Conecta primero tu servidor de imágenes.');
  if(route==='images/catalog'&&method==='GET'){
    if(source.provider==='public') throw new HttpError('Este origen solo admite enlaces manuales.');
    await enforceRequestLimit(request,'image_provider_catalog',120);
    const params=new URL(request.url).searchParams;
    try {
      const creds=credentials(source);
      const catalog=source.provider==='imagekit'
        ?await listImageKit({privateKey:creds.privateKey,baseUrl:source.base_url,folder:source.folder,offset:z.coerce.number().int().min(0).max(100000).parse(params.get('offset')??0)})
        :await listCloudinary({creds,baseUrl:source.base_url,folder:source.folder,cursor:z.string().max(500).optional().parse(params.get('cursor')??undefined)});
      await recordHealth(client,source,'verified','catalog');return respond(catalog);
    }catch(error){if(!(error instanceof z.ZodError))await recordHealth(client,source,'error','catalog');invalid(error);}
  }
  if(route==='images/usage'&&method==='GET'){
    if(!manager) throw new HttpError('Solo el propietario o encargado puede consultar el uso.',403);
    if(source.provider==='public') return respond({supported:false});
    await enforceRequestLimit(request,'image_provider_usage',30);
    try{const usage=await providerUsage(source,credentials(source));await recordHealth(client,source,'verified','usage');return respond({supported:true,...usage});}
    catch(error){await recordHealth(client,source,'error','usage');invalid(error);}
  }
  if(route==='images/upload/authorize'&&method==='POST'){
    await enforceRequestLimit(request,'image_upload',30,actor);
    const input=z.object({name:z.string().trim().min(1).max(255),mime:z.string().refine(v=>IMAGE_MIME.includes(v)),size:z.number().int().positive().max(MAX_UPLOAD_BYTES)}).strict().parse(await readJson(request));
    if(source.provider==='public') throw new HttpError('Este origen no ofrece carga directa.');
    // Cloudinary signed uploads do not impose the application's byte limit
    // before storage; reserve this capability for account managers for now.
    if(source.provider==='cloudinary'&&!manager) throw new HttpError('La carga de Cloudinary está reservada al propietario o encargado.',403);
    try{return respond(createUpload(source,credentials(source),actor,input));}catch(error){invalid(error);}
  }
  if(route==='images/upload/complete'&&method==='POST'){
    await enforceRequestLimit(request,'image_upload_complete',60,actor);
    const input=z.object({ticket:z.string().max(4096),externalId:z.string().min(1).max(500)}).strict().parse(await readJson(request));
    if(source.provider==='cloudinary'&&!manager) throw new HttpError('La carga de Cloudinary está reservada al propietario o encargado.',403);
    let asset, ticket;
    try {
      ticket=verifyTicket(input.ticket,{actor,business:context.business_id,source:sourceFingerprint(source),provider:source.provider});
    }catch(error){invalid(error);}
    try {
      asset=await verifyProviderAsset({source,creds:credentials(source),externalId:input.externalId,ticket});
      await recordHealth(client,source,'verified','upload');
    }catch(error){await recordHealth(client,source,'error','upload');invalid(error);}
    return respond(await register(client,source,asset),201);
  }
  if(route==='images/assets'&&method==='POST'){
    await enforceRequestLimit(request,'image_register',120,actor);
    const input=z.object({url:z.string().max(2048),name:z.string().trim().min(1).max(255),externalId:z.string().min(1).max(500).optional()}).strict().parse(await readJson(request));
    let asset;
    try {
      const url=imageWithinSource(input.url,source.base_url);
      // Legacy clients and manual links supply a URL; browse clients may
      // additionally verify the provider's asset ID.
      if(input.externalId&&source.provider!=='public'){
        asset=await verifyProviderAsset({source,creds:credentials(source),externalId:input.externalId,ticket:undefined});
        if(asset.url!==url) throw new Error('El enlace no coincide con la imagen del proveedor.');
      }else asset={url,name:input.name};
    }catch(error){invalid(error);}
    return respond(await register(client,source,asset),201);
  }
  throw new HttpError('Ruta no encontrada.',404);
}
