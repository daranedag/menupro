import { test } from 'node:test';
import assert from 'node:assert/strict';
import { marketingPaths, solutions, localPages, solutionByPath, validBusinessType, registerPath, demoPath, whatsappPath, MARKETING_ORIGIN, marketingMetadata, isNonProduction, rememberDemoIntent, readDemoIntent } from '../src/lib/marketing.mjs';
import { marketingDemo, demoContactLinks } from '../src/lib/marketing-demos.mjs';
import { filterCatalog, contactLinks } from '../src/lib/public-catalog.mjs';

test('marketing route registry preserves existing URLs and contains each solution once', () => {
  assert.equal(new Set(marketingPaths).size, marketingPaths.length);
  for (const path of ['/menu-digital-restaurantes','/menu-digital-restaurantes-santiago','/menu-digital-restaurantes-valdivia']) assert.ok(marketingPaths.includes(path));
  for (const solution of solutions) { assert.equal(solutionByPath(solution.path), solution); assert.ok(marketingPaths.includes(solution.path)); assert.ok(!marketingPaths.includes(demoPath(solution))); }
  assert.equal(localPages.length, 4);
  assert.equal(solutionByPath('/valdivia'), undefined);
});
test('marketing canonicals use production domain and nonproduction environments are protected', () => {
  assert.equal(isNonProduction({VERCEL_ENV:'preview',APP_URL:MARKETING_ORIGIN}), true);
  assert.equal(isNonProduction({VERCEL_ENV:'production',APP_URL:MARKETING_ORIGIN}), false);
  assert.equal(isNonProduction({APP_URL:MARKETING_ORIGIN}), false);
  assert.equal(isNonProduction({APP_URL:'http://localhost:3000'}), true);
  const meta=marketingMetadata('/catalogo-digital-productos','Productos','Descripción',{noIndex:true});
  assert.equal(meta.alternates.canonical, MARKETING_ORIGIN+'/catalogo-digital-productos');
  assert.equal(meta.robots.index,false);
  assert.equal(meta.openGraph.url,meta.alternates.canonical);
});
test('demo routes use synthetic data and contacts cannot navigate in live mode', () => {
  for (const s of solutions) {
    const d=marketingDemo(s.slug);
    assert.equal(d.menu.catalogType,s.type);
    assert.ok(filterCatalog(d.menu).flatMap(s=>s.items).length>=3);
    assert.deepEqual(contactLinks(d.menu.effectiveContact),[]);
    assert.equal(demoContactLinks(d.menu.effectiveContact)[0].kind,'whatsapp');
    for (const item of d.menu.sections.flatMap(s=>s.items)) assert.deepEqual(contactLinks(item.effectiveContact),[]);
  }
  assert.equal(marketingDemo('unknown'),null);
  const mixed=marketingDemo('mixto').menu;
  assert.deepEqual(new Set(filterCatalog(mixed).flatMap(s=>s.items.map(i=>i.itemType))),new Set(['dish','product','service']));
  assert.equal(filterCatalog(mixed,{type:'service'}).flatMap(s=>s.items).length,2);
  assert.equal(filterCatalog(marketingDemo('productos').menu,{availableOnly:true}).flatMap(s=>s.items).length,2);
});
test('signup and contact links preserve only allowlisted rubro; intent expires', () => {
  assert.equal(validBusinessType('products'),'products');
  assert.equal(validBusinessType(['products']),null);
  assert.equal(registerPath('services'),'/app/register?rubro=services');
  assert.equal(registerPath('https://evil.invalid'),'/app/register');
  assert.ok(new URL(whatsappPath(solutions[1])).searchParams.get('text').includes('productos'));
  const values=new Map(); const storage={setItem:(k,v)=>values.set(k,v),getItem:k=>values.get(k),removeItem:k=>values.delete(k)};
  rememberDemoIntent('mixed',storage,100); assert.equal(readDemoIntent(storage,101),'mixed');
  assert.equal(readDemoIntent(storage,100+86400000),null);
  rememberDemoIntent(null,storage); assert.equal(readDemoIntent(storage,101),null);
});
