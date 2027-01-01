'use client';
import { useEffect, useRef, useState } from 'react';
import { ImageOff, ImageIcon, ChevronLeft, ChevronRight } from 'lucide-react';
import { imageDelivery } from '@/lib/public-catalog.mjs';
import Modal from '@/components/ui/Modal';

export function CatalogImage({asset,alt,sizes='(max-width: 640px) 90vw, 320px',className='',eager=false}){
  const delivery=imageDelivery(asset);
  return <ImageWithFallback key={delivery.original+'|'+delivery.src} delivery={delivery} alt={alt} sizes={sizes} className={className} eager={eager}/>;
}
function ImageWithFallback({delivery,alt,sizes,className,eager}){
  const [phase,setPhase]=useState('optimized');
  const ref=useRef(null);
  const fail=()=>setPhase(phase==='original'||delivery.src===delivery.original?'failed':'original');
  useEffect(()=>{const img=ref.current;if(img?.complete&&img.naturalWidth===0)fail();},[phase,delivery.src,delivery.original]);
  if(!delivery.original||phase==='failed')return <span className={'catalog-photo-fallback '+className} role="img" aria-label="Imagen no disponible"><ImageOff size={24} aria-hidden="true"/><span>Imagen no disponible</span></span>;
  const original=phase==='original';
  return <img ref={ref} src={original?delivery.original:delivery.src} srcSet={original?undefined:delivery.srcSet} sizes={sizes} width={640} height={480} alt={alt} loading={eager?'eager':'lazy'} decoding="async" referrerPolicy="no-referrer" className={className} onError={fail}/>;
}
export default function CatalogGallery({images,name,grid=false,placeholder=false,eager=false}){
  const [open,setOpen]=useState(false);
  const [index,setIndex]=useState(0);
  if(!images.length)return placeholder?<div className="catalog-no-photo" aria-label="Sin imagen"><ImageIcon size={28} aria-hidden="true"/></div>:null;
  const active=Math.min(index,images.length-1);
  const move=delta=>setIndex(i=>(i+delta+images.length)%images.length);
  return <>
    <button type="button" className="catalog-gallery-cover" onClick={()=>{setIndex(0);setOpen(true);}} aria-label={'Ver '+(images.length>1?'galería':'imagen')+' de '+name}>
      <CatalogImage asset={images[0]} alt={name} sizes={grid?'(max-width: 540px) 45vw, (max-width: 900px) 30vw, 320px':'(max-width: 480px) 96px, 160px'} className="catalog-cover-image" eager={eager}/>
      {images.length>1&&<span className="catalog-gallery-count">{images.length} fotos</span>}
    </button>
    {open&&<Modal isOpen={open} onClose={()=>setOpen(false)} title={name} size="xl">
      <div className="catalog-gallery-dialog" onKeyDown={e=>{if(e.key==='ArrowLeft'){e.preventDefault();move(-1);}if(e.key==='ArrowRight'){e.preventDefault();move(1);}}}>
        <CatalogImage asset={images[active]} alt={name+' — imagen '+(active+1)} sizes="(max-width: 640px) 95vw, 800px" className="catalog-full-image" eager/>
        {images.length>1&&<><div className="catalog-gallery-controls"><button type="button" aria-label="Imagen anterior" onClick={()=>move(-1)}><ChevronLeft aria-hidden="true"/></button><span role="status">{active+1} de {images.length}</span><button type="button" aria-label="Imagen siguiente" onClick={()=>move(1)}><ChevronRight aria-hidden="true"/></button></div>
          <div className="catalog-gallery-thumbs" aria-label="Seleccionar imagen">{images.map((asset,i)=><button type="button" key={i} aria-label={'Ver imagen '+(i+1)} aria-pressed={active===i} onClick={()=>setIndex(i)}><CatalogImage asset={asset} alt="" sizes="64px" className="catalog-thumb-image"/></button>)}</div></>}
      </div>
    </Modal>}
  </>;
}
