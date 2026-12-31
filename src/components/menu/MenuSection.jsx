'use client';
import MenuItem from './MenuItem';
export default function MenuSection({section,grid=false,mixed=false,first=false,legacy=false,demo=false}){
  return <section className="menu-section catalog-section" id={section.id} aria-labelledby={'section-'+section.id}>
    <div className="menu-section-header"><h2 id={'section-'+section.id}>{section.icon&&<span className="mr-2" aria-hidden="true">{section.icon}</span>}{section.name}</h2>{section.description&&<p>{section.description}</p>}</div>
    <div className={grid?'catalog-product-grid':'catalog-item-list'}>{section.items.map((item,index)=><MenuItem key={item.id} item={item} grid={grid} mixed={mixed} eager={first&&index===0} legacy={legacy} demo={demo}/>)}</div>
  </section>;
}
