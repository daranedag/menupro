'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useNavigate } from '@/lib/navigation';
import { useParams } from 'next/navigation';
import { useMenu } from '@/contexts/MenuContext';
import { useAuth } from '@/contexts/AuthContext';
import { Button, Input, Card, Spinner } from '@/components/ui';
import DashboardLayout from '@/layouts/DashboardLayout';
import ContactFields from '@/components/dashboard/ContactFields';
import { catalogTypes, contactPayload, allowedItemTypes } from '@/lib/catalog-ui.mjs';

export default function MenuForm() {
  const { menuId } = useParams();
  const { menus, isLoading } = useMenu();
  const { user } = useAuth();
  const existing = menus.find(m=>m.id===menuId);
  const establishment = user?.restaurants?.find(r=>r.id===user.activeRestaurantId);
  if (!menuId && !user?.activeRestaurantId) {
    const canCreateEstablishment = ['owner', 'manager'].includes(user?.businessRole);
    return <DashboardLayout><div className="mx-auto max-w-3xl">
      <Card title="Primero necesitas un establecimiento">
        {canCreateEstablishment ? <>
          <p className="mb-4 text-muted">Crea un establecimiento para guardar tu primer catálogo.</p>
          <Link href="/app/dashboard#establecimientos" className="text-brand font-semibold underline">Ir a crear un establecimiento</Link>
        </> : <p className="text-muted">Pídele a la persona que administra el negocio que cree un establecimiento.</p>}
      </Card>
    </div></DashboardLayout>;
  }
  return <DashboardLayout><div className="mx-auto max-w-3xl">
    {menuId && !existing ? (isLoading ? <Spinner label="Cargando catálogo…" /> : <Card>Catálogo no encontrado.</Card>) :
      <Editor key={menuId || user?.activeRestaurantId} existing={existing} initialType={establishment?.business_type} />}
  </div></DashboardLayout>;
}
function Editor({existing,initialType}) {
  const navigate=useNavigate();
  const {createMenu,updateMenu,createSection}=useMenu();
  const initial=catalogTypes[initialType] ? initialType : 'gastronomy';
  const [form,setForm]=useState(()=>({name:existing?.name||'',description:existing?.description||'',icon:existing?.icon||catalogTypes[initial].icon,catalogType:existing?.catalogType||initial,
    contact:existing?.contact||{mode:'inherit'},ctaTitle:existing?.ctaTitle||'',ctaDescription:existing?.ctaDescription||''}));
  const [contactChanged,setContactChanged]=useState(false);
  const [template,setTemplate]=useState(false);
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [createdId,setCreatedId]=useState(null);
  const change=e=>setForm(p=>({...p,[e.target.name]:e.target.value}));
  const itemTypes=new Set(existing?.sections?.flatMap(s=>s.items.map(i=>i.itemType||'dish'))||[]);
  async function submit(e) {
    e.preventDefault();setSaving(true);setError('');
    try {
      const contact=contactPayload(form.contact);
      if(contact.mode==='custom'&&!contact.phone&&!contact.url) throw new Error('Configura WhatsApp o un enlace externo.');
      const data={...form,contact,...(contactChanged?{showCallToAction:contact.mode!=='disabled',phoneNumber:contact.phone||'',deliveryUrl:contact.url||''}:{})};
      if(existing){await updateMenu(existing.id,data);navigate('/app/dashboard/menus/'+existing.id);return;}
      const created=await createMenu(data);setCreatedId(created.id);
      if(template) {
        try {for(const [index,name] of catalogTypes[form.catalogType].sections.entries()) await createSection(created.id,{name,description:'',order_index:index});}
        catch {setError('El catálogo se creó, pero no se pudieron agregar todas las secciones sugeridas. Puedes completarlas en el editor.');return;}
      }
      navigate('/app/dashboard/menus/'+created.id);
    } catch(e){setError(e.message);} finally {setSaving(false);}
  }
  return <>
    <h2 className="text-3xl font-bold text-ink">{existing?'Editar catálogo':'Nuevo catálogo'}</h2>
    <p className="mb-6 mt-2 text-muted">Define cómo presentarás tu oferta a tus clientes.</p>
    <Card><form onSubmit={submit} className="space-y-6">
      <fieldset disabled={saving||!!createdId}><legend className="mb-3 font-semibold text-ink">Tipo de catálogo</legend>
        <div className="grid gap-3 sm:grid-cols-2">{Object.entries(catalogTypes).map(([key,type])=>{
          const incompatible=[...itemTypes].some(t=>!allowedItemTypes(key).includes(t));
          return <label key={key} className={'flex cursor-pointer items-start gap-3 rounded-xl border p-4 '+(form.catalogType===key?'border-brand bg-brand-soft':'border-line hover:bg-canvas')+(incompatible?' opacity-50':'')}>
            <input type="radio" name="catalogType" value={key} checked={form.catalogType===key} disabled={incompatible} onChange={()=>setForm(p=>({...p,catalogType:key,icon:existing?p.icon:type.icon}))} className="mt-1 accent-brand" />
            <span><span className="block font-semibold text-ink">{type.icon} {type.label}</span><span className="mt-1 block text-sm text-muted">{type.example}{incompatible?' · Contiene ítems incompatibles':''}</span></span>
          </label>;
        })}</div>
      </fieldset>
      <Input label="Nombre del catálogo" name="name" value={form.name} onChange={change} required maxLength={255} placeholder="Ej. Colección de verano" />
      <Input label="Icono (emoji)" name="icon" value={form.icon} onChange={change} maxLength={20} />
      <label className="block text-sm font-medium text-ink">Descripción (opcional)<textarea name="description" value={form.description} onChange={change} rows={3} maxLength={2000} className="ui-input mt-2 w-full border border-line bg-surface p-3 text-ink" /></label>
      {!existing && <label className="flex items-start gap-3 rounded-xl border border-line p-4 text-sm"><input className="mt-1" type="checkbox" checked={template} onChange={e=>setTemplate(e.target.checked)} /><span><strong className="block text-ink">Comenzar con secciones sugeridas</strong><span className="text-muted">{catalogTypes[form.catalogType].sections.join(' · ')}</span></span></label>}
      {existing?.contact?.mode==='inherit' && (existing.phoneNumber||existing.deliveryUrl||existing.showCallToAction===false) && !contactChanged && <p className="text-sm text-muted">Este catálogo conserva su contacto anterior. <button type="button" className="ml-1 text-brand underline" onClick={()=>{setContactChanged(true);setForm(p=>({...p,contact:{mode:"inherit"}}));}}>Usar contacto general y quitar la configuración anterior</button>.</p>}
      <ContactFields value={form.contact} onChange={contact=>{setContactChanged(true);setForm(p=>({...p,contact}));}} parent="el negocio" />
      {form.catalogType==="gastronomy"&&<details className="rounded-xl border border-line p-4"><summary className="cursor-pointer text-sm font-semibold text-ink">Texto de contacto de la carta tradicional</summary><div className="mt-3 space-y-3"><Input label="Título de contacto" name="ctaTitle" value={form.ctaTitle} onChange={change} maxLength={255}/><Input label="Descripción de contacto" name="ctaDescription" value={form.ctaDescription} onChange={change} maxLength={2000}/></div></details>}{error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
      <div className="flex flex-wrap gap-3 border-t border-line pt-4">
        {createdId?<Button onClick={()=>navigate('/app/dashboard/menus/'+createdId)}>Abrir catálogo creado</Button>:<Button type="submit" disabled={saving}>{saving?'Guardando…':existing?'Guardar cambios':'Crear catálogo'}</Button>}
        <Button variant="ghost" onClick={()=>navigate('/app/dashboard/menus')}>Cancelar</Button>
      </div>
    </form></Card>
  </>;
}
