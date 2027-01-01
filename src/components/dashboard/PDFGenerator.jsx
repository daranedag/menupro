'use client';
import { useState } from 'react';
import { FileDown } from 'lucide-react';
import { Button } from '../ui';
import { api } from '@/api/client';
import { useAuth } from '@/contexts/AuthContext';

export default function PDFGenerator({menu}){
  const {user}=useAuth();
  const [error,setError]=useState(''),[busy,setBusy]=useState(false),[progress,setProgress]=useState('');
  async function download(){
    setBusy(true);setError('');setProgress('Preparando PDF…');
    try{
      // Preserve existing authenticated subscription/entitlement check before generation.
      await api.post('/api/business/export-pdf',{menuId:menu.id});
      const {buildCatalogPdf}=await import('@/lib/catalog-pdf.mjs');
      const doc=await buildCatalogPdf(menu,{restaurantName:user?.activeRestaurantName||'',onProgress:(done,total)=>setProgress('Preparando PDF ('+done+'/'+total+')…')});
      doc.save((menu.name.replace(/[^\p{L}\p{N}_-]+/gu,'_').slice(0,120)||'catalogo')+'.pdf');
    }catch(failure){setError(failure.message||'No se pudo generar el PDF.');}
    finally{setBusy(false);setProgress('');}
  }
  return <div><Button variant="outline" disabled={busy} onClick={download}><FileDown size={18} aria-hidden="true"/>{busy?'Generando PDF…':'Descargar PDF'}</Button>{progress&&<p role="status" className="mt-1 text-xs text-muted">{progress}</p>}{error&&<p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}</div>;
}
