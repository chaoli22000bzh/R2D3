 // L'actif est fourni par l'administration. Ne jamais le remplacer à partir d'un libellé.
 const machine=assembly.query({type:'asset.get',targetId:assetId}).asset
 if(!machine){container.append(el('p','Serveur indisponible.'));return}
 const domain=assembly.query({type:'identity.query',request:{type:'domain.status',sourceMachineId:assetId}}).data?.domain
 const dc=domain?.controllerAssetIds?.includes(assetId)
 const title=r=>r.id==='identity'?'Identités et accès':r.title
 const hosted=r=>['dhcp','dns'].includes(r.id)
 const waiting=r=>hosted(r)&&!!machine[r.id+'RestartAt']
 const running=r=>machine[r.id+'ServerConfig']?.enabled
 const state=r=>!r.installed?'Non installé':waiting(r)?'Redémarrage en cours':
  hosted(r)&&typeof running(r)==='boolean'?(running(r)?'En service':'Arrêté'):
  r.id==='cloud'&&typeof cloud?.service?.enabled==='boolean'?(cloud.service.enabled?'En service':'Arrêté'):'Installé'
 const list=[...roles.filter(r=>r.installed),...roles.filter(r=>!r.installed)]
 const find=id=>roles.find(r=>r.id===id)
 if(!find(selected))selected=list[0]?.id
 if(activeRole&&(!find(activeRole)||find(activeRole).installed!==editingInstalled)){activeRole=null;shortcut=''}
 const shell=el('div'),top=el('div'),nav=el('nav'),main=el('div'),head=el('div')
 shell.className='evo-manager';top.className='em-top';main.className='em-pane';head.className='em-head'
 top.append(el('strong','Gestionnaire de serveur'),el('span','›　Rôles du serveur'))
 shell.append(el('style',managerCss),top,nav,main);container.append(shell)
 nav.setAttribute('aria-label','Gestionnaire de serveur')
 const icon=(name)=>{
  const box=el('span');box.className='em-ico'
  const paths={
   server:'M3 3h18v7H3z M3 14h18v7H3z M6 6h2 M6 17h2',
   user:'M16 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0 M4 21v-2a8 7 0 0 1 16 0v2Z',
   pc:'M2 3h20v14H2z M12 17v4 M7 21h10',
   folder:'M2 6V4h8l2 3h10v13H2z M2 10h20',
   net:'M9 2h6v6H9z M12 8v4 M5 16v-4h14v4 M2 16h6v5H2z M16 16h6v5h-6z',
   shield:'M12 2l9 4v5q0 7-9 11Q3 18 3 11V6Z M8 12l3 3 5-6'}
  box.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="'+paths[name]+'"/></svg>'
  return box
 }
 function jump(fn){if(disposed||pending)return;if(!canConfigure()){render();return}notice.textContent='';fn()}
 function back(){
  activeRole=null;shortcut='';render()
  container.querySelector('[aria-selected=true]')?.focus()
 }
 function open(r,dest=''){
  const current=serverRoles({assembly,bank,assetId}).find(x=>x.id===r.id)
  if(!current||current.installed!==r.installed||!current.installed&&!current.installable){
   render();notice.textContent='Les rôles ont changé. Vérifiez la sélection.';return
  }
  if(dest!=='domain')selected=r.id
  if(hosted(r)&&!r.installed)return lifecycle(r.id,'install')
  activeRole=r.id;editingInstalled=r.installed;shortcut=dest;render()
  container.querySelector('.em-head h2')?.focus()
 }
 function link(name,label,fn,enabled,current){
  const b=button(label,()=>jump(fn));b.prepend(icon(name));b.disabled=!enabled
  if(current)b.setAttribute('aria-current','page')
  nav.append(b)
 }
 const tab=root.closest('[data-computer-admin-panel]')?.parentElement?.parentElement?.querySelector('[data-computer-admin="desktop"]')
 const ident=find('identity'),files=find('smb')
 link('server','Rôles du serveur',back,true,!shortcut||shortcut==='domain')
 link('user','Session Windows',()=>open(ident,'session'),ident?.installed,shortcut==='session')
 if(tab)link('pc','Bureau Windows',()=>tab.click(),!tab.disabled,false)
 link('folder','Lecteurs réseau',()=>open(files,'drives'),files?.installed,shortcut==='drives')
 link('shield','Délégation',()=>open(ident,'delegation'),ident?.installed,shortcut==='delegation')
 const role=find(activeRole)
 const heading=el('h2',role?(role.installed?'Administrer · ':'Installer · ')+title(role):'Rôles du serveur')
 heading.tabIndex=-1
 head.append(heading,el('strong',machine.name));main.append(head)
 if(dc)main.append(el('p','Contrôleur de domaine · '+domain.shortName))
 else if(domain&&ident?.installed)main.append(el('p','Domaine · '+domain.shortName))
 if(!role){
  const grid=el('table'),thead=el('thead'),row=el('tr'),body=el('tbody'),details=el('div')
  grid.setAttribute('role','listbox');grid.setAttribute('aria-label','Rôles du serveur')
  for(const name of ['Rôle','État','Administration'])row.append(el('th',name))
  thead.append(row);grid.append(thead,body);details.className='em-detail'
  main.append(grid,details)
  function pick(r,focus){
   selected=r.id
   for(const line of body.rows){
    const yes=line.dataset.serverRole===selected
    line.tabIndex=yes?0:-1;line.setAttribute('aria-selected',String(yes))
    line.cells[2].textContent=yes?'Sélectionné':''
    if(yes&&focus)line.focus()
   }
   const actions=el('div');actions.className='em-buttons'
   details.replaceChildren(el('strong',title(r)),actions)
   const action=(label,fn,off=false)=>{
    const b=button(label,()=>jump(fn));b.disabled=off;actions.append(b)
   }
   const remoteAdmin=r.id==='ad-ds'&&!r.installed&&ident?.installed&&domain
   if(remoteAdmin)action('Administrer le domaine',()=>open(ident,'domain'))
   action(r.installed?'Administrer':'Installer…',()=>open(r),!r.installed&&!r.installable)
   if(hosted(r)&&r.installed&&!waiting(r)){
    action(running(r)?'Arrêter':'Démarrer',()=>lifecycle(r.id,running(r)?'stop':'start'))
    if(running(r))action('Redémarrer',()=>lifecycle(r.id,'restart'))
    action('Désinstaller…',()=>lifecycle(r.id,'uninstall'))
   }
   if(!r.installed&&!r.installable)details.append(el('p',hosted(r)?'Matériel de type Serveur requis.':'Raccordez les identités et les accès au préalable.'))
   if(remoteAdmin){
    details.append(el('p','Vous pouvez administrer le domaine sans installer AD DS sur ce serveur.'))
   }
  }
  list.forEach((r,i)=>{
   const line=el('tr'),cell=el('td'),status=el('td',state(r))
   line.dataset.serverRole=r.id;line.dataset.installed=String(r.installed);line.setAttribute('role','option')
   cell.append(icon(({identity:'user',smb:'folder','ad-ds':'net',dns:'net',dhcp:'net'})[r.id]||'server'),el('span',title(r)))
   status.dataset.state=!r.installed?'absent':state(r)==='En service'?'ok':'known'
   line.append(cell,status,el('td'));body.append(line)
   line.onclick=()=>jump(()=>pick(r,true))
   line.onkeydown=e=>{
    if(e.key==='F5'){e.preventDefault();jump(back);return}
    const j=({ArrowUp:i-1,ArrowDown:i+1,Home:0,End:list.length-1})[e.key]
    if(j!==undefined){e.preventDefault();jump(()=>pick(list[Math.max(0,Math.min(j,list.length-1))],true))}
    if(e.key==='Enter'||e.key===' '){e.preventDefault();jump(()=>details.querySelector('button:enabled')?.focus())}
   }
  })
  if(selected)pick(find(selected),false)
  return
 }
 const leave=button('Retour aux rôles',()=>jump(back))
 main.append(leave)
 const content=el('div');content.className='em-content';main.append(content)
