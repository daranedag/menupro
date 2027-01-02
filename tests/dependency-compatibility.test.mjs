import test from 'node:test';
import assert from 'node:assert/strict';
import i18n from '../src/i18n/config.js';
import { api } from '../src/api/client.js';

test('i18next retains Spanish and English catalogue translations', async () => {
  await i18n.changeLanguage('es');
  assert.equal(i18n.t('dashboard.menus'), 'Mis catálogos');
  await i18n.changeLanguage('en');
  assert.equal(i18n.t('dashboard.menus'), 'My Catalogs');
  await i18n.changeLanguage('es');
});
test('Axios client preserves wrapped BFF results and error messages without network access', async () => {
  const adapter = async config => ({config, data:{success:true,data:{id:'catalogue-1'}}, status:200, statusText:'OK', headers:{}});
  const result = await api.get('/api/menus/catalogue-1', {adapter});
  assert.deepEqual(result.data,{id:'catalogue-1'});
  const badAdapter = async config => {throw Object.assign(new Error('Bad request'), {config,response:{status:400,data:{error:'Datos inválidos.'}}});};
  await assert.rejects(api.get('/api/menus/catalogue-1',{adapter:badAdapter}), /Datos inválidos\./);
});
