// Adaptateur réservé au banc local. Jamais inclus dans le module candidat.
const get=id=>document.getElementById(id),assetId='asset-files';
const assets=scenario.state.machineMemberships.map(({machineId:id})=>({id,name:id===assetId?'SRV-FICHIERS':id.slice(6).toUpperCase()}));
const host={getMachine:id=>assets.some(x=>x.id===id)?{status:'ok',machine:{id,kind:id.includes('pc')?'computer':'server'}}:{status:'not_found'},
 getServiceStatus:()=>({status:'available'}),getReachability:()=>({status:'reachable'}),getSimulationTime:()=>0};
for(const a of assets)a.status='En service'
for(const a of assets)a.ports=[{id:a.id+'-usb',type:'usb-a',name:'USB 1',connectedCableIds:[]}]
const client='asset-pc01',panes=new Set()
let storage,volumes,storageRev,serial=0
const commandId=()=>'explorer-'+(++serial)
function initStorage(previous){
 storageRev=previous?.storageRev||0
 volumes=structuredClone(previous?.volumes||Object.fromEntries(assets.map(a=>[a.id,{'C':['Système.txt']}])) )
 const registry={listAssets:()=>assets,getAsset:id=>assets.find(x=>x.id===id),
  listVolumeReaders:id=>Object.keys(volumes[id]).map(letter=>({letter,volumeId:id+letter,name:'Système',available:true})),
  listVolumeFiles:(id,letter)=>({success:true,files:[...volumes[id][letter]]}),
  writeVolumeFile:(id,letter,file)=>{
   const files=volumes[id][letter]
   if(!file.trim()||file.length>120||/[\\/\x00-\x1f]/.test(file))return {success:false,code:'invalid_file'}
   if(files.some(x=>x.toLowerCase()===file.toLowerCase()))return {success:false,code:'file_exists'}
   files.push(file);return {success:true,code:'written'}
  }}
 const savedUsb=reserve.ensureUsbReserve(previous?.usb||{version:1,mounts:[],spaces:[{id:'key1',type:'usb',name:'Clé CyberNet',files:['Consignes.txt']}]})
 const usbStorage=makeStorage({saved:savedUsb,
  checkPort:(a,p)=>registry.getAsset(a)?.ports.some(x=>x.id===p)})
 storage=adapt({registry,usbStorage})
}
function storeCommand(c){
 const args={assetId:c.targetId,...c.params}
 const r=c.type==='storage.usb.mount'?storage.mountFirstAvailableUsb(args):c.type==='storage.usb.remove'?storage.removeUsb(args):storage.writeFile(args)
 if(r.success){
  storageRev++
  if(c.type==='storage.usb.mount')initStorage({volumes,storageRev,usb:reserve.renewUsbReserveAfterMount(storage.exportState(),args.spaceId)})
 }
 return r
}
let core,trace,admin,session,saved;
const listeners=new Set(),revision=()=>core.getSnapshot().revision+storageRev;
function query(q){
 if(q.type==='asset.list')return {assets};
 if(q.type==='storage.readers')return {readers:storage.listReaders(q.targetId)}
 if(q.type==='storage.files')return storage.listFiles({assetId:q.targetId,letter:q.letter})
 if(q.type==='storage.usb.list'){
  const {spaces,mounts,usbReserveId}=storage.exportState()
  return {spaces:spaces.map(({id,name,type})=>({id,name,type,reserve:id===usbReserveId,mount:mounts.find(m=>m.spaceId===id)}))}
 }
 if(q.type==='identity.query'&&q.request.type==='file.list'){
  const r=core.query(q.request)
  r.data.items=r.data.items.filter(f=>core.query({type:'file.read',sessionId:q.request.sessionId,fileId:f.id}).success)
  return r
 }
 if(q.type!=='identity.query')throw Error(q.type);
 if(q.request.type==='identity.machine')return {data:host.getMachine(q.request.machineId),success:host.getMachine(q.request.machineId).status==='ok'};
 const smb={exportIdentity:core.exportState,query:core.query};
 /* ADMIN_QUERY */
 return core.query(q.request);
}
function snapshot(){
 saved=JSON.parse(JSON.stringify({volumes,storageRev,usb:storage.exportState(),identity:core.exportState(),trace:trace.exportState()}));
 get('state').textContent='État local en mémoire · Révision '+revision()+' · '+saved.trace.entries.length+' commande(s) tracée(s)';
 document.querySelector('pre').textContent=JSON.stringify(saved.trace.entries,null,2);
}
function notify(){for(const fn of listeners)fn()}
const assembly={traceOperation(spec,fn){const result=trace.run(spec,fn);snapshot();return result},query,getSnapshot:()=>({revision:revision()}),subscribe:fn=>{listeners.add(fn);return ()=>listeners.delete(fn)},
 dispatch(command){
  const res=trace.run({source:'assembly',action:command.type,targetId:command.targetId,operationId:command.id,request:command},()=>{
   if(command.expectedRevision!==revision())return {status:'rejected',code:'revision_conflict'};
   const result=command.type.startsWith("storage.")?storeCommand(command):core.command(command.params.request);
   if(!result.success)return {status:'rejected',code:result.code,revision:revision()};
   notify();return {status:'applied',changed:true,revision:revision(),result};
  });
  snapshot();return res;
 }};
