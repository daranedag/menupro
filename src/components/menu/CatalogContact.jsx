import { MessageCircle, ExternalLink, Phone } from 'lucide-react';
import { contactLinks } from '@/lib/public-catalog.mjs';
export default function CatalogContact({contact,legacy=false,name,footer=false}){
  const links=contactLinks(contact,{legacy});
  if(!links.length)return null;
  return <div className={'catalog-contact'+(footer?' catalog-contact-footer':'')}>{links.map(({kind,label,url})=>{
    const Icon=kind==='whatsapp'?MessageCircle:kind==='phone'?Phone:ExternalLink;
    return <a key={kind} href={url} target={kind==='phone'?undefined:'_blank'} rel={kind==='phone'?undefined:'noopener noreferrer'} aria-label={name?label+' — '+name:undefined}><Icon size={16} aria-hidden="true"/><span>{label}</span></a>;
  })}</div>;
}
