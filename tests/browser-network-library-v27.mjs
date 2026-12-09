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
  for(const name of names)await surface.getByText(name+" · "+name+" · Gabarit",{exact:true}).waitFor();
  // Recreate the historical L2 editor path, including LC and PoE.
  const l2row=surface.locator(".parc-fields").filter({hasText:"Switch L2 administrable · Switch L2 administrable · Gabarit"});
  await l2row.getByRole("button",{name:"Personnaliser",exact:true}).click();
  await surface.getByLabel("Nom du profil",{exact:true}).fill("Switch L2 mixte");
  await surface.getByRole("button",{name:"Renommer",exact:true}).click();
  await surface.getByLabel("Type de port",{exact:true}).selectOption("ethernet-fibre");
  await surface.getByLabel("Préfixe",{exact:true}).fill("SFP");
  await surface.getByLabel("Quantité",{exact:true}).fill("2");
  await surface.getByRole("button",{name:"Ajouter le groupe de ports",exact:true}).click();
  await surface.getByLabel("PoE (switch)",{exact:true}).uncheck();
  await surface.getByRole("button",{name:"Enregistrer dans la bibliothèque",exact:true}).click();
  await surface.getByText("Switch L2 mixte · Switch L2 administrable",{exact:true}).waitFor();
  await nav("Bibliothèque d’actifs").click();
  await surface.getByLabel("Profil de départ",{exact:true}).selectOption({label:"Switch L2 mixte"});
  await surface.getByRole("button",{name:"Créer un modèle d’actif",exact:true}).click();
  await surface.getByLabel("Nom du modèle",{exact:true}).fill("Switch de réserve");
  await surface.getByLabel("Fabricant",{exact:true}).fill("Cisco");
  await surface.getByLabel("Modèle commercial",{exact:true}).fill("Exemple");
  await surface.getByRole("button",{name:"Enregistrer le modèle d’actif",exact:true}).click();
  await surface.getByText(/Switch de réserve · Cisco Exemple · Switch L2 mixte/).waitFor();
  async function create(label,name){
   await nav("Matériels réseau").click();
   await surface.getByRole("button",{name:"Ajouter",exact:true}).click();
   await surface.getByLabel("Profil",{exact:true}).selectOption({label});
   await surface.getByLabel("Nom",{exact:true}).fill(name);
   await surface.getByRole("button",{name:"Créer",exact:true}).click();
   await surface.getByRole("heading",{name,exact:true}).waitFor();
  }
  async function consoleHas(tabs){
   await surface.getByRole("button",{name:"Administration",exact:true}).click();
   for(const tab of tabs)await surface.getByRole("button",{name:tab,exact:true}).waitFor();
  }
  await create("Switch non administrable · Bibliothèque","SW0");
  assert.equal(await surface.getByRole("button",{name:"Administration",exact:true}).count(),0);
  await create("Switch L2 administrable · Bibliothèque","SW2");
  await consoleHas(["Ports","VLAN","IPv4 de gestion"]);
  assert.equal(await surface.getByRole("button",{name:"Routage inter-VLAN",exact:true}).count(),0);
  await create("Switch L3 · Bibliothèque","SW3");
  await consoleHas(["Ports","VLAN","IPv4 de gestion","Routage inter-VLAN","Serveur DHCP"]);
  await create("Routeur · Bibliothèque","RTR");
  await consoleHas(["Ports et IPv4","Serveur DHCP","IP Helper","PAT entrant","VPN nomade","VPN site à site"]);
  await create("Box Internet · Bibliothèque","BOX");
  await consoleHas(["LAN et DHCP","Internet (WAN)","PAT entrant","Wi-Fi"]);
  await create("Borne Wi-Fi · Bibliothèque","AP");
  await consoleHas(["LAN / IPv4","Réseaux Wi-Fi","Radios"]);
  await create("Switch de réserve · Switch L2 mixte · Bibliothèque","SW-PERSONNALISÉ");
  await surface.getByText("SFP01",{exact:true}).waitFor();
  await surface.getByText("SFP02",{exact:true}).waitFor();
  assert.equal(await surface.getByLabel("Fabricant",{exact:true}).inputValue(),"Cisco");
  await nav("Sauvegardes").click();
  page.once("dialog",d=>d.accept());await surface.getByRole("button",{name:"Nouveau parc vide",exact:true}).click();
  await nav("Bibliothèque d’actifs").click();await surface.getByText(/Switch de réserve · Cisco Exemple/).waitFor();
  await create("Switch de réserve · Switch L2 mixte · Bibliothèque","SW-SECOND-PARC");
  await surface.getByText("SFP02",{exact:true}).waitFor();
  await page.reload();await nav("Bibliothèque de profils").click();
  await surface.getByText("Switch L2 mixte · Switch L2 administrable",{exact:true}).waitFor();
  await page.locator("#role").selectOption("reader");
  assert.equal(await nav("Bibliothèque de profils").count(),0);
  assert.deepEqual(errors,[]);
  await context.close();
 }
}finally{await browser.close();}
