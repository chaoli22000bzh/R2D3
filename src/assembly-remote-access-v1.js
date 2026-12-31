/* V27 : contrôleur d'accès, sans annuaire, routage ou parc parallèle.
 * Les autorisations de scénario et les tentatives sont transitoires.
 * Les états métier et sessions Windows appartiennent exclusivement à l'assemblage. */
const reject=(code,message=code)=>({status:"rejected",code,message});
const ok=(data={})=>({status:"ok",...data});
const str=x=>typeof x==="string"&&x.length>0;
const copy=x=>structuredClone(x);
const digits=x=>typeof x==="string"&&/^[0-9 ]+$/.test(x)?x.replace(/ /g,""):null;
const physical=new Set(["cable.detach","cable.attach","cable.connect","cable.remove","cable.update","storage.usb.mount","storage.usb.remove","component.add","component.update","component.remove","asset.move"]);
const normal=new Set(["winprint.ccOpen","winprint.ccDiscard","winprint.ccDefaults","winprint.ccStart","winprint.ccRead","winprint.ccSave","winprint.ccCancel","winprint.ccView","winprint.webView","winprint.webLogin","winprint.webLogout","winprint.webSave","winprint.inspect","winprint.job","winprint.all","winprint.test","winprint.document","winprint.pause","winprint.view","winprint.probe","winprint.default","winprint.automatic","winprint.preferences","cloud.authenticate","cloud.disconnect","storage.file.write","network.arpLearn","network.dns.clientResolve","network.wifi.connect","network.wifi.disconnect","outlook.profile.save","outlook.operation","mail.markRead"]);
const privileged=new Set(["winprint.service","winprint.install","winprint.remove","winprint.properties","network.arpClear","network.dns.flushCache","network.ipv4.set","network.dhcp.request","network.dhcp.release","network.dhcp.configure","network.dns.configure","network.setApplicationService","network.admin.configure","network.wifi.set","network.vpn.remote.connect","network.vpn.remote.disconnect","storage.volume.setReader"]);
export function createAssemblyRemoteAccess({assembly,commandId,source,targets,can=()=>false}={}){
 if(!assembly?.query||!assembly?.dispatch||!assembly?.subscribe||typeof commandId!=="function"||!Array.isArray(targets)||typeof can!=="function")throw Error("Contexte accès distant invalide");
 const configurations=new Map(),accesses=new Map(),grants=new Map(),attempts=new Map(),listeners=new Set();
 let disposed=false,serial=0;
 const query=request=>assembly.query({type:"identity.query",request});
 const items=(type,extra={})=>query({type,...extra}).data?.items??[];
 const asset=id=>assembly.query({type:"asset.get",targetId:id}).asset;
 const available=id=>assembly.query({type:"asset.power",targetId:id}).available===true;
 for(const raw of targets){
  const t=copy(raw);
  if(!str(t.assetId)||configurations.has(t.assetId)||!asset(t.assetId)||!["computer","server"].includes(t.kind)||!Array.isArray(t.modes)||!t.modes.length||new Set(t.modes).size!==t.modes.length||
   t.modes.some(m=>!["teamviewer","rds","local"].includes(m)||(m==="teamviewer"&&t.kind!=="computer")||(m==="rds"&&t.kind!=="server")))throw Error("Cible accès invalide");
  if(query({type:"identity.machine",machineId:t.assetId}).data?.machine?.kind!==t.kind)throw Error("Nature de la machine Identity Access incompatible");
  if(t.modes.some(m=>m==="teamviewer"||m==="local")&&!str(t.userSessionId))throw Error("Session utilisateur du scénario requise");
  if(t.modes.includes("teamviewer")&&(!digits(t.teamviewer?.partnerId)||!digits(t.teamviewer?.password)))throw Error("Codes TeamViewer fictifs requis");
  if(t.modes.includes("rds")&&(!Array.isArray(t.rdsGroupIds)||!t.rdsGroupIds.length||!t.rdsGroupIds.every(str)))throw Error("Groupes RDS natifs requis");
  if(t.modes.some(m=>m!=="local")&&(!str(source?.assetId)||!str(source?.portId)||!str(t.portId)||source.assetId===t.assetId))throw Error("Interfaces du contexte distant requises");
  configurations.set(t.assetId,t);
 }
 const from=source?copy(source):null;
 function allowed(action,t,extra={}){return !disposed&&can({action,assetId:t.assetId,...extra})===true;}
 function session(t,id){
  const s=items("session.list",{machineId:t.assetId}).find(s=>s.id===id&&s.active);
  const a=items("account.list").find(a=>a.id===s?.accountId);
  return s&&a?.enabled&&!a.locked?{...s,label:a.displayName??a.login}:null;
 }
 function authorizedRds(t,accountId){
  const a=items("account.list").find(a=>a.id===accountId);
  if(!a?.enabled||a.locked)return false;
  const effective=query({type:"identity.groups",accountId,machineId:t.assetId});
  if(!effective.success)return false;
  const ids=new Set(effective.data.groupIds);
  return items("group.list").some(g=>t.rdsGroupIds.includes(g.id)&&ids.has(g.id)&&
   (g.kind==="machine-local"?g.ownerId===t.assetId:a.kind==="domain"&&g.ownerId===a.ownerId));
 }
 function transport(t){
  if(!available(t.assetId)||!available(from.assetId))return {status:"ok",success:false,reason:"Équipement indisponible"};
  return assembly.query({type:"network.transportReachability",sourceId:from.assetId,sourcePortId:from.portId,targetId:t.assetId,targetPortId:t.portId,...(t.targetAddress?{targetAddress:t.targetAddress}:{})});
 }
 const reachable=t=>{const r=transport(t);return r.status==="ok"&&r.success===true;};
 function snapshot(){
  return [...configurations.values()].map(t=>{
   const a=accesses.get(t.assetId);
   return {assetId:t.assetId,kind:t.kind,modes:t.modes.filter(mode=>allowed("open",t,{mode})),canRestart:!!a&&a.state==="connected"&&allowed("restart",t,{mode:a.mode}),localPowerAllowed:t.modes.includes("local")&&allowed("open",t,{mode:"local"})&&allowed("physical",t,{mode:"local",type:"asset.power.set"}),name:asset(t.assetId)?.name??t.assetId,poweredOn:assembly.query({type:"asset.power",targetId:t.assetId}).poweredOn??false,
    networkAvailable:t.modes.some(m=>m!=="local")?reachable(t):null,userSessionAvailable:t.userSessionId?!!session(t,t.userSessionId):null,rdsAccounts:t.modes.includes("rds")?rdsAccounts(t.assetId):[],authorized:grants.get(t.assetId)===true,mode:a?.mode??null,state:a?.state??"closed",sessionId:a?.sessionId??null,reason:a?.reason??null};
  });
 }
 let previous="";
 function publish(){const data=snapshot(),key=JSON.stringify(data);if(key===previous)return;previous=key;for(const fn of [...listeners])try{fn(copy(data));}catch{/* Observateur isolé */}}
 function closeAccess(id){attempts.delete(id);accesses.delete(id);}
 function refresh(event){
  if(disposed)return;
  if(event?.type==="convergence.restore"){attempts.clear();accesses.clear();grants.clear();publish();return;}
  for(const [id,a] of [...accesses]){
   const t=configurations.get(id),s=session(t,a.sessionId);
   if(!s||!allowed("open",t,{mode:a.mode})||(a.mode==="teamviewer"&&grants.get(id)!==true)||(a.mode==="rds"&&!authorizedRds(t,s.accountId))){
    closeAccess(id);continue;
   }
   const ready=a.mode==="local"?available(id):reachable(t);
   if(!ready){a.state="suspended";a.reason=available(id)?"Connexion indisponible":"Équipement indisponible";if(a.mode==="rds"){closeAccess(id);}continue;}
   if(a.state==="suspended"){a.state="connected";a.reason=null;}
  }
  // Une tentative non authentifiée doit rester liée à sa fenêtre et à son autorisation.
  for(const [id,a] of attempts){const t=configurations.get(id);if(!allowed("open",t,{mode:"teamviewer"})||grants.get(id)!==true||!session(t,t.userSessionId)||!reachable(t))attempts.delete(id);}
  publish();
 }
 const unsub=assembly.subscribe(refresh);
 function target(id,mode){const t=configurations.get(id);return t?.modes.includes(mode)&&allowed("open",t,{mode})?t:null;}
 function setTeamViewerAuthorization(id,allowedValue){
  const t=configurations.get(id);
  if(disposed||!t?.modes.includes("teamviewer")||typeof allowedValue!=="boolean"||(allowedValue&&!allowed("authorize",t,{mode:"teamviewer",allowed:true})))return reject("invalid_authorization");
  if(grants.get(id)!==allowedValue){attempts.delete(id);grants.set(id,allowedValue);if(!allowedValue&&accesses.get(id)?.mode==="teamviewer")closeAccess(id);}
  publish();return ok();
 }
 function beginTeamViewer(id){
  const t=target(id,"teamviewer");if(!t)return reject("mode_forbidden");
  if(accesses.has(id))return reject("session_already_open");
  if(grants.get(id)!==true)return reject("authorization_required");
  if(!session(t,t.userSessionId))return reject("user_session_unavailable");
  if(!reachable(t))return reject("network_unavailable");
  const attempt=Object.freeze({assetId:id,sequence:++serial});
  attempts.set(id,attempt);
  return ok({attempt,partnerId:t.teamviewer.partnerId,password:t.teamviewer.password});
 }
 function connectTeamViewer(attempt,partnerId,password){
  const id=attempt?.assetId,t=target(id,"teamviewer");
  if(!t||attempts.get(id)!==attempt||grants.get(id)!==true||accesses.has(id))return reject("attempt_invalid");
  if(!reachable(t)){attempts.delete(id);return reject("network_unavailable");}
  if(digits(partnerId)!==digits(t.teamviewer.partnerId)||digits(password)!==digits(t.teamviewer.password))return reject("credential_rejected");
  if(!session(t,t.userSessionId))return reject("user_session_unavailable");
  attempts.delete(id);accesses.set(id,{mode:"teamviewer",sessionId:t.userSessionId,state:"connected",reason:null});publish();return ok();
 }
 function cancelTeamViewer(attempt){if(attempt&&attempts.get(attempt.assetId)===attempt)attempts.delete(attempt.assetId);}
 function openLocal(id){
  const t=target(id,"local");if(!t)return reject("mode_forbidden");
  if(accesses.has(id))return reject("session_already_open");
  if(!available(id)||!session(t,t.userSessionId))return reject("user_session_unavailable");
  attempts.delete(id);accesses.set(id,{mode:"local",sessionId:t.userSessionId,state:"connected",reason:null});publish();return ok();
 }
 function openRds(id,accountId,credentialRevision){
  const t=target(id,"rds");if(!t)return reject("mode_forbidden");
  if(accesses.has(id))return reject("session_already_open");
  if(!reachable(t))return reject("network_unavailable");
  if(!authorizedRds(t,accountId))return reject("rds_permission_required");
  if(!Number.isSafeInteger(credentialRevision)||credentialRevision<0)return reject("credential_rejected");
  const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"identity.command",targetId:"identity",params:{request:{type:"session.open",params:{machineId:id,accountId,credentialRevision}}}});
  if(r.status!=="applied"||!r.result?.success)return reject(r.result?.code??r.code??"credential_rejected");
  accesses.set(id,{mode:"rds",sessionId:r.result.data.session.id,state:"connected",reason:null});refresh();
  return accesses.has(id)?ok():reject("session_unavailable");
 }
 function close(id){if(disposed||!configurations.has(id))return reject("target_unknown");closeAccess(id);publish();return ok();}
 function rdsAccounts(id){
  const t=target(id,"rds");if(!t)return [];
  // Ne jamais exposer credentialRevision dans le formulaire RDS.
  return items("account.list").filter(a=>authorizedRds(t,a.id)).map(({id,login,kind,ownerId,displayName})=>({id,login,kind,ownerId,displayName}));
 }
 function isAdmin(t,s){return query({type:"identity.administration",accountId:s.accountId,machineId:t.assetId}).data?.allowed===true;}
 function issue(type,targetId,params){return assembly.dispatch({commandVersion:1,id:commandId(),type,targetId,params});}
 function localCable(t,c){
  const ports=new Set(asset(t.assetId)?.ports.map(p=>p.id)??[]);
  if(c.type==="cable.connect")return c.targetId==="registry"&&(ports.has(c.params.fromPortId)||ports.has(c.params.toPortId));
  const cable=assembly.query({type:"cable.list"}).cables?.find(x=>x.id===c.targetId);
  if(c.type==="cable.detach")return !!cable&&ports.has(cable.ends[c.params.end]?.portId);
  if(c.type==="cable.attach")return !!cable&&ports.has(c.params.portId);
  if(c.type==="cable.remove"||c.type==="cable.update")return !!cable&&cable.ends.some(e=>ports.has(e?.portId));
  return false;
 }
 function localPhysical(t,c,mode){
  if(!allowed("physical",t,{mode,type:c.type,command:c}))return false;
  if(c.type.startsWith("cable."))return localCable(t,c);
  return c.targetId===t.assetId;
 }
 function softwarePermission(t,s,c){
  if(c.type==="identity.command"){
   const request=c.params.request;
   if(c.targetId!=="identity"||!request||request.actorSessionId!==s.id||["session.open","session.close"].includes(request.type))return reject("session_context_forbidden");
  }else if(c.type==="print.submit"){
   if(c.params.sourceAssetId!==t.assetId)return reject("target_forbidden");
  }else{
   if(c.targetId!==t.assetId)return reject("target_forbidden");
   if(c.type.startsWith("outlook.")&&c.params.sessionId!==s.id)return reject("session_context_forbidden");
   if(!normal.has(c.type)&&!(privileged.has(c.type)&&isAdmin(t,s)))return reject("operation_forbidden");
  }
  return null;
 }
 function guardedDispatch(t,a,c){
  if(disposed||accesses.get(t.assetId)!==a||a.state!=="connected"||!c?.params||!allowed("open",t,{mode:a.mode}))return reject("access_unavailable");
  const s=session(t,a.sessionId);if(!s)return reject("session_unavailable");
  if(a.mode==="local"?!available(t.assetId):!reachable(t))return reject("access_unavailable");
  if(a.mode==="teamviewer"&&grants.get(t.assetId)!==true||a.mode==="rds"&&!authorizedRds(t,s.accountId))return reject("access_unavailable");
  if(!allowed("command",t,{mode:a.mode,type:c.type,command:c}))return reject("scenario_forbidden");
  if(physical.has(c.type)){
   if(a.mode!=="local"||!localPhysical(t,c,a.mode))return reject("physical_forbidden");
  }else{
   const denied=softwarePermission(t,s,c);if(denied)return denied;
  }
  return assembly.dispatch(c);
 }
 function scopedAssembly(id){
  const t=configurations.get(id),a=accesses.get(id);if(!t||!a||a.state!=="connected")return null;
  const active=()=>!disposed&&accesses.get(id)===a&&a.state==="connected";
  return Object.freeze({
   query:q=>{
    if(!active())return {status:"unavailable",success:false,code:"access_unavailable"};
    if(["winprint.canonState","winprint.canonFiles","winprint.ccOriginals","winprint.pending","winprint.output"].includes(q.type))return reject("target_forbidden");
    if(q.type==="identity.query"&&q.request?.sessionId&&q.request.sessionId!==a.sessionId)return reject("session_context_forbidden");
    if(q.type.startsWith("outlook.")&&q.sessionId!==a.sessionId)return reject("session_context_forbidden");
    if(q.sourceId&&q.sourceId!==id||q.targetId&&["winprint.ccState","winprint.state","winprint.discovery","storage.files","storage.readers","outlook.profile","outlook.messages","cloud.status","cloud.folders","cloud.files"].includes(q.type)&&q.targetId!==id)return reject("target_forbidden");
    return assembly.query(q);
   },
   getSnapshot:()=>assembly.getSnapshot(),
   subscribe:fn=>assembly.subscribe(event=>{if(active())fn(event);}),
   ...(assembly.traceOperation?{traceOperation:assembly.traceOperation,beginTrace:assembly.beginTrace}:{}),
   dispatch:c=>assembly.traceOperation?assembly.traceOperation({source:"assembly",action:c?.type??"assembly.invalid",targetId:id,operationId:c?.id,request:c},()=>guardedDispatch(t,a,c)):guardedDispatch(t,a,c)
  });
 }
 // Le redémarrage logiciel est une action unique de l'hôte composée de deux
 // mutations natives. L'arrêt ne donne jamais au technicien distant le droit
 // de rallumer physiquement un équipement déjà éteint.
 function restart(id){
  const t=configurations.get(id),a=accesses.get(id);
  if(!t||!a||a.state!=="connected"||!session(t,a.sessionId)||!allowed("open",t,{mode:a.mode})||!allowed("restart",t,{mode:a.mode})||(a.mode==="local"?!available(id):!reachable(t)))return reject("restart_forbidden");
  const off=issue("asset.power.set",id,{poweredOn:false});if(off.status!=="applied")return off;
  return issue("asset.power.set",id,{poweredOn:true});
 }
 // Action de l'utilisateur fictif autorisée par le scénario, distincte de
 // la session technicien. Le TP peut ne jamais exposer cette possibilité.
 function setLocalPower(id,poweredOn){
  const t=target(id,"local");if(!t||typeof poweredOn!=="boolean"||(accesses.has(id)&&accesses.get(id).mode!=="local")||!allowed("physical",t,{mode:"local",type:"asset.power.set"}))return reject("physical_forbidden");
  return issue("asset.power.set",id,{poweredOn});
 }
 function userIntervention(id,type,targetId,params={}){
  const t=configurations.get(id),c={type,targetId,params};
  if(!t||!allowed("userIntervention",t,{type,command:c}))return reject("scenario_forbidden");
  if(type==="asset.power.set"&&targetId===id&&typeof params.poweredOn==="boolean")return issue(type,targetId,params);
  if(physical.has(type)){if(!localPhysical(t,c,"user"))return reject("physical_forbidden");return issue(type,targetId,params);}
  const s=session(t,t.userSessionId);if(!s||!available(id))return reject("user_session_unavailable");
  const denied=softwarePermission(t,s,c);if(denied)return denied;
  return issue(type,targetId,params);
 }
 // Les appels de présentation ne sont pas un journal ; seules les opérations
 // significatives du contrôleur sont enregistrées, sans les codes saisis.
 const traced=(action,id,fn,{provenance,request,status,cleanup=false}={})=>{
  if(!assembly.traceOperation)return fn();
  // Fermer une vue restaurée sans accès actif ne crée aucun acte pédagogique.
  // Exécuter tout de même le nettoyage natif et ses notifications.
  if(cleanup&&action==="remote.close"&&!accesses.has(id)&&!attempts.has(id))return fn();
  if(cleanup&&action==="remote.teamviewer.authorization"&&request.allowed===false&&grants.get(id)!==true)return fn();
  const result=assembly.traceOperation({source:"remote",action,targetId:id,request,...(provenance?{provenance}:{})},fn,{status});
  // Le nettoyage d'une ancienne présentation ne peut pas conserver un accès
  // actif, même si sa trace a été détruite par une restauration.
  return cleanup&&result?.code==="trace_context_obsolete"?fn():result;
 };
 // Les refus traités par le formulaire historique avant l'appel natif
 // sont des tentatives, pas des connexions ni une source d'autorisation.
 function recordInterfaceOutcome(id,mode,code,attempt=null){
  const t=configurations.get(id);
  if(disposed||!t?.modes.includes(mode)||!allowed("open",t,{mode}))return false;
  if(mode==="teamviewer"){
   if(attempts.get(id)!==attempt||!["partner_id_rejected","credential_rejected"].includes(code))return false;
  }else if(mode!=="rds"||!["credential_rejected","cancelled"].includes(code))return false;
  if(code==="cancelled"){traced("remote.rds.cancel",id,()=>({success:false,code}),{status:"annulee"});return true;}
  traced("remote."+mode+".connect",id,()=>reject(code));return true;
 }
 return Object.freeze({observe:snapshot,subscribe(fn){listeners.add(fn);fn(snapshot());return()=>listeners.delete(fn);},refresh,recordInterfaceOutcome,
  setTeamViewerAuthorization:(id,value,meta)=>traced("remote.teamviewer.authorization",id,()=>setTeamViewerAuthorization(id,value),{provenance:meta?.provenance??"simulated",request:{allowed:value},cleanup:meta?.cleanup}),
  beginTeamViewer:id=>traced("remote.teamviewer.prepare",id,()=>beginTeamViewer(id),{provenance:"system"}),
  connectTeamViewer:(attempt,partnerId,password)=>traced("remote.teamviewer.connect",attempt?.assetId,()=>connectTeamViewer(attempt,partnerId,password)),
  cancelTeamViewer:attempt=>attempt&&attempts.get(attempt.assetId)===attempt?traced("remote.teamviewer.cancel",attempt.assetId,()=>cancelTeamViewer(attempt),{provenance:"system",status:"annulee"}):cancelTeamViewer(attempt),
  openLocal:id=>traced("remote.local.open",id,()=>openLocal(id)),
  openRds:(id,accountId,credentialRevision)=>traced("remote.rds.connect",id,()=>openRds(id,accountId,credentialRevision),{request:{accountId}}),
  rdsAccounts,close:(id,meta)=>traced("remote.close",id,()=>close(id),{provenance:meta?.provenance,cleanup:meta?.cleanup}),scopedAssembly,
  restart:id=>traced("remote.restart",id,()=>restart(id)),
  setLocalPower:(id,poweredOn)=>traced("remote.local.power",id,()=>setLocalPower(id,poweredOn),{request:{poweredOn}}),
  userIntervention:(id,type,targetId,params)=>traced("remote.user.intervention",id,()=>userIntervention(id,type,targetId,params),{provenance:"simulated",request:{type,targetId}}),
  destroy(){if(disposed)return;disposed=true;unsub();attempts.clear();accesses.clear();grants.clear();listeners.clear();}});
}
