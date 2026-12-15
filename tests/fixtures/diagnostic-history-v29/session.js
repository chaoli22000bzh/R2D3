
/* Banc DHCP autonome. Aucun appel réseau, aucun stockage navigateur. */
(function(global){
'use strict';
const SCENARIO='dhcp-conversation-v1',VERSION='1.0.3',copy=v=>JSON.parse(JSON.stringify(v));
function createSession(saved){
  if(saved&&(!saved||saved.format!=='diagcore-conversation-demo'||saved.schemaVersion!==1||saved.scenarioId!==SCENARIO||saved.scenarioVersion!==VERSION))throw Error('Version de séance incompatible.');
  const tech=saved?copy(saved.technical):{service:false,lease:false,revision:0,probeRevision:null};
  if(!tech||typeof tech.service!=='boolean'||typeof tech.lease!=='boolean'||!Number.isInteger(tech.revision)||tech.revision<0||!(tech.probeRevision===null||(Number.isInteger(tech.probeRevision)&&tech.probeRevision>=0&&tech.probeRevision<=tech.revision)))throw Error('État technique incompatible.');
  const devices=Object.freeze([{id:'pc01',name:'PC01',role:'Poste de Sophie',group:0},{id:'srv-dhcp',name:'SRV-DHCP',role:'Serveur DHCP',group:1}]);
  // Codes exclusivement fictifs du scénario de banc, jamais des identifiants réels.
  const credentials=Object.freeze({
    pc01:Object.freeze({messageId:'access',partnerId:'847216390',password:'683512'})
  });
  // Compte professionnel fictif du banc, distinct du compte utilisateur et de TeamViewer.
  const rdsAccount=Object.freeze({username:'CYBERNET\\technicien',password:'C2-RDS-2026!'});
  const reply=(id,prefix)=>{const c=credentials[id];return prefix+' Mon identifiant TeamViewer est '+c.partnerId.replace(/(\d{3})(?=\d)/g,'$1 ')+' et le mot de passe est '+c.password+'.';};
  let selected=saved?saved.remote?.selected:'pc01';
  if(saved&&(!Array.isArray(saved.remote?.connected)||new Set(saved.remote.connected).size!==saved.remote.connected.length))throw Error('Sessions distantes incompatibles.');
  const connected=new Set(saved?saved.remote.connected:[]);
  if(!devices.some(d=>d.id===selected)||[...connected].some(id=>!devices.some(d=>d.id===id)))throw Error('Contexte distant incompatible.');
  let sequence=saved?saved.sequence:0;
  if(!Number.isInteger(sequence)||sequence<0)throw Error('Séquence invalide.');
  const toolHistory=saved?copy(saved.toolHistory):[];
  if(!Array.isArray(toolHistory)||toolHistory.some(x=>!x||typeof x.title!=='string'||!devices.some(d=>d.id===x.deviceId)||!Number.isInteger(x.revision)||x.revision>tech.revision))throw Error('Historique technique invalide.');
  const network=()=>tech.lease;
  const observeIP=()=>({type:'command',text:'C:\\Users\\Technicien> ipconfig /all\n\nConfiguration IP de Windows\n\nNom de l’hôte : PC01\nDHCP activé : Oui\nAdresse IPv4 : '+(tech.lease?'192.168.1.104':'169.254.12.8')+'\nMasque de sous-réseau : '+(tech.lease?'255.255.255.0':'255.255.0.0')+'\nPasserelle par défaut : '+(tech.lease?'192.168.1.1':'')});
  const result=(observation,extra={})=>({executed:true,changed:false,revision:tech.revision,observation,...extra});
  function readIP(){return result(observeIP(),{passed:network()});}
  function ping(){if(network())tech.probeRevision=tech.revision;return result({type:'command',text:'C:\\Users\\Technicien> ping 192.168.1.1\n\n'+(network()?'Réponse de 192.168.1.1 : octets=32 temps<1 ms TTL=128':'Destination inaccessible.')},{passed:network()});}
  function serverIP(){return result({type:'command',text:'C:\\Users\\Administrateur> ipconfig /all\n\nConfiguration IP de Windows\n\nNom de l’hôte : SRV-DHCP\nDHCP activé : Non\nAdresse IPv4 : 192.168.1.10\nMasque de sous-réseau : 255.255.255.0\nPasserelle par défaut : 192.168.1.1'},{passed:true});}
  function serverPing(){return result({type:'command',text:'C:\\Users\\Administrateur> ping 192.168.1.1\n\nRéponse de 192.168.1.1 : octets=32 temps<1 ms TTL=128'},{passed:true});}
  function serverRenew(){return result({type:'command',text:'C:\\Users\\Administrateur> ipconfig /renew\n\nAucun adaptateur configuré pour DHCP.'},{executed:false});}
  function service(){return result('Service DHCP : '+(tech.service?'En cours d’exécution':'Arrêté'),{passed:tech.service});}
  function setService(on){const changed=tech.service!==on;tech.service=on;if(changed)tech.revision++;return result(changed?(on?'Service DHCP démarré.':'Service DHCP arrêté. Le bail existant est conservé.'):(on?'Service déjà actif.':'Service déjà arrêté.'),{changed});}
  function renew(){const old=tech.lease;tech.lease=tech.service;const changed=old!==tech.lease;if(changed)tech.revision++;return result({type:'command',text:'C:\\Users\\Technicien> ipconfig /renew\n\n'+(tech.lease?'Bail attribué : 192.168.1.104':'Impossible de contacter le serveur DHCP. Adresse APIPA : 169.254.12.8')},{changed});}
  function refused(){return result('Accès refusé.',{executed:false});}
  const scenario={
    title:'Choisir un contrôle',groupPicker:true,minimumChecks:1,hideHypothesisUntilReady:true,
    getRevision:()=>tech.revision,
    workTitle:'Intervenir ou vérifier',workPrompt:'Vérifie si l’incident est résolu.',
    groups:[{title:'PC01',checks:[
      {id:'ip',label:'Afficher la configuration IPv4',subtitle:'ipconfig /all',observe:readIP,verify:readIP},
      {id:'ping',label:'Tester la passerelle',subtitle:'ping 192.168.1.1',observe:ping,verify:ping}]},
      {title:'Serveur DHCP',checks:[{id:'service',label:'Contrôler le service DHCP',observe:service,verify:service}]}],
    hypotheses:[{label:'Le service DHCP est arrêté',correct:true,requiredChecks:['ip'],feedback:'Hypothèse retenue. Poursuis les interventions.'},
      {label:'Le DNS est en panne',correct:false,feedback:'Une adresse APIPA indique d’abord un problème DHCP.'}],
    interventions:[
      {id:'renew',label:'Renouveler le bail',subtitle:'ipconfig /renew',execute:renew},
      {id:'start',label:'Démarrer le service DHCP',execute:async()=>{await new Promise(r=>setTimeout(r,250));const output=setService(true);queueMicrotask(()=>publish());return output;}},
      {id:'stop',label:'Arrêter le service DHCP',execute:()=>setService(false)},
      {id:'refused',label:'Essayer une action refusée',execute:refused}],
    canClose:({revision,verifications})=>{
      const verified=verifications.some(v=>v.id==='ip'&&v.revision===revision&&v.passed);
      return {allowed:tech.service&&tech.lease&&verified,feedback:!tech.service?'Le service DHCP n’est pas actif.':!tech.lease?'Le poste ne dispose pas encore d’un bail DHCP.':verified?'Incident résolu et vérifié.':'Vérifie la configuration IPv4 à la révision actuelle avant de clôturer.'};
    },success:'Diagnostic terminé : incident résolu et vérifié.'
  };
  const chatScenario={
    clientName:'Sophie Martin',typingSpeed:'normal',
    greeting:'Bonjour, je n’arrive plus à accéder au réseau depuis mon ordinateur. Pouvez-vous regarder ?',
    facts:{networkRestored:false,networkConfirmed:false},
    messages:[
      {id:'scope',text:'Est-ce que tous les ordinateurs sont concernés ?',answer:'Je ne sais pas. Mon ordinateur PC01 est concerné.'},
      {id:'when',text:'Depuis quand rencontrez-vous le problème ?',answer:'Depuis ce matin.'},
      {id:'access',text:'Puis-je prendre la main sur votre poste PC01 avec TeamViewer ?',answer:reply('pc01','Oui, je vous autorise à prendre la main.'),once:false},
      {id:'check',text:'Est-ce que votre accès au réseau fonctionne maintenant ?',answer:'Je rencontre toujours le problème.',once:false,resolve:({facts})=>facts.networkConfirmed?'Oui, je peux de nouveau accéder au réseau. Merci !':facts.networkRestored?'Pouvez-vous vérifier que je peux de nouveau accéder au réseau ?':'Non, le problème n’est pas encore résolu.'},
      {id:'closing',text:'Puis-je clôturer votre demande ?',answer:'Merci de vérifier avant de clôturer.',once:false,resolve:({facts})=>facts.networkConfirmed?'Oui, merci pour votre intervention !':'Je préfère attendre un test de connexion concluant.'}
    ]
  };
  const diag=global.DiagCore.createWorkflow(scenario),chat=global.ChatCore.create(chatScenario);
  if(saved){diag.restoreState(saved.diagnostic);chat.restoreState(saved.conversation);}
  function authorizationFor(id){
    if(destroyed||!Object.hasOwn(credentials,id))return {allowed:false};
    const c=credentials[id],state=chat.getState();
    const allowed=state.asked.includes(c.messageId)&&state.history.some(m=>m.role==='client'&&m.id===c.messageId&&m.text.includes(c.password)&&m.text.includes(c.partnerId.replace(/(\d{3})(?=\d)/g,'$1 ')));
    return allowed?{allowed:true,partnerId:c.partnerId,password:c.password}:{allowed:false};
  }
  const listeners=new Set(),techListeners=new Set();let destroyed=false,updating=false,dirty=false,toolPending=false;
  if(saved&&connected.has('pc01')&&!authorizationFor('pc01').allowed)throw Error('Session distante sans autorisation dans le dialogue.');
  const snapshot=()=>({history:chat.getState().history,resetKey:diag.getGeneration()});
  const technicalSnapshot=()=>({...tech,selected,connected:[...connected],devices:copy(devices),history:copy(toolHistory),diagnostic:diag.getState(),pending:toolPending||diag.getState().pending});
  function refreshFacts(){const facts=chat.getState().facts,next={networkRestored:network(),networkConfirmed:network()&&tech.probeRevision===tech.revision};if(facts.networkRestored!==next.networkRestored||facts.networkConfirmed!==next.networkConfirmed)chat.setFacts(next);}
  function publish(){
    if(destroyed)return;if(updating){dirty=true;return;}updating=true;
    try{do{dirty=false;refreshFacts();const state=snapshot();for(const fn of [...listeners])fn(state);const t=technicalSnapshot();for(const fn of [...techListeners])fn(t);}while(dirty);}finally{updating=false;}
  }
  const unDiag=diag.subscribe(publish),unChat=chat.subscribe(publish);
  const source=Object.freeze({
    subscribe(fn){listeners.add(fn);fn(snapshot());return ()=>listeners.delete(fn);},
    available(){return chat.available();},
    send(id){return destroyed?false:chat.send(id);},
    getState:snapshot
  });
  const operations={
    pc01:{
      ip:{label:'ipconfig /all',check:'ip',run:readIP},
      ping:{label:'ping 192.168.1.1',check:'ping',run:ping},
      renew:{label:'ipconfig /renew',intervention:'renew',run:renew}
    },
    'srv-dhcp':{
      ip:{label:'ipconfig /all',run:serverIP},
      ping:{label:'ping 192.168.1.1',run:serverPing},
      renew:{label:'ipconfig /renew',run:serverRenew},
      service:{label:'État du service DHCP',check:'service',run:service},
      start:{label:'Démarrer le service DHCP',intervention:'start',run:()=>setService(true)},
      stop:{label:'Arrêter le service DHCP',intervention:'stop',run:()=>setService(false)},
      refused:{label:'Essayer une action refusée',intervention:'refused',run:refused}
    }
  };
  function busy(){return destroyed||toolPending||diag.getState().pending;}
  function selectDevice(id){if(busy()||!devices.some(d=>d.id===id))return false;selected=id;publish();return true;}
  function connectDevice(id){if(busy()||id!=='pc01'||id!==selected||!authorizationFor(id).allowed)return false;connected.add(id);publish();return true;}
  function connectRds(id,username,password){if(busy()||id!=='srv-dhcp'||id!==selected||typeof username!=='string'||username.trim().toLowerCase()!==rdsAccount.username.toLowerCase()||password!==rdsAccount.password)return false;connected.add(id);publish();return true;}
  function disconnectDevice(id){if(busy()||id!==selected)return false;connected.delete(id);publish();return true;}
  async function runTool(deviceId,id){
    if(busy()||deviceId!==selected||!connected.has(deviceId)||!Object.hasOwn(operations[deviceId]||{},id))return false;
    const op=operations[deviceId][id],operationId='tool-'+(++sequence),generation=diag.getGeneration(),phase=diag.getState().phase;
    toolPending=true;publish();
    try{
      let output,accepted=false;
      // Un contrôle initial utilise directement le moteur DiagCore. Aucun résultat n'est rejoué.
      if(phase==='checks'&&op.check){
        const group=devices.find(x=>x.id===deviceId).group;
        if(diag.getState().choices.some(x=>x.id==='back-group'))diag.choose('back-group');
        diag.choose('group:'+group);
        const n=diag.getHistory().length;
        await diag.choose('check:'+op.check);
        const entry=diag.getHistory().at(-1);
        if(diag.getGeneration()!==generation||!entry||diag.getHistory().length!==n+1||entry.id!==op.check)throw Error('Contrôle non enregistré.');
        output={executed:entry.executed,changed:false,revision:entry.revision,observation:entry.observation};accepted=true;
      }else{
        output=await op.run();
        if(diag.getGeneration()!==generation||destroyed)return false;
        if(phase==='work'&&(op.check||op.intervention))accepted=diag.reportExternal({generation,operationId,kind:op.check?'verification':'intervention',id:op.check||op.intervention,result:output});
      }
      if(destroyed)return false;
      toolHistory.push({deviceId,title:op.label,observation:copy(output.observation),revision:tech.revision,operationId,accepted,executed:output.executed,changed:output.changed,passed:output.passed===true});
      return {...output,accepted};
    }finally{toolPending=false;publish();}
  }
  function runCommand(deviceId,command){
    const commands={'ipconfig':'ip','ipconfig /all':'ip','ipconfig /renew':'renew','ping 192.168.1.1':'ping'},key=String(command).trim().toLowerCase().replace(/\s+/g,' ');
    const id=Object.hasOwn(commands,key)?commands[key]:null;
    return id?runTool(deviceId,id):false;
  }
  return Object.freeze({diag,chat,scenario,chatScenario,source,runTool,runCommand,selectDevice,connectDevice,connectRds,disconnectDevice,authorizationFor,
    subscribeTechnical(fn){techListeners.add(fn);fn(technicalSnapshot());return ()=>techListeners.delete(fn);},
    getTechnical:technicalSnapshot,
    checkpoint(){if(busy())throw Error('Une opération est en cours.');return copy({format:'diagcore-conversation-demo',schemaVersion:1,scenarioId:SCENARIO,scenarioVersion:VERSION,technical:tech,diagnostic:diag.exportState(),conversation:chat.exportState(),toolHistory,remote:{selected,connected:[...connected]},sequence});},
    destroy(){destroyed=true;unDiag();unChat();diag.destroy();listeners.clear();techListeners.clear();}
  });
}
global.DiagConversationDemo=Object.freeze({createSession,version:VERSION});
})(window);
