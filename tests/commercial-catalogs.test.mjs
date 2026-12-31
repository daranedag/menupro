import test from 'node:test';
import assert from 'node:assert/strict';
import { establishmentUsage, scheduledDowngrade, planAvailable } from '../src/lib/commercial.mjs';
import { subscriptionDisplay } from '../src/lib/subscription-display.mjs';

test('all establishment types use the same plan limit; archived establishments do not consume a slot', () => {
  const establishments=[{id:'1',business_type:'services',no_physical_location:true},{id:'2',business_type:'products'},{id:'3',business_type:'mixed',archived_at:'2026-12-01'}];
  assert.deepEqual(establishmentUsage({max_establishments:3},establishments),{active:2,limit:3,remaining:1});
  assert.deepEqual(establishmentUsage({max_restaurants:1},establishments),{active:2,limit:1,remaining:0});
  assert.deepEqual(establishmentUsage(null),{active:0,limit:null,remaining:null});
});
test('downgrade retains the selected establishment, but rejects archived selections in display', () => {
  const subscription={pending_plan_id:'local',pending_restaurant_id:'2',current_period_end:'2027-01-01'};
  assert.equal(scheduledDowngrade(subscription,[{id:'2',name:'Studio'}]).selected.name,'Studio');
  assert.equal(scheduledDowngrade(subscription,[{id:'2',archived_at:'2026-12-31'}]).selected,null);
  assert.equal(scheduledDowngrade({pending_plan_id:null}),null);
});
test('a future approved paid period during the trial is scheduled, not active', () => {
  const now=Date.parse('2026-12-31T12:00:00Z');
  const subscription={access_phase:'trial',plan_id:'grupo',current_period_start:'2027-01-05',current_period_end:'2027-02-05'};
  const view=subscriptionDisplay(subscription,null,now);
  assert.equal(view.paid,false);
  assert.equal(view.scheduledPaid,true);
  assert.equal(view.title,'Período pagado programado');
  assert.equal(subscriptionDisplay({...subscription,access_phase:'paid'},null,now).paid,true);
  assert.equal(subscriptionDisplay({...subscription,access_phase:'grace'},null,now).paid,false);
});
test('launch switches stay independent of catalog types and existing payments',()=>{
  assert.equal(planAvailable('local','monthly'),true);
  assert.equal(planAvailable('grupo','monthly'),false);
  assert.equal(planAvailable('local','annual'),false);
  assert.equal(planAvailable('grupo','annual',{grupo_enabled:true,annual_enabled:true}),true);
});
