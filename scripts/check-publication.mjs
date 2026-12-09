import './cloudflare-email-test.mjs';
import fs from 'node:fs/promises';
import assert from 'node:assert/strict';
import worker from '../src/_worker.js';
const origin='https://eventpartner.ge', pages=['index.html','ru/index.html','ka/index.html'], urls=['/','/ru/','/ka/'];
const config=JSON.parse(await fs.readFile('wrangler.production.jsonc','utf8'));
assert.equal(config.name,'eventpartner-ge');assert.equal(config.workers_dev,false);
assert(!('routes' in config)&&!('route' in config));
assert.equal(config.send_email[0].destination_address,'order@swaggy.agency');
const expected=new Map();
for(let i=0;i<pages.length;i++){
 const bytes=await fs.readFile('dist/'+pages[i]), h=bytes.toString();
 assert(h.includes('content="G-K9YVTX0VDH"'));assert(h.includes('action="/api/lead"'));assert(h.includes('https://t.me/swaggyagency'));assert(!h.includes('noindex'));expected.set(urls[i],bytes);
}
assert((await fs.readFile('dist/ru/index.html','utf8')).includes('чёткой организации.'));
assert((await fs.readFile('dist/ka/index.html','utf8')).includes('შესანიშნავი გამოცდილება'));
for(const p of ['/assets/styles.css','/assets/script.js','/sitemap.xml','/robots.txt','/favicon.svg'])expected.set(p,await fs.readFile('dist'+p));
const sent=[],env={LEAD_EMAIL:{send:async message=>sent.push(message)},ASSETS:{fetch:async()=>new Response('asset')}};
assert.equal((await worker.fetch(new Request(origin+'/api/lead'),env)).status,405);
assert.equal((await worker.fetch(new Request(origin+'/api/lead',{method:'POST',headers:{Origin:'https://invalid.example','Content-Type':'application/json'},body:'{}'}),env)).status,403);
const data={name:'Local mock test',email:'test@example.com',message:'Publication contract test; no email sent',company:'Local mock',consent:true,startedAt:Date.now()-3000,page:'ru'};
const request=payload=>new Request(origin+'/api/lead',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(payload)});
assert.equal((await worker.fetch(request({...data,website:'bot.example'}),env)).status,200);assert.equal(sent.length,0);
assert.equal((await worker.fetch(request(data),env)).status,200);assert.equal(sent.length,1);
assert.equal(sent[0].to,'order@swaggy.agency');assert.equal(sent[0].from.email,'leads@eventpartner.ge');assert.equal(sent[0].replyTo.email,'test@example.com');
if(process.argv.includes('--live')){
 for(const[p,bytes]of expected){let error;for(let n=0;n<25;n++){try{const r=await fetch(origin+p,{signal:AbortSignal.timeout(20000)});assert.equal(r.status,200,p);assert(Buffer.from(await r.arrayBuffer()).equals(bytes),'Published bytes differ '+p);error=null;break;}catch(e){error=e;if(n<24)await new Promise(r=>setTimeout(r,3000));}}if(error)throw error;}
 assert.equal((await fetch(origin+'/api/lead')).status,405);
 const bad=await fetch(origin+'/api/lead',{method:'POST',headers:{Origin:'https://invalid.example','Content-Type':'application/json'},body:'{}'});assert.equal(bad.status,403);
 const www=await fetch('https://www.eventpartner.ge/ru/',{redirect:'manual'});assert.equal(www.status,308);assert.equal(www.headers.get('location'),origin+'/ru/');
 console.log(JSON.stringify({live:true,exactPublishedPages:3,exactAssets:5,canonicalRedirectPreserved:true,leadApiGuardsPreserved:true,realEmailNotSent:true,passed:true}));
}else console.log(JSON.stringify({local:true,locales:3,analyticsPreserved:true,mailContractMockPassed:true,domainManagementUnchanged:true,passed:true}));
