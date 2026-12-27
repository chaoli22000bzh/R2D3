"""Étend uniquement le module construit en sortie. Le lot 3 reste inchangé."""
from hashlib import sha256
def extend(nt,read):
    if sha256(nt.encode()).hexdigest()!='21316e6c82104fb9416d28d8d98a2a28a40f12d58028196aa8e1482156dd2774':
        raise ValueError('Lot 3 différent de la RC1')
    def patch(a,b):
        nonlocal nt
        if a not in nt: raise ValueError(a)
        nt=nt.replace(a,b)
    patch('session,commandId})','session,commandId,smbClientSessionId})')
    patch('</style>',read('smb.css')+'</style>')
    patch('Dossiers locaux et permissions NTFS','Dossiers locaux, NTFS et partages SMB')
    patch('<button class="push" id="help">','<button id="client" hidden>Accès réseau</button><button class="push" id="help">')
    patch('<th>Héritage</th>','<th>Héritage</th><th>Partages SMB</th>')
    patch("'Désactivé')+'</td></tr>'","'Désactivé')+'</td><td>'+esc(listShares(id).map(k=>networkName(shares.get(k))).join(', ')||'—')+'</td></tr>'")
    patch('<button disabled>Partage','<button>Partage')
    patch('tabs[sec?2:0]',"tabs[sec==='share'?1:sec?2:0]")
    patch('tabs[2].onclick=()=>page(true)',"tabs[2].onclick=()=>page(true);tabs[1].onclick=()=>page('share')")
    patch('  if(sec){',"  if(sec==='share'){sharingPage(p,id,d)}else if(sec){")
    patch('return {pc,ad,ids,dirs,reason,',"""const client=!reason&&smbClientSessionId&&items('session').find(x=>x.active&&x.id===smbClientSessionId)
 const clientHost=client&&assembly.query({type:'asset.list'}).assets.find(x=>x.id===client.machineId)
 return {pc,ad,ids,dirs,reason,
  client:clientHost&&clientHost.poweredOn!==false&&(!clientHost.status||clientHost.status==='En service')&&ids[client.accountId]?{id:client.id,name:clientHost.name,account:client.accountId}:null,
  shares:reason?[]:items('share').filter(x=>x.machineId===assetId),""")
    patch(' folders.clear()',""" shares.clear()
 for(const x of s.shares)shares.set(x.id,{folder:x.folderId,name:x.name,acl:x.acl.map(a=>entry('smb',a.principalId,values.indexOf(a.level),false))})
 client=s.client
 $('client').hidden=!smbClientSessionId
 $('client').disabled=!client
 $('client').textContent=client?'Voir depuis '+client.name:'Session cliente indisponible'
 folders.clear()""")
    patch("const d=win('Autorisations NTFS')","const d=win('Partage et sécurité')")
    patch('<p>Ouvrez les propriétés','<p>Dans Partage, ouvrez Partage avancé pour publier un dossier et régler ses autorisations réseau. Décochez Partager ce dossier pour arrêter le partage. Le dossier reste sur la machine.</p><p>Ouvrez les propriétés')
    patch("$('launchNtfs').onclick",read('smb.js')+"\n$('launchNtfs').onclick")
    return nt
