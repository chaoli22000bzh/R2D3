import assert from "node:assert/strict";
import {createRequire} from "node:module";
const {chromium}=createRequire(import.meta.url)("playwright");
const base=process.env.NETWORK_LIBRARY_URL??"http://127.0.0.1:8766/recette-bibliotheque-profils-v27/";
const browser=await chromium.launch();
try{
 for(const [colorScheme,viewport] of [["light",{width:1440,height:950}],["dark",{width:390,height:844}]]){
  const context=await browser.newContext({colorScheme,viewport}),page=await context.newPage(),errors=[];
  page.on("pageerror",e=>errors.push(e.message));
  await page.goto(base);
  const surface=page.locator(".parc-main");
  const nav=name=>page.locator(".parc-nav").getByRole("button",{name,exact:true});
  await nav("Bibliothèque de profils").click();
  const names=["Switch non administrable","Switch L2 administrable","Switch L3","Routeur","Box Internet","Borne Wi-Fi"];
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
  await editor.getByText("6 ports RJ45",{exact:true}).waitFor();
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
   await form.getByLabel("Nom",{exact:true}).fill(name);
   if(customize)await customize(form);
   await form.getByRole("button",{name:"Créer",exact:true}).click();
   await surface.getByRole("heading",{name,exact:true}).waitFor();
   assert.equal(await surface.getByRole("button",{name:"Enregistrer comme modèle d’actif",exact:true}).count(),0);
  }
  async function create(label,name,customize){
   await nav("Matériels réseau").click();
   await surface.getByRole("button",{name:"Ajouter",exact:true}).click();
   await surface.getByLabel("Profil",{exact:true}).selectOption({label});
   await finishCreation(name,customize);
  }
  async function createFromLibrary(family,name,customize){
   await nav("Bibliothèque de profils").click();
   await surface.locator('[data-profile-id="builtin:'+family+'"]').getByRole("button",{name:"Créer un actif",exact:true}).click();
   await finishCreation(name,customize);
  }
  async function consoleHas(tabs){
   await surface.getByRole("button",{name:"Administration",exact:true}).click();
   for(const tab of tabs)await surface.getByRole("button",{name:tab,exact:true}).waitFor();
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
  await create("Switch non administrable · Bibliothèque","SW0-NON",form=>setPoe(form,false));await checkPoe(false);
  await create("Switch L2 administrable · Bibliothèque","SW2",form=>setPoe(form,true));await checkPoe(true);
  await consoleHas(["Ports","VLAN","IPv4 de gestion"]);
  assert.equal(await surface.getByRole("button",{name:"Routage inter-VLAN",exact:true}).count(),0);
  await create("Switch L2 administrable · Bibliothèque","SW2-NON",form=>setPoe(form,false));await checkPoe(false);
  await create("Modèle switch-l3 · Bibliothèque","SW3",form=>setPoe(form,true));await checkPoe(true);
  await consoleHas(["Ports","VLAN","IPv4 de gestion","Routage inter-VLAN","Serveur DHCP"]);
  await create("Modèle switch-l3 · Bibliothèque","SW3-NON",form=>setPoe(form,false));await checkPoe(false);
  await nav("Parc").click();
  const columns=await surface.locator(".parc-inventory-table thead th").allTextContents();
  assert.deepEqual(columns.map(s=>s.replace(/ [↑↓]$/,"")),["Nom","Type","Fabricant","Modèle","N° de série","IPv4/CIDR","Lieu","Utilisateur","Statut"]);
  const sw3row=surface.locator(".parc-inventory-table tbody tr").filter({has:surface.getByRole("link",{name:"SW3",exact:true})});
  assert.match(await sw3row.locator('[data-column="ipv4"]').textContent(),/^169\.254\.\d+\.\d+\/16$/);
  await nav("Lieux").click();
  await surface.getByLabel("Nom du lieu",{exact:true}).fill("Baie recette");
  await surface.getByRole("button",{name:"Créer le lieu",exact:true}).click();
  assert.equal(await nav("Équipements passifs").count(),0);
  assert.equal(await nav("Câbles").count(),0);
  await nav("Câblage").click();
  const infra=surface.locator("details").filter({has:surface.getByText("Prises murales et panneaux de brassage",{exact:true})});
  await infra.getByText("Prises murales et panneaux de brassage",{exact:true}).click();
  await infra.getByLabel("Nom de la prise",{exact:true}).fill("B12");
  await infra.getByLabel("Lieu de la prise",{exact:true}).fill("Salle 101");
  await infra.getByRole("button",{name:"Créer la prise",exact:true}).click();
  await infra.getByLabel("Nom du panneau",{exact:true}).fill("P1");
  await infra.getByLabel("Lieu du panneau",{exact:true}).selectOption({label:"Baie recette"});
  await infra.getByRole("button",{name:"Créer le panneau",exact:true}).click();
  await infra.getByText("Salle 101 / B12 (prise murale)",{exact:true}).waitFor();
  await infra.getByText("Baie recette / P1 (12 ports)",{exact:true}).waitFor();
  await nav("Types de garantie").click();
  await surface.getByLabel("Nouveau type",{exact:true}).fill("Garantie recette");
  await surface.getByRole("button",{name:"Ajouter un type",exact:true}).click();
  assert.equal(await surface.locator('input[name="warranty-name"]').evaluateAll(inputs=>inputs.filter(i=>i.value==="Garantie recette").length),1);
  await create("Modèle router · Bibliothèque","RTR",async form=>{assert.equal(await form.getByLabel("PoE",{exact:true}).count(),0);});
  await consoleHas(["Ports et IPv4","Serveur DHCP","IP Helper","PAT entrant","VPN nomade","VPN site à site"]);
  await createFromLibrary("box","BOX",async form=>{
   assert.equal(await form.getByLabel("PoE",{exact:true}).count(),0);
   await form.getByText("4 ports RJ45 externes (LAN1 à LAN4)",{exact:true}).waitFor();
  });
  await consoleHas(["LAN et DHCP","Internet (WAN)","PAT entrant","Wi-Fi"]);
  await create("Borne fixe · Bibliothèque","AP",async form=>{
   await form.getByText("1 port RJ45",{exact:true}).waitFor();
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
  await nav("Sauvegardes").click();
  page.once("dialog",d=>d.accept());await surface.getByRole("button",{name:"Nouveau parc vide",exact:true}).click();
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
  await context.close();
 }
}finally{await browser.close();}