function start(previous){
 for(const pane of panes)pane.close()
 initStorage(previous)
 admin?.destroy();admin=null;trace?.dispose();
 core=previous?engine.restoreIdentityAccessEngine({scenario,host,savedState:previous.identity}):engine.createIdentityAccessEngine({scenario,host});
 session=previous?previous.identity.sessions.find(x=>x.machineId===assetId&&x.active):core.command({type:'session.open',params:{machineId:assetId,accountId:'account-1'}}).data.session;
 // Préparation du scénario uniquement. Ces préparatifs ne sont pas des gestes de l’élève.
 if(!previous){
  const local=core.command({type:'session.open',params:{machineId:client,accountId:'account-3'}}).data.session
  for(const [type,params] of [['ntfs.setPermission',{folderId:'folder-3',principalId:'account-2',level:'write',inheritable:true}],['session.close',{sessionId:local.id}]]){
   const result=core.command({type,params,actorSessionId:local.id})
   if(!result.success)throw Error(result.code)
  }
  for(const [type,params] of [['session.open',{machineId:'asset-pc01',accountId:'account-2'}],
    
    ['account.create',{kind:'local',ownerId:assetId,login:'julie',displayName:'Julie (compte local)'}],
    ['group.create',{kind:'machine-local',ownerId:assetId,name:'Atelier'}]]){
   const result=core.command({type,params,actorSessionId:session.id})
   if(!result.success)throw Error(result.code)
  }
 }
 trace=traces.createPedagogicalTrace({scope:{studentId:'test',tpId:'EXPLORATEUR',copyId:'recette',generation:1},scenario:{scenarioId:'CyberNet',scenarioVersion:'1'},clock:()=>new Date().toISOString(),readR2:()=>({identity:core.exportState()}),getContext:()=>({actorId:'test',provenance:'student'}),getRevision:revision,saved:previous?.trace});
 mountAdmin();snapshot();addPane(assetId);addPane(client)
}
function mountAdmin(){
 admin?.destroy();admin=null;get("app").replaceChildren()
 if(!session)return
 admin=view.mountAssemblyIdentityAdmin({root:get('app'),assembly,assetId,session,
  // Référence explicite propre au jeu CyberNet épinglé par le constructeur.
  smbClientSessionId:core.exportState().sessions.find(x=>x.machineId==='asset-pc01'&&x.accountId==='account-2'&&x.active)?.id,
  protectedLocalObjects:[{machineId:'asset-files',type:'account',id:'account-5'}],
  commandId});
}
function addPane(id){
 const article=document.createElement('article')
 article.innerHTML='<div class="bar"><select aria-label="Machine"></select><label><input type="checkbox" class="remote"> À distance</label><button class="logout"></button><button class="max">Agrandir</button><button class="close" aria-label="Fermer">×</button></div><div class="pane"></div>'
 get('grid').append(article)
 const select=article.querySelector('select'),root=article.lastChild,logout=article.querySelector('.logout')
 select.add(new Option('SRV-FICHIERS · admin',assetId));select.add(new Option('PC01 · julie',client));select.value=id
 let instance,current
 function mount(){
  instance?.destroy()
  const machine=select.value,server=machine===assetId,accountId=server?'account-1':'account-2'
  current=core.exportState().sessions.find(x=>x.active&&x.machineId===machine&&x.accountId===accountId)
  logout.textContent=current?'Déconnexion':'Connexion';
  const initial=server?{kind:'local',folder:'folder-1'}:{kind:'mapped',letter:'S:',share:'share-1',folder:'folder-2'}
  instance=mountCommon({root,assembly,assetId:machine,session:current,commandId,initial,remote:article.querySelector(".remote").checked})
 }
 const pane={mount,select,close(){instance.destroy();article.remove();panes.delete(pane);controls()}}
 panes.add(pane);select.onchange=mount;article.querySelector(".remote").onchange=mount
 article.querySelector('.close').onclick=pane.close
 article.querySelector('.max').onclick=e=>{e.target.textContent=article.classList.toggle('full')?'Restaurer':'Agrandir'}
 logout.onclick=()=>{
  const request=current?{type:'session.close',actorSessionId:current.id,params:{sessionId:current.id}}:{type:'session.open',params:{machineId:select.value,accountId:select.value===assetId?'account-1':'account-2'}}
  const result=assembly.dispatch({commandVersion:1,id:commandId(),type:'identity.command',targetId:'identity',expectedRevision:revision(),params:{request}})
  if(result.status==='applied'){
   session=core.exportState().sessions.find(x=>x.machineId===assetId&&x.active)
   mountAdmin()
   for(const p of panes)if(p.select.value===select.value)p.mount()
  }
 }
 mount();controls()
}
function controls(){for(const b of document.querySelectorAll('.close'))b.disabled=panes.size===1}
get('plus').onclick=()=>{
 document.querySelector('.full .max')?.click()
 addPane(client)
}
const theme=dark=>document.documentElement.dataset.ctpTheme=dark?'dark':'pure';
theme(matchMedia('(prefers-color-scheme: dark)').matches);
get('theme').onclick=()=>theme(document.documentElement.dataset.ctpTheme!=='dark');
get('resume').onclick=()=>start(saved);get('reset').onclick=()=>start();
start();
