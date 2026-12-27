// Les références viennent du scénario CyberNet. Aucun test sur le login ou sur le rôle actuel.
export function protectedFor(identity){
 const state=identity?.scenario?.state, domain=state?.domain
 if(domain?.id!=='domain-1'||domain.dnsName!=='ad.cybernet.example'||
    !domain.controllerAssetIds?.includes('asset-11')||!domain.controllerAssetIds.includes('asset-12'))return []
 return [['asset-1','account-3'],['asset-7','account-4'],['asset-10','account-5']]
  .filter(([machineId,id])=>state.accounts?.some(a=>a.id===id&&a.kind==='local'&&a.ownerId===machineId))
  .map(([machineId,id])=>({machineId,type:'account',id}))
}

export function mountAssemblyIdentityAdmin(options){
 const {root,session,accountId,role,assembly,assetId,remote}=options
 if(!session||accountId)return mountOriginalAdmin(options)
 const doc=root.ownerDocument, stops=[]
 root.replaceChildren()
 function add(tag,parent=root){
  const node=doc.createElement(tag);parent.append(node);return node
 }
 function show(fn,params=options){
  const element=add('div')
  const dispose=fn(element.attachShadow({mode:'open'}),params)
  return ()=>{dispose();element.remove()}
 }
 const q=(type,args={})=>assembly.query({type:'identity.query',request:{type,...args}}).data
 if(!role||role==='ad-ds'||role==='identity')stops.push(show(mountDomainConsole))
 if(!role||role==='identity')stops.push(show(mountLocal))
 if(!role||role==='smb'){
  // La vue distante ne délègue jamais les droits d'une autre session.
  const label=add('label')
  label.textContent='Session cliente pour tester le partage '
  const select=add('select',label)
  select.name='smb-client-session'
  let selected='',stamp='',close=null
  function update(){
   const assets=assembly.query({type:'asset.list'}).assets||[]
   const accounts=q('account.list')?.items||[]
   const sessions=q('session.list')?.items||[]
   const enabled=!remote&&sessions.some(x=>x.id===session.id&&x.accountId===session.accountId&&x.active&&x.machineId===assetId)
    &&q('identity.administration',{machineId:assetId,accountId:session.accountId})?.allowed
   const choices=[]
   if(enabled)for(const x of sessions){
    if(!x.active||x.machineId===assetId)continue
    const machine=assets.find(a=>a.id===x.machineId)
    const account=accounts.find(a=>a.id===x.accountId)
    if(!machine||machine.poweredOn===false||machine.status!=='En service'||!account?.enabled||account.locked||account.kind!=='domain')continue
    if(q('identity.machine',{machineId:x.machineId})?.machine?.kind!=='computer')continue
    choices.push([x.id,machine.name+' · '+account.login+' ('+x.id+')'])
   }
   label.hidden=!enabled
   const key=JSON.stringify(choices)
   if(key===stamp)return
   stamp=key
   select.replaceChildren(new Option(choices.length?'Choisir une session active':'Aucune session cliente disponible',''),
    ...choices.map(([id,text])=>new Option(text,id)))
   select.disabled=!choices.length
   select.value=choices.some(([id])=>id===selected)?selected:''
   if(!select.value)selected=''
  }
  selected=options.smbClientSessionId||''
  update()
  const mount=()=>show(mountNtfs,{...options,smbClientSessionId:selected||null})
  close=mount()
  select.onchange=()=>{selected=select.value;close();close=mount()}
  stops.push(assembly.subscribe(update),()=>close())
 }
 // Les règles de lecteurs et la délégation restent accessibles sans doubler les consoles.
 const extra=add('details')
 add('summary',extra).textContent=role==='smb'?'Règles de lecteurs réseau':role?'Délégation administrative':'Délégation et lecteurs réseau'
 const extraView=mountOriginalAdmin({...options,root:add('div',extra),complements:true})
 stops.push(()=>extraView.destroy())
 return {destroy(){for(const stop of stops)stop();root.replaceChildren()}}
}
