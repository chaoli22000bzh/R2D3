/* Recette Chromium des interfaces réelles sur les exports acceptés. */
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFile,writeFile,mkdir} from "node:fs/promises";
import {resolve} from "node:path";
const {chromium}=createRequire(import.meta.url)("playwright");
const dir=process.argv[2],out=process.argv[3]??dir;
await mkdir(out,{recursive:true});
const browser=await chromium.launch({args:["--no-sandbox"]});
const base=process.env.BK_URL??"http://127.0.0.1:3000/recette-burger-king-v27/";
const results=[];
for(const [theme,viewport] of [["light",{width:1440,height:900}],["dark",{width:390,height:844}]]){
 const page=await browser.newPage({colorScheme:theme,viewport,acceptDownloads:true});
 page.setDefaultTimeout(7000);
 const pageErrors=[];
 page.on("pageerror",error=>pageErrors.push(error.message));
 const check=async(id,fn)=>{try{const evidence=await fn();results.push({theme,id,status:"OK",evidence});console.log("OK "+theme+" "+id+" "+JSON.stringify(evidence??""));}catch(e){results.push({theme,id,status:"ECHEC",evidence:e.message});console.error("ECHEC "+theme+" "+id+" "+e.message);await page.screenshot({path:resolve(out,theme+"-"+id+".png"),fullPage:true}).catch(()=>{});}};
 const nav=async name=>{const b=page.getByRole("navigation",{name:"Navigation principale"}).getByRole("button",{name,exact:true});await b.click({timeout:5000});};
 const confirm=async name=>{const d=page.getByRole("dialog");await d.getByRole("button",{name,exact:true}).click();await d.waitFor({state:"detached"});};
 const open=async name=>{await nav("Parc");await page.getByRole("link",{name,exact:true}).click({timeout:5000});};
 const restore=async state=>{await nav("Sauvegardes");await page.locator('input[type="file"]').setInputFiles(resolve(dir,"R2-10-BurgerKing-"+state+".json"));await confirm("Restaurer");await page.getByRole("link",{name:"BK-PC-Dirigeant",exact:true}).waitFor();};
 const admin=async name=>{await open(name);await page.getByRole("button",{name:"Administration",exact:true}).last().click();const d=page.getByRole("dialog");await d.waitFor();return d;};
 const close=async d=>{await d.getByRole("button",{name:"Fermer l’administration",exact:true}).click();await d.waitFor({state:"detached"});};
 const arch=async()=>{await nav("Architecture");await page.getByRole("navigation",{name:"Vues ArchirCore"}).getByRole("button",{name:"VPN",exact:true}).click();};
 const connect=async()=>{await open("BK-PC-Dirigeant");await page.getByText("Interfaces réseau",{exact:true}).first().click();await page.locator('select[name="network-port"],#network-port').selectOption({label:"LAN1 (Ethernet)"});await page.locator('select[name="network-vpn-router"],#network-vpn-router').selectOption({label:"BK-RTR-Republique"});await page.locator('input[name="network-vpn-user"],#network-vpn-user').fill("dirigeant");await page.locator('input[name="network-vpn-password"],#network-vpn-password').fill("BK-recette");await page.getByRole("button",{name:"Connecter le VPN",exact:true}).click();await page.getByText(/VPN connecté.*192\.168\.50\.10/).waitFor({timeout:7000});};
 try{
  await check("UI-AV",async()=>{assert.equal((await page.goto(base+"?parc=before")).status(),200);await page.getByRole("link",{name:"BK-PC-Dirigeant",exact:true}).waitFor();await restore("Avant");await arch();await page.getByText("Aucun tunnel VPN ni session VPN nomade dans ce parc.",{exact:true}).waitFor();});
  await check("UI-AP",async()=>{await page.goto(base+"?parc=after");await page.getByRole("link",{name:"BK-RTR-Republique",exact:true}).waitFor();await restore("Apres");await arch();await page.getByText(/3 liaisons VPN.*3 opérationnelles/).waitFor();});
  await check("UI-ROUTEUR",async()=>{const d=await admin("BK-RTR-Republique");const tab=d.getByRole("button",{name:"VPN nomade",exact:true});assert.equal(await tab.count(),1);await tab.click();await d.getByRole("heading",{name:"Serveur VPN nomade",exact:true}).waitFor();assert.equal(await d.locator('input[name="vpnNetwork"]').inputValue(),"192.168.50.0");await d.getByText("dirigeant",{exact:true}).first().waitFor();await page.screenshot({path:resolve(out,theme+"-routeur.png"),fullPage:true});await close(d);});
  await check("UI-NOMADE",async()=>{await page.goto(base+"?parc=after");await page.getByRole("link",{name:"BK-PC-Dirigeant",exact:true}).waitFor();await connect();await arch();await page.getByText(/4 liaisons VPN.*4 opérationnelles/).waitFor();await page.getByText(/VPN nomade.*192\.168\.50\.10.*opérationnel/).first().waitFor();await page.screenshot({path:resolve(out,theme+"-archir.png"),fullPage:true});});
  await check("UI-WINDOWS",async()=>{await open("BK-PC-Dirigeant");await page.getByText("Bureau Windows",{exact:true}).click();const desktop=page.getByText("Invite de commandes",{exact:true});await desktop.first().waitFor({timeout:5000});const vpn=page.getByText("VPN nomade",{exact:true});assert.ok(await vpn.count()>0,"Client VPN absent du bureau Windows (exigence conservée)");});
  await check("UI-RESTAURE",async()=>{await page.goto(base+"?parc=after");await page.getByRole("link",{name:"BK-PC-Dirigeant",exact:true}).waitFor();await connect();await nav("Sauvegardes");const p=page.waitForEvent("download");await page.getByRole("button",{name:"Exporter la sauvegarde",exact:true}).click();const dl=await p;const data=await readFile(await dl.path());await page.locator('input[type="file"]').setInputFiles({name:"active.json",mimeType:"application/json",buffer:data});await confirm("Restaurer");await arch();await page.getByText(/3 liaisons VPN.*3 opérationnelles/).waitFor();});
  await check("UI-ERREURS",()=>assert.deepEqual(pageErrors,[]));
 }finally{await page.close();}
}
await browser.close();
await writeFile(resolve(out,"recette-chromium.json"),JSON.stringify(results,null,2));
if(results.some(r=>r.status!=="OK"))process.exitCode=1;
