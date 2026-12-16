import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
import {parseSmbUnc} from "./smb-scan-client-v1.js";
import {mountDeviceJournal} from "./device-journal-v1.js";
/* Administration du multifonction R2D3 V1.
 * Composition de l'interface d'impression partagée et du composant Scanner existant.
 * Numérisation et impression séparées ; aucun second actif ni port réseau.
 */
import {mountPrinterAdmin} from "./printer-admin-ui-v1.js";
import {createScanServiceV1} from "./scan-service-v1.js?v=1.9.1";
import {createReaderExplorer,renderReaderExplorer} from "./storage-explorer-ui-v1.js";
import {createScanProgress,scanProgressMarkup,updateScanProgress} from "./scan-progress-ui-v1.js";

const esc=value=>String(value??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const choices=(values,current)=>values.map(v=>'<option value="'+esc(v)+'"'+(v===current?' selected':'')+'>'+esc(v)+'</option>').join("");
const name="Photocopieur multifonction laser couleur";
function renderScanner(registry,assetId,feedback=""){
 const a=registry.getAsset(assetId),c=a?.scanner;
 if(!c)return '<h3>Scanner intégré</h3><p>Aucun composant Scanner actuellement présent.</p>'+
  '<button type="button" data-mfc-action="add">Ajouter le Scanner</button>'+
  (feedback?'<p role="status">'+esc(feedback)+'</p>':"");
 const select=(field,title,values,value)=>'<label>'+title+'<select name="'+field+'"><option value="">Non renseigné</option>'+
  choices(values,value)+'</select></label>';
 return '<h3>Scanner intégré</h3><form data-mfc-form="scanner"><div class="mfc-scanner-fields">'+
  select("type","Type",["À plat","Défilement","Mixte"],c.type)+
  '<label>ADF (feuilles)<input name="adfFeuilles" type="number" min="0" step="1" inputmode="numeric" value="'+(c.adfFeuilles??"")+'" placeholder="Non renseigné"></label>'+
  select("rectoVerso","Recto verso",["Oui","Non"],c.rectoVerso===null?"":c.rectoVerso?"Oui":"Non")+
  select("resolution","Résolution",["300 dpi","600 dpi","1200 dpi"],c.resolution)+
  select("format","Format",["A4","A3","A4 et A3"],c.format)+
  '</div><div class="mfc-scanner-actions"><button type="submit">Enregistrer le Scanner</button>'+
  '<button type="button" data-mfc-action="remove">Supprimer le Scanner</button></div></form>'+
  (feedback?'<p role="status">'+esc(feedback)+'</p>':"");
}
function renderUsbScan(scan,feedback="",success=true,document="scan001.pdf",showProgress=true,shared=false){
 const key=scan.getUsbKey();
 const status=key.inserted?(key.available?"Clé USB insérée":"Clé USB indisponible"):"Clé USB absente";
 return '<section class="mfc-usb-scan"><h3>Numérisation vers clé USB</h3>'+
  '<div class="mfc-usb-actions"><span role="status">'+esc(status)+'</span>'+
  (shared?'<span>Insertion et retrait dans Stockage USB.</span>':'<button type="button" data-mfc-action="'+(key.inserted?"usb-remove":"usb-insert")+'">'+(key.inserted?"Retirer la clé USB":"Insérer la clé USB")+'</button>')+'</div>'+
  '<form data-mfc-form="usb-scan" class="mfc-usb-actions"><label>Document <input name="document" maxlength="120" required value="'+esc(document)+'"></label>'+
  '<button type="submit">Numériser</button></form>'+
  (feedback?'<p role="status" class="'+(success?"mfc-scan-good":"mfc-scan-bad")+'">'+esc(feedback)+'</p>':"")+
  (showProgress?scanProgressMarkup():"")+ '<h4>Documents sur la clé USB</h4>'+
  '<div data-mfc-readers></div><div data-mfc-files></div>'+ 
  '</section>';
}
export function mountMfcAdmin({root,registry,mfcAssetId,sourceAssetId,savedQueue,savedScan,onUsbChange=()=>{},smbClient,savedSmbConfig,mountIdentityLogin,smtpClient,savedSmtpConfig,cloudClient,savedCloudConfig,sharedSpool,sharedScan,sharedSmb,sharedSmtp,sharedCloud}={}){
 if(!root?.addEventListener||!registry?.getAsset||!registry?.getProfile)
  throw Error("Interface ou registre d'actifs R2D3 indisponible.");
 const asset=registry.getAsset(mfcAssetId);
 if(!asset||nativeProfileName(registry.getProfile(asset.profileId))!==name)
  throw Error("Actif multifonction laser couleur introuvable.");
 root.innerHTML='<div class="mfc-admin"><header><h2>'+esc(asset.name)+'</h2>'+
  '<p>Photocopieur multifonction laser couleur | Un seul actif réseau | '+esc(asset.ports.filter(p=>p.type==="ethernet-rj45").map(p=>p.name).join(", "))+'</p></header>'+
  '<nav class="mfc-tabs" aria-label="Administration du multifonction">'+
  '<button type="button" data-mfc-tab="printing" aria-selected="true">Impression</button>'+
  '<button type="button" data-mfc-tab="scanner" aria-selected="false">Scanner</button><button type="button" data-mfc-tab="journal" aria-selected="false">Journal</button></nav>'+
  '<section data-mfc-section="printing"></section>'+
  '<section data-mfc-section="scanner" hidden></section><section data-mfc-section="journal" hidden></section></div>';
 const printerRoot=root.querySelector('[data-mfc-section="printing"]');
 const scannerRoot=root.querySelector('[data-mfc-section="scanner"]');
 const journalRoot=root.querySelector('[data-mfc-section="journal"]');

 const printer=mountPrinterAdmin({root:printerRoot,registry,printerAssetId:mfcAssetId,sourceAssetId,savedQueue,sharedSpool});
 const scan=sharedScan??createScanServiceV1({registry,mfcAssetId,saved:savedScan,smtpClient,cloudClient,smbClient:smbClient?{deposit:(config,document)=>smbClient.depositAuthenticated(config,document),getIdentity:()=>smbClient.getIdentity?.()}:undefined});
 const explorer=createReaderExplorer({getStorage:scan.getStorage,assetId:mfcAssetId});
 explorer.openUsb(scan.getUsbSpaceId());
 let scanMessage="",scanSuccess=true,scanDocument="scan001.pdf";
 let smbConfig={paths:[...new Set((Array.isArray(savedSmbConfig?.paths)?savedSmbConfig.paths:[savedSmbConfig?.path]).filter(p=>parseSmbUnc(p)))]},smbDraft="",smbMessage="",smbSuccess=true,smbDocument="scan001.pdf",activeScan="usb_key",loginUi=null,loginRoot=null,selectedPath="",selectedServer="",smbAuthError="";
 let smtpConfig={email:"",host:"",port:"587",security:"starttls",username:"",password:"",...savedSmtpConfig,...sharedSmtp?.getConfig()},smtpMessage="",smtpSuccess=true,smtpDocument="scan001.pdf",smtpTo="";
 let cloudUrl=typeof savedCloudConfig?.url==="string"?savedCloudConfig.url:"",cloudLoginUi=null,cloudLoginRoot=null,cloudFolder="",cloudDocument="scan001.pdf",cloudMessage="",cloudSuccess=true,cloudAuthError="";
 function renderCloud(){
  return '<section class="mfc-usb-scan"><h3>Numérisation vers le Cloud</h3><div data-cloud-login></div><p data-cloud-availability role="status" class="mfc-scan-bad" hidden></p><form data-mfc-form="cloud-scan" class="mfc-usb-actions"><label>Dossier de destination <select name="folderId" data-cloud-folder disabled></select></label><label>Document <input name="document" required maxlength="120" value="'+esc(cloudDocument)+'"></label><button type="submit" disabled>Numériser</button></form><p data-cloud-feedback role="status" class="'+(cloudSuccess?"mfc-scan-good":"mfc-scan-bad")+'">'+esc(cloudMessage)+'</p>'+(activeScan==="cloud"?scanProgressMarkup():"")+'</section>';
 }
 function updateCloud(){
  if(!cloudClient)return;
  const field=scannerRoot.querySelector("[data-cloud-folder]");if(!field)return;
  const busy=progress.getState().phase==="running",identity=cloudLoginUi?.snapshot().identity;
  const r=identity?cloudClient.listFolders():null,folders=r?.success?r.folders:[];
  if(!folders.some(f=>f.id===cloudFolder)&&folders.length)cloudFolder=folders[0].id;
  field.innerHTML=folders.length?folders.map(f=>'<option value="'+esc(f.id)+'"'+(f.id===cloudFolder?' selected':'')+'>'+esc(f.path)+'</option>').join(""):'<option value="">Aucune destination disponible</option>';
  field.disabled=busy||!folders.length;
  const form=scannerRoot.querySelector('[data-mfc-form="cloud-scan"]');
  form.querySelector("button").disabled=field.disabled;form.querySelector("input").disabled=busy;
  const availability=scannerRoot.querySelector("[data-cloud-availability]");availability.hidden=!r||r.success;availability.textContent=r?.networkCode==="dns_failed"?"Résolution DNS impossible.":r?.message??"";
  for(const control of cloudLoginRoot?.querySelectorAll("input,button")??[])control.disabled=busy;
 }
 function updateCloudLogin(){
  const slot=scannerRoot.querySelector("[data-cloud-login]");if(!slot||typeof mountIdentityLogin!=="function")return;
  if(cloudLoginRoot){slot.replaceWith(cloudLoginRoot);if(sharedCloud)cloudLoginUi?.refresh();updateCloud();return;}
  cloudLoginRoot=slot;
  cloudLoginUi=mountIdentityLogin({root:slot,idleMs:0,...(sharedCloud?{getIdentity:()=>cloudClient.getIdentity()}:{}),authenticate:credentials=>{
   const field=slot.querySelector("[data-cloud-url]");cloudUrl=field?.value.trim()??cloudUrl;
   const r=cloudClient.authenticate({...credentials,url:cloudUrl});cloudAuthError=r.success?"":r.networkCode==="dns_failed"?"Résolution DNS impossible.":r.message;return r;
  },disconnect:()=>cloudClient.disconnect(),onChange:state=>{
   if(!state.identity){cloudFolder="";cloudDocument="scan001.pdf";cloudMessage="";const field=scannerRoot.querySelector('[data-mfc-form="cloud-scan"] input');if(field)field.value=cloudDocument;const feedback=scannerRoot.querySelector("[data-cloud-feedback]");if(feedback)feedback.textContent="";}
   updateCloud();
   if(!state.identity&&cloudAuthError&&state.feedback==="Connexion refusée."){const status=slot.querySelector("[data-login-status]");if(status)status.textContent=cloudAuthError;}
  }});
  const form=slot.querySelector("[data-login-form]");
  if(form){const label=slot.ownerDocument.createElement("label");label.textContent="URL HTTPS";const field=slot.ownerDocument.createElement("input");field.type="url";field.required=true;field.autocomplete="off";field.setAttribute("data-cloud-url","");field.value=cloudUrl;label.append(field);form.prepend(label);field.addEventListener("input",()=>{cloudUrl=field.value.trim();});}
  updateCloud();
 }
 function renderSmtp(){
  const field=(key,label,type="text")=>'<label>'+label+' <input name="'+key+'" type="'+type+'" required value="'+esc(smtpConfig[key])+'" '+(key==="port"?'inputmode="numeric" style="width:85px"':'')+'></label>';
  return '<section class="mfc-usb-scan"><h3>Numérisation vers e-mail</h3><details><summary>Configuration SMTP</summary><form data-mfc-form="smtp-config" class="mfc-smb-fields">'+field("email","Expéditeur","email")+field("host","Serveur")+field("port","Port")+'<label>Sécurité <select name="security">'+choices(["starttls","ssl","none"],smtpConfig.security)+'</select></label>'+field("username","Identifiant")+field("password","Mot de passe","password")+'<button type="submit">Enregistrer</button></form></details><form data-mfc-form="smtp-scan" class="mfc-usb-actions"><label>Destinataire <input type="email" name="to" required value="'+esc(smtpTo)+'"></label><label>Document <input name="document" required maxlength="120" value="'+esc(smtpDocument)+'"></label><button type="submit">Numériser</button></form>'+(smtpMessage?'<p role="status" class="'+(smtpSuccess?"mfc-scan-good":"mfc-scan-bad")+'">'+esc(smtpMessage)+'</p>':"")+(activeScan==="smtp"?scanProgressMarkup():"")+'</section>';
 }
 function saveSmbPaths(paths){if(sharedSmb){const r=sharedSmb.configure(paths);if(!r.success){smbSuccess=false;smbMessage=r.message;return false;}}if(!sharedSmb)loginUi?.logout();smbConfig={paths:[...paths]};return true;}
 function smbServers(){return [...new Map(smbConfig.paths.map(p=>parseSmbUnc(p).server).map(s=>[s.toLowerCase(),s])).values()];}
 function captureSmb(){const f=scannerRoot.querySelector('[data-mfc-form="smb-config"]');if(f){const field=f.querySelector('[name="path"]');if(field)smbDraft=field.value;}const selection=scannerRoot.querySelector('[data-smb-destination]');if(selection)selectedPath=selection.value;}
 function renderSmb(){return '<section class="mfc-usb-scan"><h3>Numérisation vers un dossier réseau</h3><details><summary>Configuration des destinations SMB</summary><form data-mfc-form="smb-config" class="mfc-smb-fields"><label>Chemin réseau SMB<input name="path" required value="'+esc(smbDraft)+'" autocomplete="off"></label><button type="submit">Ajouter</button></form><div>'+smbConfig.paths.map((path,i)=>'<div class="mfc-usb-actions"><span>'+esc(path)+'</span><button type="button" data-mfc-action="smb-remove" data-path-index="'+i+'">Supprimer</button></div>').join("")+'</div></details><div data-smb-login></div><p data-smb-availability role="status" class="mfc-scan-bad" hidden></p>'+(smbMessage?'<p data-smb-feedback role="status" class="'+(smbSuccess?"mfc-scan-good":"mfc-scan-bad")+'">'+esc(smbMessage)+'</p>':"")+'<form data-mfc-form="smb-scan" class="mfc-usb-actions"><label>Dossier de destination <select data-smb-destination name="destination" disabled></select></label><label>Document <input name="document" required maxlength="120" value="'+esc(smbDocument)+'"></label><button type="submit" disabled>Numériser</button></form>'+(activeScan==="smb"?scanProgressMarkup():"")+'</section>';}
 function updateDestinations(){const field=scannerRoot.querySelector("[data-smb-destination]");if(!field)return;const status=loginUi?.snapshot().identity?(smbClient.destinationStatus?.()??{paths:smbClient.destinations(),incident:null}):{paths:[],incident:null};const paths=status.paths;const availability=scannerRoot.querySelector("[data-smb-availability]");if(availability){availability.hidden=!status.incident;availability.textContent=status.incident?.message??"";}if(!paths.includes(selectedPath))selectedPath=paths[0]??"";field.innerHTML=paths.length?paths.map(p=>'<option value="'+esc(p)+'"'+(p===selectedPath?' selected':'')+'>'+esc(parseSmbUnc(p).share)+'</option>').join(""):'<option value="">Aucune destination disponible</option>';field.disabled=!paths.length||progress.getState().phase==="running";const button=scannerRoot.querySelector('[data-mfc-form="smb-scan"] button');if(button)button.disabled=field.disabled;}
 function updateServer(){const field=loginRoot?.querySelector("[data-smb-server]");if(!field)return;const servers=smbServers();if(!servers.includes(selectedServer))selectedServer="";field.innerHTML='<option value="">Choisir un serveur</option>'+choices(servers,selectedServer);field.disabled=!!loginUi?.snapshot().identity||progress.getState().phase==="running";const form=loginRoot.querySelector("[data-login-form]");for(const control of form?.querySelectorAll("input,button")??[])control.disabled=!selectedServer||progress.getState().phase==="running";const connected=loginRoot.querySelector("[data-smb-connected-server]");if(connected)connected.textContent=selectedServer?"Serveur : "+selectedServer:"";const logout=loginRoot.querySelector("[data-login-logout]");if(logout)logout.disabled=progress.getState().phase==="running";}
 function updateLogin(){const slot=scannerRoot.querySelector("[data-smb-login]");if(!slot||typeof mountIdentityLogin!=="function")return;
  if(sharedSmb){const session=sharedSmb.getSession();if(session.identity)selectedServer=session.server??"";}
  if(loginRoot){slot.replaceWith(loginRoot);if(sharedSmb)loginUi?.refresh();updateServer();return;}
  loginRoot=slot;loginUi=mountIdentityLogin({root:slot,idleMs:0,...(sharedSmb?{getIdentity:()=>sharedSmb.getSession().identity}:{}),authenticate:credentials=>{const r=smbClient.authenticate(credentials,smbConfig.paths,selectedServer);smbAuthError=r.success?"":r.message;return r;},disconnect:()=>smbClient.disconnect(),onChange:state=>{if(!state.identity&&(!sharedSmb||state.feedback==="Déconnexion effectuée.")){selectedPath="";smbDocument="scan001.pdf";smbMessage="";const field=scannerRoot.querySelector('[data-mfc-form="smb-scan"] input');if(field)field.value=smbDocument;const feedback=scannerRoot.querySelector("[data-smb-feedback]");if(feedback)feedback.textContent="";}updateDestinations();updateServer();if(!state.identity&&smbAuthError&&state.feedback==="Connexion refusée."){const status=loginRoot.querySelector("[data-login-status]");if(status)status.textContent=smbAuthError;}}});
  const form=loginRoot.querySelector("[data-login-form]");if(form){const label=loginRoot.ownerDocument.createElement("label");label.textContent="Serveur";const field=loginRoot.ownerDocument.createElement("select");field.required=true;field.setAttribute("data-smb-server","");label.append(field);form.prepend(label);const connected=loginRoot.querySelector("[data-login-connected]");if(connected){const serverInfo=loginRoot.ownerDocument.createElement("span");serverInfo.setAttribute("data-smb-connected-server","");connected.prepend(serverInfo);}field.addEventListener("change",()=>{selectedServer=field.value;updateServer();});}
  updateServer();updateDestinations();
 }
 const progress=createScanProgress({onChange:state=>{if(state.phase!=="running"){scannerView();if(!journalRoot.hidden)journalView();}else updateProgress(state);}});
 function updateProgress(state){
  updateScanProgress(scannerRoot,state);
  const busy=state.phase==="running";
  for(const el of scannerRoot.querySelectorAll('[data-mfc-form="usb-scan"] button,[data-mfc-form="usb-scan"] input,[data-mfc-form="smb-config"] button,[data-mfc-form="smb-config"] input,[data-mfc-form="smb-scan"] input,[data-mfc-form="smtp-config"] input,[data-mfc-form="smtp-config"] select,[data-mfc-form="smtp-config"] button,[data-mfc-form="smtp-scan"] input,[data-mfc-form="smtp-scan"] button'))el.disabled=busy;
  updateDestinations();updateServer();updateCloud();
 }
 function scannerView(message=""){captureSmb();scannerRoot.innerHTML=renderScanner(registry,mfcAssetId,message)+renderUsbScan(scan,scanMessage,scanSuccess,scanDocument,activeScan==="usb_key",!!sharedScan)+(smbClient?renderSmb():"")+(smtpClient||sharedSmtp?renderSmtp():"")+(cloudClient?renderCloud():"");renderReaderExplorer({explorer,readersRoot:scannerRoot.querySelector("[data-mfc-readers]"),filesRoot:scannerRoot.querySelector("[data-mfc-files]"),showLetters:false,onChange:()=>scannerView()});updateLogin();updateCloudLogin();updateProgress(progress.getState());}
 function showScanResult(r){if(r.success&&r.code==="usb_inserted")explorer.openUsb(scan.getUsbSpaceId());scanMessage=r.message;scanSuccess=r.success;scannerView();}

 journalRoot.innerHTML='<h3>Journal du multifonction</h3><div data-journal-table></div>';
 const journal=mountDeviceJournal({root:journalRoot.querySelector("[data-journal-table]"),getEntries:()=>[...printer.getJournal(),...scan.getAttempts().map(a=>({timestamp:a.timestamp??null,function:"scan",destination:({usb_key:"USB",smb:"SMB",smtp:"SMTP",cloud:"Cloud"})[a.destination],document:a.document,success:a.status==="termine",code:a.code,message:a.message,author:a.author?.label}))],showAuthor:true});
 function journalView(){journal.refresh();}
 function tab(target){
  for(const section of root.querySelectorAll("[data-mfc-section]"))section.hidden=section.dataset.mfcSection!==target;
  for(const button of root.querySelectorAll("[data-mfc-tab]"))
   button.setAttribute("aria-selected",String(button.dataset.mfcTab===target));
  if(target==="printing")printer.refresh();
  if(target==="journal")journalView();
 }
 function onClick(e){
  const button=e.target.closest?.("[data-mfc-tab],[data-mfc-action]");
  if(!button||!root.contains(button))return;
  if(button.dataset.mfcTab){tab(button.dataset.mfcTab);return;}
  if(button.dataset.mfcAction==="smb-remove"){if(progress.getState().phase==="running")return;const index=Number(button.dataset.pathIndex);if(Number.isInteger(index)&&smbConfig.paths[index]){saveSmbPaths(smbConfig.paths.filter((_,i)=>i!==index));scannerView();}return;}
  if(["usb-insert","usb-remove"].includes(button.dataset.mfcAction)){
   const input=scannerRoot.querySelector('[data-mfc-form="usb-scan"] input');if(input)scanDocument=input.value;
   const result=button.dataset.mfcAction==="usb-insert"?scan.insertUsbKey():scan.removeUsbKey();
   showScanResult(result);if(result.success)onUsbChange(result);return;
  }
  if(button.dataset.mfcAction==="add"){
   const r=registry.addAssetComponent(mfcAssetId,"scanner");
   scannerView(r.success?"Scanner ajouté.":r.message);
  }else if(button.dataset.mfcAction==="remove"){
   const component=registry.getAsset(mfcAssetId)?.scanner;
   if(!component)return;
   const r=registry.removeAssetComponent(mfcAssetId,"scanner",component.id);
   scannerView(r.success?"Scanner supprimé.":r.message);
  }
 }
 function onSubmit(e){
  const form=e.target;
  if(!root.contains(form))return;
  if(form?.dataset?.mfcForm==="cloud-scan"){
   e.preventDefault();if(progress.getState().phase==="running"||!cloudLoginUi?.snapshot().identity)return;
   const data=new FormData(form);cloudFolder=String(data.get("folderId")??"");cloudDocument=String(data.get("document")??"");
   if(!cloudFolder)return;
   activeScan="cloud";cloudMessage="";cloudSuccess=true;
   const request={destination:"cloud",document:cloudDocument,config:{folderId:cloudFolder}};
   scannerView();progress.start(()=>{const r=scan.submit(request);cloudMessage=r.message;cloudSuccess=r.success;return r;});return;
  }
  if(form?.dataset?.mfcForm==="smtp-config"){
   e.preventDefault();if(progress.getState().phase==="running")return;
   const data=Object.fromEntries(new FormData(form));
   const next={email:data.email.trim(),host:data.host.trim(),port:data.port.trim(),security:data.security,username:data.username.trim(),password:data.password};
   if(sharedSmtp){const r=sharedSmtp.configure(next);if(!r.success){smtpSuccess=false;smtpMessage=r.message;scannerView();return;}}
   smtpConfig=next;
   smtpSuccess=true;smtpMessage="Configuration SMTP enregistrée.";scannerView();return;
  }
  if(form?.dataset?.mfcForm==="smtp-scan"){
   e.preventDefault();if(progress.getState().phase==="running")return;
   const data=new FormData(form);smtpTo=String(data.get("to")??"");smtpDocument=String(data.get("document")??"");activeScan="smtp";smtpMessage="";smtpSuccess=true;
   const request={destination:"smtp",document:smtpDocument,to:smtpTo,config:{...smtpConfig}};
   scannerView();progress.start(()=>{const r=scan.submit(request);smtpMessage=r.message;smtpSuccess=r.success;return r;});return;
  }
  if(form?.dataset?.mfcForm==="smb-config"){
   e.preventDefault();captureSmb();if(progress.getState().phase==="running")return;
   if(!parseSmbUnc(smbDraft)){smbSuccess=false;smbMessage="Chemin UNC invalide.";}else if(smbConfig.paths.some(p=>p.toLowerCase()===smbDraft.toLowerCase())){smbSuccess=false;smbMessage="Destination déjà enregistrée.";}else{if(saveSmbPaths([...smbConfig.paths,smbDraft])){smbSuccess=true;smbMessage="Destination SMB enregistrée.";}}scannerView();return;
  }
  if(form?.dataset?.mfcForm==="smb-scan"){
   e.preventDefault();selectedPath=String(new FormData(form).get("destination")??"");if(progress.getState().phase==="running"||!smbClient.destinations().includes(selectedPath)||!loginUi?.snapshot().identity)return;
   smbDocument=String(new FormData(form).get("document")??"");activeScan="smb";smbMessage="";smbSuccess=true;
   const actor=loginUi.snapshot().identity.accountId;const request={destination:"smb",document:smbDocument,config:{path:selectedPath}};
   scannerView();progress.start(()=>{if(loginUi?.snapshot().identity?.accountId!==actor){smbMessage="Session terminée.";smbSuccess=false;return {success:false,code:"credential_rejected"};}const r=scan.submit(request);smbMessage=r.message;smbSuccess=r.success;return r;});return;
  }
  if(form?.dataset?.mfcForm==="usb-scan"){
   e.preventDefault();scanDocument=String(new FormData(form).get("document")??"");
   if(progress.getState().phase==="running")return;
   activeScan="usb_key";scanMessage="";scanSuccess=true;
   const request={destination:"usb_key",document:scanDocument,...(sharedScan?{spaceId:scan.getUsbSpaceId()}: {})};
   scannerView();
   progress.start(()=>{const result=scan.submit(request);if(result.success)explorer.openUsb(scan.getUsbSpaceId());scanMessage=result.message;scanSuccess=result.success;return result;});return;
  }
  if(form?.dataset?.mfcForm!=="scanner")return;
  e.preventDefault();
  const c=registry.getAsset(mfcAssetId)?.scanner;if(!c){scannerView("Scanner absent.");return;}
  const d=new FormData(form),rv=d.get("rectoVerso");
  const next={type:String(d.get("type")??""),adfFeuilles:d.get("adfFeuilles")===""?null:Number(d.get("adfFeuilles")),
   rectoVerso:rv===""?null:rv==="Oui",resolution:String(d.get("resolution")??""),format:String(d.get("format")??"")};
  const r=registry.updateAssetComponent(mfcAssetId,"scanner",c.id,next);
  scannerView(r.success?"Caractéristiques du Scanner enregistrées.":r.message);
 }
 root.addEventListener("click",onClick);
 root.addEventListener("submit",onSubmit);
 scannerView();
 return {
  refresh(){printer.refresh();if(sharedSmtp){smtpConfig=sharedSmtp.getConfig();const form=scannerRoot.querySelector('[data-mfc-form="smtp-scan"]');if(form){smtpTo=form.elements.to.value;smtpDocument=form.elements.document.value;}}if(sharedSmb){smbConfig={paths:sharedSmb.getConfig()};const input=scannerRoot.querySelector('[data-mfc-form="smb-scan"] input');if(input)smbDocument=input.value;}if(sharedScan){const input=scannerRoot.querySelector('[data-mfc-form="usb-scan"] input');if(input)scanDocument=input.value;if(scan.getUsbKey().available)explorer.openUsb(scan.getUsbSpaceId());}scannerView();if(!journalRoot.hidden)journalView();},
  refreshSmbDestinations(){updateDestinations();},
  refreshCloudDestinations(){updateCloud();},
  exportCloudConfig:()=>({url:cloudUrl}),
  getStatus:()=>printer.getStatus(),
  getJobs:()=>printer.getJobs(),
  exportQueue:()=>printer.exportQueue(),
  exportScan:()=>scan.exportState(),
  exportSmtpConfig:()=>({...smtpConfig}),
  exportSmbConfig:()=>({paths:[...smbConfig.paths]}),
  getStorage:scan.getStorage,
  getUsbSpaceId:scan.getUsbSpaceId,
  destroy(){cloudLoginUi?.destroy();if(!sharedCloud)cloudClient?.disconnect();loginUi?.destroy();journal.destroy();progress.dispose();root.removeEventListener("click",onClick);root.removeEventListener("submit",onSubmit);printer.destroy();root.replaceChildren();}
 };
}
