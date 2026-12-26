'use client';
import { useState } from 'react';
import { useNavigate } from '@/lib/navigation';
import { useParams } from 'next/navigation';
import { useMenu } from '@/contexts/MenuContext';
import { Button, Input, Card, Spinner } from '@/components/ui';
import DishTag, { dishTagColors } from '@/components/menu/DishTag';
import { Check, X, ChevronLeft, ChevronRight } from 'lucide-react';
import DashboardLayout from '@/layouts/DashboardLayout';
import { ImagePicker } from './ImageLibrary';
import DishStatusSelect from '@/components/dashboard/DishStatusSelect';
import ContactFields from '@/components/dashboard/ContactFields';
import { getDishStatus, dishStatusFields } from '@/lib/menu.mjs';
import { providerImageUrl } from '@/lib/provider-image-loader.mjs';
import { allowedItemTypes, itemLabels, priceModes, contactPayload } from '@/lib/catalog-ui.mjs';

export default function DishForm() {
  const {menuId,sectionId,dishId}=useParams();
  const {menus,isLoading}=useMenu();
  const menu=menus.find(m=>m.id===menuId);
  const section=menu?.sections?.find(s=>s.id===sectionId);
  const dish=section?.items?.find(i=>i.id===dishId);
  return <DashboardLayout><div className="mx-auto max-w-3xl">{(!section||(dishId&&!dish)) ? (isLoading?<Spinner label="Cargando ítem…" />:<Card>Ítem o sección no encontrada.</Card>):<Editor key={dishId||sectionId} menu={menu} section={section} existing={dish}/>}</div></DashboardLayout>;
}
function Editor({menu,section,existing}) {
  const {createDish,updateDish}=useMenu();
  const navigate=useNavigate();
  const types=allowedItemTypes(menu.catalogType);
  const [formData,setFormData]=useState(()=>({
    name:existing?.name||'',description:existing?.description||'',longDescription:existing?.longDescription||'',itemType:existing?.itemType||types[0],
    priceMode:existing?.priceMode||'fixed',price:existing?.price??'',discount:existing?.discount??0,
    sku:existing?.sku||'',brand:existing?.brand||'',unit:existing?.unit||'',durationMinutes:existing?.durationMinutes??'',serviceModality:existing?.serviceModality||'',
    calories:existing?.calories??'',prepTime:existing?.prepTime??'',isVegetarian:!!existing?.isVegetarian,isSpicy:!!existing?.isSpicy,tags:existing?.tags||[],
    contact:existing?.contact||{mode:'inherit'},...dishStatusFields(getDishStatus(existing||{})),
  }));
  const [gallery,setGallery]=useState(()=>existing?.images?.length?existing.images.map(i=>({...i,id:i.assetId,url:i.url||i.image_url,name:i.name||'Imagen'})):existing?.image?[{id:existing.imageAssetId,url:existing.image,name:'Imagen anterior'}]:[]);
  const [galleryChanged,setGalleryChanged]=useState(false);
  const [newTag,setNewTag]=useState({label:'',variant:'default'});
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [galleryError,setGalleryError]=useState('');
  const change=e=>setFormData(p=>({...p,[e.target.name]:e.target.type==='checkbox'?e.target.checked:e.target.value}));
  const field=(name,label,props={})=><Input name={name} label={label} value={formData[name]} onChange={change} {...props}/>;
  const select=(name,label,options)=><label className="block text-sm font-medium text-ink">{label}<select name={name} value={formData[name]} onChange={change} className="ui-input mt-2 w-full border border-line bg-surface p-3 text-ink">{Object.entries(options).map(([key,value])=><option key={key} value={key}>{value}</option>)}</select></label>;
  const handleAddTag=()=>{if(newTag.label.trim()&&formData.tags.length<20){setFormData(p=>({...p,tags:[...p.tags,{...newTag,label:newTag.label.trim()}]}));setNewTag(p=>({...p,label:''}));}};
  const handleRemoveTag=index=>setFormData(p=>({...p,tags:p.tags.filter((_,i)=>i!==index)}));
  const updateGallery=next=>{setGallery(next);setGalleryChanged(true);setGalleryError('');};
  const move=(index,direction)=>{const next=[...gallery];[next[index],next[index+direction]]=[next[index+direction],next[index]];updateGallery(next);};
  const choose=asset=>{
    if(gallery.some(i=>!i.id)){setGalleryError('Quita primero la imagen antigua sin registrar para usar la galería.');return;}
    if(gallery.some(i=>i.id===asset.id)){setGalleryError('Esta imagen ya está en el ítem.');return;}
    if(gallery.length>=5){setGalleryError('Puedes agregar hasta 5 imágenes.');return;}
    updateGallery([...gallery,asset]);
  };
  const priced=['fixed','from'].includes(formData.priceMode);
  const type=formData.itemType;
  const nullable=value=>value===''?null:Number(value);
  async function submit(e){
    e.preventDefault();setSaving(true);setError('');
    try{
      const contact=contactPayload(formData.contact);
      if(contact.mode==='custom'&&!contact.phone&&!contact.url)throw new Error('Configura WhatsApp o un enlace externo.');
      const data={...formData,contact,status:getDishStatus(formData),price:priced?Number(formData.price):null,discount:priced?Number(formData.discount):0,
        sku:type==='product'?formData.sku.trim()||null:null,brand:type==='product'?formData.brand.trim()||null:null,unit:type==='product'?formData.unit.trim()||null:null,
        durationMinutes:type==='service'?nullable(formData.durationMinutes):null,serviceModality:type==='service'?formData.serviceModality||null:null,
        calories:type==='dish'?nullable(formData.calories):null,prepTime:type==='dish'?nullable(formData.prepTime):null,
        isVegetarian:type==='dish'&&formData.isVegetarian,isSpicy:type==='dish'&&formData.isSpicy};
      if(galleryChanged){
        if(gallery.some(i=>!i.id)){if(gallery.length!==1)throw new Error('Quita la imagen antigua antes de reorganizar la galería.');data.image=gallery[0].url;data.imageAssetId=null;}
        else data.imageAssetIds=gallery.map(i=>i.id);
      }
      if(existing)await updateDish(menu.id,section.id,existing.id,data);else await createDish(menu.id,section.id,data);
      navigate('/app/dashboard/menus/'+menu.id);
    }catch(e){setError(e.message);}finally{setSaving(false);}
  }
  return <><h2 className="text-3xl font-bold text-ink">{existing?'Editar':'Nuevo'} {itemLabels[type].toLowerCase()}</h2><p className="mb-6 mt-2 text-muted">{menu.name} / {section.name}</p>
    <Card><form onSubmit={submit} className="space-y-6">
      {types.length>1&&select('itemType','Tipo de ítem',Object.fromEntries(types.map(t=>[t,itemLabels[t]])))}
      <section className="space-y-4"><h3 className="font-semibold text-ink">Información y disponibilidad</h3>
        {field('name','Nombre',{required:true,maxLength:255})}
        {field('description','Descripción breve',{maxLength:2000})}
        <label className="block text-sm font-medium text-ink">Descripción detallada (opcional)<textarea name="longDescription" value={formData.longDescription} onChange={change} rows={3} maxLength={5000} className="ui-input mt-2 w-full border border-line bg-surface p-3 text-ink"/></label>
        <DishStatusSelect unavailableLabel={type==="product"?"Agotado":"No disponible"} value={getDishStatus(formData)} disabled={saving} onChange={status=>setFormData(p=>({...p,...dishStatusFields(status)}))}/>
        <p className="text-sm text-muted">No disponible: se muestra con aviso. Oculto: no aparece en el catálogo.</p>
      </section>
      <section className="space-y-4 border-t border-line pt-5"><h3 className="font-semibold text-ink">Precio</h3>
        {select('priceMode','Modalidad de precio',priceModes)}
        {priced&&<div className="grid gap-4 sm:grid-cols-2">{field('price','Monto (CLP)',{type:'number',min:0,max:99999999,step:'0.01',required:true})}{field('discount','Descuento (%)',{type:'number',min:0,max:100,step:'0.01'})}</div>}
      </section>
      <section className="space-y-4 border-t border-line pt-5"><h3 className="font-semibold text-ink">Detalles del {itemLabels[type].toLowerCase()}</h3>
        {type==='product'&&<div className="grid gap-4 sm:grid-cols-2">{field('sku','Código / SKU',{maxLength:100})}{field('brand','Marca',{maxLength:150})}{field('unit','Unidad o presentación',{maxLength:100,placeholder:'Ej. Caja de 6'})}</div>}
        {type==='service'&&<div className="grid gap-4 sm:grid-cols-2">{field('durationMinutes','Duración (minutos)',{type:'number',min:1,step:1})}{select('serviceModality','Modalidad',{'':'Sin especificar',in_person:'Presencial',remote:'Remoto',hybrid:'Híbrido'})}</div>}
        {type==='dish'&&<><div className="grid gap-4 sm:grid-cols-2">{field('calories','Calorías',{type:'number',min:0,step:1})}{field('prepTime','Preparación (minutos)',{type:'number',min:0,step:1})}</div><div className="flex flex-wrap gap-4">{[['isVegetarian','Vegetariano'],['isSpicy','Picante']].map(([name,label])=><label key={name} className="flex items-center gap-2 text-sm"><input type="checkbox" name={name} checked={formData[name]} onChange={change}/>{label}</label>)}</div></>}
      </section>
      <ContactFields value={formData.contact} onChange={contact=>setFormData(p=>({...p,contact}))} parent="el catálogo" />
      <section className="space-y-3 border-t border-line pt-5"><div className="flex justify-between gap-2"><h3 className="font-semibold text-ink">Imágenes</h3><span className="text-sm text-muted tabular-nums">{gallery.length}/5</span></div>
        <p className="text-sm text-muted">La primera imagen es la portada. Ordena con las flechas.</p>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">{gallery.map((asset,index)=><div key={asset.id||asset.url} className="overflow-hidden rounded-lg border border-line"><img src={providerImageUrl(asset,{width:320})||asset.url} alt={asset.name||'Imagen seleccionada'} width={240} height={150} loading="lazy" className="h-28 w-full object-cover" referrerPolicy="no-referrer"/><div className="p-2 text-sm text-ink">{index===0?'Portada':'Imagen '+(index+1)}</div><div className="flex flex-wrap gap-1 p-2"><Button size="sm" variant="ghost" aria-label="Mover imagen antes" disabled={index===0} onClick={()=>move(index,-1)}><ChevronLeft size={16}/></Button><Button size="sm" variant="ghost" aria-label="Mover imagen después" disabled={index===gallery.length-1} onClick={()=>move(index,1)}><ChevronRight size={16}/></Button><Button size="sm" variant="danger" aria-label="Quitar imagen" onClick={()=>updateGallery(gallery.filter((_,i)=>i!==index))}><X size={16}/></Button></div></div>)}</div>
        {galleryError&&<p role="alert" className="text-sm text-red-600">{galleryError}</p>}
        {gallery.length<5&&<ImagePicker onSelect={choose} allowLegacyLink={gallery.length===0}/>}
      </section>            <section aria-labelledby="dish-tags-heading" className="space-y-4">
              <div><h3 id="dish-tags-heading" className="text-base font-semibold text-ink">Etiquetas del ítem</h3>
                <p className="mt-1 text-sm text-muted">Destaca algo especial, como «Sin gluten» o «Recomendado».</p></div>
              {formData.tags.length > 0 && <ul aria-label="Etiquetas agregadas" className="flex flex-wrap gap-2">
                {formData.tags.map((tag, index) => (
                  <li key={index}><DishTag variant={tag.variant}>
                    <span className="min-w-0 break-words">{tag.label}</span>
                    <button
                      type="button"
                      aria-label={`Quitar etiqueta ${tag.label}`}
                      onClick={() => handleRemoveTag(index)}
                      className="inline-flex size-7 shrink-0 items-center justify-center rounded hover:bg-black/15 focus-visible:outline-offset-0"
                    >
                      <X size={14} aria-hidden="true" />
                    </button>
                  </DishTag></li>
                ))}
              </ul>}
              <fieldset><legend className="mb-2 text-sm font-medium text-ink">Color de la etiqueta</legend>
                <div className="flex flex-wrap gap-3">{dishTagColors.map(color => <label key={color.value} className="relative cursor-pointer">
                  <input type="radio" name="tagColor" value={color.value} checked={newTag.variant === color.value} onChange={() => setNewTag(previous => ({ ...previous, variant: color.value }))} className="peer sr-only" />
                  <DishTag variant={color.value} className="min-h-10 gap-2 px-3 peer-checked:ring-2 peer-checked:ring-brand peer-checked:ring-offset-2 peer-checked:ring-offset-surface peer-focus-visible:outline-2 peer-focus-visible:outline-offset-4 peer-focus-visible:outline-brand">
                    {color.label}<Check size={14} aria-hidden="true" className={newTag.variant === color.value ? 'opacity-100' : 'opacity-0'} />
                  </DishTag>
                </label>)}</div>
              </fieldset>
              <div className="flex flex-col items-stretch gap-3 sm:flex-row sm:items-end">
                <Input label="Nombre de la etiqueta" name="newTagLabel" value={newTag.label} maxLength={255} onChange={event => setNewTag(previous => ({ ...previous, label: event.target.value }))} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); handleAddTag(); } }} placeholder="Ej. Sin gluten" className="min-w-0 sm:flex-1" />
                <Button type="button" variant="outline" onClick={handleAddTag} disabled={!newTag.label.trim() || formData.tags.length >= 20}>Agregar etiqueta</Button>
              </div>
              {newTag.label.trim() && <div className="flex flex-wrap items-center gap-2 text-sm text-muted">Así se verá: <DishTag variant={newTag.variant}><span className="min-w-0 break-words">{newTag.label.trim()}</span></DishTag></div>}
            </section>

      <div className="flex flex-wrap gap-3 border-t border-line pt-4">
        <Button type="submit" disabled={saving}>{saving?'Guardando…':existing?'Guardar cambios':'Crear '+itemLabels[type].toLowerCase()}</Button>
        <Button variant="ghost" onClick={()=>navigate('/app/dashboard/menus/'+menu.id)}>Cancelar</Button>
      </div>
      {error&&<p role="alert" className="text-sm text-red-600">{error}</p>}
    </form></Card></>;
}
