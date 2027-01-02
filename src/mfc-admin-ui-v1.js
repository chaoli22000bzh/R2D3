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
export function mountMfcAdmin({root,services,registry,mfcAssetId,sourceAssetId,savedQueue,savedScan,onUsbChange=()=>{},smbClient,savedSmbConfig,mountIdentityLogin,smtpClient,savedSmtpConfig,cloudClient,savedCloudConfig,sharedSpool,sharedScan,sharedSmb,sharedSmtp,sharedCloud}={}){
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
 const serviceView=services&&mountScannerServices({root:scannerRoot,registry,id:mfcAssetId,
  sharedSmtp,sharedSmb,smbClient,cloudClient,mountIdentityLogin,...services});
 function scannerView(message=""){
  if(serviceView){serviceView.refresh();return;}
  captureSmb();scannerRoot.innerHTML=renderScanner(registry,mfcAssetId,message)+renderUsbScan(scan,scanMessage,scanSuccess,scanDocument,activeScan==="usb_key",!!sharedScan)+(smbClient?renderSmb():"")+(smtpClient||sharedSmtp?renderSmtp():"")+(cloudClient?renderCloud():"");renderReaderExplorer({explorer,readersRoot:scannerRoot.querySelector("[data-mfc-readers]"),filesRoot:scannerRoot.querySelector("[data-mfc-files]"),showLetters:false,onChange:()=>scannerView()});updateLogin();updateCloudLogin();updateProgress(progress.getState());}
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
  destroy(){serviceView?.destroy();cloudLoginUi?.destroy();if(!sharedCloud)cloudClient?.disconnect();loginUi?.destroy();journal.destroy();progress.dispose();root.removeEventListener("click",onClick);root.removeEventListener("submit",onSubmit);printer.destroy();root.replaceChildren();}
 };
}

export function validSmtpHost(value){
 if(typeof value!=="string"||!value||value.length>253)return false;
 const labels=value.split('.');
 // Une adresse numérique incorrecte ne doit jamais être relue comme un nom DNS.
 if(/^[0-9.]+$/.test(value)){
  return labels.length===4 && labels.every(n=>/^(0|[1-9][0-9]{0,2})$/.test(n)&&Number(n)<=255);
 }
 return labels.every(n=>/^[A-Za-z0-9](?:[A-Za-z0-9-]{0,61}[A-Za-z0-9])?$/.test(n));
}

