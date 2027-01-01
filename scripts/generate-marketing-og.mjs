// Reproducible share card using the existing Next.js image renderer.
import React from 'react';
import { ImageResponse } from 'next/og.js';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
const el = (type, style, ...children) => React.createElement(type, {style}, ...children);
const card = (label, example, price, color) => el('div', {display:'flex',flexDirection:'column',background:'#fff',borderRadius:18,width:420,padding:18,gap:10},
  el('div',{display:'flex',alignItems:'center',gap:10,fontSize:17,fontWeight:700,color},label),
  el('div',{display:'flex',justifyContent:'space-between',gap:12,color:'#20382e',fontSize:19},el('span',{},example),el('span',{fontWeight:700},price)));
const image = new ImageResponse(el('div',{display:'flex',width:'100%',height:'100%',background:'#234d3c',color:'#fff',padding:55,gap:42,alignItems:'center',fontFamily:'sans-serif'},
  el('div',{display:'flex',flexDirection:'column',width:580,gap:24},
    el('div',{display:'flex',fontSize:32,fontWeight:700,color:'#f2d675'},'MenuPro'),
    el('div',{display:'flex',fontSize:59,fontWeight:800,lineHeight:1.02},'Tu negocio cambia. Tu catálogo también.'),
    el('div',{display:'flex',fontSize:25,lineHeight:1.35,color:'#eff5f0'},'Cartas, productos y servicios con un solo QR.'),
    el('div',{display:'flex',alignSelf:'flex-start',padding:'12px 20px',background:'#f2d675',color:'#20382e',fontSize:23,borderRadius:9,fontWeight:700},'Prueba gratis 15 días')),
  el('div',{display:'flex',flexDirection:'column',gap:13,background:'#f2d675',borderRadius:28,padding:22},
    card('Gastronomía','Café filtrado','$2.900','#73503a'),
    card('Productos','Taza de cerámica','$12.900','#315d52'),
    card('Servicios','Asesoría inicial','Gratis','#735d76'),
    card('Negocio mixto','Taller de huerto','Desde $18.000','#426145'))),{width:1200,height:630});
await writeFile(fileURLToPath(new URL('../public/images/og-catalogos.png',import.meta.url)),Buffer.from(await image.arrayBuffer()));
