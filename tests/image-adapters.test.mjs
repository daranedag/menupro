import test from 'node:test';
import assert from 'node:assert/strict';
import { createUpload, verifyTicket, verifyProviderAsset, sourceFingerprint, providerCredentials, listCloudinary, providerUsage, MAX_UPLOAD_BYTES } from '../src/server/image-adapters.mjs';

const source={id:'source',business_id:'business',provider:'imagekit',base_url:'https://ik.imagekit.io/shop',folder:'/products',encrypted_key:'encrypted'};
const creds={privateKey:'private_test',publicKey:'public_test'};
test('upload credentials are temporary, bound to actor, source and file path and never expose private key',()=>{
  const prior=process.env.MENUPRO_IMAGE_ENCRYPTION_KEY;
  process.env.MENUPRO_IMAGE_ENCRYPTION_KEY='a'.repeat(64);
  try {
    const upload=createUpload(source,creds,'actor',{mime:'image/jpeg',size:100},1000);
    assert.equal(upload.uploadUrl,'https://upload.imagekit.io/api/v2/files/upload');
    assert.ok(!JSON.stringify(upload).includes(creds.privateKey));
    const payload=JSON.parse(Buffer.from(upload.fields.token.split('.')[1],'base64url').toString());
    assert.equal(payload.folder,'/products');assert.equal(payload.exp,1180);assert.equal(payload.overwriteFile,false);
    assert.match(payload.checks,/5242880/);
    const ticket=verifyTicket(upload.ticket,{actor:'actor',source:sourceFingerprint(source)},1100);
    assert.match(ticket.expectedPath,/^\/products\/menupro-.*\.jpg$/);
    assert.throws(()=>verifyTicket(upload.ticket,{actor:'other'},1100));
    assert.throws(()=>verifyTicket(upload.ticket,{source:sourceFingerprint({...source,folder:'/other'})},1100));
    assert.throws(()=>verifyTicket(upload.ticket,{actor:'actor'},3000));
    assert.throws(()=>verifyTicket(upload.ticket+'x',{actor:'actor'},1100));
    assert.throws(()=>createUpload(source,creds,'actor',{mime:'image/svg+xml',size:100},1000));
    assert.throws(()=>createUpload(source,creds,'actor',{mime:'image/jpeg',size:MAX_UPLOAD_BYTES+1},1000));
    assert.equal(providerCredentials('private_legacy','imagekit').publicKey,null);
    assert.throws(()=>createUpload(source,{privateKey:'private_legacy'},'actor',{mime:'image/jpeg',size:100},1000));
    const cloud={...source,provider:'cloudinary',base_url:'https://res.cloudinary.com/shop/image/upload'};
    const signed=createUpload(cloud,{cloudName:'shop',apiKey:'123',apiSecret:'secret-test'},'actor',{mime:'image/png',size:100},1000);
    assert.equal(signed.fields.overwrite,'false');assert.equal(signed.fields.signature.length,64);
    assert.ok(!JSON.stringify(signed).includes('secret-test'));
  }finally{if(prior===undefined)delete process.env.MENUPRO_IMAGE_ENCRYPTION_KEY;else process.env.MENUPRO_IMAGE_ENCRYPTION_KEY=prior;}
});
test('ImageKit completion independently verifies actual provider metadata, not browser claims',async()=>{
  const ticket={expectedPath:'/products/file.jpg',mime:'image/jpeg'};
  const row={fileId:'id1',fileType:'image',isPrivateFile:false,filePath:ticket.expectedPath,url:source.base_url+ticket.expectedPath,name:'file.jpg',size:100,mime:'image/jpeg'};
  const result=await verifyProviderAsset({source,creds,externalId:'id1',ticket},async(url,opts)=>{
    assert.equal(url.href,'https://api.imagekit.io/v1/files/id1/details');assert.equal(opts.redirect,'error');
    return Response.json(row);
  });
  assert.equal(result.url,row.url);
  for(const patch of [{filePath:'/products/other.jpg'},{isPrivateFile:true},{size:MAX_UPLOAD_BYTES+1},{mime:'image/png'},{url:'https://evil.example.com/x.jpg'}]){
    await assert.rejects(()=>verifyProviderAsset({source,creds,externalId:'id1',ticket},async()=>Response.json({...row,...patch})));
  }
});
test('Cloudinary browse uses fixed API and filters external URLs; quota is not invented',async()=>{
  const baseUrl='https://res.cloudinary.com/shop/image/upload';
  const c={cloudName:'shop',apiKey:'123',apiSecret:'secret'};
  const listed=await listCloudinary({creds:c,baseUrl,folder:'/products',cursor:'next'},async(url,opts)=>{
    assert.equal(url.origin,'https://api.cloudinary.com');assert.equal(url.searchParams.get('prefix'),'products/');
    assert.equal(opts.redirect,'error');return Response.json({resources:[{public_id:'products/a',secure_url:baseUrl+'/v1/products/a.jpg'},
      {public_id:'products/b',secure_url:'https://evil.example.com/b.jpg'}],next_cursor:'more'});
  });
  assert.equal(listed.images.length,1);assert.equal(listed.nextCursor,'more');
  const usage=await providerUsage({...source,provider:'cloudinary'},c,async()=>Response.json({storage:{usage:400},bandwidth:{usage:100,limit:200}}));
  assert.deepEqual(usage.storage,{usage:400,limit:null});assert.deepEqual(usage.bandwidth,{usage:100,limit:200});
  const cloud={...source,provider:'cloudinary',base_url:baseUrl};
  const ticket={expectedId:'products/a',mime:'image/png'};
  const row={public_id:'products/a',resource_type:'image',type:'upload',format:'png',bytes:50,secure_url:baseUrl+'/v1/products/a.png'};
  const asset=await verifyProviderAsset({source:cloud,creds:c,externalId:'products/a',ticket},async()=>Response.json(row));
  assert.equal(asset.url,row.secure_url);
  for(const changed of [{bytes:MAX_UPLOAD_BYTES+1},{access_control:[{}]},{resource_type:'video'},{public_id:'products/b'}]) {
    await assert.rejects(()=>verifyProviderAsset({source:cloud,creds:c,externalId:'products/a',ticket},async()=>Response.json({...row,...changed})));
  }
});
