'use client';
import Link from 'next/link';
import { useState } from 'react';
import { ArrowUpRight, QrCode, Search } from 'lucide-react';
import { solutions, demoPath, registerPath } from '@/lib/marketing.mjs';
import { solutionIcons } from './SolutionCards';

export default function CatalogShowcase({ initialType = 'gastronomy' }: { initialType?: string }) {
  const [active, setActive] = useState(() => Math.max(0, solutions.findIndex(s => s.type === initialType)));
  const solution = solutions[active];
  const Icon = solutionIcons[active];
  return <div className="catalog-showcase" id="demo">
    <div className="showcase-selector" role="group" aria-label="Elige un tipo de catálogo">{solutions.map((s, i) => <button type="button" key={s.type} aria-pressed={active === i} onClick={() => setActive(i)}>{s.label}</button>)}</div>
    <div className="showcase-phone" aria-live="polite">
      <div className="showcase-phone-head" style={{ background: solution.color }}><Icon size={25} aria-hidden="true"/><p>{solution.example}</p><h2>{solution.catalog}</h2></div>
      <div className="showcase-phone-body"><div className="showcase-search"><Search size={15} aria-hidden="true"/> Vista previa del catálogo</div><div className="showcase-items">{solution.rows.map(([name, price]) => <div key={name}><div><Icon size={19} aria-hidden="true"/><strong>{name}</strong></div><span>{price}</span></div>)}</div><Link href={demoPath(solution)} className="showcase-open">Explorar catálogo <ArrowUpRight size={17} aria-hidden="true"/></Link></div>
    </div>
    <div className="showcase-caption"><QrCode size={21} aria-hidden="true"/><span>Ejemplo interactivo · Sin registro</span><Link href={registerPath(solution.type)}>Crear el mío <ArrowUpRight size={14} aria-hidden="true"/></Link></div>
  </div>;
}
