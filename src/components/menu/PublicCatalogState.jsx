import Link from 'next/link';
import { BookOpen, ArrowLeft } from 'lucide-react';
export default function PublicCatalogState({title,message,back=""}){
  return <main className="public-menu catalog-public"><div className="catalog-main public-menu-main"><div className="catalog-empty"><BookOpen size={34} strokeWidth={1.4} aria-hidden="true"/><h1 className="text-2xl font-semibold">{title}</h1><p>{message}</p>{back&&<Link href={back} className="catalog-back"><ArrowLeft size={16} aria-hidden="true"/>Ver otros catálogos</Link>}</div></div></main>;
}
