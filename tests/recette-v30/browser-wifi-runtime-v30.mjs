// V30 M02 - parcours des quatre bancs relocalisés, sans modifier le smoke historique.
// Depuis le dépôt : python3 -m http.server 8766 --bind 127.0.0.1
// Puis node tests/recette-v30/browser-wifi-runtime-v30.mjs
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {newNoLabContext} from "./no-lab-network.mjs";

const base=new URL(process.env.R2D3_URL??"http://127.0.0.1:8766/");
assert.ok(base.pathname.endsWith("/"),"R2D3_URL doit désigner la racine du dépôt");
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{});
const dirs=["wifi-security-demo","wifi-guest-isolation-demo","wifi-inter-vlan-demo","wifi-isolation-demo"];
const status=async(page,id,result)=>assert.equal(await page.locator("#"+id).getAttribute("data-result"),result,id);
async function feedback(page,button) {
 const b=page.locator(button);await b.scrollIntoViewIfNeeded();
 const box=await b.boundingBox();assert.ok(box);
 await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
 await page.mouse.down();
 assert.equal(await b.evaluate(el=>el.classList.contains("c2-pressed")),true);
 await page.waitForFunction(sel=>getComputedStyle(document.querySelector(sel)).filter!=="none",button);
 await page.mouse.up();
 await page.waitForFunction(sel=>!document.querySelector(sel).classList.contains("c2-pressed"),button);
 await b.focus();await page.keyboard.down("Space");
 assert.equal(await b.evaluate(el=>el.classList.contains("c2-pressed")),true);
 await page.keyboard.up("Space");
 await page.waitForFunction(sel=>!document.querySelector(sel).classList.contains("c2-pressed"),button);
}
async function ping(page,button,success,target) {
 await page.locator(button).click();
 await status(page,"ping-status",success?"ok":"fail");
 const consoleText=page.locator("#ping-console");
 assert.match(await consoleText.innerText(),/ping /);
 await page.waitForFunction(()=>document.querySelector("#ping-console").textContent.includes("Statistiques Ping"));
 const text=await consoleText.innerText();
 assert.ok(text.includes("ping "+target),text);
 assert.equal((text.match(/Réponse de /g)??[]).length,success?4:0,text);
 assert.equal((text.match(/Délai d'attente de la demande dépassé/g)??[]).length,success?0:4,text);
 assert.ok(text.includes("envoyés = 4, reçus = "+(success?4:0)+", perdus = "+(success?0:4)),text);
}
async function cancel(page,button) {
 await page.locator(button).click();
 await page.locator("#reset").click();
 const expected=await page.locator("#ping-console").innerText();
 assert.doesNotMatch(expected,/Statistiques Ping|Réponse de |Délai d'attente/);
 await page.waitForTimeout(1100);
 assert.equal(await page.locator("#ping-console").innerText(),expected,"Un ping annulé ne doit pas réécrire la console");
}
async function routing(page,enabled) {
 await page.locator('#switch-admin [data-page="routing"]').click();
 const form=page.locator('#switch-admin [data-form="routing"]');
 await form.locator('[name="routing"]').setChecked(enabled);
 await form.locator('button[type="submit"]').click();
 assert.equal(await form.locator('[name="routing"]').isChecked(),enabled);
}
async function theme(page,colorScheme) {
 const data=await page.evaluate(()=>({
  bg:getComputedStyle(document.body).backgroundColor,
  panel:getComputedStyle(document.querySelector("section")).backgroundColor,
  admin:getComputedStyle(document.querySelector(".wifi-admin")).backgroundColor,
  scheme:getComputedStyle(document.querySelector(".wifi-admin")).colorScheme,
  overflow:document.documentElement.scrollWidth>innerWidth
 }));
 assert.equal(data.bg,colorScheme==="dark"?"rgb(19, 29, 39)":"rgb(239, 243, 247)");
 assert.equal(data.panel,colorScheme==="dark"?"rgb(32, 47, 60)":"rgb(255, 255, 255)");
 assert.equal(data.admin,data.panel);assert.equal(data.scheme,colorScheme);
 assert.equal(data.overflow,false);
}
try {
 for(const dir of dirs)for(const colorScheme of ["light","dark"])for(const viewport of [{width:1280,height:850},{width:390,height:844}]){
  const g=await newNoLabContext(browser,{allowedOrigins:[base.origin],colorScheme,viewport});
  try {
   const page=await g.context.newPage();
   assert.equal((await page.goto(new URL(dir+"/",base).href,{waitUntil:"networkidle"})).status(),200);
   await page.locator(".wifi-admin").waitFor();
   await theme(page,colorScheme);
   const css=new URL("src/shared-ui/v1/buttons.css",base).href;
   const js=new URL("src/shared-ui/v1/button-feedback.js",base).href;
   assert.equal(g.requests.filter(url=>url===css).length,1,"CSS unique");
   assert.equal(g.requests.filter(url=>url===js).length,1,"Feedback unique");
   assert.equal(await page.evaluate(url=>[...document.styleSheets].filter(s=>s.href===url&&s.cssRules.length>0).length,css),1);
   await feedback(page,dir==="wifi-security-demo"?"#scan":dir==="wifi-inter-vlan-demo"?"#ping":dir==="wifi-guest-isolation-demo"?"#ping-guest":"#peer-ping");
   await page.locator("#reset").click();
   if(dir==="wifi-security-demo"){
    await status(page,"init-status","ok");
    await page.locator("#scan").click();await status(page,"result","ok");
    assert.match(await page.locator("#result").innerText(),/LYCEE-CIEL/);
    await page.locator("#connect").click();await status(page,"result","ok");
    assert.match(await page.locator("#result").innerText(),/192\.168\.10\.100\/24/);
    await page.locator("#client-password").fill("Incorrect2026");
    await page.locator("#connect").click();await status(page,"result","fail");
    assert.match(await page.locator("#result").innerText(),/Association refusée/);
    await page.locator("#client-mode").selectOption("wpa3-personal");
    await page.locator("#scan").click();await status(page,"result","fail");
    await page.locator("#reset").click();
    await page.locator("#client-band").selectOption("6");
    await page.locator("#scan").click();await status(page,"result","fail");
   }else{
    assert.equal(g.requests.filter(url=>url===new URL("src/ping-animation-v29.js",base).href).length,1,"Animateur unique");
    if(dir==="wifi-isolation-demo"){
     assert.equal(await page.locator("#ip-1").innerText(),"192.168.10.100");
     assert.equal(await page.locator("#ip-2").innerText(),"192.168.10.101");
     await ping(page,"#peer-ping",true,"192.168.10.101");
     assert.match(await page.locator("#ping-status").innerText(),/Réponse ping reçue/);
     await page.locator('#wifi-admin [data-tab="networks"]').click();
     const isolation=page.locator('#wifi-admin [data-ssid="lycee"] [data-field="clientIsolation"]');
     await isolation.check();await page.locator('#wifi-admin [data-save]').click();
     assert.match(await page.locator("#ap-status").innerText(),/Configuration Wi-Fi enregistrée/);
     assert.equal(await isolation.isChecked(),true);
     await ping(page,"#peer-ping",false,"192.168.10.101");
     assert.match(await page.locator("#ping-status").innerText(),/bloque la communication directe/);
     await ping(page,"#gateway-ping",true,"192.168.10.1");
     assert.match(await page.locator("#ping-status").innerText(),/Passerelle joignable/);
     await isolation.uncheck();await page.locator('#wifi-admin [data-save]').click();
     assert.match(await page.locator("#ap-status").innerText(),/Configuration Wi-Fi enregistrée/);
     assert.equal(await isolation.isChecked(),false);
     await ping(page,"#peer-ping",true,"192.168.10.101");
     await cancel(page,"#peer-ping");
    }else{
     await status(page,"init-status","ok");
     assert.equal(await page.locator("#ip-10").innerText(),"192.168.10.100");
     assert.equal(await page.locator("#ip-20").innerText(),"192.168.20.100");
     if(dir==="wifi-inter-vlan-demo"){
      await ping(page,"#ping",false,"192.168.20.100");
      await routing(page,true);await ping(page,"#ping",true,"192.168.20.100");
      await routing(page,false);await ping(page,"#ping",false,"192.168.20.100");
      await cancel(page,"#ping");
     }else{
      await ping(page,"#ping-guest",true,"192.168.10.100");
      const form=page.locator("[data-policy-form]");
      await form.locator('[name="enabled"]').check();await form.locator('button[type="submit"]').click();
      await ping(page,"#ping-guest",false,"192.168.10.100");
      await ping(page,"#ping-internal",true,"192.168.20.100");
      await ping(page,"#ping-gateway",true,"192.168.20.1");
      // Relance immédiate : la dernière commande remplace le ping précédent.
      await page.locator("#ping-guest").click();
      await ping(page,"#ping-internal",true,"192.168.20.100");
      assert.doesNotMatch(await page.locator("#ping-console").innerText(),/192\.168\.10\.100/);
      await form.locator('[name="enabled"]').uncheck();await form.locator('button[type="submit"]').click();
      await ping(page,"#ping-guest",true,"192.168.10.100");
      await cancel(page,"#ping-guest");
     }
    }
   }
   await theme(page,colorScheme);
   g.assertClean();
   console.log("PASS M02",dir,colorScheme,viewport.width);
  }finally{await g.context.close();}
 }
}finally{await browser.close();}
