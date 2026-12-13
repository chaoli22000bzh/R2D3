import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {readFile} from "node:fs/promises";
const {chromium}=createRequire(import.meta.url)("playwright");
const base=process.env.NETWORK_LIBRARY_URL??"http://127.0.0.1:8766/recette-bibliotheque-profils-v27/";
const browser=await chromium.launch();
try{
 for(const [colorScheme,viewport] of [["light",{width:1440,height:950}],["dark",{width:390,height:844}]]){
  const context=await browser.newContext({colorScheme,viewport}),page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));page.on("dialog",async d=>{errors.push("Dialogue natif : "+d.message());await d.dismiss();});
  await page.goto(base);
  await page.getByText("V1.0.11",{exact:true}).waitFor();
  assert.match(await page.title(),/V1\.0\.11/);
  const surface=page.locator(".parc-main");
  const nav=name=>page.locator(".parc-nav").getByRole("button",{name,exact:true});
  await nav("Bibliothèque de profils").click();
  const names=["Switch non administrable","Switch L2","Switch L3","Routeur","Box Internet","Borne Wi-Fi"];
  for(const name of names)await surface.locator(".netlib-list-row").getByText(name,{exact:true}).waitFor();
  const choose=async(family,action="Personnaliser")=>{
   await surface.locator('[data-profile-id="builtin:'+family+'"]').getByRole("button",{name:action,exact:true}).click();
   return surface.locator('.netlib-editor[data-family="'+family+'"]');
  };
  // No raw engine switches, no duplicate labels, direct counts for every switch/router.
  for(const family of ["switch-simple","switch-l3","router"]){
   const editor=await choose(family);
   const fields=editor.locator(".netlib-hardware-grid");
   await fields.getByLabel("Ports RJ45",{exact:true}).waitFor();
   await fields.getByLabel("Ports fibre (LC)",{exact:true}).waitFor();
   assert.equal(await fields.getByRole("checkbox").count(),family==="router"?0:1);
   if(family!=="router")await fields.getByLabel("PoE",{exact:true}).waitFor();
   assert.equal(await editor.getByRole("checkbox").count(),family==="router"?0:1);
   await fields.getByLabel("Ports RJ45",{exact:true}).fill("6");
   await fields.getByLabel("Ports fibre (LC)",{exact:true}).fill("2");
   await editor.getByLabel("Nom du profil",{exact:true}).fill("Modèle "+family);
   await editor.getByRole("button",{name:"Enregistrer dans la bibliothèque",exact:true}).click();
   await surface.locator(".netlib-list-row").getByText("Modèle "+family,{exact:true}).waitFor();
  }
  let editor=await choose("wifi");
  await editor.getByText("1 port RJ45",{exact:true}).waitFor();
  await editor.getByText("1 interface radio",{exact:true}).waitFor();
  assert.equal(await editor.locator('input[type="number"],input[type="checkbox"]').count(),0);
  await editor.getByLabel("Nom du profil",{exact:true}).fill("Borne fixe");
  await editor.getByRole("button",{name:"Enregistrer dans la bibliothèque",exact:true}).click();
  await surface.locator(".netlib-list-row").getByText("Borne fixe",{exact:true}).waitFor();
  editor=await choose("box","Consulter");
  await editor.getByText("1 port RJ45 externe",{exact:true}).waitFor();
  await editor.getByText("4 ports RJ45 externes (LAN1 à LAN4)",{exact:true}).waitFor();
   await editor.getByText("1 interface radio",{exact:true}).waitFor();
   assert.equal(await editor.getByText("6 ports RJ45",{exact:true}).count(),0,"Le switch interne de la Box doit rester masqué (G05)");
  assert.equal(await editor.locator("input").count(),0);
  await editor.getByRole("button",{name:"Fermer",exact:true}).click();
  // L2: direct resize of existing copper group and add fibre by entering quantity.
  editor=await choose("switch-l2");
  await editor.getByLabel("Nom du profil",{exact:true}).fill("Switch L2 mixte");
  await editor.getByLabel("Ports RJ45",{exact:true}).fill("10");
  await editor.getByLabel("Ports fibre (LC)",{exact:true}).fill("2");
  await editor.getByLabel("PoE",{exact:true}).uncheck();
  assert.equal(await editor.getByRole("checkbox").count(),1);
  assert.equal(await editor.getByRole("button",{name:"Renommer",exact:true}).count(),0);
  const sizes=await editor.evaluate(el=>({width:el.clientWidth,scroll:el.scrollWidth,button:el.querySelector(".netlib-actions .parc-primary").getBoundingClientRect().width}));
  assert.ok(sizes.scroll<=sizes.width+2,JSON.stringify(sizes));
  assert.ok(sizes.button<sizes.width,JSON.stringify(sizes));
  await editor.getByRole("button",{name:"Enregistrer dans la bibliothèque",exact:true}).click();
  await surface.locator(".netlib-list-row").getByText("Switch L2 mixte",{exact:true}).waitFor();
  assert.equal(await editor.getByLabel("Ports RJ45",{exact:true}).inputValue(),"10");
  assert.equal(await editor.getByLabel("Ports fibre (LC)",{exact:true}).inputValue(),"2");
  assert.equal(await editor.getByLabel("PoE",{exact:true}).isChecked(),false);
  assert.equal(await nav("Bibliothèque d’actifs").count(),0);
  assert.equal(await nav("Profils du parc").count(),0);
  async function finishCreation(name,customize){
   const form=surface.locator("form.netlib-editor");
   // H01/H02 : Lieu occupe toute la largeur utile et les deux compteurs
   // sont côte à côte quand ils existent, sans déborder du formulaire.
   const layout=await form.evaluate(el=>{
    const rect=n=>{const r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height};};
    const place=el.querySelector(".r2-create-place select"),identity=el.querySelector(".r2-create-identity"),second=el.querySelector(".r2-create-second");
    const a=el.querySelector('[aria-label="Ports RJ45"]'),b=el.querySelector('[aria-label="Ports fibre (LC)"]');
    const reserve=el.querySelector('[aria-label="Réservable"]'),poe=el.querySelector('[aria-label="PoE"]');
    return {place:rect(place),identity:rect(identity),second:rect(second),a:a&&rect(a),b:b&&rect(b),reserve:rect(reserve),poe:poe&&rect(poe),width:el.clientWidth,scroll:el.scrollWidth};
   });
   assert.ok(Math.abs(layout.place.x-layout.identity.x)<3&&Math.abs(layout.place.w-layout.identity.w)<3,JSON.stringify(layout));
   assert.ok(layout.place.y+layout.place.h<=layout.second.y+2,JSON.stringify(layout));
   assert.ok(layout.scroll<=layout.width+2,JSON.stringify(layout));
   if(layout.a&&layout.b&&layout.second.w>=240)assert.ok(Math.abs(layout.a.y-layout.b.y)<3,JSON.stringify(layout));
   if(layout.a&&layout.second.w>=600){const center=r=>r.y+r.h/2;assert.ok(Math.abs(center(layout.a)-center(layout.reserve))<4,JSON.stringify(layout));if(layout.poe)assert.ok(Math.abs(center(layout.a)-center(layout.poe))<4,JSON.stringify(layout));}
   await form.getByLabel("Nom",{exact:true}).fill(name);
   if(customize)await customize(form);
   await form.getByRole("button",{name:"Créer",exact:true}).click();
   await surface.getByRole("heading",{name,exact:true}).waitFor();
   assert.equal(await surface.getByRole("button",{name:"Enregistrer comme modèle d’actif",exact:true}).count(),0);
  }
  async function create(label,name,customize){
   await nav("Matériels réseau").click();
   await surface.getByRole("button",{name:"＋ Nouvel équipement",exact:true}).click();
   await surface.locator(".r2-profile-tiles button").filter({has:page.getByText(label.replace(/ · Bibliothèque$/,""),{exact:true})}).click();
   await finishCreation(name,customize);
  }
  async function createFromLibrary(family,name,customize){
   await nav("Bibliothèque de profils").click();
   await surface.locator('[data-profile-id="builtin:'+family+'"]').getByRole("button",{name:"Créer un actif",exact:true}).click();
   await finishCreation(name,customize);
  }
  async function consoleHas(tabs){
   await surface.getByRole("button",{name:"Administration",exact:true}).click();
   const dialog=surface.getByRole("dialog");await dialog.waitFor();for(const tab of tabs)await dialog.getByRole("button",{name:tab,exact:true}).waitFor();
   assert.equal(await surface.locator(".parc-detail").isVisible(),true);
   await dialog.getByRole("button",{name:"Fermer l’administration",exact:true}).click();
  }
  async function remoteDhcpPool(kind){
   await surface.getByRole("button",{name:"Administration",exact:true}).click();
   const dialog=surface.getByRole("dialog");await dialog.waitFor();
   await dialog.getByRole("button",{name:"Serveur DHCP",exact:true}).click();
   await dialog.getByRole("button",{name:"+ Nouvelle plage",exact:true}).click();
   const form=dialog.locator(kind==="router"?'form[data-form="router-dhcp-pool"]':'form[data-form="dhcp-pool"]');
   const scope=form.locator(kind==="router"?'select[name="portId"]':'select[name="vlanNumber"]');
   await scope.selectOption("remote");
   await form.locator('[name="start"]').fill("192.168.70.100");
   await form.locator('[name="end"]').fill("192.168.70.199");
   await form.locator('[name="gateway"]').fill("192.168.70.1");
   await form.getByRole("button",{name:kind==="router"?"Enregistrer la plage":"Ajouter la plage",exact:true}).click();
   const row=dialog.locator("tr").filter({hasText:"192.168.70.100"});
   await row.getByRole("button",{name:"Distante (relais)",exact:true}).waitFor();
   await row.getByRole("button",{name:"Distante (relais)",exact:true}).click();
   assert.equal(await scope.inputValue(),"remote");
   assert.equal(await form.locator('[name="gateway"]').inputValue(),"192.168.70.1");
   await dialog.getByRole("button",{name:"Fermer l’administration",exact:true}).click();
  }
  async function setPoe(form,yes){
   const field=form.getByLabel("PoE",{exact:true});await field.waitFor();await field.setChecked(yes);
  }
  async function checkPoe(yes){
   const specs=surface.locator(".netlib-specs").filter({has:page.getByText("PoE",{exact:true})});
   await specs.getByText(yes?"Oui":"Non",{exact:true}).waitFor();
   assert.equal(await surface.getByLabel("PoE",{exact:true}).count(),0);
  }
  await createFromLibrary("switch-simple","SW0",async form=>{
   await form.getByLabel("Ports RJ45",{exact:true}).fill("6");
   await form.getByLabel("Ports fibre (LC)",{exact:true}).fill("2");
   await setPoe(form,true);
  });
  await checkPoe(true);
  await surface.getByText("SFP02",{exact:true}).waitFor();
  assert.equal(await surface.getByRole("button",{name:"Administration",exact:true}).count(),0);
  await create("Switch non administrable","SW0-NON",form=>setPoe(form,false));await checkPoe(false);
  await create("Switch L2 · Bibliothèque","SW2",form=>setPoe(form,true));await checkPoe(true);
  await consoleHas(["Ports","VLAN","IPv4 de gestion"]);
  assert.equal(await surface.getByRole("button",{name:"Routage inter-VLAN",exact:true}).count(),0);
  await create("Switch L2","SW2-NON",form=>setPoe(form,false));await checkPoe(false);
  // E03/E04 : un seul tableau et navigation directe dans la console du port.
  assert.equal(await surface.getByText("Interfaces réseau",{exact:true}).count(),0);
  assert.equal(await surface.locator(".r2-detail-header").getByRole("button",{name:"Administration",exact:true}).count(),1);
  await surface.locator(".parc-ports").getByRole("button",{name:"LAN03",exact:true}).click();
  await surface.locator(".cv-port.cv-selected").getByText("LAN03",{exact:true}).waitFor();
  await nav("Matériels réseau").click();await surface.getByRole("link",{name:"SW2-NON",exact:true}).click();
  await surface.getByLabel("Modèle",{exact:true}).fill("Brouillon");await surface.getByRole("button",{name:"Administration",exact:true}).click();
  const dialog=surface.getByRole("dialog");await dialog.waitFor();await dialog.getByRole("button",{name:"Fermer l’administration",exact:true}).click();
  assert.equal(await surface.getByLabel("Modèle",{exact:true}).inputValue(),"Brouillon");await surface.getByRole("button",{name:"Annuler",exact:true}).click();
  // F01 : édition du profil local depuis la même liste et propagation aux deux actifs.
  await nav("Bibliothèque de profils").click();
  const localL2=surface.locator('.netlib-list-row[data-profile-id^="profile-"]').filter({has:page.getByText("Switch L2",{exact:true})});
  assert.equal(await localL2.count(),1);
  await localL2.getByRole("button",{name:"Modifier",exact:true}).click();
  await surface.getByRole("button",{name:"+ Ajouter un champ",exact:true}).click();
  await surface.getByLabel("Libellé",{exact:true}).fill("Référence constructeur");
  await surface.getByRole("button",{name:"Ajouter le champ",exact:true}).click();
  await surface.locator(".r2-compact-table").getByText("Référence constructeur",{exact:true}).waitFor();
  await surface.getByRole("button",{name:"Retour aux profils",exact:true}).click();
  await nav("Matériels réseau").click();
  await surface.getByRole("link",{name:"SW2",exact:true}).click();
  await surface.getByLabel("Référence constructeur",{exact:true}).fill("ABC");
  await surface.getByRole("button",{name:"Enregistrer",exact:true}).click();
  await nav("Matériels réseau").click();
  await surface.getByRole("link",{name:"SW2-NON",exact:true}).click();
  assert.equal(await surface.getByLabel("Référence constructeur",{exact:true}).inputValue(),"");
  await checkPoe(false);
  await create("Modèle switch-l3 · Bibliothèque","SW3",form=>setPoe(form,true));await checkPoe(true);
  await consoleHas(["Ports","VLAN","IPv4 de gestion","Routage inter-VLAN","Serveur DHCP"]);
  await remoteDhcpPool("switch");
  await create("Modèle switch-l3","SW3-NON",form=>setPoe(form,false));await checkPoe(false);
  await nav("Parc").click();
  const columns=await surface.locator(".parc-inventory-table thead th").allTextContents();
  assert.deepEqual(columns.map(s=>s.replace(/ [↑↓]$/,"")),["Nom","Type","Fabricant","Modèle","N° de série","IPv4/CIDR","Lieu","Utilisateur","Statut"]);
  const sw3row=surface.locator(".parc-inventory-table tbody tr").filter({has:page.getByRole("link",{name:"SW3",exact:true})});
  assert.match(await sw3row.locator('[data-column="ipv4"]').textContent(),/^169\.254\.\d+\.\d+\/16$/);
  await nav("Lieux").click();
  await surface.getByLabel("Nom du lieu",{exact:true}).fill("Baie recette");
  await surface.getByRole("button",{name:"Créer le lieu",exact:true}).click();
  assert.equal(await nav("Équipements passifs").count(),0);
  assert.equal(await nav("Câbles").count(),0);
  await nav("Câblage").click();
  const infra=surface.locator("details").filter({has:page.getByText("Prises murales et panneaux de brassage",{exact:true})});
  await infra.getByText("Prises murales et panneaux de brassage",{exact:true}).click();
  await infra.getByRole("button",{name:"+ Nouvelle prise",exact:true}).click();
  await infra.getByLabel("Nom de la prise",{exact:true}).fill("B12");
  await infra.getByLabel("Lieu de la prise",{exact:true}).selectOption({label:"Baie recette"});
  await infra.getByRole("button",{name:"Créer la prise",exact:true}).click();
  await infra.getByRole("button",{name:"+ Nouveau panneau",exact:true}).click();
  await infra.getByLabel("Nom du panneau",{exact:true}).fill("P1");
  await infra.getByLabel("Lieu du panneau",{exact:true}).selectOption({label:"Baie recette"});
  await infra.getByRole("button",{name:"Créer le panneau",exact:true}).click();
  await infra.getByText("Baie recette / B12 (prise murale)",{exact:true}).waitFor();
  await infra.getByText("Baie recette / P1 (12 ports)",{exact:true}).waitFor();
  const cableDetails=surface.locator("details").filter({has:page.getByText("Gestion des cordons et raccordements détaillés",{exact:true})});
  await cableDetails.getByText("Gestion des cordons et raccordements détaillés",{exact:true}).click();
  const device=name=>surface.locator(".cv-device").filter({has:page.getByText(name,{exact:true})});
  await device("B12").getByRole("button",{name:/ arrière$/}).click();
  await device("P1").getByRole("button",{name:/ arrière$/}).last().click();
  await surface.locator(".cv-connection-selected").waitFor();
  const permanentId=await surface.locator(".cv-connection-selected .cv-cable-choice").textContent();
  await device("SW2").getByRole("button",{name:"LAN01",exact:true}).click();
  await device("P1").getByRole("button",{name:/ avant$/}).last().click();
  await surface.locator(".cv-connection-selected").getByRole("button",{name:"Débrancher A",exact:true}).click();
  await surface.locator(".cv-cable-choice").getByText(permanentId,{exact:true}).waitFor();
  // F02 : cordon réellement raccordé entre deux actifs, ouverture de ce cordon depuis la vue physique.
  await device("SW2").getByRole("button",{name:"LAN02",exact:true}).click();
  await device("SW2-NON").getByRole("button",{name:"LAN02",exact:true}).click();
  const directId=await surface.locator(".cv-connection-selected .cv-cable-choice").textContent();
  await nav("Architecture").click();
  const hit=surface.locator("svg g[role=button]").and(surface.getByRole("button",{name:"Ouvrir "+directId,exact:true}));
  await hit.waitFor();await hit.locator("circle").click();
  await surface.locator(".cv-connection-selected .cv-cable-choice").getByText(directId,{exact:true}).waitFor();
  await nav("Types de garantie").click();
  await surface.getByRole("button",{name:"+ Nouveau type",exact:true}).click();
  await surface.getByLabel("Nouveau type",{exact:true}).fill("Garantie recette");
  await surface.getByRole("button",{name:"Ajouter un type",exact:true}).click();
  await surface.locator(".r2-compact-table").getByText("Garantie recette",{exact:true}).waitFor();
  await nav("Matériels réseau").click();await surface.getByRole("link",{name:"SW2",exact:true}).click();
  await surface.getByLabel("Type de garantie",{exact:true}).selectOption({label:"Garantie recette"});
  await surface.getByRole("button",{name:"Enregistrer",exact:true}).click();
  await nav("Types de garantie").click();
  await surface.locator(".r2-compact-table tbody tr").filter({has:page.getByText("Garantie recette",{exact:true})}).getByRole("button",{name:"Supprimer",exact:true}).click();
  await page.getByRole("dialog").getByRole("button",{name:"Supprimer",exact:true}).click();
  await surface.locator(".r2-compact-table").getByText("Garantie recette",{exact:true}).waitFor();
  await create("Modèle router · Bibliothèque","RTR",async form=>{assert.equal(await form.getByLabel("PoE",{exact:true}).count(),0);});
  await consoleHas(["Ports et IPv4","Serveur DHCP","IP Helper","PAT entrant","VPN nomade","VPN site à site"]);
  await remoteDhcpPool("router");
  await nav("Matériels réseau").click();const routerRow=surface.locator(".parc-inventory-table tbody tr").filter({has:page.getByRole("link",{name:"RTR",exact:true})});assert.equal((await routerRow.locator("[data-column=ipv4]").textContent()).match(/169\.254\.\d+\.\d+\/16/g)?.length,8,"Routeur personnalisé : une APIPA par interface, soit 6 RJ45 + 2 fibre");
  await createFromLibrary("box","BOX",async form=>{
   assert.equal(await form.getByLabel("PoE",{exact:true}).count(),0);
   assert.equal(await form.getByText("Caractéristiques matérielles",{exact:true}).count(),0);
   assert.equal(await form.getByText("4 ports RJ45 externes (LAN1 à LAN4)",{exact:true}).count(),0);
   assert.equal(await form.getByText("1 interface radio",{exact:true}).count(),0);
   assert.equal(await form.getByText("Composition matérielle fixe",{exact:false}).count(),0);
  });
  assert.equal(await surface.locator(".parc-ports tbody tr").count(),6);for(const n of ["LAN5","LAN6","RTLAN1","APETH1"])assert.equal(await surface.locator(".parc-ports").getByText(n,{exact:false}).count(),0);
  await consoleHas(["LAN et DHCP","Internet (WAN)","PAT entrant","Wi-Fi"]);
  await create("Borne fixe · Bibliothèque","AP",async form=>{
   assert.equal(await form.getByText("Caractéristiques matérielles",{exact:true}).count(),0);
   assert.equal(await form.getByText("1 port RJ45",{exact:true}).count(),0);
   assert.equal(await form.getByText("1 interface radio",{exact:true}).count(),0);
   assert.equal(await form.getByText("Composition matérielle fixe",{exact:false}).count(),0);
   assert.equal(await form.locator('input[type="number"]').count(),0);
  });
  await surface.getByText("ETH01",{exact:true}).waitFor();
  await surface.getByText("RADIO01",{exact:true}).waitFor();
  await consoleHas(["LAN / IPv4","Réseaux Wi-Fi","Radios"]);
  await create("Switch L2 mixte · Bibliothèque","SW-PERSONNALISÉ",async form=>{
   await form.getByLabel("Fabricant",{exact:true}).fill("Cisco");
   await form.getByLabel("Modèle",{exact:true}).fill("Exemple");
   await form.getByLabel("N° de série",{exact:true}).fill("SN-001");
   await form.getByLabel("Réservable",{exact:true}).check();
   await setPoe(form,true);
  });
  await checkPoe(true);
  await surface.getByText("LAN10",{exact:true}).waitFor();
  await surface.getByText("SFP01",{exact:true}).waitFor();
  await surface.getByText("SFP02",{exact:true}).waitFor();
  assert.equal(await surface.getByLabel("Fabricant",{exact:true}).inputValue(),"Cisco");
  assert.equal(await surface.getByLabel("Modèle",{exact:true}).inputValue(),"Exemple");
  assert.equal(await surface.getByLabel("N° de série",{exact:true}).inputValue(),"SN-001");
  assert.equal(await surface.getByLabel("Réservable",{exact:true}).isChecked(),true);
  const placeDetail=await surface.getByLabel("Lieu",{exact:true}).evaluate(el=>({width:el.getBoundingClientRect().width,grid:el.closest(".r2-identification").getBoundingClientRect().width}));
  assert.ok(Math.abs(placeDetail.width-placeDetail.grid)<3,JSON.stringify(placeDetail));
  await nav("Sauvegardes").click();
  const restore=surface.getByLabel("Restaurer le parc",{exact:true});
  await restore.setInputFiles({name:"invalide.json",mimeType:"application/json",buffer:Buffer.from("{}")});
  await page.getByRole("dialog").getByRole("button",{name:"Remplacer",exact:true}).click();
  await surface.getByText("Import impossible :",{exact:false}).waitFor();
  await nav("Matériels réseau").click();await surface.getByRole("link",{name:"SW-PERSONNALISÉ",exact:true}).waitFor();
  await nav("Sauvegardes").click();
  const fixture=await readFile(process.env.R2D3_R210_EXPORT);
  await surface.getByLabel("Restaurer le parc",{exact:true}).setInputFiles({name:"parc-r2-10.json",mimeType:"application/json",buffer:fixture});
  await page.getByRole("dialog").getByRole("button",{name:"Remplacer",exact:true}).click();
  await page.getByText("Parc restauré : parc-r2-10.json",{exact:true}).waitFor();
  assert.equal(await surface.locator(".parc-inventory-table tbody tr").count(),9);
  await nav("Architecture").click();
  await surface.getByRole("navigation",{name:"Vues ArchirCore"}).getByRole("button",{name:"VPN",exact:true}).click();
  await surface.getByText("Aucun tunnel VPN ni session VPN nomade dans ce parc.",{exact:true}).waitFor();
  await nav("Ordinateurs").click();assert.equal(await surface.locator(".parc-inventory-table tbody tr").count(),3);
  await nav("Matériels réseau").click();assert.equal(await surface.locator(".parc-inventory-table tbody tr").count(),6);
  await nav("Sauvegardes").click();
  await surface.getByRole("button",{name:"Nouveau parc vide",exact:true}).click();await page.getByRole("dialog").getByRole("button",{name:"Créer",exact:true}).click();
  await nav("Bibliothèque de profils").click();await surface.locator(".netlib-list-row").getByText("Switch L2 mixte",{exact:true}).waitFor();
  await create("Switch L2 mixte · Bibliothèque","SW-SECOND-PARC",async form=>{
   assert.equal(await form.getByLabel("Fabricant",{exact:true}).inputValue(),"");
   assert.equal(await form.getByLabel("PoE",{exact:true}).isChecked(),false);
  });
  await surface.getByText("SFP02",{exact:true}).waitFor();
  await checkPoe(false);
  await page.reload();await nav("Bibliothèque de profils").click();
  await surface.locator(".netlib-list-row").getByText("Switch L2 mixte",{exact:true}).waitFor();
  await page.locator("#role").selectOption("reader");
  assert.equal(await nav("Bibliothèque de profils").count(),0);
  assert.deepEqual(errors,[]);
  const vpnPage=await context.newPage(),vpnErrors=[];
  vpnPage.on("pageerror",e=>vpnErrors.push(e.message));
  const vpnUrl=new URL(base);vpnUrl.searchParams.set("recette","vpn");
  await vpnPage.goto(vpnUrl.href);
  await vpnPage.getByText("Parc de recette multi-VPN",{exact:true}).waitFor();
  const viewNav=vpnPage.getByRole("navigation",{name:"Vues ArchirCore"});
  assert.deepEqual(await viewNav.getByRole("button").allTextContents(),["Physique","Géographique","VLAN","IPv4","VPN"]);
  const gap=await viewNav.evaluate(el=>parseFloat(getComputedStyle(el).columnGap));
  assert.ok(gap>=8,"Espacement des onglets");
  const selectView=name=>viewNav.getByRole("button",{name,exact:true}).click();
  await selectView("VPN");
  await vpnPage.getByRole("heading",{name:"ArchirCore 1.0.15 • Vue VPN",exact:true}).waitFor();
  const map=vpnPage.getByRole("group",{name:"Cartographie VPN du parc"});
  await map.waitFor();
  assert.equal(await map.locator('path[data-vpn-id]').count(),7);
  assert.equal(await map.locator('path[data-vpn-state="active"]').count(),6);
  assert.equal(await map.locator('path[data-vpn-state="inactive"]').count(),1);
  assert.equal(await map.locator('[data-ipv4-node="network"],[data-ipv4-node="internet"]').count(),0);
  assert.match(await vpnPage.locator(".archir-alternate").innerText(),/VPN nomade · 10\.66\.0\.10 · opérationnel/);
  assert.match(await vpnPage.locator(".archir-alternate").innerText(),/VPN nomade · 10\.66\.0\.11 · opérationnel/);
  assert.match(await vpnPage.locator(".archir-alternate").innerText(),/VPN site à site · désactivé/);
  await vpnPage.getByRole("button",{name:"Vue complète",exact:true}).click();
  assert.ok(await vpnPage.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1));
  await selectView("IPv4");assert.equal(await vpnPage.locator('path[data-ipv4-edge="vpn"]').count(),7);
  await selectView("Géographique");
  assert.deepEqual(vpnErrors,[],"La vue géographique doit fonctionner même si tous les pairs VPN sont déterminés");
  assert.equal(await vpnPage.locator(".archir-vpn-relation").count(),0);
  await selectView("VLAN");assert.equal(await vpnPage.locator('path[data-ipv4-edge="vpn"]').count(),0);
  await selectView("Physique");assert.equal(await vpnPage.locator('path[data-vpn-id],path[data-ipv4-edge="vpn"]').count(),0);
  await selectView("VPN");await vpnPage.getByRole("group",{name:"Cartographie VPN du parc"}).waitFor();
  assert.deepEqual(vpnErrors,[]);
  const bk=await context.newPage(),bkErrors=[];bk.on("pageerror",e=>bkErrors.push(e.message));
  const bkUrl=new URL(base);bkUrl.searchParams.set("recette","burger-king");await bk.goto(bkUrl.href);
  await bk.getByText("Parc Burger King après migration",{exact:true}).waitFor();
  const bkSurface=bk.locator(".parc-main");
  assert.equal(await bkSurface.locator(".parc-inventory-table tbody tr").count(),18);
  for(const [site,n] of [["Saint-Gregoire",10],["Cesson",20],["Republique",30]]){
   const row=bkSurface.locator(".parc-inventory-table tbody tr").filter({has:bk.getByRole("link",{name:"BK-PC-"+site,exact:true})});
   assert.match(await row.locator("[data-column=ipv4]").textContent(),new RegExp("192\\.168\\."+n+"\\.100/24"));
  }
  await bkSurface.getByRole("link",{name:"BK-PC-Saint-Gregoire",exact:true}).click();
  await bkSurface.getByRole("button",{name:"Administration",exact:true}).click();
  const bkDialog=bkSurface.getByRole("dialog");await bkDialog.locator('select[name="network-port"]').selectOption({label:"Eth0 (Ethernet)"});
  await bkDialog.getByRole("button",{name:"Demander / renouveler le bail",exact:true}).click();
  await bkDialog.getByText(/DHCP : 192\.168\.10\.100/).waitFor();
  await bkDialog.getByText("Bureau Windows",{exact:true}).click();
  await bkDialog.locator('.c2win-icons button[data-app="network-command"]').click();
  await bkDialog.getByRole("textbox",{name:"Commande Windows"}).fill("ipconfig /all");
  await bkDialog.getByRole("textbox",{name:"Commande Windows"}).press("Enter");
  await bkDialog.getByRole("log").getByText(/192\.168\.30\.1 \(BK-RTR-Republique\)/).waitFor();
  await bkDialog.getByRole("button",{name:"Fermer l’administration",exact:true}).click();
  await bk.locator(".parc-nav").getByRole("button",{name:"Architecture",exact:true}).click();
  await bk.getByRole("navigation",{name:"Vues ArchirCore"}).getByRole("button",{name:"VPN",exact:true}).click();
  const bkMap=bk.getByRole("group",{name:"Cartographie VPN du parc"});await bkMap.waitFor();
  assert.equal(await bkMap.locator('path[data-vpn-state="active"]').count(),4);
  assert.deepEqual(bkErrors,[]);
  await context.close();
 }
}finally{await browser.close();}
