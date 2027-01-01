import Link from 'next/link';
import { ArrowUpRight, UtensilsCrossed, ShoppingBag, CalendarClock, Layers3 } from 'lucide-react';
import { solutions, demoPath } from '@/lib/marketing.mjs';

export const solutionIcons = [UtensilsCrossed, ShoppingBag, CalendarClock, Layers3];

export default function SolutionCards() {
  return <div className="solution-grid">{solutions.map((solution, i) => {
    const Icon = solutionIcons[i];
    return <article className="solution-card" key={solution.type}><div className="solution-card-top"><Icon size={27} strokeWidth={1.6} aria-hidden="true"/><span>{solution.label}</span></div><h3><Link href={solution.path}>{solution.heading}</Link></h3><p>{solution.description}</p><div className="solution-card-links"><Link href={solution.path} aria-label={'Ver solución de '+solution.label.toLowerCase()}>Ver solución <ArrowUpRight size={15} aria-hidden="true"/></Link><Link href={demoPath(solution)} aria-label={'Abrir demo de '+solution.label.toLowerCase()}>Abrir demo <ArrowUpRight size={15} aria-hidden="true"/></Link></div></article>;
  })}</div>;
}
