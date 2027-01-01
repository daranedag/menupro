// Runs against the already-built local app, never a production deployment.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { marketingPaths, solutions, MARKETING_ORIGIN, demoPath } from '../src/lib/marketing.mjs';
const root=fileURLToPath(new URL('..',import.meta.url));
process.loadEnvFile(join(root,'.env.neon-validation.local'));
assert.equal(process.env.NEON_BRANCH,'menupro-migration-validation');
const port=3177, origin=`http://127.0.0.1:${port}`;
const env={...process.env,APP_URL:origin,VERCEL_ENV:'preview',MENUPRO_BILLING_MODE:'disabled',MENUPRO_EMAIL_ENABLED:'false',NEXT_TELEMETRY_DISABLED:'1'};
const server=spawn(process.execPath,[join(root,'node_modules/next/dist/bin/next'),'start','-p',String(port),'-H','127.0.0.1'],{cwd:root,env,stdio:'ignore'});
const screenshots=process.argv[2]||join(tmpdir(),'menupro-stage7-screens');
let browser;
try {
  for(let i=0;i<50;i++){try{if((await fetch(origin)).ok)break;}catch{} if(i===49)throw new Error('Local app did not start'); await new Promise(r=>setTimeout(r,300));}
  await mkdir(screenshots,{recursive:true});
  browser=await chromium.launch({channel:'chrome',headless:true});
  const page=await browser.newPage({viewport:{width:1440,height:1000},colorScheme:'light'});
  const errors=[]; page.on('pageerror',error=>errors.push(error.message));
  const open=async path=>{const response=await page.goto(origin+path,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200,path);};
  for(const path of marketingPaths){await open(path);assert.equal(await page.locator('h1').count(),1,path);assert.equal(new URL(await page.locator('link[rel=canonical]').getAttribute('href')).href,new URL(path,MARKETING_ORIGIN).href,path);if(['/soluciones','/catalogo-digital-productos','/menu-digital-restaurantes','/precios','/contacto'].includes(path))await page.screenshot({path:join(screenshots,path.slice(1)+'-desktop.png'),fullPage:true});}
  assert.equal((await fetch(origin+'/valdivia')).status,404);
  assert.equal((await fetch(origin+'/demo/no-existe')).status,404);
  const sitemap=await (await fetch(origin+'/sitemap.xml')).text();
  for(const path of marketingPaths)assert.ok(sitemap.includes(new URL(path,MARKETING_ORIGIN).href),path);
  assert.ok(!sitemap.includes('/demo/'));
  assert.match(await (await fetch(origin+'/robots.txt')).text(),/Disallow: \//);
  assert.equal((await fetch(origin+'/images/og-catalogos.png')).status,200);
  await open('/'); await page.screenshot({path:join(screenshots,'home-desktop.png'),fullPage:true});
  assert.ok(JSON.parse(await page.locator('script[type="application/ld+json"]').textContent())['@graph'].some(node=>node['@type']==='SoftwareApplication'));
  await page.getByRole('button',{name:'Productos',exact:true}).click();
  assert.equal(await page.getByRole('link',{name:'Explorar catálogo'}).getAttribute('href'),'/demo/productos');
  await page.getByRole('link',{name:'Explorar catálogo'}).click(); await page.getByRole('heading',{name:'Colección de hogar'}).waitFor();
  await page.getByRole('button',{name:'Vista lista'}).click(); assert.equal(await page.getByRole('button',{name:'Vista lista'}).getAttribute('aria-pressed'),'true');
  await page.getByLabel('Solo disponibles').check(); assert.equal(await page.getByText('Cuenco artesanal').count(),0);
  await page.getByRole('searchbox').fill('taza'); assert.equal(await page.locator('.catalog-item').count(),1);
  await page.getByRole('button',{name:'WhatsApp — Taza de cerámica'}).click(); await page.getByText('No se ha enviado ningún mensaje.',{exact:false}).waitFor();
  for(const s of solutions){await open(demoPath(s)); assert.match(await page.locator('meta[name=robots]').getAttribute('content'),/noindex/); assert.ok(await page.locator('.catalog-item').count()>=3); await page.screenshot({path:join(screenshots,`demo-${s.slug}-desktop.png`),fullPage:true});}
  await open('/demo/mixto'); await page.getByLabel('Tipo de contenido').selectOption('service'); assert.equal(await page.locator('.catalog-item').count(),2);
  await page.getByRole('link',{name:'Crear mi catálogo gratis'}).click(); await page.waitForURL('**/app/login?register=true&rubro=mixed'); await page.getByRole('heading',{name:'Crea tu acceso'}).waitFor();
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('menupro-demo-rubro')||'null')?.type==='mixed');
  assert.equal((await fetch(origin+'/app/dashboard',{redirect:'manual'})).status,307);
  for(const width of [375,768,1024]){await page.setViewportSize({width,height:850});await open('/');assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'horizontal overflow '+width);if(width===375){await page.screenshot({path:join(screenshots,'home-mobile.png'),fullPage:true});await page.getByRole('button',{name:'Abrir menú'}).click();await page.getByRole('navigation',{name:'Navegación móvil'}).getByRole('link',{name:'Soluciones'}).click();await page.waitForURL('**/soluciones');}}
  await page.setViewportSize({width:375,height:850});for(const s of solutions){await open(demoPath(s));assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),s.slug);await page.screenshot({path:join(screenshots,`demo-${s.slug}-mobile.png`),fullPage:true});}
  for(const path of marketingPaths){await open(path);assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),path);if(['/soluciones','/catalogo-digital-productos','/menu-digital-restaurantes','/precios','/contacto'].includes(path))await page.screenshot({path:join(screenshots,path.slice(1)+'-mobile.png'),fullPage:true});}
  await page.emulateMedia({colorScheme:'dark',reducedMotion:'reduce'});await page.evaluate(()=>localStorage.setItem('theme','dark'));await open('/');await page.screenshot({path:join(screenshots,'home-dark-mobile.png'),fullPage:true});
  assert.deepEqual(errors,[],'browser errors');
  console.log('Marketing browser checks passed. Screenshots:',screenshots);
} finally {await browser?.close();server.kill();}
