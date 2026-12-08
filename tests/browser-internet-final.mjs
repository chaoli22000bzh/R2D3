import assert from "node:assert/strict";
import {join} from "node:path";
import {chromium} from "playwright";

const base=process.env.ARCHIR_BASE_URL??"http://127.0.0.1:8766/";
const browser=await chromium.launch({executablePath:process.env.CHROMIUM_EXECUTABLE});
const screenshots=process.env.ARCHIR_SCREENSHOTS;
const inspect=async (form,names,expected,disabled)=>{
 for(const [i,name] of names.entries()){
  const field=form.locator('[name="'+name+'"]');
  assert.equal(await field.inputValue(),expected[i],name);
  assert.equal(await field.isDisabled(),disabled,name);
 }
};
const net=["address","prefix","gateway","dns1","dns2"];
const empty=["","","","",""];

try{
 for(const [width,height,colorScheme] of [[390,844,"dark"],[1366,900,"light"]]){
  const page=await browser.newPage({viewport:{width,height},colorScheme});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(new URL("recette-internet-v1/assembly-park-demo/?internet=1&parc=A",base).href);
  const admin=page.locator("#admin");
  const select=name=>admin.locator("[name=admin-asset]").selectOption({label:name});
  await select("BOX01");
  await admin.getByRole("button",{name:"Internet (WAN)",exact:true}).click();
  const wan=admin.locator('form[data-form="box-wan"]');
  const boxAddress=await wan.locator('[name="address"]').inputValue();
  assert.match(boxAddress,/^92\./);
  assert.equal(await wan.locator('[name="address"]').isDisabled(),true);
  const expected=await wan.locator("input").evaluateAll(inputs=>inputs.map(input=>input.value));
  assert.equal(expected.length,5);
  assert.ok(expected.every(Boolean));
  await wan.locator('[name="mode"]').selectOption("static");
  await inspect(wan,net,empty,false);
  await wan.locator('[name="address"]').fill("80.10.20.100");
  await wan.locator('[name="mode"]').selectOption("dhcp");
  await inspect(wan,net,expected,true);
  await wan.locator('[name="mode"]').selectOption("static");
  assert.equal(await wan.locator('[name="address"]').inputValue(),"80.10.20.100");
  await select("BOX-BRIDGE");
  assert.ok(await admin.getByText("Aucune adresse routée",{exact:true}).isVisible());
  await admin.getByRole("button",{name:"Internet (WAN)",exact:true}).click();
  await inspect(wan,net,empty,true);
  await select("RTR-DHCP");
  await admin.getByRole("button",{name:"Ports et IPv4"}).click();
  const router=admin.locator('form[data-form="router-port"]');
  assert.match(await router.locator('[name="address"]').inputValue(),/^92\./);
  const routerNames=["address","prefix","gateway","wanDns1","wanDns2"];
  const routed=await Promise.all(routerNames.map(name=>router.locator('[name="'+name+'"]').inputValue()));
  await inspect(router,routerNames,routed,true);
  await router.locator('[name="mode"]').selectOption("static");
  await inspect(router,routerNames,empty,false);
  await router.locator('[name="mode"]').selectOption("dhcp");
  await inspect(router,routerNames,routed,true);

  await page.goto(new URL("recette-internet-v1/assembly-park-demo/?internet=1&parc=C",base).href);
  await select("BOX01");await admin.getByRole("button",{name:"PAT entrant",exact:true}).click();
  const pat=admin.locator(".pat-admin");
  const row=pat.locator("tbody tr").first();
  assert.deepEqual((await row.locator("td").allTextContents()).slice(0,6),["WAN","UDP","37115","192.168.1.80","37114","Active"]);
  assert.ok(await row.locator(".pat-state").evaluate(cell=>cell.scrollWidth<=cell.clientWidth));
  const port=pat.locator('[name="externalPort"]');
  assert.equal(await port.getAttribute("inputmode"),"numeric");
  assert.equal(await port.evaluate(input=>getComputedStyle(input).appearance),"textfield");
  await port.fill("65535");
  assert.equal(await port.evaluate(input=>input.checkValidity()),true);
  await port.fill("65536");
  assert.equal(await port.evaluate(input=>input.checkValidity()),false);
  if(screenshots)await pat.screenshot({path:join(screenshots,"pat-box-"+width+".png")});
  assert.deepEqual(errors,[]);
  console.log("PASS IPv4 WAN routeur et box, bridge, PAT et bornes · "+width+" · "+colorScheme);
  await page.close();
 }

 for(const [width,height,colorScheme] of [[390,844,"dark"],[1366,900,"light"]]){
  const page=await browser.newPage({viewport:{width,height},colorScheme});
  const errors=[];
  page.on("pageerror",error=>errors.push(error.message));
  await page.goto(new URL("recette-internet-v1/assembly-park-demo/?archir=pme",base).href);
  const cabling=page.locator("#cabling");
  const cards=cabling.locator("#cabling-visual .cv-device");
  const internet=cards.filter({has:page.getByText("Internet",{exact:true})});
  const access=cards.filter({has:page.getByText("Accès 1",{exact:true})});
  const from=page.locator("#archir").getByLabel("Port de départ");
  assert.equal(await cabling.getByRole("button",{name:/Ajouter un point Internet/}).count(),0);
  for(const [medium,ports] of [["RJ45",["GE20","GE21"]],["LC",["LC10","LC11"]]]){
   const freeLabel="Internet / "+medium+" (Libre)";
   for(const port of ports){
    const option=from.getByRole("option",{name:freeLabel,exact:true});
    const oldId=await option.getAttribute("value");
    await access.getByRole("button",{name:port,exact:true}).click();
    await internet.getByRole("button",{name:freeLabel,exact:true}).click();
    const occupied=from.locator('option[value="'+oldId+'"]');
    assert.match(await occupied.textContent(),new RegExp("Accès 1 / "+port));
    assert.notEqual(await option.getAttribute("value"),oldId);
    assert.equal(await internet.getByRole("button",{name:freeLabel,exact:true}).count(),1);
   }
  }
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  if(screenshots)await internet.screenshot({path:join(screenshots,"int-c13-"+width+".png")});
  assert.deepEqual(errors,[]);
  console.log("PASS INT-C13 · quatre raccordements successifs · "+width+" · "+colorScheme);
  await page.close();
 }

 const page=await browser.newPage();
 await page.goto(new URL("assembly-park-demo/",base).href);
 await page.evaluate(async()=>{
  const {createAssetRegistry,installNetCamProfile}=await import("/src/asset-profiles.js");
  const {mountSwitchAdmin}=await import("/src/switch-admin-ui-v1.js");
  const {createWifiAccessPoint}=await import("/src/wifi-ap-v1.js");
  const {mountWifiAdmin}=await import("/src/wifi-admin-ui-v1.js");
  const {mountNetCamAdmin}=await import("/src/netcam-admin-ui-v1.js");
  const registry=createAssetRegistry();
  const must=r=>{if(!r.success)throw Error(JSON.stringify(r));return r;};
  const profile=must(registry.createProfile("Switch L2")).profile;
  must(registry.addPortGroup(profile.id,{type:"ethernet-rj45",prefix:"GE",start:1,count:8}));
  for(const kind of ["ethernet-switching","vlan"])must(registry.setProfileNetworkCapability(profile.id,kind,true));
  const sw=must(registry.createAsset(profile.id,{name:"SW01"})).asset;
  const ap=must(createWifiAccessPoint(registry,{name:"AP01"})).asset;
  const camProfile=must(installNetCamProfile(registry)).profile;
  must(registry.addPortGroup(camProfile.id,{type:"ethernet-rj45",prefix:"LAN",start:1,count:1}));
  const cam=must(registry.createAsset(camProfile.id,{name:"CAM01"})).asset;
  const ip={mode:"dhcp",address:"192.168.1.123",prefix:24,gateway:"192.168.1.1",dns:["80.10.246.2","80.10.246.129"]};
  for(const asset of [sw,ap])must(registry.setAssetManagementConfig(asset.id,{...asset.managementConfig,...ip,lease:{serverId:"serveur",poolId:"lan",expires:3600}}));
  const camPort=registry.listAssetNetworkInterfaces(cam.id)[0];
  must(registry.setAssetInterfaceIpv4(cam.id,camPort.id,{...ip,status:"connected"}));
  document.body.replaceChildren();
  for(const id of ["switch","ap","camera"]){
   const el=document.createElement("article");el.id=id;document.body.append(el);
  }
  mountSwitchAdmin({root:document.getElementById("switch"),registry,assetId:sw.id});
  mountWifiAdmin({root:document.getElementById("ap"),registry,assetId:ap.id,managementDhcp:false});
  mountNetCamAdmin({root:document.getElementById("camera"),registry,assetId:cam.id});
 });
 const sw=page.locator("#switch"),ap=page.locator("#ap"),cam=page.locator("#camera");
 await sw.getByRole("button",{name:"IPv4 de gestion"}).click();
 await ap.getByRole("button",{name:"LAN / IPv4"}).click();
 const expected=["192.168.1.123","24","192.168.1.1","80.10.246.2","80.10.246.129"];
 for(const form of [sw.locator("form[data-form=management]"),cam.locator("form[data-nc-form=network]")]){
  await inspect(form,net,expected,true);
  await form.locator("[name=mode]").selectOption("static");
  await inspect(form,net,empty,false);
  await form.locator("[name=mode]").selectOption("dhcp");
  await inspect(form,net,expected,true);
 }
 const apFields=['[data-lan-field="address"]',"[data-lan-mask]",'[data-lan-field="gateway"]','[data-lan-dns="0"]','[data-lan-dns="1"]'];
 const wifiValues=()=>Promise.all(apFields.map(field=>ap.locator(field).inputValue()));
 assert.deepEqual(await wifiValues(),[expected[0],"255.255.255.0",...expected.slice(2)]);
 await ap.locator("[data-lan-mode]").selectOption("static");
 assert.deepEqual(await wifiValues(),empty);
 await ap.locator("[data-lan-mode]").selectOption("dhcp");
 assert.deepEqual(await wifiValues(),[expected[0],"255.255.255.0",...expected.slice(2)]);
 console.log("PASS cinq champs dans les deux modes · switch, AP, NetCam");
 await page.close();
}finally{await browser.close();}
