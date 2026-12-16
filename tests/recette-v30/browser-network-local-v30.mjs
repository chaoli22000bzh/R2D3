// M03A - bloc local du smoke historique ; SM-WISO couvert par G2 (M02).
// Conserver les assertions et les sélecteurs ; aucun serveur Lab.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {newNoLabContext} from "./no-lab-network.mjs";
const browser=await chromium.launch(process.env.CHROMIUM_PATH?{executablePath:process.env.CHROMIUM_PATH,args:["--no-sandbox"]}:{});
const guards=[];
async function localPage(options={}){
 const guard=await newNoLabContext(browser,{allowedOrigins:["http://127.0.0.1:8766"],...options});
 guards.push(guard);
 return guard.context.newPage();
}
let passed=0;
try {
  // VPN site à site : les deux vrais composants d'administration du routeur
  // doivent configurer le même registre que le moteur ping/DNS du laboratoire.
  const sitePage=await localPage({viewport:{width:1200,height:850}});
  const siteErrors=[];
  sitePage.on("pageerror",err=>siteErrors.push(err.message));
  const siteResponse=await sitePage.goto("http://127.0.0.1:8766/vpn-site-demo/",{waitUntil:"networkidle"});
  assert.equal(siteResponse.status(),200);
  const siteA=sitePage.locator("#admin-a"),siteB=sitePage.locator("#admin-b");
  await siteA.getByRole("button",{name:"VPN site à site"}).click();
  await siteB.getByRole("button",{name:"VPN site à site"}).click();
  const siteForm = admin => admin.locator('form[data-form="site-vpn"]');
  for (const [admin, peer, local, remote] of [
    [siteA,"203.0.113.2","192.168.10.0/24","192.168.20.0/24"],
    [siteB,"203.0.113.1","192.168.20.0/24","192.168.10.0/24"]
  ]) {
    await admin.getByRole("button",{name:"Modifier",exact:true}).click();
    const form=siteForm(admin);
    assert.equal(await form.locator('[name="peerAddress"]').inputValue(),peer);
    assert.equal(await form.locator('[name="localNetworks"]').inputValue(),local);
    assert.equal(await form.locator('[name="remoteNetworks"]').inputValue(),remote);
    assert.equal(await form.locator('[name="lanPortIds"]:checked').count(),1);
    assert.equal(await form.locator('[name="enabled"]').isChecked(),true);
    assert.equal(await form.locator('[name="dns1"]').count(),0);
    assert.ok(await form.evaluate(element=>element.scrollWidth<=element.clientWidth));
  }
  await sitePage.locator("#test-ping").click();
  assert.match(await sitePage.locator("#status").innerText(),/Ping PC A vers PC B : réussi/);
  await siteB.getByRole("button",{name:"Désactiver",exact:true}).click();
  await sitePage.locator("#test-ping").click();
  assert.match(await sitePage.locator("#status").innerText(),/échec/);
  await siteB.getByRole("button",{name:"Activer",exact:true}).click();
  await sitePage.locator("#test-ping-name").click();
  assert.match(await sitePage.locator("#status").innerText(),/pc-b\.entreprise\.test : réussi/);
  await siteA.getByRole("button",{name:"VPN nomade"}).click();
  await siteA.locator('form[data-form="vpn"]').waitFor();
  // Case nomade décochée : respecter le thème du document, sans imposer le mode clair.
  const nomadToggle=siteA.locator('form[data-form="vpn"] input[name="enabled"]');
  await nomadToggle.uncheck();
  const uncheckedStyle=await nomadToggle.evaluate(el=>{
   const cs=getComputedStyle(el);
   return {colorScheme:cs.colorScheme,background:cs.backgroundColor};
  });
  assert.equal(uncheckedStyle.colorScheme,"light dark");
  assert.equal(uncheckedStyle.background,"rgb(255, 255, 255)");

  const nomadSizes=await siteA.locator('form[data-form="vpn"]').evaluate(form=>{
   const w=name=>Math.round(form.elements[name].getBoundingClientRect().width);
   return {wan:w("wanPortId"),lan:w("lanPortId"),network:w("vpnNetwork"),
    prefix:w("vpnPrefix"),dns1:w("dns1"),dns2:w("dns2"),enabled:w("enabled")};
  });
  assert.ok(nomadSizes.wan<=120&&nomadSizes.lan<=120&&nomadSizes.network<=165&&
   nomadSizes.prefix<=95&&nomadSizes.dns1<=165&&nomadSizes.dns2<=165&&nomadSizes.enabled<=20,
   "Dimensions VPN nomade trop grandes : "+JSON.stringify(nomadSizes));
  assert.deepEqual(siteErrors,[]);
  await sitePage.close();
  console.log("PASS VPN SITE UI : deux onglets routeur partagés, activation et ping par nom");
  passed++;

  // Nouveau service DHCP et IP Helper du routeur, dans l'interface commune.
  const routerDhcpPage=await localPage({viewport:{width:1200,height:850}});
  const routerDhcpErrors=[];
  routerDhcpPage.on("pageerror",e=>routerDhcpErrors.push(e.message));
  const routerDhcpResponse=await routerDhcpPage.goto("http://127.0.0.1:8766/router-dhcp-demo/",{waitUntil:"networkidle"});
  assert.equal(routerDhcpResponse.status(),200);
  await routerDhcpPage.locator("#test-local").click();
  assert.match(await routerDhcpPage.locator("#status").innerText(),/échec/);
  const routerAdmin=routerDhcpPage.locator("#admin");
  await routerAdmin.getByRole("button",{name:"Serveur DHCP"}).click();
  const dhcpBefore=await routerAdmin.locator('form[data-form="router-dhcp-state"]').evaluate(form=>{
    const box=form.elements.enabled,button=form.querySelector('button.primary');
    const css=getComputedStyle(box);
    return {boxWidth:box.getBoundingClientRect().width,boxHeight:box.getBoundingClientRect().height,
      background:css.backgroundColor,colorScheme:css.colorScheme,
      buttonWidth:button.getBoundingClientRect().width,
      buttonHeight:button.getBoundingClientRect().height};
  });
  assert.ok(dhcpBefore.boxWidth<=17&&dhcpBefore.boxHeight<=17&&
    dhcpBefore.background==="rgb(255, 255, 255)"&&dhcpBefore.colorScheme==="light dark"&&
    dhcpBefore.buttonWidth<115&&dhcpBefore.buttonHeight<=38,
    "Commande d'activation DHCP surdimensionnée : "+JSON.stringify(dhcpBefore));
  await routerAdmin.locator('[data-router-dhcp-edit="lan10"]').click();
  const poolForm=routerAdmin.locator('form[data-form="router-dhcp-pool"]');
  const poolLayout=await poolForm.evaluate(form=>{
   const rect=el=>el.getBoundingClientRect();
   const textarea=form.querySelector('textarea[name="exclusions"]');
   const styles=getComputedStyle(textarea);
   const actions=[...form.querySelectorAll('.form-actions button')];
   return {formWidth:rect(form).width,ipWidth:rect(form.elements.start).width,
    textareaBackground:styles.backgroundColor,textareaColorScheme:styles.colorScheme,
    textareaWidth:rect(textarea).width,buttonWidths:actions.map(x=>rect(x).width)};
  });
  assert.ok(poolLayout.formWidth<=335&&poolLayout.ipWidth<=165&&
    poolLayout.textareaBackground==="rgb(255, 255, 255)"&&poolLayout.textareaColorScheme==="light dark"&&
    poolLayout.textareaWidth<=335&&poolLayout.buttonWidths.every(x=>x<190),
    "Formulaire DHCP trop large ou zones sombres : "+JSON.stringify(poolLayout));
  await poolForm.locator('input[name="start"]').fill("192.168.10.105");
  await poolForm.locator('button[value="save"]').click();
  assert.equal(await routerAdmin.locator('[data-router-dhcp-edit="lan10"]').count(),1);
  await routerAdmin.locator('[data-router-dhcp-edit="lan10"]').click();
  assert.equal(await routerAdmin.locator('form[data-form="router-dhcp-pool"] input[name="start"]').inputValue(),"192.168.10.105");
  await routerAdmin.locator('form[data-form="router-dhcp-state"] input[name="enabled"]').check();
  await routerAdmin.locator('form[data-form="router-dhcp-state"] button[type="submit"]').click();
  await routerDhcpPage.locator("#test-local").click();
  assert.match(await routerDhcpPage.locator("#status").innerText(),/192\.168\.10\.105/);
  await routerAdmin.getByRole("button",{name:"IP Helper"}).click();
  await routerAdmin.locator('form[data-form="router-helper"] [name="serverAddress"]').fill("192.168.20.2");
  const helperStyle=await routerAdmin.locator('form[data-form="router-helper"] input[name="enabled"]').evaluate(el=>{
    const cs=getComputedStyle(el),rect=el.getBoundingClientRect();
    return {width:rect.width,height:rect.height,colorScheme:cs.colorScheme,background:cs.backgroundColor};
  });
  assert.ok(helperStyle.width<=17&&helperStyle.height<=17&&
    helperStyle.background==="rgb(255, 255, 255)"&&helperStyle.colorScheme==="light dark",
    "Case IP Helper incorrecte : "+JSON.stringify(helperStyle));
  await routerAdmin.locator('form[data-form="router-helper"] [name="enabled"]').check();
  await routerAdmin.locator('form[data-form="router-helper"] button[type="submit"]').click();
  await routerDhcpPage.locator("#test-relay").click();
  assert.match(await routerDhcpPage.locator("#status").innerText(),/192\.168\.10\.120/);
  await routerDhcpPage.locator("#server-link").click();
  await routerDhcpPage.locator("#test-relay").click();
  assert.match(await routerDhcpPage.locator("#status").innerText(),/échec/);
  await routerDhcpPage.locator("#server-link").click();
  await routerDhcpPage.locator("#test-relay").click();
  assert.match(await routerDhcpPage.locator("#status").innerText(),/192\.168\.10\.120/);
  assert.deepEqual(routerDhcpErrors,[]);
  await routerDhcpPage.close();
  console.log("PASS ROUTER DHCP UI : activation, bail local, relais IP Helper et coupure serveur");
  passed++;

  for(const colorScheme of ["light","dark"]){
    const wifiPage=await localPage({viewport:{width:390,height:844},colorScheme});
    const wifiErrors=[];
    wifiPage.on("pageerror",e=>wifiErrors.push(e.message));
    const wifiResponse=await wifiPage.goto("http://127.0.0.1:8766/wifi-ap-demo/",{waitUntil:"networkidle"});
    assert.equal(wifiResponse.status(),200);
    await wifiPage.locator("#save").click();
    assert.match(await wifiPage.locator("#ap-status").innerText(),/enregistrée/);
    const theme=await wifiPage.evaluate(()=>{
      const b=getComputedStyle(document.body),i=getComputedStyle(document.querySelector("#ssid")),c=document.querySelector("#enabled").getBoundingClientRect();
      return {bodyBackground:b.backgroundColor,bodyColor:b.color,inputBackground:i.backgroundColor,inputColor:i.color,
        checkboxWidth:c.width,checkboxHeight:c.height,
        overflow:document.documentElement.scrollWidth>innerWidth};
    });
    const expected=colorScheme==="dark"?{body:"rgb(19, 29, 39)",input:"rgb(37, 57, 74)"}:{body:"rgb(239, 243, 247)",input:"rgb(255, 255, 255)"};
    assert.equal(theme.bodyBackground,expected.body,"Fond thème Wi-Fi "+colorScheme);
    assert.equal(theme.inputBackground,expected.input,"Champ thème Wi-Fi "+colorScheme);
    assert.ok(!theme.overflow&&theme.checkboxWidth<=18&&theme.checkboxHeight<=18,
      "Débordement ou case surdimensionnée Wi-Fi "+colorScheme+": "+JSON.stringify(theme));
    await wifiPage.locator("#connect").click();
    assert.match(await wifiPage.locator("#client-status").innerText(),/associé/);
    await wifiPage.locator("#client-password").fill("fauxsecret");
    await wifiPage.locator("#connect").click();
    assert.match(await wifiPage.locator("#client-status").innerText(),/incorrect/);
    await wifiPage.locator("#client-password").fill("Ciel2026!");
    await wifiPage.locator("#request-ip").click();
    assert.match(await wifiPage.locator("#network-status").innerText(),/192\.168\.10\.100/);
    await wifiPage.locator("#link").click();
    await wifiPage.locator("#request-ip").click();
    assert.match(await wifiPage.locator("#network-status").innerText(),/pas raccordée/);
    await wifiPage.locator("#link").click();
    await wifiPage.locator("#dhcp-enabled").uncheck();
    await wifiPage.locator("#request-ip").click();
    assert.match(await wifiPage.locator("#network-status").innerText(),/169\.254\./);
    await wifiPage.locator("#dhcp-enabled").check();
    await wifiPage.locator("#request-ip").click();
    assert.match(await wifiPage.locator("#network-status").innerText(),/192\.168\.10\.100/);
    assert.deepEqual(wifiErrors,[],"Erreurs navigateur Wi-Fi "+colorScheme);
    await wifiPage.close();
    console.log("PASS WI-FI "+colorScheme+" : thème adaptatif, configuration et association");
    passed++;
  }

  for(const colorScheme of ["light","dark"]){
    const page=await localPage({viewport:{width:390,height:844},colorScheme});
    const errors=[];page.on("pageerror",e=>errors.push(e.message));
    const response=await page.goto("http://127.0.0.1:8766/wifi-vlan-demo/",{waitUntil:"networkidle"});
    assert.equal(response.status(),200);
    const theme=await page.evaluate(()=>({
      background:getComputedStyle(document.body).backgroundColor,
      input:getComputedStyle(document.getElementById("ssid-10")).backgroundColor,
      overflow:document.documentElement.scrollWidth>innerWidth
    }));
    assert.equal(theme.background,colorScheme==="dark"?"rgb(19, 29, 39)":"rgb(239, 243, 247)");
    assert.equal(theme.input,colorScheme==="dark"?"rgb(37, 57, 74)":"rgb(255, 255, 255)");
    assert.equal(theme.overflow,false);
    await page.locator("#request").click();
    assert.match(await page.locator("#client-status").innerText(),/192\.168\.10\.100/);
    await page.locator("#client-ssid").selectOption("ssid-20");
    await page.locator("#request").click();
    assert.match(await page.locator("#client-status").innerText(),/192\.168\.20\.100/);
    await page.locator("#trunk").selectOption("10");
    await page.locator("#request").click();
    assert.match(await page.locator("#client-status").innerText(),/pas autorisé/);
    await page.locator("#trunk").selectOption("10,20");
    await page.locator("#request").click();
    assert.match(await page.locator("#client-status").innerText(),/192\.168\.20\.100/);
    assert.deepEqual(errors,[]);
    await page.close();passed++;
    console.log("PASS Wi-Fi VLAN "+colorScheme+" : deux SSID, deux DHCP, Trunk VLAN et thème");
  }
  // Les quatre équipements réutilisent deux thèmes CSS partagés.
  // Tester leurs styles calculés sans imposer de changements au laboratoire C2-Lab.
  for(const colorScheme of ["light","dark"]){
    const page=await localPage({colorScheme});
    await page.setContent(`<!doctype html><html><head>
      <link rel="stylesheet" href="http://127.0.0.1:8766/src/switch-admin-ui-v1.css">
      <link rel="stylesheet" href="http://127.0.0.1:8766/src/box-admin-ui-v1.css">
      </head><body>
      <div class="switch-admin v4" id="switch-theme"><div class="device-bar">Switch</div></div>
      <div class="switch-admin v4 router-admin" id="router-theme">
        <form data-form="vpn"><input type="checkbox" id="vpn-check"></form>
        <form data-form="router-dhcp-pool" class="router-dhcp-grid"><label>Plage<input id="router-dhcp-field"></label></form>
        <button class="secondary-danger" id="danger">Supprimer</button>
      </div>
      <div class="switch-admin v4 router-admin box-admin" id="box-theme">
        <div class="admin-content">Box Internet</div>
      </div></body></html>`,{waitUntil:"load"});
    const actual=await page.evaluate(()=>{
      const style=id=>getComputedStyle(document.getElementById(id));
      return {
        switchBg:style("switch-theme").backgroundColor,
        routerBg:style("router-theme").backgroundColor,
        boxBg:style("box-theme").backgroundColor,
        vpnCheckScheme:style("vpn-check").colorScheme,
        dhcpFieldScheme:style("router-dhcp-field").colorScheme,
        dangerBg:style("danger").backgroundColor
      };
    });
    const bg=colorScheme==="dark"?"rgb(32, 47, 60)":"rgb(255, 255, 255)";
    assert.equal(actual.switchBg,bg,"Fond switch "+colorScheme);
    assert.equal(actual.routerBg,bg,"Fond routeur "+colorScheme);
    assert.equal(actual.boxBg,bg,"Fond box "+colorScheme);
    if(colorScheme==="dark"){
      assert.equal(actual.vpnCheckScheme,"dark","Case VPN doit hériter du thème sombre");
      assert.equal(actual.dhcpFieldScheme,"dark","Champ DHCP doit hériter du thème sombre");
      assert.equal(actual.dangerBg,"rgb(37, 57, 74)","Bouton danger en thème sombre");
    }
    await page.close();passed++;
    console.log("PASS thèmes partagés "+colorScheme+" : switch, routeur, box et champs VPN/DHCP");
  }
 for(const guard of guards)guard.assertClean();
 console.log("SUCCÈS : "+passed+" essais navigateur locaux ; SM-WISO repris de G2.");
}finally{
 for(const guard of guards)await guard.context.close();
 await browser.close();
}
