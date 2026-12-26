'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { api } from '@/api/client';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Input, Card } from '@/components/ui';
import { providerImageUrl } from '@/lib/provider-image-loader.mjs';
import DashboardLayout from '@/layouts/DashboardLayout';

const providers={imagekit:'ImageKit',cloudinary:'Cloudinary',public:'Servidor público / CDN'};
export function ImagePicker({onSelect,allowLegacyLink=false}) {
  const {user}=useAuth();
  return <Picker key={user?.businessId} onSelect={onSelect} allowLegacyLink={allowLegacyLink}/>;
}
function Picker({onSelect,allowLegacyLink}){
  const [state,setState]=useState(null),[images,setImages]=useState([]),[page,setPage]=useState(null),[kind,setKind]=useState('assets');
  const [path,setPath]=useState(''),[search,setSearch]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false);
  const [progress,setProgress]=useState(null),[pending,setPending]=useState(null),[message,setMessage]=useState('');
  useEffect(()=>{let active=true;api.get('/api/images').then(({data})=>{if(active)setState(data);}).catch(e=>{if(active)setError(e.message);});return()=>{active=false;};},[]);
  async function load(source,next={}){
    setBusy(true);setError('');setKind(source);setLoaded(false);setImages([]);setPage(null);setSearch('');
    try{const {data}=await api.get('/api/images/'+source,{params:next});setImages(data.images);setPage(data.nextCursor?{cursor:data.nextCursor}:data.nextOffset!=null?{offset:data.nextOffset}:null);setLoaded(true);}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function choose(image){
    setBusy(true);setError('');setMessage('');
    try{const asset=image.id?image:(await api.post('/api/images/assets',{name:image.name,url:image.url,...(image.externalId?{externalId:image.externalId}:{})})).data;onSelect?.(asset);setMessage('Imagen registrada en tu biblioteca.');}
    catch(e){setError(e.message);}finally{setBusy(false);}
  }
  async function complete(ticket,externalId){
    const {data}=await api.post('/api/images/upload/complete',{ticket,externalId});setPending(null);onSelect?.(data);setMessage('Imagen cargada y registrada.');setImages(p=>kind==='assets'?[data,...p.filter(i=>i.id!==data.id)]:p);
  }
  async function upload(file){
    if(!file)return;setError('');setMessage('');
    const max=state.capabilities.maxUploadBytes;
    if(!['image/jpeg','image/png','image/webp','image/avif'].includes(file.type)||file.size<1||file.size>max){setError('Selecciona una imagen JPG, PNG, WebP o AVIF de hasta '+max/1048576+' MB.');return;}
    setBusy(true);setProgress(0);
    try{
      const {data}=await api.post('/api/images/upload/authorize',{name:file.name,mime:file.type,size:file.size});
      const payload=new FormData();for(const [key,value] of Object.entries(data.fields))payload.append(key,String(value));payload.append('file',file);
      const externalId=await new Promise((resolve,reject)=>{
        const xhr=new XMLHttpRequest();xhr.open('POST',data.uploadUrl);xhr.timeout=120000;
        xhr.upload.onprogress=e=>{if(e.lengthComputable)setProgress(Math.round(e.loaded/e.total*100));};
        xhr.onerror=xhr.ontimeout=()=>reject(new Error('No se pudo cargar la imagen en tu proveedor. Revisa tu conexión y el espacio disponible.'));
        xhr.onload=()=>{try{const result=JSON.parse(xhr.responseText);const id=result.fileId||result.public_id;if(xhr.status<200||xhr.status>=300||!id)throw new Error();resolve(id);}catch{reject(new Error('El proveedor rechazó la carga. Revisa las credenciales, el formato o el espacio disponible.'));}};
        xhr.send(payload);
      });
      setPending({ticket:data.ticket,externalId});await complete(data.ticket,externalId);
    }catch(e){setError(e.message);}finally{setBusy(false);setProgress(null);}
  }
  return <section aria-label="Biblioteca de imágenes" className="space-y-4 rounded-xl border border-line p-4">
    <div><h3 className="font-semibold text-ink">Biblioteca de imágenes</h3><p className="mt-1 text-sm text-muted">Las fotos se alojan en tu cuenta externa.</p></div>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{message&&<p role="status" className="text-sm text-ink">{message}</p>}
    {!state&&!error&&<p role="status" className="text-sm text-muted">Cargando conexión…</p>}
    {state&&!state.eligible&&<p className="text-sm text-muted">La biblioteca requiere una demo activa o una suscripción vigente. <Link href="/app/dashboard/billing" className="underline">Ver suscripción</Link></p>}
    {state?.eligible&&<>
      {!state.source?<p className="text-sm text-muted"><Link href="/app/dashboard/images" className="underline">Conecta tu proveedor</Link> para cargar o agregar imágenes.</p>:<p className="text-sm text-muted">{state.source.name} · {providers[state.source.provider]}</p>}
      <div className="flex flex-wrap gap-2"><Button variant={kind==='assets'&&loaded?'secondary':'outline'} disabled={busy} onClick={()=>load('assets')}>Registradas</Button>{state.capabilities.browse&&<Button variant={kind==='catalog'&&loaded?'secondary':'outline'} disabled={busy} onClick={()=>load('catalog')}>Explorar proveedor</Button>}</div>
      {state.capabilities.upload&&<div className="space-y-2"><label className="block text-sm font-medium text-ink">Cargar imagen a {providers[state.source.provider]}<input type="file" accept="image/jpeg,image/png,image/webp,image/avif" disabled={busy||!!pending} className="mt-2 block w-full text-sm text-muted" onChange={e=>{const file=e.target.files?.[0];e.target.value='';upload(file);}}/></label>
        <p className="text-xs text-muted">Máximo {state.capabilities.maxUploadBytes/1048576} MB por archivo.{!state.capabilities.providerEnforcesSize?' El proveedor puede aplicar sus propios límites de almacenamiento.':''}</p>
        {progress!==null&&<div role="status" className="text-sm text-muted"><progress className="w-full" max={100} value={progress}/> {progress===100?'Verificando imagen…':progress+'%'}</div>}
      </div>}
      {pending&&<div className="flex flex-wrap gap-2"><Button variant="outline" disabled={busy} onClick={async()=>{setBusy(true);setError('');try{await complete(pending.ticket,pending.externalId);}catch(e){setError(e.message);}finally{setBusy(false);}}}>Reintentar registro sin volver a cargar</Button><Button variant="ghost" disabled={busy} onClick={()=>setPending(null)}>Descartar intento</Button></div>}
      {busy&&progress===null&&<p role="status" className="text-sm text-muted">Procesando…</p>}
      {loaded&&<><Input label="Filtrar esta página" value={search} onChange={e=>setSearch(e.target.value)}/><div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{images.filter(i=>i.name?.toLowerCase().includes(search.toLowerCase())).map(i=><button type="button" key={i.id||i.url} disabled={busy} onClick={()=>choose(i)} className="overflow-hidden rounded-lg border border-line text-left hover:border-brand focus-visible:ring-2 focus-visible:ring-brand"><img src={providerImageUrl(i,{width:320})||i.url} alt="" width={240} height={150} loading="lazy" referrerPolicy="no-referrer" className="h-24 w-full object-cover"/><span className="block break-all p-2 text-sm text-ink">{i.name}<span className="sr-only">, elegir imagen</span></span></button>)}</div>{!images.length&&<p className="text-sm text-muted">No hay imágenes en esta página.</p>}{page&&<Button variant="outline" disabled={busy} onClick={()=>load(kind,page)}>Siguiente página</Button>}</>}
      {allowLegacyLink&&!state.source&&<><Input label="Enlace público de una imagen" value={path} onChange={e=>setPath(e.target.value)} placeholder="https://…"/><Button variant="outline" disabled={busy||!/^https?:\/\//i.test(path.trim())} onClick={()=>{try{const u=new URL(path.trim());if(u.username||u.password)throw new Error();onSelect?.({id:null,url:u.href,name:"Imagen externa"});setPath("");}catch{setError("Ingresa un enlace HTTP o HTTPS válido.");}}}>Usar enlace externo</Button></>}{state.capabilities.manualLink&&<><Input label="Ruta o enlace de una imagen" value={path} onChange={e=>setPath(e.target.value)} placeholder="productos/foto.jpg" helperText={'Dentro de '+state.source.base_url}/><Button variant="outline" disabled={busy||!path.trim()} onClick={()=>choose({url:path.trim(),name:path.split('/').pop()||'Imagen'})}>Registrar enlace</Button></>}
    </>}
  </section>;
}
const fresh=provider=>({provider,name:'Mi biblioteca',baseUrl:'',folder:'/',privateKey:'',publicKey:'',cloudName:'',apiKey:'',apiSecret:''});
function fromSource(source){return source?{...fresh(source.provider),name:source.name,baseUrl:source.base_url,folder:source.folder,cloudName:source.provider==='cloudinary'?(source.base_url.split('/')[3]||''):''}:fresh('imagekit');}
const bytes=n=>typeof n==='number'?new Intl.NumberFormat('es-CL',{maximumFractionDigits:2}).format(n/1048576)+' MB':'No informado';
export default function ImageLibrary(){
  const {user}=useAuth();
  return <DashboardLayout><div className="mx-auto max-w-3xl space-y-6"><div><h2 className="text-3xl font-bold text-ink">Imágenes del negocio</h2><p className="mt-2 text-muted">Conecta y administra tu propia cuenta. El espacio y el plan de almacenamiento se gestionan con el proveedor, no con MenuPro.</p></div><Connection key={user?.businessId}/></div></DashboardLayout>;
}
function Connection(){
  const [state,setState]=useState(null),[form,setForm]=useState(fresh('imagekit')),[busy,setBusy]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),[usage,setUsage]=useState(null),[version,setVersion]=useState(0);
  async function refresh(){const {data}=await api.get('/api/images');setState(data);setForm(fromSource(data.source));setUsage(null);}
  useEffect(()=>{refresh().catch(e=>setError(e.message));},[]);
  const change=e=>setForm(p=>({...p,[e.target.name]:e.target.value}));
  const field=(name,label,props={})=><Input name={name} label={label} value={form[name]} onChange={change} {...props}/>;
  const same=state?.source?.provider===form.provider;
  async function run(action,success){setBusy(true);setError('');setMessage('');try{await action();setMessage(success);}catch(e){setError(e.message);}finally{setBusy(false);}}
  async function save(e){e.preventDefault();if(state.source&&!same&&!window.confirm('¿Cambiar el proveedor activo? Las imágenes anteriores conservan sus enlaces; no se copiarán al nuevo proveedor.'))return;
    await run(async()=>{const data={provider:form.provider,name:form.name,folder:form.folder};for(const k of form.provider==='cloudinary'?['cloudName','apiKey','apiSecret']:form.provider==='imagekit'?['baseUrl','privateKey','publicKey']:['baseUrl'])if(form[k].trim())data[k]=form[k].trim();await api.put('/api/images/source',data);await refresh();setVersion(v=>v+1);},'Conexión guardada y verificada.');
  }
  return <><Card title="Proveedor activo" subtitle="Un proveedor por negocio; puedes cambiarlo sin borrar tus enlaces anteriores."><div className="space-y-4">
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}{message&&<p role="status" className="text-sm text-ink">{message}</p>}
    {!state&&!error&&<p role="status">Cargando conexión…</p>}
    {state?.source&&<div className="rounded-xl border border-line bg-canvas p-4"><p className="font-semibold text-ink">{state.source.name} · {providers[state.source.provider]}</p><p className="mt-1 break-all text-sm text-muted">{state.source.base_url}</p><p className="mt-2 text-sm text-muted">Exploración: {state.capabilities.browse?'Disponible':'No disponible'} · Carga directa: {state.capabilities.upload?'Disponible':'No disponible'}</p>{state.dashboardUrl&&<a href={state.dashboardUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-block text-sm font-medium text-brand underline">Administrar cuenta y ampliar plan (externo)</a>}</div>}
    {state&&!state.eligible&&<p className="text-muted">Disponible durante la demo activa de 15 días o un período pagado vigente.</p>}
    {state?.eligible&&!state.canManage&&<p className="text-muted">Solo el propietario o administrador puede configurar esta conexión.</p>}
    {state?.canManage&&<form onSubmit={save} className="space-y-4">
      <label className="block text-sm font-medium text-ink">Servicio<select value={form.provider} onChange={e=>setForm(e.target.value===state?.source?.provider?fromSource(state.source):fresh(e.target.value))} className="ui-input mt-2 w-full border border-line bg-surface p-3 text-ink">{Object.entries(providers).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
      {field('name','Nombre de la biblioteca',{required:true,maxLength:100})}
      {form.provider!=='cloudinary'&&field('baseUrl','Dirección pública del servidor',{type:'url',required:true,placeholder:'https://ik.imagekit.io/tu-cuenta'})}
      {form.provider!=='public'&&field('folder','Carpeta',{required:true,placeholder:'/catalogos'})}
      {form.provider==='imagekit'&&<>{field('privateKey','Clave privada',{type:'password',autoComplete:'new-password',required:!same,helperText:same?'Déjala vacía para conservar la clave.':'Usa una clave con los permisos requeridos por ImageKit.'})}{field('publicKey','Clave pública (para carga directa)',{autoComplete:'off',helperText:'Sin clave pública solo podrás explorar y registrar imágenes.'})}</>}
      {form.provider==='cloudinary'&&<>{field('cloudName','Cloud name',{required:true,pattern:'[a-z0-9_-]+'})}{field('apiKey','API key',{type:'password',autoComplete:'new-password',required:!same})}{field('apiSecret','API secret',{type:'password',autoComplete:'new-password',required:!same,helperText:'Las credenciales quedan cifradas en el servidor.'})}</>}
      {form.provider==='public'&&<p className="text-sm text-muted">Permite registrar enlaces públicos; no ofrece carga directa ni exploración automática.</p>}
      {!state.imagekitReady&&form.provider!=='public'&&<p role="status" className="text-sm text-muted">La conexión requiere que MenuPro habilite el cifrado de credenciales.</p>}
      <Button type="submit" disabled={busy||(!state.imagekitReady&&form.provider!=='public')}>{busy?'Procesando…':'Guardar conexión'}</Button>
    </form>}
    {state?.capabilities.usage&&<div className="border-t border-line pt-4"><Button variant="outline" disabled={busy} onClick={()=>run(async()=>{const {data}=await api.get('/api/images/usage');setUsage(data);},'Uso consultado.')}>Consultar uso del proveedor</Button>{usage&&<dl className="mt-3 grid gap-2 text-sm text-muted"><div>Almacenamiento: {bytes(usage.storageBytes??usage.storage?.usage)}{usage.storage?.limit!=null?' / '+bytes(usage.storage.limit):''}</div><div>Transferencia: {bytes(usage.bandwidthBytes??usage.bandwidth?.usage)}</div><div>Los límites y cobros se administran en tu proveedor.</div></dl>}</div>}
    {state?.source&&state.canDisconnect&&<Button variant="danger" disabled={busy} onClick={()=>{if(window.confirm('¿Desconectar el proveedor? Las imágenes existentes conservarán sus enlaces.'))run(async()=>{await api.delete('/api/images/source');await refresh();setVersion(v=>v+1);},'Proveedor desconectado.');}}>Desconectar proveedor</Button>}
  </div></Card><ImagePicker key={version}/></>;
}
