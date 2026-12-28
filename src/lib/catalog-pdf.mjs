import { jsPDF } from 'jspdf';
import { getVisibleMenu, getDishStatus } from './menu.mjs';
import { catalogPrice, catalogTypes, itemLabels } from './catalog-ui.mjs';
import { availabilityLabel, contactLinks, itemDetails, itemImages, safeExternalUrl } from './public-catalog.mjs';
import { providerImageUrl } from './provider-image-loader.mjs';

const clean=value=>String(value??'').replace(/[\u0000-\u0008\u000b-\u001f]/g,'');
function loadCover(asset,unavailable){
  return new Promise(resolve=>{
    if(!asset){resolve(null);return;}
    const url=providerImageUrl(asset,{width:480,quality:78});
    if(!url){resolve(null);return;}
    const image=new Image();
    let settled=false;
    const finish=value=>{if(settled)return;settled=true;clearTimeout(timer);image.onload=image.onerror=null;resolve(value);};
    const timer=setTimeout(()=>finish(null),4500);
    image.crossOrigin='anonymous';image.referrerPolicy='no-referrer';
    image.onerror=()=>{const original=safeExternalUrl(asset.url??asset.image_url??asset.image);if(original&&image.src!==original){image.src=original;}else finish(null);};
    image.onload=()=>{
      try{
        const canvas=document.createElement('canvas');canvas.width=480;canvas.height=360;
        const ctx=canvas.getContext('2d');if(!ctx){finish(null);return;}
        ctx.fillStyle='#ffffff';ctx.fillRect(0,0,480,360);
        const scale=Math.min(480/image.naturalWidth,360/image.naturalHeight);
        const w=image.naturalWidth*scale,h=image.naturalHeight*scale;
        if(unavailable)ctx.filter='grayscale(1) opacity(55%)';
        ctx.drawImage(image,(480-w)/2,(360-h)/2,w,h);
        finish(canvas.toDataURL('image/jpeg',0.76));
      }catch{finish(null);}
    };
    image.src=url;
  });
}

export async function buildCatalogPdf(menu,{onProgress=()=>{},restaurantName=""}={}){
  const visible=getVisibleMenu(menu);
  const flat=visible.sections.flatMap(section=>section.items);
  const photos=new Map();let cursor=0,completed=0;
  const workers=Array.from({length:Math.min(4,flat.length)},async()=>{
    while(cursor<flat.length){
      const item=flat[cursor++];
      const image=await loadCover(itemImages(item)[0],getDishStatus(item)==='unavailable');
      if(image)photos.set(item.id,image);
      completed++;onProgress(completed,flat.length);
    }
  });
  await Promise.all(workers);
  const doc=new jsPDF({unit:'mm',format:'a4'});
  const left=16,right=194,bottom=277,bodyWidth=right-left;
  let y=18;
  const ink=[32,56,46],muted=[77,91,83],accent=[35,77,60];
  const font=(size=10,bold=false,color=ink)=>{doc.setFont('helvetica',bold?'bold':'normal');doc.setFontSize(size);doc.setTextColor(...color);};
  const page=()=>{doc.addPage();y=18;};
  const ensure=height=>{if(y+height>bottom)page();};
  function lines(value,width=bodyWidth){return doc.splitTextToSize(clean(value),width);}
  function write(value,{size=10,bold=false,color=ink,x=left,width=bodyWidth,step=4.7,after=2}={}){
    if(!value)return;
    font(size,bold,color);
    for(const line of lines(value,width)){ensure(step);doc.text(line,x,y);y+=step;}
    y+=after;
  }
  const catalogType=menu.catalogType??'gastronomy';
  write(restaurantName,{size:11,bold:true,color:muted,after:2});
  write(catalogTypes[catalogType]?.label??'Catálogo',{size:11,color:muted,after:3});
  write(menu.name,{size:21,bold:true,step:8,after:3});
  write(menu.description,{size:11,color:muted,step:5,after:5});
  for(const section of visible.sections){
    if(!section.items.length)continue;
    ensure(28);
    font(15,true,accent);
    write(section.name,{size:15,bold:true,color:accent,step:6,after:2});
    write(section.description,{size:10,color:muted,step:4.6,after:3});
    for(const item of section.items){
      const unavailable=getDishStatus(item)==='unavailable';
      const discount=item.price!=null&&['fixed','from'].includes(item.priceMode??'fixed')&&Number(item.discount)>0;
      const final=catalogPrice(item,discount?item.price*(1-Number(item.discount)/100):item.price);
      const original=discount?catalogPrice(item):null;
      const image=photos.get(item.id);
      const textColor=unavailable?muted:ink;
      ensure(image?38:18);
      const top=y, itemPage=doc.internal.getNumberOfPages();
      if(image)doc.addImage(image,'JPEG',left,top,34,25.5);
      const x=image?left+39:left;
      const width=right-x;
      if(catalogType==='mixed')write(itemLabels[item.itemType]??'Ítem',{size:9,color:muted,x,width,step:4,after:0});
      write(item.name,{size:12,bold:true,color:textColor,x,width,step:5.4,after:0.5});
      write(final+(original?'  (antes '+original+', -'+item.discount+'%)':''),{size:11,bold:true,color:textColor,x,width,step:4.8,after:0.5});
      if(unavailable)write(availabilityLabel(item),{size:9,bold:true,color:muted,x,width,step:4,after:0.5});
      const details=itemDetails(item).join(' | ');
      write(details,{size:9,color:muted,x,width,step:4.2,after:0.5});
      write(item.description,{size:10,color:textColor,x,width,step:4.6,after:0.5});
      write(item.longDescription,{size:9,color:muted,x,width,step:4.4,after:1});
      if(item.tags?.length)write(item.tags.map(t=>t.label).join(' | '),{size:9,color:muted,x,width,step:4.2,after:1});
      if(!unavailable){
        const links=contactLinks(item.effectiveContact);
        // For PDF, link labels remain clickable without printing long URLs.
        for(const link of links){ensure(6);font(9,true,accent);for(const label of lines(link.label,width)){ensure(6);doc.textWithLink(label,x,y,{url:link.url});y+=5;}}
      }
      if(image&&doc.internal.getNumberOfPages()===itemPage&&y<top+29)y=top+29;
      ensure(3);doc.setDrawColor(220,228,222);doc.line(left,y,right,y);y+=6;
    }
    y+=4;
  }
  const footerLinks=contactLinks(menu.effectiveContact);
  if(footerLinks.length){ensure(20);write('Contacto',{size:13,bold:true,step:6});for(const link of footerLinks){ensure(7);font(10,true,accent);doc.textWithLink(link.label,left,y,{url:link.url});y+=6;}}
  if(!flat.length)write('No hay contenido visible en este catálogo.',{color:muted});
  const count=doc.internal.getNumberOfPages();
  for(let i=1;i<=count;i++){
    doc.setPage(i);font(9,false,muted);doc.text('MenuPro',left,289);doc.text('Página '+i+' de '+count,right,289,{align:'right'});
  }
  doc.setProperties({title:clean(menu.name),subject:catalogTypes[catalogType]?.label??'Catálogo digital',creator:'MenuPro'});
  return doc;
}
