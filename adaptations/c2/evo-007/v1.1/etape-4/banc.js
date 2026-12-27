let rolesView,desktop,allowed=true,history4=[],generation=0,services
const dcId='asset-dc01'
const machine=()=>get('machine').value
const servers=assets.filter(a=>[assetId,dcId].includes(a.id))
const projection=servers.map(a=>({assetId:a.id,objectId:a.id,portId:'eth0',medium:'ethernet-rj45'}))
const bank={
 serviceDefinitions:()=>({identity:{scenario,machines:servers.map(a=>({kind:'server',assetId:a.id,portId:'eth0'}))}}),
 configureServices(op){
  history4.push(op.type)
  throw Error('Banc hors ligne. Cette configuration sera traitée par l’hôte R2D3.')
 }
}
const facade={...assembly,query(q){
 switch(q.type){
  case 'profile.list':return {profiles:[]}
  case 'network.snapshot':return {state:{objectsById:services}}
  case 'network.projection':return {mapping:projection}
  case 'network.interfaces':return {interfaces:[{id:'eth0',ipv4:{address:q.targetId===dcId?'192.168.10.10':'192.168.10.20'}}]}
  case 'mail.server.overview':return {status:'absent'}
  case 'network.applicationService':return {status:'unknown'}
  default:return assembly.query(q)
 }
},dispatch(c){
 if(c.type==='identity.command')return assembly.dispatch(c)
 const a=servers.find(x=>x.id===c.targetId)
 const deny={status:'rejected',message:'Commande indisponible dans ce contexte de démonstration.'}
 if(!allowed||!a||c.expectedRevision!==revision())return deny
 const {service,action,confirmed}=c.params
 if(c.type!=='network.hosted'||!['dns','dhcp'].includes(service))return deny
 const k=service+'ServerConfig',timer=service+'RestartAt'
 if(a[timer])return deny
 if(action==='install'&&!a[k])a[k]={assetId:a.id,enabled:false,pools:[],zones:[]}
 else if(!a[k])return deny
 else if(action==='uninstall'&&confirmed)delete a[k]
 else if(action==='restart'&&a[k].enabled){
  const g=generation
  a[timer]=Date.now()+3000
  setTimeout(()=>{if(g===generation){delete a[timer];changed(a.id)}},3000)
 }else if(['start','stop'].includes(action))a[k].enabled=action==='start'
 else return deny
 history4.push(service+'.'+action);changed(a.id)
 return {status:'applied',result:{success:true}}
}}
function changed(id){storageRev++;for(const fn of [...listeners])fn({type:'network.hosted',targetId:id})}
function back(){
 desktop?.destroy();desktop=null
 get('return').hidden=get('desk').hidden=true
 get('host').hidden=get('foot').hidden=false
}
function mount(){
 back();rolesView?.destroy()
 rolesView=mountApplicationServiceAdmin({root:get('host'),assembly:facade,assetId:machine(),bank,canConfigure:()=>allowed,commandId})
}
document.querySelector('[data-computer-admin]').onclick=()=>{
 get('return').hidden=get('desk').hidden=false
 get('host').hidden=get('foot').hidden=true
 desktop=mountAssemblyDesktop({root:get('desk'),assembly:facade,assetId:machine(),identityEnabled:true,environment:'windows-server',commandId})
}
get('return').onclick=back
function start(){
 back();rolesView?.destroy();rolesView=null;trace?.dispose();resetWindowContext(facade)
 generation++;history4=[];allowed=true
 services={[assetId]:{config:{applicationServices:{smb:{}}}},[dcId]:{config:{applicationServices:{'ad-ds':{}}}}}
 for(const a of servers){
  a.values={type_ordinateur:'Serveur'}
  a.ports=[{id:'eth0',name:'Ethernet',type:'ethernet-rj45'},...a.ports.filter(p=>p.id!=='eth0')]
  for(const s of ['dns','dhcp']){delete a[s+'ServerConfig'];delete a[s+'RestartAt']}
  if(a.id===dcId)a.dnsServerConfig={assetId:dcId,enabled:true,zones:[]}
 }
 initStorage()
 core=engine.createIdentityAccessEngine({scenario,host})
 function run(type,params){
  const r=core.command({type,params,actorSessionId:session?.id})
  if(!r.success)throw Error(r.code)
  return r.data
 }
 session=null
 session=run('session.open',{machineId:assetId,accountId:'account-1'}).session
 run('account.create',{kind:'local',ownerId:assetId,login:'julie',displayName:'Julie locale'})
 run('session.open',{machineId:client,accountId:'account-2'})
 run('session.open',{machineId:dcId,accountId:'account-1'})
 trace=traces.createPedagogicalTrace({scope:{studentId:'test',tpId:'V11',copyId:'recette',generation:1},scenario:{scenarioId:'CyberNet',scenarioVersion:'1'},clock:()=>new Date().toISOString(),readR2:()=>({identity:core.exportState()}),getContext:()=>({actorId:'test',provenance:'student'}),getRevision:revision})
 mount();snapshot()
}
get('machine').onchange=mount
get('reset').onclick=start
function theme(dark){document.documentElement.dataset.ctpTheme=dark?'dark':'pure';get('theme').textContent=dark?'Thème clair':'Thème sombre'}
theme(matchMedia('(prefers-color-scheme: dark)').matches)
get('theme').onclick=()=>theme(document.documentElement.dataset.ctpTheme!=='dark')
start()
