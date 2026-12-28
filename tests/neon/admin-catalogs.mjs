import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { migrationSources, connectionConfig, loadValidationEnvironment } from '../../scripts/neon-migrations.mjs';

// Local-only mode expects a disposable, empty cluster on loopback. Never
// accept an arbitrary connection string. Neon mode is restricted to validation.
const local=process.argv.includes('--local');
if(!local) await loadValidationEnvironment();
const client=new pg.Client(local?{host:'127.0.0.1',port:55489,user:'menupro_test',database:'postgres'}:connectionConfig(process.env.DATABASE_URL_UNPOOLED));
await client.connect();
try {
 await client.query('BEGIN');
 if(local) {
   await client.query('CREATE TABLE public.menupro_schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
   for(const m of await migrationSources()) {
     try {await client.query(m.sql);await client.query('INSERT INTO public.menupro_schema_migrations(name,checksum) VALUES($1,$2)',[m.name,m.checksum]);} catch(e){throw new Error(m.name+': '+e.message);}
   }
 }
 const run=async(sql,args=[])=>{
   await client.query('SAVEPOINT menupro_admin_test');
   try {const r=await client.query(sql,args);await client.query('RELEASE SAVEPOINT menupro_admin_test');return r.rows;}
   catch(e){await client.query('ROLLBACK TO SAVEPOINT menupro_admin_test');throw e;}
 };
 const as=async(id,role='menupro_authenticated')=>{
   await client.query('RESET ROLE');await client.query('SET LOCAL ROLE '+role);
   await client.query("SELECT set_config('menupro.user_id',$1,true)",[id||'']);
 };
 const suffix=randomUUID().slice(0,8);
 const [owner,other,admin]=await run("INSERT INTO public.menupro_users(provider_id,email,email_verified) VALUES($1,$2,true),($3,$4,true),($5,'daranedag@gmail.com',true) RETURNING id",[randomUUID(),'owner-'+suffix+'@example.invalid',randomUUID(),'other-'+suffix+'@example.invalid',randomUUID()]);
 await as(admin.id);
 const inviteEmail='owner-'+suffix+'@example.invalid';
 const [{data:prepared}]=await run("SELECT public.menupro_admin_prepare_catalog($1,$2,'services') AS data",['Studio '+suffix,inviteEmail]);
 await assert.rejects(run("SELECT public.menupro_admin_prepare_catalog($1,$2,'mixed')",['Duplicate',inviteEmail]),{code:'P0001'});
 const directory=(search='',rubro='all',catalog='all',access='all',provider='all')=>run("SELECT public.menupro_admin_catalog_directory($1,$2,$3,$4,$5,0) AS data",[search,rubro,catalog,access,provider]);
 let [{data:list}]=await directory(suffix,'services');
 assert.equal(list.metrics.businesses,1);
 assert.equal(list.rows[0].rubros[0],'services');
 assert.equal(list.rows[0].catalog_count,0);
 await as(other.id);
 await assert.rejects(directory(),{code:'42501'});
 await assert.rejects(run('SELECT public.menupro_admin_catalog_details($1)',[prepared.businessId]),{code:'42501'});
 await assert.rejects(run("SELECT public.menupro_admin_prepare_catalog('Forbidden','test@example.invalid','mixed')"),{code:'42501'});
 assert.equal((await run('SELECT public.menupro_demo_type($1) AS data',[prepared.businessId]))[0].data,null);
 await assert.rejects(run('SELECT public.menupro_accept_invitation($1)',[prepared.invitationId]),{code:'42501'});
 await as(owner.id);
 await run('SELECT public.menupro_accept_invitation($1)',[prepared.invitationId]);
 assert.equal((await run('SELECT public.menupro_demo_type($1) AS data',[prepared.businessId]))[0].data,'services');
 const [{id:restaurant}]=await run("SELECT public.menupro_create_restaurant($1,$2,$3,$4,'','','',true) AS id",[prepared.businessId,'Studio '+suffix,'stage5-'+suffix,'+56912345678']);
 const [{data:trial}]=await run("SELECT public.menupro_start_catalog_trial($1,$2,$3,$4,'','','',true,true,'services') AS data",[prepared.businessId,restaurant,'Studio '+suffix,'+56912345678']);
 assert.equal(trial.status,'trial');
 const [menu]=await run('SELECT id,catalog_type,is_published FROM public.menupro_menus WHERE restaurant_id=$1',[restaurant]);
 assert.equal(menu.catalog_type,'services');assert.equal(menu.is_published,false);
 const [item]=await run('SELECT i.item_type,i.price_mode FROM public.menupro_menu_items i JOIN public.menupro_menu_sections s ON s.id=i.section_id WHERE s.menu_id=$1',[menu.id]);
 assert.equal(item.item_type,'service');assert.equal(item.price_mode,'quote');
 const [{id:source}]=await run("INSERT INTO public.menupro_image_sources(business_id,provider,name,base_url,encrypted_key) VALUES($1,'imagekit','Test','https://ik.imagekit.io/test','v1.mock-secret') RETURNING id",[prepared.businessId]);
 const hash=createHash('sha256').update('v1.mock-secret').digest('hex');
 await run("SELECT public.menupro_record_image_health($1,$2,'error','catalog')",[source,hash]);
 await as(other.id);
 await assert.rejects(run("SELECT public.menupro_record_image_health($1,$2,'verified','catalog')",[source,hash]),{code:'42501'});
 await as(admin.id);
 let [{data:details}]=await run('SELECT public.menupro_admin_catalog_details($1) AS data',[prepared.businessId]);
 assert.equal(details.images.provider.status,'error');assert.equal(details.catalogs[0].catalog_type,'services');
 assert.ok(!JSON.stringify(details).includes('mock-secret'));assert.ok(!JSON.stringify(details).includes('ik.imagekit.io'));
 await assert.rejects(run('SELECT * FROM public.menupro_image_connection_health'),{code:'42501'});
 assert.deepEqual(await run('SELECT id FROM public.menupro_image_sources WHERE id=$1',[source]),[]);
 [{data:list}]=await directory(suffix,'services','services','active','error');
 assert.equal(list.metrics.businesses,1);assert.equal(list.metrics.provider_errors,1);
 assert.equal(list.metrics.catalogs,1);assert.equal(list.metrics.published,0);
 await as(owner.id);
 await run("UPDATE public.menupro_image_sources SET encrypted_key='v1.new-secret' WHERE id=$1",[source]);
 await run("SELECT public.menupro_record_image_health($1,$2,'error','catalog')",[source,hash]);
 await as(admin.id);
 [{data:details}]=await run('SELECT public.menupro_admin_catalog_details($1) AS data',[prepared.businessId]);
 assert.equal(details.images.provider.status,null);
 const [{data:claims}]=await run("SELECT public.menupro_admin_catalog_claims('granted','services',0) AS data");
 assert.ok(claims.some(c=>c.name==='Studio '+suffix));
 // A second claim by the same verified actor must be reviewed. Its selected
 // rubro must survive the review and determine the sample produced on approval.
 const [{data:second}]=await run("SELECT public.menupro_admin_prepare_catalog($1,$2,'products') AS data",['Shop '+suffix,inviteEmail]);
 await as(owner.id);
 await run('SELECT public.menupro_accept_invitation($1)',[second.invitationId]);
 const [{id:shop}]=await run("SELECT public.menupro_create_restaurant($1,$2,$3,$4,'','','',true) AS id",[second.businessId,'Shop '+suffix,'shop-'+suffix,'+56987654321']);
 const [{data:review}]=await run("SELECT public.menupro_start_catalog_trial($1,$2,$3,$4,'','','',true,true,'products') AS data",[second.businessId,shop,'Shop '+suffix,'+56987654321']);
 assert.equal(review.status,'review');
 await as(admin.id);
 const [{data:pending}]=await run("SELECT public.menupro_admin_catalog_claims('review','products',0) AS data");
 const claim=pending.find(c=>c.name==='Shop '+suffix);assert.ok(claim);
 await run("SELECT public.menupro_admin_review($1,true,'Validación local de negocio distinto')",[claim.id]);
 const [{data:shopDetails}]=await run('SELECT public.menupro_admin_catalog_details($1) AS data',[second.businessId]);
 assert.equal(shopDetails.catalogs[0].catalog_type,'products');
 assert.equal(shopDetails.catalogs[0].is_published,false);
 await assert.rejects(run("SELECT public.menupro_admin_review($1,true,'Intento duplicado')",[claim.id]),{code:'P0001'});
 await as(null,'menupro_anon');
 await assert.rejects(directory(),{code:'42501'});
 console.log('PASS: stage 5 admin directory, segmentation, invitation, service seed, claims, safe image health and tenant permissions');
}finally{
 await client.query('ROLLBACK').catch(()=>{});await client.end();
}
