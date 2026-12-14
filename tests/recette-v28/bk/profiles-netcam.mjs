/* BK-R12 à R15 : parcours publics, 4 cas x 2 thèmes/écrans.
 * Aucun accès aux variables internes du banc ; assertions sur exports natifs. */
import assert from "node:assert/strict";
import {resolve} from "node:path";
import {runSuite,button,field,select,input,chooseLabel,visibleOne} from "./ui-driver.mjs";
const fixture=resolve(process.env.BK_COMPLEMENTARY_DIR??"", "05-Wifi-NetCam.json");
const reg=raw=>raw.assembly.modules.registry;
const asset=(r,n)=>{const a=r.assets.find(x=>x.name===n);assert.ok(a,n);return a;};
const types=["PC fixe","PC portable","Serveur","Smartphone","Tablette","Tout-en-un"];
const profileComputer=p=>p.fields?.some(f=>f.key==="type_ordinateur")||/^(?:ordinateur|smartphone|tablette|pc fixe|pc portable|tout-en-un)\b/i.test(p.name);
const profileBox=p=>/^box internet\b/i.test(p.name)||p.networkCapabilities?.includes("box-internet");
async function wifi(u){
 assert.ok(process.env.BK_COMPLEMENTARY_DIR,"Fixture 05 obligatoire");
 await u.start("Avant");await u.nav("Sauvegardes");
 await u.page.locator('input[type="file"]').setInputFiles(fixture);
 const d=u.page.getByRole("dialog");await button(d,"Restaurer").click();
 await d.waitFor({state:"detached"});
 await u.page.getByRole("link",{name:"CAM02",exact:true}).waitFor();
}
async function create(u,title,n,type,model,category="Parc"){
 await u.nav(category);await button(u.page,/Nouvel équipement/).click();
 const group=u.page.getByRole("group",{name:"Choisir un profil"});
 const matches=group.locator("[data-profile-id]").filter({has:u.page.getByText(title,{exact:true})});
 await visibleOne(matches,"Profil unique visible : "+title);await matches.click();
 if(type){
  const f=u.page.locator(".r2-create-picker").filter({visible:true});
  await field(f,"Nom").fill(n);
  const c=field(f,/Type d[’']ordinateur/i);
  const options=await c.locator("option").allTextContents();
  for(const t of types)assert.ok(options.includes(t),"Type absent : "+t);
  await c.selectOption({label:type});await button(f,"Créer").click();
 }else{
  const f=u.page.locator("form.netlib-editor").filter({visible:true});
  await field(f,"Nom").fill(n);await field(f,"Fabricant").fill("Recette");await field(f,"Modèle").fill(model);
  await button(f,"Créer").click();
 }
 await u.page.getByRole("heading",{name:n,exact:true}).waitFor();
}
async function dhcp(u,on){
 const d=await u.admin("SW-L3");await button(d,"Serveur DHCP").click();
 const f=d.locator('form[data-form="dhcp-service"]');await input(f,"enabled").setChecked(on);await button(f,"Appliquer").click();
 assert.equal(await input(f,"enabled").isChecked(),on);await u.close(d);
}
const cams=[["CAM01","LAN1","ethernet-rj45"],["CAM02","WIFI1","wifi"]];
async function renew(u,n,iface,release){
 if(release){
  const before=reg(await u.snapshot());const a=asset(before,n),p=a.ports.find(p=>p.name===iface);assert.ok(p,"Port à libérer "+iface);
  const oldIp=a.interfaceIpv4[p.id];lease(oldIp);
  await u.open(n);const d=await u.expand("Interfaces réseau");await d.getByRole("heading",{name:"Interfaces réseau",exact:true}).waitFor();
  await chooseLabel(d,"network-port",iface+" ("+(iface==="LAN1"?"Ethernet":"Wi-Fi")+")");
  const summary=d.locator('[data-interface-summary='+JSON.stringify(p.id)+']');await visibleOne(summary,"Interface du matériel : "+iface);assert.ok((await summary.innerText()).startsWith(iface+" : "));
  await button(d,"Libérer le bail").click();await d.locator('[role="status"][data-success="true"]').waitFor();
  const after=reg(await u.snapshot());const released=asset(after,n).interfaceIpv4[p.id];
  assert.notEqual(released?.address,oldIp.address,"Le bail initial du bon port a été libéré");
 }
 const d=await u.admin(n);await button(d,"Réseau").click();
 await button(d,new RegExp("^"+iface+"(?:\\s|$)")).click();
 await button(d,"Renouveler DHCP").click();
 const f=d.locator('form[data-nc-form="network"]');await f.waitFor();
 const observed={address:await input(f,"address").inputValue(),prefix:Number(await input(f,"prefix").inputValue()),gateway:await input(f,"gateway").inputValue(),dns:[await input(f,"dns1").inputValue(),await input(f,"dns2").inputValue()].filter(Boolean)};
 await u.close(d);return observed;
}
function savedIp(r,n,t){const a=asset(r,n),p=a.ports.find(p=>p.type===t);assert.ok(p);return a.interfaceIpv4[p.id];}
function lease(a){assert.match(a.address,/^192\.168\.110\.10\d$|^192\.168\.110\.110$/);assert.equal(a.prefix,24);assert.equal(a.gateway,"192.168.110.1");assert.deepEqual(a.dns,["192.168.110.53"]);}
function apipa(a){assert.match(a.address,/^169\.254\./);assert.equal(a.prefix,16);assert.ok(!a.gateway);assert.deepEqual(a.dns,[]);}
await runSuite("profils-netcam",[
 ["BK-R12",async u=>{
  await wifi(u);
  for(const n of ["PC01","PORTABLE01","SRV-FICHIERS","TOUT-EN-UN01"]){
   const d=await u.admin(n);
   assert.match(await d.innerText(),/Interfaces réseau|Bureau Windows|Invite de commandes|Configuration|Système|Rôles installés|Paramètres/i,"Administration vide : "+n);
   await u.close(d);
   // Retour vers la fiche, et non une autre fiche ou une page vide.
   await u.page.getByRole("heading",{name:n,exact:true}).waitFor();
  }
  return "Accès et retour de l’administration pour fixe, portable, serveur et tout-en-un";
 }],
 ["BK-R13",async u=>{
  await wifi(u);
  const before=reg(await u.snapshot("R13-avant")),oldNames=["PC01","PORTABLE01","SRV-FICHIERS","MOBILE01","TABLETTE01","TOUT-EN-UN01"];
  assert.equal(new Set(oldNames.map(n=>asset(before,n).profileId)).size,1,"Profil commun des ordinateurs importés");
  for(const [i,t] of types.entries())await create(u,"Ordinateur","NR-ORD-"+i,t);
  await create(u,"Ordinateur","NR-SMARTPHONE-CATEGORIE","Smartphone",null,"Ordinateurs");
  const after=reg(await u.snapshot("R13-apres")),ids=oldNames.map(n=>asset(after,n).profileId);
  const smartphone=asset(after,"NR-SMARTPHONE-CATEGORIE");assert.equal(smartphone.values.type_ordinateur,"Smartphone");ids.push(smartphone.profileId);
  for(const [i,t] of types.entries()){const a=asset(after,"NR-ORD-"+i);assert.equal(a.values.type_ordinateur,t);ids.push(a.profileId);}
  assert.equal(new Set(ids).size,1,"Les types ne doivent pas créer de profils distincts");
  assert.equal(after.profiles.filter(profileComputer).length,1,"Pas de profil Smartphone ou Ordinateur dupliqué");
  return "Six variantes du même profil, y compris Smartphone";
 }],
 ["BK-R14",async u=>{
  await wifi(u);const init=reg(await u.snapshot("R14-initial"));
  for(const [n,,t] of cams)lease(savedIp(init,n,t));
  await dhcp(u,false);const addresses=[];
  for(const [n,iface] of cams){const a=await renew(u,n,iface,true);apipa(a);addresses.push(a.address);}
  assert.notEqual(addresses[0],addresses[1],"APIPA en conflit");
  const without=reg(await u.snapshot("R14-apipa"));
  for(const [n,,t] of cams)apipa(savedIp(without,n,t));
  await dhcp(u,true);
  for(const [n,iface] of cams)lease(await renew(u,n,iface,false));
  const recovered=reg(await u.snapshot("R14-reprise"));for(const [n,,t] of cams)lease(savedIp(recovered,n,t));
  return {APIPA:addresses,restored:true};
 }],
 ["BK-R15",async u=>{
  await u.start("Avant");
  const before=reg(await u.snapshot("R15-avant")),original=before.assets.filter(a=>a.boxConfig);
  assert.equal(original.length,3);assert.equal(new Set(original.map(a=>a.profileId)).size,1);
  // Deux modèles commerciaux ne doivent pas créer deux profils fonctionnels.
  await create(u,"Box Internet","NR-BOX-A",null,"Modèle A");
  await create(u,"Box Internet","NR-BOX-B",null,"Modèle B");
  const after=reg(await u.snapshot("R15-apres")),boxes=after.assets.filter(a=>a.boxConfig);
  assert.equal(boxes.length,5);assert.equal(new Set(boxes.map(a=>a.profileId)).size,1);
  assert.equal(after.profiles.filter(profileBox).length,1);
  for(const a of original){const b=asset(after,a.name);assert.equal(b.id,a.id);assert.deepEqual(b.boxConfig,a.boxConfig);assert.deepEqual(b.ports,a.ports);}
  return "Trois Livebox importées + deux modèles créés : un seul profil, matériel initial intact";
 }]
]);