function serviceIcon(k){
 const paths={scan:'M3 13h18v7H3zM4 10l14-7 2 4M7 16h1m4 0h5',folder:'M2 5h8l2 3h10v12H2zM2 10h20',lock:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3',cloud:'M7 19a5 5 0 1 1 1-10 7 7 0 0 1 13 3 4 4 0 0 1-1 7z',mail:'M2 5h20v14H2zM2 6l10 8L22 6',layers:'M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5',};
 return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
}

const scannerIllustration=`<svg viewBox="0 0 200 195" aria-label="Multifonction" role="img">
<defs><linearGradient id="face" x2="0.5" y2="1"><stop stop-color="#fdfefe"/><stop offset="1" stop-color="#c1ccd7"/></linearGradient><linearGradient id="side" x2="0.8" y2=".6"><stop stop-color="#a1b2c4"/><stop offset="1" stop-color="#77899d"/></linearGradient><linearGradient id="black" x2=".4" y2="1"><stop stop-color="#49596b"/><stop offset="1" stop-color="#182637"/></linearGradient></defs>
<ellipse cx="103" cy="174" rx="85" ry="12" fill="#132440" opacity=".14"/>
<g stroke="#6b7989" stroke-width=".75" stroke-linejoin="round"><path fill="#313c4b" d="M37 152l102 14 29-19v9l-29 22-102-13z"/>
<path fill="url(#side)" d="M141 66l34-16-2 104-34 22z"/><path fill="url(#face)" d="M28 54l113 12-2 110-111-15z"/>
<path fill="url(#black)" d="M28 62l114 12-1 35-113-13z"/><path fill="#18202c" d="M32 68l79 8v22L32 89z"/><path fill="#99abba" d="M32 92l17-8 63 8-7 8z"/>
<path fill="url(#face)" d="M24 49l117 10v16L24 63z"/><path fill="url(#side)" d="M141 59l35-17v17l-35 16z"/><path fill="#e1e9ee" d="M24 49l34-17 118 10-35 17z"/>
<g data-feeder><path fill="#192635" d="M34 46l31-16 98 9-28 15z"/>
<path fill="url(#face)" d="M32 32l50 4 15 10 39 4v6L32 46z"/><path fill="#f3f6fa" d="M32 32l29-15 51 3-30 16z"/><path fill="#94a7ba" d="M82 36l30-16 16 11-31 15z"/>
<path fill="#b9c9d6" d="M91 32l60-10 15 8-59 13z"/><path fill="#fcfdff" d="M92 29l53-12 20 7-63 13z"/>
</g><path fill="#2b3847" d="M97 61l49 5-7 26-51-6z"/><path fill="#9fc3e5" d="M99 64l43 5-6 19-44-5z"/><path fill="#0d4f99" d="M99 64l43 5-1 5-44-5z"/>
<path fill="none" stroke="#7192b5" stroke-width="4" d="M99 75l31 3m-33 2 25 3"/>
<path fill="none" d="M28 115l112 14M28 137l112 15m-1-23 35-21m-35 44 34-21"/>
<path stroke="#56687b" stroke-width="3" d="M65 124l30 4m-30 19 30 4"/>
<path stroke="#516578" d="M149 93l17-9m-17 12 17-9m-17 12 17-9m-17 12 17-9"/>
<path fill="#3c82dd" stroke="#2365bf" d="M29 109l13 2v3l-13-2z"/>
</g></svg>`;

let serviceNumber=0;
// Les quatre panneaux restent montés. Les champs non validés appartiennent à
// cette fenêtre uniquement, les sessions et configurations au coordinateur.
function mountScannerServices({root,registry,id,sharedSmtp,sharedSmb,smbClient,cloudClient,
 mountIdentityLogin,permits,showSheet,cloudUrl=""}){
 const get=s=>root.querySelector(s),asset=()=>registry.getAsset(id);
 const allowed=type=>permits?permits(type,id):type!=="component.update";
 const title=(icon,text)=>`<h2>${serviceIcon(icon)}${text}</h2>`;
 const row=(label,value)=>`<div class="svc-line"><span>${label}</span><b>${esc(value||"Non renseigné")}</b></div>`;
 const tabs=[["scanner","Scanner intégré","scan"],["smb","Dossier réseau (SMB)","folder"],
  ["smtp","Messagerie (SMTP)","mail"],["cloud","Cloud","cloud"]];
 const uid="svc-"+(++serviceNumber)+"-";
 root.classList.add("pw-services");
 root.innerHTML=`<div role="tablist" aria-label="Services du scanner"></div>
  <div data-service="scanner" class="svc-grid"></div>
  <div data-service="smb" class="svc-grid">
   <article>${title("folder","Destinations SMB")}
    <form data-path><label>Chemin réseau SMB<input name="path" required maxlength="160" autocomplete="off" placeholder="\\\\\\\\serveur\\\\partage"></label>
    <div class="svc-actions"><span role="status"></span><button>Ajouter</button></div></form><ul></ul>
   </article><article data-account="smb"></article>
  </div>
  <div data-service="smtp"><form data-mail>
   <div class="svc-grid"><article>${title("mail","Serveur d’envoi")}
    <label>Adresse de l’expéditeur<input name="email" type="email" required></label>
    <label>Serveur SMTP<input required name="host" autocomplete="off" spellcheck="false"></label>
    <div class="svc-pair"><label>Port<input type="number" min="1" max="65535" required name="port"></label>
    <label>Sécurité<select name="security"><option value="starttls">STARTTLS</option><option value="ssl">SSL</option><option value="none">Aucune</option></select></label></div>
   </article><article>${title("lock","Authentification SMTP")}
    <label>Identifiant<input name="username" required autocomplete="off"></label>
    <label>Mot de passe<input type="password" name="password" autocomplete="new-password"></label>
    <small>Le mot de passe enregistré reste inchangé si le champ est vide.</small>
   </article></div>
   <div class="svc-actions"><span role="status"></span><button type="button">Annuler</button><button>Enregistrer</button></div>
  </form></div>
  <div data-service="cloud" class="svc-grid"><article>${title("cloud","Stockage Cloud")}
   <label>URL HTTPS<input type="url" required data-cloud-url autocomplete="off"></label>
   ${row("Connecteur","R2D3")}${row("Protocole","HTTPS")}${row("Session","Non connectée")}
  </article><article data-account="cloud"></article></div>
  <dialog></dialog>`;
 const nav=get('[role="tablist"]'),dialog=get("dialog");
 // La fiche est accessible depuis le bandeau même lorsque Services est masqué.
 const sheetHost=document.createElement("div");
 sheetHost.className="pw-services mfc-admin";
 sheetHost.append(dialog);
 root.closest(".pw").append(sheetHost);
 function select(index){
  tabs.forEach(([key],i)=>{
   const button=nav.children[i];
   button.tabIndex=i===index?0:-1;
   button.setAttribute("aria-selected",String(i===index));
   get("[data-service="+key+"]").hidden=i!==index;
  });
 }
 tabs.forEach(([key,label,icon],i)=>{
  const panel=get("[data-service="+key+"]"),button=document.createElement("button");
  panel.id=uid+key;panel.setAttribute("role","tabpanel");
  button.type="button";button.id=panel.id+"-tab";button.setAttribute("role","tab");
  panel.setAttribute("aria-labelledby",button.id);button.setAttribute("aria-controls",panel.id);
  button.innerHTML=serviceIcon(icon)+label;
  button.onclick=()=>select(i);
  button.onkeydown=e=>{
   const n=tabs.length,j={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key];
   if(j!==undefined){e.preventDefault();select(j);nav.children[j].focus();}
  };
  nav.append(button);
 });
 select(0);
 function specs(a){
  const c=a.scanner;
  if(!c)return "Scanner absent.";
  return row("Type",c.type==="Mixte"?"Mixte · Vitre et chargeur":c.type)+
   row("Chargeur automatique",c.type==="À plat"?"Aucun":c.adfFeuilles==null?"":c.adfFeuilles===0?"Aucun":c.adfFeuilles+" feuilles")+
   row("Recto verso",c.rectoVerso==null?"":c.rectoVerso?"Oui":"Non")+row("Résolution",c.resolution)+row("Formats",c.format);
 }
 function hardware(){
  const a=asset(),panel=get("[data-service=scanner]");
  panel.innerHTML=`<article>${title("scan","Scanner intégré")}<figure>${scannerIllustration.replaceAll("id=\"",`id="${uid}`).replaceAll("url(#","url(#"+uid)}
   <figcaption><small>${esc(a.manufacturer)}</small><b>${esc(a.model)}</b><span>${esc(a.status)}</span></figcaption></figure>
   ${row("Équipement",a.name)}${row("N° de série",a.serialNumber)}</article>
   <article>${title("layers","Capacités de numérisation")}${specs(a)}</article>`;
  if(a.scanner?.type==="À plat"||!a.scanner?.adfFeuilles)panel.querySelector("[data-feeder]").remove();
 }
 function ask(body,accept,act){
  dialog.innerHTML=`<form>${body}<div class="svc-actions"><span role="status"></span><button type="button">${act?"Annuler":"Fermer"}</button>${act?"<button>"+accept+"</button>":""}</div></form>`;
  dialog.querySelector("button").onclick=()=>dialog.close();
  dialog.querySelector("form").onsubmit=e=>{
   e.preventDefault();
   const r=act?.(e.target);
   if(r&&!r.success)dialog.querySelector("span[role=status]").textContent=r.message||"Modification refusée.";
   else dialog.close();
  };
  dialog.showModal();
 }
 showSheet(()=>{
  const a=asset(),c=a.scanner;
  const header=`<h2>Fiche équipement · ${esc(a.name)}</h2><p>${esc(a.model)} · ${esc(a.serialNumber)}</p>`;
  if(!c||!allowed("component.update"))return ask(header+specs(a)+"<p>Lecture seule</p>");
  const fields=document.createElement("div");
  fields.innerHTML=renderScanner(registry,id);
  ask(header+fields.querySelector(".mfc-scanner-fields").outerHTML,"Enregistrer",form=>{
   if(!allowed("component.update"))return {success:false};
   const data=Object.fromEntries(new FormData(form));
   data.adfFeuilles=data.adfFeuilles===""?null:Number(data.adfFeuilles);
   data.rectoVerso=data.rectoVerso===""?null:data.rectoVerso==="Oui";
   const r=registry.updateAssetComponent(id,"scanner",c.id,data);
   if(r.success)hardware();
   return r;
  });
 });
 const mail=get("[data-mail]"),host=mail.elements.host,undo=mail.querySelector("button"),save=mail.querySelector("button:last-child");
 const keys=["email","host","port","security","username"];
 let initial=null;
 const dirty=()=>!!mail.elements.password.value||keys.some(k=>mail.elements[k].value!==initial[k]);
 function validate(){
  const valid=validSmtpHost(host.value);
  const reason=valid?"":host.value?"Nom de serveur ou adresse IPv4 non valide.":"Serveur SMTP requis.";
  host.setCustomValidity(reason);host.setAttribute("aria-invalid",String(!valid));
  mail.querySelector("[role=status]").textContent=reason;
  undo.disabled=!dirty();
  save.disabled=undo.disabled||!allowed("scan.smtp.configure")||!valid||!mail.checkValidity()||!mail.elements.username.value.trim();
 }
 function loadMail(config=sharedSmtp.getConfig()){
  for(const key of keys)mail.elements[key].value=config[key];
  initial=Object.fromEntries(keys.map(k=>[k,mail.elements[k].value]));
  const secret=mail.elements.password;
  secret.value="";secret.required=!config.password;secret.placeholder=config.password?"Inchangé":"";
  validate();
 }
 mail.oninput=validate;undo.onclick=()=>loadMail();
 mail.onsubmit=e=>{
  e.preventDefault();validate();if(save.disabled)return;
  const data=Object.fromEntries(new FormData(mail));
  const live=sharedSmtp.getConfig();
  if(keys.some(k=>String(live[k])!==initial[k])){
   mail.querySelector("[role=status]").textContent="Configuration modifiée. Annulez pour recharger.";return;
  }
  data.password=data.password||live.password;
  data.username=data.username.trim();
  const r=sharedSmtp.configure(data);
  if(r.success)loadMail();
  mail.querySelector("[role=status]").textContent=r.success?"Configuration SMTP enregistrée.":"Configuration refusée.";
 };
 const pathForm=get("[data-path]"),path=pathForm.elements.path,list=get("ul"),feedback=pathForm.querySelector("span");
 function validatePath(){pathForm.querySelector("button").disabled=!path.value||!allowed("scan.smb.configure");}
 path.oninput=validatePath;
 function configure(paths,message){
  if(!allowed("scan.smb.configure"))return {success:false};
  const r=sharedSmb.configure(paths);
  feedback.textContent=r.success?message:"Modification refusée.";
  if(r.success)refreshSmb();
  return r;
 }
 pathForm.onsubmit=e=>{
  e.preventDefault();
  const paths=sharedSmb.getConfig();
  if(!parseSmbUnc(path.value))feedback.textContent="Chemin UNC invalide.";
  else if(paths.some(p=>p.toLowerCase()===path.value.toLowerCase()))feedback.textContent="Destination déjà enregistrée.";
  else if(configure([...paths,path.value],"Destination ajoutée.").success){path.value="";validatePath();}
 };
 const url=get("[data-cloud-url]");
 url.value=cloudUrl;
 const logins=[];
 function login(kind,client){
  const slot=get("[data-account="+kind+"]");
  if(!client||!mountIdentityLogin){slot.textContent="Connexion indisponible.";return;}
  const cloud=kind==="cloud";
  const controller=mountIdentityLogin({root:slot,idleMs:0,getIdentity:()=>client.getIdentity(),
   authenticate:credentials=>cloud?client.authenticate({...credentials,url:url.value}):
    client.authenticate(credentials,sharedSmb.getConfig(),slot.querySelector("select").value),
   disconnect:()=>client.disconnect(),onChange:state=>{
    if(cloud){
     url.disabled=!!state.identity;
     get("[data-service=cloud] .svc-line:last-child b").textContent=state.identity?"Connectée":"Non connectée";
    }
   }});
  const form=slot.querySelector("form");
  form.addEventListener("submit",()=>ready());
  if(!cloud)form.insertAdjacentHTML("afterbegin",'<label>Serveur<select required data-smb-server></select></label>');
  slot.querySelector("h3").insertAdjacentHTML("afterbegin",serviceIcon("lock"));
  function ready(){
   let valid=true;
   if(cloud){
    try{const u=new URL(url.value);valid=u.protocol==="https:"&&!u.username&&!u.password;}catch{valid=false;}
    url.setCustomValidity(valid?"":"URL HTTPS requise.");
   }
   form.querySelector("button").disabled=!valid||!form.checkValidity()||!form.elements.login.value.trim();
  }
  form.addEventListener("submit",e=>{
   ready();if(form.querySelector("button").disabled){e.preventDefault();e.stopImmediatePropagation();}
  },true);
  form.oninput=ready;if(cloud)url.oninput=ready;
  logins.push({controller,ready});
 }
 login("cloud",cloudClient);login("smb",smbClient);
 function refreshSmb(){
  validatePath();
  const paths=sharedSmb.getConfig();
  list.replaceChildren();
  for(const p of paths){
   const li=document.createElement("li");
   li.innerHTML=serviceIcon("folder")+"<span>"+esc(p)+'</span><button type="button">Supprimer</button>';
   const b=li.querySelector("button");b.disabled=!allowed("scan.smb.configure");
   b.setAttribute("aria-label","Supprimer "+p);
   b.onclick=()=>ask("<h2>Supprimer la destination ?</h2><p>"+esc(p)+"</p>","Supprimer",
    ()=>configure(sharedSmb.getConfig().filter(v=>v!==p),"Destination supprimée."));
   list.append(li);
  }
  if(!paths.length)list.textContent="Aucune destination.";
  const server=get("[data-smb-server]");
  if(server){
   const old=server.value,servers=[...new Map(paths.map(p=>parseSmbUnc(p)?.server).filter(Boolean).map(s=>[s.toLowerCase(),s])).values()];
   server.replaceChildren(new Option("Choisir un serveur",""),...servers.map(s=>new Option(s,s)));
   if(servers.includes(old))server.value=old;
  }
 }
 for(const [key,service] of [["smtp",sharedSmtp],["smb",sharedSmb],["cloud",cloudClient]]){
  if(!service)get("[data-service="+key+"]").textContent="Service non configuré.";
 }
 return {refresh(){
  hardware();
  if(sharedSmtp&&(!initial||!dirty())){
   const live=sharedSmtp.getConfig();
   if(!initial||keys.some(k=>live[k]!==initial[k]))loadMail(live);
  }
  if(sharedSmb)refreshSmb();
  for(const l of logins){l.controller.refresh();l.ready();}
 },destroy(){dialog.close();sheetHost.remove();for(const l of logins)l.controller.destroy();}};
}
