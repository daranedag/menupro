// Real Postgres integration check, isolated by one transaction + ROLLBACK.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { connectionConfig, loadValidationEnvironment } from '../../scripts/neon-migrations.mjs';
import { createDatabase } from '../../src/lib/neon-database.mjs';

await loadValidationEnvironment();
const client = new pg.Client(connectionConfig(process.env.DATABASE_URL_UNPOOLED));
await client.connect();
try {
  await client.query('BEGIN');
  const users = (await client.query(`INSERT INTO public.menupro_users(provider_id,email,email_verified)
    VALUES($1,$2,true),($3,$4,true),($5,'daranedag@gmail.com',true) RETURNING id`,
    [randomUUID(),'one@menupro.invalid',randomUUID(),'two@menupro.invalid',randomUUID()])).rows;
  const asUser = async (id, role='menupro_authenticated') => {
    await client.query('RESET ROLE');
    await client.query('SET LOCAL ROLE ' + role);
    await client.query("SELECT set_config('menupro.user_id',$1,true)",[id || '']);
  };
  const run = async query => {
    // Savepoints let negative authorization tests recover without losing the
    // outer transaction, so no test data can survive this script.
    await client.query('SAVEPOINT menupro_test');
    try { const result=await client.query(query); await client.query('RELEASE SAVEPOINT menupro_test'); return result; }
    catch (error) { await client.query('ROLLBACK TO SAVEPOINT menupro_test'); throw error; }
  };
  const db = createDatabase(run);
  await asUser(users[0].id);
  const session = await db.rpc('menupro_panel_session'); assert.equal(session.error,null);
  const business=session.data.business_id;
  assert.ok(business); assert.equal(session.data.is_admin,false);
  const restaurantId=await db.rpc('menupro_create_restaurant',{p_business_id:business,p_name:'Neon validation',p_slug:'neon-validation-'+randomUUID().slice(0,8),p_phone:'+56987654321',p_address:'Calle Uno 123',p_city:'Santiago'});
  assert.equal(restaurantId.error,null);
  const restaurant=(await db.from('menupro_restaurants').select('id,slug').eq('id',restaurantId.data).single()).data;
  assert.ok(restaurant);
  const trial=await db.rpc('menupro_start_trial',{ p_business_id:business,p_restaurant_id:restaurant.id,p_name:'Neon validation',p_phone:'+56987654321',p_address:'Calle Uno 123',p_city:'Santiago',p_accept_terms:true });
  assert.equal(trial.error,null); assert.equal(trial.data.status,'trial');
  const menu=await db.from('menupro_menus').select('id,slug,sections:menupro_menu_sections(id,items:menupro_menu_items(id,price,tags))').eq('restaurant_id',restaurant.id).single();
  assert.equal(menu.error,null); assert.ok(menu.data.sections[0].items.length);
  const saved=await db.from('menupro_menus').update({name:'Carta en Neon',is_published:true}).eq('id',menu.data.id).select('id,name').single();
  assert.equal(saved.data.name,'Carta en Neon');
  const dish=menu.data.sections[0].items[0];
  const updated=await db.from('menupro_menu_items').update({price:1234,tags:['vegano'],available:false}).eq('id',dish.id).select('id,price,tags,available').single();
  assert.equal(updated.error,null); assert.deepEqual(updated.data.tags,['vegano']);
  assert.equal(updated.data.available,false);
  // New catalog model, inherited contact, galleries and duplication in the trial.
  const query = (text, values=[]) => run({text,values});
  assert.equal((await query('SELECT public.menupro_has_image_access($1) AS allowed',[business])).rows[0].allowed,true);
  await query("UPDATE public.menupro_restaurants SET business_type='mixed',contact=$2 WHERE id=$1",
    [restaurant.id,JSON.stringify({mode:'custom',phone:'+56987654321'})]);
  await query("UPDATE public.menupro_menus SET catalog_type='mixed' WHERE id=$1",[menu.data.id]);
  const section=menu.data.sections[0].id;
  const product=(await query(`INSERT INTO public.menupro_menu_items(section_id,name,item_type,price,price_mode,sku)
    VALUES($1,'Producto','product',5000,'from','TEST') RETURNING id`,[section])).rows[0].id;
  const service=(await query(`INSERT INTO public.menupro_menu_items(section_id,name,item_type,price,price_mode,duration_minutes,contact)
    VALUES($1,'Servicio','service',NULL,'quote',30,'{"mode":"disabled"}') RETURNING id`,[section])).rows[0].id;
  await assert.rejects(query("UPDATE public.menupro_menus SET catalog_type='products' WHERE id=$1",[menu.data.id]),{code:'23514'});
  await assert.rejects(query("UPDATE public.menupro_menu_items SET price=0 WHERE id=$1",[service]),{code:'23514'});
  await assert.rejects(query("UPDATE public.menupro_menu_items SET contact='{\"mode\":\"custom\",\"url\":\"javascript:alert(1)\"}' WHERE id=$1",[service]),{code:'23514'});
  const source=(await query(`INSERT INTO public.menupro_image_sources(business_id,provider,name,base_url)
    VALUES($1,'public','Prueba','https://images.example.com/test') RETURNING id`,[business])).rows[0].id;
  const assets=[];
  for(let n=0;n<6;n++){
    const a=await db.rpc('menupro_register_verified_image',{p_source_id:source,p_url:'https://images.example.com/test/'+n+'.jpg',p_name:'Foto '+n,
      p_provider:'public',p_base_url:'https://images.example.com/test',p_folder:'/',p_connection_hash:createHash('sha256').update('').digest('hex')});
    assert.equal(a.error,null); assets.push(a.data.id);
  }
  await query('SELECT public.menupro_set_item_images($1,$2::uuid[])',[product,assets.slice(0,5)]);
  await assert.rejects(query('SELECT public.menupro_set_item_images($1,$2::uuid[])',[product,assets]),{code:'23514'});
  assert.equal((await query('SELECT count(*)::int AS n FROM public.menupro_item_images WHERE item_id=$1',[product])).rows[0].n,5);
  await query("UPDATE public.menupro_image_sources SET base_url='https://new.example.com' WHERE id=$1",[source]);
  const stale=await db.rpc('menupro_register_verified_image',{p_source_id:source,p_url:'https://images.example.com/test/late.jpg',p_name:'Late',
    p_provider:'public',p_base_url:'https://images.example.com/test',p_folder:'/',p_connection_hash:createHash('sha256').update('').digest('hex')});
  assert.equal(stale.error.code,'P0001');
  assert.equal((await query('SELECT delivery_base_url FROM public.menupro_image_assets WHERE id=$1',[assets[0]])).rows[0].delivery_base_url,'https://images.example.com/test');
  const cloned=(await query('SELECT public.menupro_duplicate_catalog($1,$2,$3) AS id',[menu.data.id,'Copia','copia-'+randomUUID().slice(0,8)])).rows[0].id;
  assert.equal((await query('SELECT is_published FROM public.menupro_menus WHERE id=$1',[cloned])).rows[0].is_published,false);
  assert.equal((await query(`SELECT count(*)::int AS n FROM public.menupro_item_images g
    JOIN public.menupro_menu_items i ON i.id=g.item_id JOIN public.menupro_menu_sections s ON s.id=i.section_id
    WHERE s.menu_id=$1`,[cloned])).rows[0].n,5);
  await asUser(users[1].id);
  assert.equal((await query('SELECT count(*)::int AS n FROM public.menupro_item_images WHERE item_id=$1',[product])).rows[0].n,0);
  await assert.rejects(query('SELECT public.menupro_set_item_images($1,$2::uuid[])',[product,assets.slice(0,1)]),{code:'42501'});
  await assert.rejects(query('SELECT public.menupro_duplicate_catalog($1,$2,$3)',[menu.data.id,'Intrusion','intrusion']),{code:'42501'});
  assert.deepEqual((await db.from('menupro_menus').select('id').eq('id',menu.data.id)).data,[]);
  assert.deepEqual((await db.from('menupro_menus').update({name:'Intrusion'}).eq('id',menu.data.id).select('id')).data,[]);
  assert.equal((await db.from('menupro_storage_objects').insert([{bucket:'menupro_fiscal',key:'bad.pdf',size:6,mime_type:'application/pdf',content:Buffer.from('%PDF-x')}])).error.code,'42501');
  assert.equal((await db.from('menupro_users').select('email')).error.code,'42501');
  await asUser(null,'menupro_anon');
  assert.equal((await db.from('menupro_menus').select('id')).error.code,'42501');
  const publicMenu=await db.rpc('menupro_public_menu',{p_restaurant_slug:restaurant.slug,p_menu_slug:menu.data.slug});
  assert.equal(publicMenu.error,null); assert.equal(publicMenu.data.menu.name,'Carta en Neon');
  const publicItems=publicMenu.data.menu.sections.flatMap(s=>s.items);
  assert.equal(publicItems.find(i=>i.id===product).images.length,5);
  assert.equal(publicItems.find(i=>i.id===product).effective_contact.phone,'+56987654321');
  assert.equal(publicItems.find(i=>i.id===service).price,null);
  assert.equal(publicItems.find(i=>i.id===service).effective_contact.mode,'disabled');
  const directory=await db.rpc('menupro_public_establishment',{p_slug:restaurant.slug});
  assert.equal(directory.error,null);
  assert.deepEqual(directory.data.catalogs.map(c=>c.id),[menu.data.id]);
  assert.ok(!JSON.stringify(publicMenu.data).includes('encrypted_key'));
  assert.ok(!JSON.stringify(publicMenu.data).includes(users[0].id));
  await asUser(users[0].id);
  await query('UPDATE public.menupro_menu_items SET visible=false WHERE id=$1',[service]);
  await asUser(null,'menupro_anon');
  const hidden=await db.rpc('menupro_public_menu',{p_restaurant_slug:restaurant.slug,p_menu_slug:menu.data.slug});
  assert.ok(!hidden.data.menu.sections.flatMap(s=>s.items).some(i=>i.id===service));
  await client.query('RESET ROLE');
  await query("UPDATE public.menupro_subscriptions SET trial_started_at=now()-interval '16 days',trial_ends_at=now()-interval '1 day' WHERE business_id=$1",[business]);
  await asUser(users[0].id);
  assert.equal((await query('SELECT public.menupro_has_image_access($1) AS allowed',[business])).rows[0].allowed,false);
  await assert.rejects(query('SELECT public.menupro_register_image($1,$2,$3)',[source,'https://new.example.com/photo.jpg','Expired']),{code:'42501'});
  assert.equal((await query('SELECT count(*)::int AS n FROM public.menupro_item_images WHERE item_id=$1',[product])).rows[0].n,5);
  await asUser(null,'menupro_anon');
  assert.equal((await db.rpc('menupro_public_establishment',{p_slug:restaurant.slug})).data.unavailable,true);
  await asUser(users[2].id);
  assert.equal((await db.rpc('menupro_panel_session')).data.is_admin,true);
  const pdf=Buffer.from('%PDF-test-data');
  const upload=await db.from('menupro_storage_objects').insert([{bucket:'menupro_fiscal',key:business+'/test.pdf',size:pdf.length,mime_type:'application/pdf',content:pdf}]);
  assert.equal(upload.error,null);
  const download=await db.from('menupro_storage_objects').select('content').eq('key',business+'/test.pdf').single();
  assert.deepEqual(download.data.content,pdf);
  await asUser(users[1].id);
  assert.equal((await db.from('menupro_storage_objects').select('content').eq('key',business+'/test.pdf').maybeSingle()).data,null);
  console.log('PASS: session, trial, nested menus, updates, public menu, tenant RLS, private PDFs, admin permissions. All fixtures rolled back.');
} finally { await client.query('ROLLBACK'); await client.end(); }
