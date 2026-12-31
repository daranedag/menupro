'use client';
import { useState } from 'react';
import { MessageCircle, ExternalLink, Phone } from 'lucide-react';
import { contactLinks } from '@/lib/public-catalog.mjs';
import { demoContactLinks } from '@/lib/marketing-demos.mjs';
export default function CatalogContact({contact,legacy=false,name,footer=false,demo=false}){
  const [notice,setNotice]=useState('');
  const links=demo?demoContactLinks(contact):contactLinks(contact,{legacy});
  if(!links.length)return null;
  return <div className={'catalog-contact'+(footer?' catalog-contact-footer':'')}>{links.map(({kind,label,url})=>{
    const Icon=kind==='whatsapp'?MessageCircle:kind==='phone'?Phone:ExternalLink;
    return demo?<button type="button" key={kind} aria-label={name?label+' — '+name:undefined} onClick={()=>setNotice(kind==='whatsapp'?'En un catálogo real se abriría WhatsApp. No se ha enviado ningún mensaje.':'En un catálogo real se abriría el enlace configurado. No se ha realizado ninguna reserva.') }><Icon size={16} aria-hidden="true"/><span>{label}</span></button>:<a key={kind} href={url} target={kind==='phone'?undefined:'_blank'} rel={kind==='phone'?undefined:'noopener noreferrer'} aria-label={name?label+' — '+name:undefined}><Icon size={16} aria-hidden="true"/><span>{label}</span></a>;
  })}{demo&&notice&&<p className="demo-contact-notice" role="status">{notice}</p>}</div>;
}
