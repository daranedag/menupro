'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useMenu } from '@/contexts/MenuContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Card, Spinner, Badge, Modal, Input } from '@/components/ui';
import { Plus, BookOpen, Copy, Trash2 } from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import QRGenerator from '@/components/dashboard/QRGenerator';
import { catalogTypes } from '@/lib/catalog-ui.mjs';

export default function MenuManagement(){
  const {menus,isLoading,deleteMenu,publishMenu,toggleMenuStatus,toggleMenuVisibility,duplicateMenu}=useMenu();
  const {user}=useAuth();
  const [filter,setFilter]=useState('all'),[duplicate,setDuplicate]=useState(null),[name,setName]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
  const visible=menus.filter(m=>filter==='all'||m.catalogType===filter);
  const published=menus.some(m=>m.isPublished&&m.isActive&&m.isVisible);
  async function run(action){setBusy(true);setError('');try{await action();}catch(e){setError(e.message);}finally{setBusy(false);}}
  return <DashboardLayout><div className="space-y-6">
    <div className="dashboard-heading"><div><h2 className="text-3xl font-bold text-ink">Mis catálogos</h2><p className="mt-1 text-muted">Organiza y publica cartas, productos y servicios de {user?.activeRestaurantName||'tu negocio'}.</p></div><div className="flex flex-wrap gap-2"><QRGenerator general menuName={user?.activeRestaurantName||'Negocio'} published={published}/><Link href="/app/dashboard/menus/new" className="ui-button bg-action px-5 py-3 text-white"><Plus size={18} aria-hidden="true"/>Nuevo catálogo</Link></div></div>
    {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
    {isLoading?<Card><Spinner label="Cargando catálogos…"/></Card>:!menus.length?<Card><div className="dashboard-empty py-10"><BookOpen size={40} aria-hidden="true"/><h3 className="text-xl font-semibold">Crea tu primer catálogo</h3><p className="text-muted">Elige el tipo que mejor represente tu oferta.</p><Link href="/app/dashboard/menus/new" className="ui-button bg-action px-5 py-3 text-white">Crear catálogo</Link></div></Card>:<>
    <div className="flex flex-wrap items-center gap-2" aria-label="Filtrar catálogos">{[['all','Todos'],...Object.entries(catalogTypes).map(([k,v])=>[k,v.label])].map(([k,label])=><Button key={k} size="sm" variant={filter===k?'primary':'outline'} aria-pressed={filter===k} onClick={()=>setFilter(k)}>{label}</Button>)}</div>
    {!visible.length&&<p role="status" className="text-muted">No hay catálogos de este tipo.</p>}
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">{visible.map(menu=>{
      const type=catalogTypes[menu.catalogType]||catalogTypes.gastronomy;
      const status=!menu.isPublished?'Borrador':!menu.isActive?'Pausado':!menu.isVisible?'Oculto':'Publicado';
      return <Card key={menu.id} className="flex flex-col"><div className="space-y-3"><div className="flex items-start justify-between gap-2"><span className="text-3xl" aria-hidden="true">{menu.icon||type.icon}</span><Badge variant={status==='Publicado'?'success':'default'}>{status}</Badge></div><div><p className="text-sm text-muted">{type.label}</p><h3 className="break-words text-xl font-semibold text-ink">{menu.name}</h3>{menu.description&&<p className="mt-1 line-clamp-2 text-sm text-muted">{menu.description}</p>}</div><p className="text-sm text-muted">{menu.sections?.length||0} secciones · {menu.sections?.reduce((n,s)=>n+s.items.length,0)||0} {menu.catalogType==='gastronomy'?'platos':'ítems'}</p><Link href={'/app/dashboard/menus/'+menu.id} className="ui-button flex w-full justify-center bg-action px-3 py-2 text-white">Editar contenido</Link><div className="flex flex-wrap gap-2 border-t border-line pt-3">
        <Button size="sm" variant="outline" disabled={busy} onClick={()=>run(()=>publishMenu(menu.id,!menu.isPublished))}>{menu.isPublished?'Despublicar':'Publicar'}</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={()=>{setError("");setDuplicate(menu);setName((menu.name+' (copia)').slice(0,255));}}><Copy size={15} aria-hidden="true"/>Duplicar</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={()=>run(()=>toggleMenuStatus(menu.id))}>{menu.isActive?'Pausar':'Activar'}</Button>
        <Button size="sm" variant="ghost" disabled={busy} onClick={()=>run(()=>toggleMenuVisibility(menu.id))}>{menu.isVisible?'Ocultar':'Mostrar'}</Button>
        <Button size="sm" variant="danger" disabled={busy} onClick={()=>{if(window.confirm('¿Eliminar “'+menu.name+'” y todo su contenido?'))run(()=>deleteMenu(menu.id));}}><Trash2 size={15} aria-hidden="true"/>Eliminar</Button>
      </div></div></Card>;
    })}</div></>}
    <Modal isOpen={!!duplicate} onClose={()=>{if(!busy)setDuplicate(null);}} title="Duplicar catálogo"><form className="space-y-4" onSubmit={e=>{e.preventDefault();run(async()=>{await duplicateMenu(duplicate.id,name);setDuplicate(null);});}}><p className="text-sm text-muted">Se copiarán todas sus secciones e ítems como un catálogo nuevo sin publicar.</p><Input label="Nombre de la copia" value={name} onChange={e=>setName(e.target.value)} required maxLength={255}/>{error&&<p role="alert" className="text-sm text-red-600">{error}</p>}<Button type="submit" disabled={busy}>{busy?'Duplicando…':'Duplicar catálogo'}</Button></form></Modal>
  </div></DashboardLayout>;
}
