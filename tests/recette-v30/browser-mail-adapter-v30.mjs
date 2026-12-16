// M03B : contrat du nouvel adaptateur avec projection réseau et archive.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {newNoLabContext} from "./no-lab-network.mjs";
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{});
const origin="http://127.0.0.1:8766";
let guard;
try{
 guard=await newNoLabContext(browser,{allowedOrigins:[origin],viewport:{width:1200,height:850}});
 const page=await guard.context.newPage();
 assert.equal((await page.goto(origin+"/recette-autonomie-v30/mail-outlook.html")).status(),200);
 await page.waitForFunction(()=>typeof window.__mailLab?.getSnapshot==="function");
 await page.evaluate(async()=>{
  const [{connectMailOutlook},{createMailEngine},scenario]=await Promise.all([
   import("/adapters/mail-outlook-adapter.js"),import("/src/mail-core.js"),
   fetch("/scenarios/atelier-mail-v1.json").then(r=>r.json())
  ]);
  const source=scenario.accounts[0];
  const account={email:source.email,type:source.type,...source.settings,smtpAuthMode:"separate"};
  const engine=createMailEngine(scenario);
  if(!engine.validateAccount(account).success)throw Error("Fixture compte non valide");
  const host=document.createElement("section");
  document.body.replaceChildren(host);
  const bridge=connectMailOutlook(host,scenario,{engine,accounts:[account],observeMailNetwork:()=>({status:"ok",success:true})});
  window.__mailContract={snapshot:()=>bridge.getSnapshot(),projection:()=>bridge.outlook.getMessages(),failure:(name,value)=>bridge.failure(name,value),email:source.email};
 });
 const snapshot=()=>page.evaluate(()=>window.__mailContract.snapshot());
 const projection=()=>page.evaluate(()=>window.__mailContract.projection());
 const failure=(name,value)=>page.evaluate(([n,v])=>window.__mailContract.failure(n,v),[name,value]);
 const email=await page.evaluate(()=>window.__mailContract.email);
 const initial=(await snapshot()).messages[0];
 assert.equal(initial.read,false);
 assert.equal((await failure("incomingDown",true)).success,true);
 await page.locator(".ou-message").filter({hasText:initial.subject}).click();
 await page.waitForFunction(id=>window.__mailContract.projection().find(m=>m.id===id)?.read===true,initial.id);
 assert.equal((await snapshot()).messages.find(m=>m.id===initial.id).read,false);
 assert.equal((await failure("incomingDown",false)).success,true);
 assert.equal((await projection()).find(m=>m.id===initial.id).read,true);
 assert.equal((await failure("smtpDown",true)).success,true);
 const blocked=await snapshot();
 await page.locator('[data-action="compose"]').click();
 await page.locator("#ou-to").fill(email);
 await page.locator("#ou-subject").fill("Reprise SMTP M03B");
 await page.locator('#ou-compose-form textarea[name="body"]').fill("Message de recette.");
 await page.locator('#ou-compose-form button[type="submit"]').click();
 await page.locator(".ou-compose .ou-result").filter({hasText:/indisponible/}).waitFor();
 assert.deepEqual(await snapshot(),blocked);
 assert.equal((await failure("smtpDown",false)).success,true);
 await page.locator('#ou-compose-form button[type="submit"]').click();
 await page.locator(".ou-compose").waitFor({state:"detached"});
 assert.equal((await snapshot()).messages.filter(m=>m.subject==="Reprise SMTP M03B").length,2);
 await page.locator(".ou-gear").click();
 await page.locator('[data-settings-tab="backup"]').click();
 const before=await snapshot(),message={...initial,subject:"Archive M03B"};
 const archive={format:"c2-outlook-pst-training",version:1,sourceEmail:email,messages:[message],contacts:[],calendar:[]};
 async function restore(pack,feedback){
  await page.locator("#ou-import-file").setInputFiles({name:"archive-demo.json",mimeType:"application/json",buffer:Buffer.from(JSON.stringify(pack))});
  await page.locator('[data-action="import-backup"]').click();
  await page.locator(".ou-settings-feedback").filter({hasText:feedback}).waitFor();
 }
 await restore({...archive,messages:[message,{...message,subject:"Invalide",date:"invalide"}]},/incompatible/);
 assert.deepEqual(await snapshot(),before);
 await restore({...archive,sourceEmail:"autre@example.test"},/ne correspond pas/);
 assert.deepEqual(await snapshot(),before);
 await restore(archive,/1 courriel\(s\) restauré\(s\)/);
 const after=await snapshot();
 assert.deepEqual(after.messages.filter(m=>m.subject!==message.subject),before.messages);
 assert.equal(after.messages.filter(m=>m.subject===message.subject).length,1);
 assert.equal((await projection()).filter(m=>m.subject===message.subject).length,1);
 await restore(archive,/1 doublon\(s\) ignoré\(s\)/);
 assert.deepEqual(await snapshot(),after);
 guard.assertClean();
 console.log("PASS M03B adaptateur : projection hors connexion, reprise SMTP, archive et refus inter-compte");
}finally{
 try{await guard?.context.close();}finally{await browser.close();}
}
