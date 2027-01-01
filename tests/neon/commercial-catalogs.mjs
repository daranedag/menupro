// Real Postgres regression. Only an isolated Neon branch or a disposable local
// cluster on loopback is allowed. All fixtures and settings are rolled back.
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import pg from 'pg';
import { connectionConfig, loadValidationEnvironment, migrationSources } from '../../scripts/neon-migrations.mjs';

const local = process.argv.includes('--local');
if (!local) await loadValidationEnvironment();
const client = new pg.Client(local ? { host:'127.0.0.1', port:55489, user:'menupro_test', database:'postgres' } : connectionConfig(process.env.DATABASE_URL_UNPOOLED));
await client.connect();
try {
  await client.query('BEGIN');
  if (local) {
    await client.query('CREATE TABLE public.menupro_schema_migrations (name text PRIMARY KEY, checksum text NOT NULL, applied_at timestamptz NOT NULL DEFAULT now())');
    for (const migration of await migrationSources()) {
      try {
        await client.query(migration.sql);
        await client.query('INSERT INTO public.menupro_schema_migrations(name,checksum) VALUES($1,$2)',[migration.name,migration.checksum]);
      }
      catch (error) { throw new Error(migration.name + ': ' + error.message); }
    }
  }
  const run = async (sql, values=[]) => {
    await client.query('SAVEPOINT menupro_commercial_test');
    try {
      const result=await client.query(sql,values);
      await client.query('RELEASE SAVEPOINT menupro_commercial_test');
      return result.rows;
    } catch(error) {
      await client.query('ROLLBACK TO SAVEPOINT menupro_commercial_test');
      throw error;
    }
  };
  const one=async(sql,values=[]) => (await run(sql,values))[0];
  const as=async(id,role='menupro_authenticated')=>{
    await client.query('RESET ROLE');
    await client.query('SET LOCAL ROLE '+role);
    await client.query("SELECT set_config('menupro.user_id',$1,true)",[id||'']);
  };
  const reset=()=>client.query('RESET ROLE');
  const suffix=randomUUID().slice(0,8);
  const secret=randomUUID()+randomUUID();
  await run("INSERT INTO public.menupro_system_keys(name,secret_hash) VALUES('worker',$1) ON CONFLICT(name) DO UPDATE SET secret_hash=excluded.secret_hash",[createHash('sha256').update(secret).digest('hex')]);
  await run("UPDATE public.menupro_commercial_settings SET grupo_enabled=true,annual_enabled=true WHERE id");
  const [owner,other]=await run("INSERT INTO public.menupro_users(provider_id,email,email_verified) VALUES($1,$2,true),($3,$4,true) RETURNING id",[randomUUID(),suffix+'@example.invalid',randomUUID(),'other-'+suffix+'@example.invalid']);
  await as(owner.id);
  const {data:session}=await one("SELECT public.menupro_panel_session() AS data");
  const business=session.business_id;
  const create=async(name)=> (await one("SELECT public.menupro_create_restaurant($1,$2,$3,'','','','',true) AS id",[business,name,name+'-'+suffix])).id;
  const first=await create('servicios');
  const status=async()=> (await one("SELECT public.menupro_panel_session($1) AS data",[business])).data.subscription;
  const imageAccess=async()=> (await one('SELECT public.menupro_has_image_access($1) AS allowed',[business])).allowed;
  await one("SELECT public.menupro_start_catalog_trial($1,$2,$3,'+56912345678','','','',true,true,'services') AS data",[business,first,'Studio '+suffix]);
  assert.equal((await status()).access_phase,'trial');
  assert.equal((await status()).max_establishments,1);
  assert.equal(await imageAccess(),true);
  await assert.rejects(create('segundo'),{code:'P0001'});
  const menu=await one("SELECT id,slug FROM public.menupro_menus WHERE restaurant_id=$1",[first]);
  await run("UPDATE public.menupro_menus SET name='Servicios y asesorías',is_published=true WHERE id=$1",[menu.id]);
  await one("SELECT public.menupro_save_billing_profile($1,'12345678-5','Cliente prueba','Calle Prueba 123','Valdivia',$2,'emitter')",[business,suffix+'@example.invalid']);
  const quote=(plan,cycle='monthly',purpose='subscription')=>one("SELECT public.menupro_quote($1,$2,$3,$4) AS data",[business,plan,cycle,purpose]);
  const localQuote=(await quote('local')).data;
  assert.equal(localQuote.honorarium_gross,7992);
  assert.equal((await quote('local','annual')).data.honorarium_gross,89910);
  const groupQuote=(await quote('grupo')).data;
  assert.equal(groupQuote.honorarium_gross,19992);
  const {data:checkout}=await one("SELECT public.menupro_reserve_checkout($1,'grupo','monthly','subscription',true) AS data",[business]);
  const provider='test-'+suffix;
  const payId='stage6-'+suffix;
  const apply=async(id,amount,status='approved',refunded=0)=>one(
    "SELECT public.menupro_apply_payment($1,$2,$3,$4,$5,$6,'CLP',now(),now(),now(),$7) AS data",
    [secret,checkout.id,id,id+'-invoice',status,amount,refunded]);
  // Authorized provider + approval are simulated, never call Mercado Pago.
  await as(null,'menupro_anon');
  await apply(payId+'-rejected',19992,'rejected');
  await as(owner.id);
  assert.equal((await status()).access_phase,'trial');
  assert.equal((await status()).welcome_payments_used,0);
  await as(null,'menupro_anon');
  await apply(payId,19992);
  await as(owner.id);
  assert.equal((await status()).access_phase,'trial');
  assert.equal((await status()).max_restaurants,1);
  assert.equal(await imageAccess(),true);
  await assert.rejects(create('segundo'),{code:'P0001'});
  assert.equal((await status()).welcome_payments_used,1);
  const fiscal=await one("SELECT honorarium_gross,paid_amount FROM public.menupro_fiscal_documents WHERE payment_id=$1",[payId]);
  assert.equal(fiscal.honorarium_gross,19992);
  assert.equal(fiscal.paid_amount,19992);
  await reset();
  // Move the synthetic confirmed period into the present.
  await run("UPDATE public.menupro_subscriptions SET trial_ends_at=now()-interval '1 day',current_period_start=now()-interval '1 day',current_period_end=now()+interval '29 days',provider_subscription_id=$2,provider_status='authorized' WHERE business_id=$1",[business,provider]);
  await run("UPDATE public.menupro_payment_events SET period_start=now()-interval '1 day',period_end=now()+interval '29 days' WHERE provider_payment_id=$1",[payId]);
  await as(owner.id);
  assert.equal((await status()).access_phase,'paid');
  assert.equal((await status()).max_establishments,3);
  const second=await create('productos');
  const third=await create('mixto');
  await run("UPDATE public.menupro_restaurants SET business_type='products' WHERE id=$1",[second]);
  await run("UPDATE public.menupro_restaurants SET business_type='mixed' WHERE id=$1",[third]);
  const productCatalog=await one("INSERT INTO public.menupro_menus(restaurant_id,name,slug,catalog_type,is_published) VALUES($1,'Productos','productos','products',true) RETURNING id,slug",[second]);
  const secondSlug=(await one('SELECT slug FROM public.menupro_restaurants WHERE id=$1',[second])).slug;
  const publicCatalog=()=>one('SELECT public.menupro_public_menu($1,$2) AS data',[secondSlug,productCatalog.slug]);
  await assert.rejects(create('cuarto'),{code:'P0001'});
  await one("SELECT public.menupro_schedule_downgrade($1,$2)",[business,second]);
  await assert.rejects(one("SELECT public.menupro_archive_restaurant($1,true)",[second]),{code:'P0001'});
  await as(other.id);
  await assert.rejects(one("SELECT public.menupro_schedule_downgrade($1,$2)",[business,first]),{code:'42501'});
  assert.equal(await imageAccess(),false);
  assert.deepEqual(await run('SELECT * FROM public.menupro_fiscal_documents WHERE payment_id=$1',[payId]),[]);
  await reset();
  await run("UPDATE public.menupro_subscriptions SET status='past_due' WHERE business_id=$1",[business]);
  await as(owner.id);
  assert.equal(await imageAccess(),true); // rejected renewal does not revoke paid access early.
  await reset();
  await run("UPDATE public.menupro_subscriptions SET current_period_end=now()-interval '1 day',grace_until=now()+interval '6 days' WHERE business_id=$1",[business]);
  await run("UPDATE public.menupro_payment_events SET period_start=now()-interval '31 days',period_end=now()-interval '1 day' WHERE provider_payment_id=$1",[payId]);
  await as(owner.id);
  assert.equal((await status()).access_phase,'grace');
  assert.equal(await imageAccess(),false);
  await as(null,'menupro_anon');
  await apply(payId,19992); // duplicate must not credit another period.
  await apply(payId+'-renewal',7992);
  await as(owner.id);
  const reduced=await status();
  assert.equal(reduced.plan_id,'local'); assert.equal(reduced.max_establishments,1);
  assert.equal(reduced.active_establishments,1);
  assert.equal(reduced.welcome_payments_used,2);
  assert.equal(await imageAccess(),true);
  assert.equal((await one('SELECT archived_at FROM public.menupro_restaurants WHERE id=$1',[second])).archived_at,null);
  assert.ok((await one('SELECT archived_at FROM public.menupro_restaurants WHERE id=$1',[first])).archived_at);
  assert.ok(await one('SELECT id FROM public.menupro_menus WHERE id=$1',[menu.id]));
  await as(null,'menupro_anon');
  assert.equal((await publicCatalog()).data.menu.id,productCatalog.id);
  await as(owner.id);
  await assert.rejects(one("SELECT public.menupro_archive_restaurant($1,false)",[first]),{code:'P0001'});
  await one("SELECT public.menupro_cancel_subscription($1)",[business]);
  assert.equal((await status()).access_phase,'paid');
  await reset();
  await run("UPDATE public.menupro_subscriptions SET current_period_end=now()-interval '1 day',grace_until=NULL WHERE business_id=$1",[business]);
  await as(owner.id);
  assert.equal((await status()).has_access,false); assert.equal(await imageAccess(),false);
  await assert.rejects(create('expirado'),{code:'P0001'});
  await as(null,'menupro_anon');
  assert.equal((await publicCatalog()).data.unavailable,true);
  await as(owner.id);
  const {data:reactivation}=await one("SELECT public.menupro_reserve_checkout($1,'local','monthly','subscription',true) AS data",[business]);
  const previousUses=(await status()).welcome_payments_used;
  await as(null,'menupro_anon');
  await one("SELECT public.menupro_apply_payment($1,$2,$3,$4,'approved',$5,'CLP',now(),now(),now(),0)",
    [secret,reactivation.id,payId+'-reactivation',payId+'-reactivation-invoice',reactivation.gross_amount]);
  assert.equal((await publicCatalog()).data.menu.id,productCatalog.id);
  await as(owner.id);
  assert.equal((await status()).access_phase,'paid');
  assert.equal((await status()).welcome_payments_used,previousUses);
  await reset();
  await run("UPDATE public.menupro_subscriptions SET current_period_end=now()-interval '1 day',cancel_at_period_end=true,courtesy_until=now()+interval '1 day',courtesy_plan_id='grupo' WHERE business_id=$1",[business]);
  await as(owner.id);
  assert.equal((await status()).access_phase,'courtesy'); assert.equal(await imageAccess(),false);
  assert.equal((await status()).max_establishments,3);
  console.log('PASS: demo, paid future, unchanged prices and welcome, fiscal privacy, group limit, downgrade, grace, cancellation, courtesy, external images and isolation.');
} finally {
  await client.query('ROLLBACK');
  await client.end();
}
