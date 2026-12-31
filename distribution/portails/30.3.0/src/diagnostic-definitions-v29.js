/* Définition déclarative de TP : aucune exécution de code provenant d'un JSON.
 * Le scénario ne fournit pas de résultat technique. Les prédicats lisent
 * les retours des moteurs natifs et les observations explicites enregistrées.
 * C2 peut aussi injecter son propre résolveur de confiance. */
const str=x=>typeof x==="string"&&x.trim().length>0;
const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const scalar=x=>x===null||typeof x==="string"||typeof x==="boolean"||typeof x==="number"&&Number.isFinite(x);
const clone=x=>structuredClone(x);
const assert=(ok,message)=>{if(!ok)throw Error("Définition diagnostic : "+message);};
const secret=/password|credential|secret|token|authorization|partnerid/i;
const forbidden=new Set(["__proto__","prototype","constructor"]);
const safeKey=k=>str(k)&&!forbidden.has(k)&&!secret.test(k);
const own=(x,k)=>x!=null&&Object.hasOwn(x,k);
const normalize=s=>s.trim().toLowerCase().replace(/\s+/g," ");
const key=d=>JSON.stringify([d.id??d.scenarioId,d.version??d.scenarioVersion,d.ticketId??null]);
function jsonValue(v,depth=0){
 assert(depth<20,"structure trop profonde.");
 if(scalar(v))return;
 if(Array.isArray(v)){assert(v.length<=1000,"liste trop longue.");for(const x of v)jsonValue(x,depth+1);return;}
 assert(obj(v),"valeur non JSON.");
 for(const [k,x] of Object.entries(v)){assert(!forbidden.has(k),"clé interdite.");jsonValue(x,depth+1);}
}
function pick(x,path){
 for(const p of path??[]){if(!own(x,p))return undefined;x=x[p];}
 return x;
}
function validPath(path){
 return Array.isArray(path)&&path.length<=12&&path.every(k=>typeof k==="number"&&Number.isSafeInteger(k)&&k>=0||typeof k==="string"&&safeKey(k));
}
function validatePredicate(p){
 assert(obj(p)&&validPath(p.path??[])&&(!own(p,"equals")||scalar(p.equals)),"prédicat invalide.");
 assert(own(p,"equals")||p.exists===true,"prédicat sans condition.");
 return p;
}
function passes(x,p){
 const v=pick(x,p.path);
 return own(p,"equals")?v===p.equals:v!==undefined&&v!==null;
}
function subset(actual,expected){
 if(scalar(expected))return actual===expected;
 if(Array.isArray(expected))return Array.isArray(actual)&&actual.length===expected.length&&expected.every((v,i)=>subset(actual[i],v));
 return obj(actual)&&Object.entries(expected).every(([k,v])=>own(actual,k)&&subset(actual[k],v));
}
// Ces consultations ne modifient pas le parc, ne retournent pas de secret et
// ne sont pas considérées comme des contrôles faits par l'élève.
const queries=new Set(["asset.power","network.interfaces","network.transportReachability","network.applicationService","network.applicationReachability","network.pingAddress","network.ping","network.wifi.association","network.dns.resolve","network.applicationReachabilityAddress","network.vpn.remote.status","network.cellular.status","network.arpTable","print.status","print.jobs","print.journal","storage.layout","storage.readers","storage.files","scan.attempts","cloud.status","cloud.folders","cloud.files","outlook.profile","outlook.messages","mail.inbox"]);
function validateQuery(q){
 assert(obj(q)&&queries.has(q.type),"consultation native non autorisée.");
 for(const k of Object.keys(q))assert(safeKey(k)&&scalar(q[k]),"paramètre de consultation invalide.");
 for(const k of ["targetId","sourceId","sourcePortId","targetPortId","portId","clientId"])if(own(q,k))assert(str(q[k]),"référence native invalide.");
}
function validateChat(chat){
 assert(obj(chat)&&Array.isArray(chat.messages)&&chat.messages.length>0,"dialogue invalide.");
 assert(!own(chat,"greeting")||typeof chat.greeting==="string","accueil invalide.");
 assert(!own(chat,"clientName")||str(chat.clientName),"client invalide.");
 assert(!own(chat,"typingSpeed")||["slow","normal","fast"].includes(chat.typingSpeed)||Number.isFinite(chat.typingSpeed),"vitesse invalide.");
 assert(!own(chat,"facts")||obj(chat.facts)&&Object.entries(chat.facts).every(([k,v])=>safeKey(k)&&scalar(v)),"faits initiaux invalides.");
 const ids=new Set();
 for(const m of chat.messages){
  assert(obj(m)&&str(m.id)&&!ids.has(m.id)&&str(m.text)&&typeof m.answer==="string","message invalide ou dupliqué.");ids.add(m.id);
  assert(!own(m,"once")||typeof m.once==="boolean","répétition invalide.");
  assert(!own(m,"repeat")||typeof m.repeat==="string","réponse répétée invalide.");
  assert(!own(m,"answers")||obj(m.answers)&&str(m.fact)&&safeKey(m.fact)&&Object.values(m.answers).every(x=>typeof x==="string"),"réponses conditionnelles invalides.");
 }
 for(const m of chat.messages)assert(!own(m,"requires")||Array.isArray(m.requires)&&m.requires.every(x=>ids.has(x)&&x!==m.id),"prérequis du dialogue invalide.");
 return ids;
}
function validateAccess(access,messages){
 assert(obj(access)&&Array.isArray(access.targets)&&access.targets.length>0,"accès invalide.");
 const ids=new Set();
 for(const t of access.targets){
  assert(obj(t)&&str(t.assetId)&&!ids.has(t.assetId)&&["computer","server"].includes(t.kind)&&Array.isArray(t.modes)&&t.modes.length&&new Set(t.modes).size===t.modes.length&&t.modes.every(m=>["local","teamviewer","rds"].includes(m)&&(m!=="teamviewer"||t.kind==="computer")&&(m!=="rds"||t.kind==="server")),"cible d'accès invalide.");ids.add(t.assetId);
  if(t.modes.includes("local")||t.modes.includes("teamviewer"))assert(str(t.userSessionId),"session utilisateur requise.");
  if(t.modes.includes("teamviewer"))assert(obj(t.teamviewer)&&/^\d[\d ]*$/.test(t.teamviewer.partnerId??"")&&/^\d[\d ]*$/.test(t.teamviewer.password??""),"codes fictifs invalides.");
  if(t.modes.includes("rds"))assert(Array.isArray(t.rdsGroupIds)&&t.rdsGroupIds.length&&t.rdsGroupIds.every(str),"groupes RDS requis.");
  if(t.modes.some(m=>m!=="local"))assert(str(access.source?.assetId)&&str(access.source?.portId)&&str(t.portId)&&access.source.assetId!==t.assetId,"interfaces distantes requises.");
 }
 for(const t of access.targets){
  assert(!own(t,"allowedCommands")||Array.isArray(t.allowedCommands)&&t.allowedCommands.every(str),"commandes autorisées invalides.");
  for(const name of ["allowPhysical","allowRestart","allowUserIntervention"])assert(!own(t,name)||typeof t[name]==="boolean","politique d'accès invalide.");
 }
 const tv=id=>access.targets.some(t=>t.assetId===id&&t.modes.includes("teamviewer"));
 assert(!own(access,"manualAuthorization")||Array.isArray(access.manualAuthorization)&&access.manualAuthorization.every(tv),"autorisation manuelle invalide.");
 assert(!own(access,"authorizations")||Array.isArray(access.authorizations)&&access.authorizations.every(a=>obj(a)&&messages.has(a.messageId)&&tv(a.assetId)&&typeof a.allowed==="boolean"&&(!own(a,"when")||obj(a.when)&&safeKey(a.when.fact)&&scalar(a.when.equals))),"autorisation conversationnelle invalide.");
 assert(new Set((access.authorizations??[]).map(a=>a.messageId)).size===(access.authorizations??[]).length,"autorisation ambiguë.");
 assert(!(access.manualAuthorization??[]).some(id=>(access.authorizations??[]).some(a=>a.assetId===id)),"autorisation conversationnelle et manuelle incompatibles.");
 return ids;
}
export function normalizeDiagnosticDefinitions(raw){
 if(raw===undefined)return [];
 jsonValue(raw);assert(Array.isArray(raw)&&raw.length<=100,"catalogue invalide.");
 const unique=new Set();
 for(const d of raw){
  assert(obj(d)&&str(d.id)&&str(d.version)&&(d.ticketId==null||str(d.ticketId))&&(d.chat||d.diagnostic),"identité ou composition invalide.");
  assert(!unique.has(key(d)),"séance dupliquée.");unique.add(key(d));
  const messages=d.chat?validateChat(d.chat):new Set();
  const assets=d.access?validateAccess(d.access,messages):new Set();
  if(d.technicalTargets!==undefined){
   assert(Array.isArray(d.technicalTargets),"équipements techniques invalides.");
   for(const t of d.technicalTargets){
    assert(obj(t)&&str(t.assetId)&&!assets.has(t.assetId)&&["network","admin","services","cabling","computer"].includes(t.view),"équipement technique invalide.");
    assert(!own(t,"allowedCommands")||Array.isArray(t.allowedCommands)&&t.allowedCommands.every(str),"commandes techniques invalides.");
    assets.add(t.assetId);
   }
  }
  const checks=new Set(),actions=new Set();
  if(d.diagnostic){
   const g=d.diagnostic;
   assert(obj(g)&&Array.isArray(g.groups)&&g.groups.length&&Array.isArray(g.interventions)&&g.interventions.length&&Array.isArray(g.hypotheses)&&g.hypotheses.length,"démarche invalide.");
   for(const group of g.groups){
    assert(obj(group)&&Array.isArray(group.checks)&&group.checks.length,"groupe de contrôles invalide.");
    for(const c of group.checks){assert(obj(c)&&str(c.id)&&str(c.label)&&!checks.has(c.id),"contrôle invalide ou dupliqué.");checks.add(c.id);}
   }
   for(const a of g.interventions){assert(obj(a)&&str(a.id)&&str(a.label)&&!actions.has(a.id),"intervention invalide ou dupliquée.");actions.add(a.id);}
   assert(!own(g,"minimumChecks")||Number.isSafeInteger(g.minimumChecks)&&g.minimumChecks>=0&&g.minimumChecks<=checks.size,"minimum de contrôles invalide.");
   for(const h of g.hypotheses)assert(obj(h)&&str(h.label)&&typeof h.correct==="boolean"&&(!own(h,"requiredChecks")||Array.isArray(h.requiredChecks)&&h.requiredChecks.every(c=>checks.has(c))),"hypothèse invalide.");
  }
  const evidence=d.evidence??[];
  assert(Array.isArray(evidence),"preuves invalides.");
  const matchKeys=new Set();
  for(const e of evidence){
   assert(obj(e)&&str(e.id)&&str(e.assetId)&&["verification","intervention"].includes(e.kind)&&["windows.command","dispatch","query"].includes(e.source)&&obj(e.match),"preuve invalide.");
   if(assets.size)assert(assets.has(e.assetId),"preuve hors équipement.");
   if(d.diagnostic)assert(e.kind==="verification"?checks.has(e.id):actions.has(e.id),"preuve sans contrôle ou intervention.");
   if(e.source==="windows.command")assert(str(e.match.command)&&e.kind==="verification","commande de contrôle invalide.");
   if(e.source==="dispatch")assert(str(e.match.type),"mutation de preuve invalide.");
   if(e.source==="query"){assert(e.kind==="verification","consultation d'intervention interdite.");validateQuery(e.match);assert((e.match.sourceId??e.match.targetId??e.match.clientId)===e.assetId,"origine du contrôle incompatible.");}
   const mk=JSON.stringify([e.source,e.assetId,e.match]);assert(!matchKeys.has(mk),"preuve ambiguë.");matchKeys.add(mk);
   if(e.pass!==undefined)validatePredicate(e.pass);
   if(e.observationPath!==undefined)assert(validPath(e.observationPath),"observation invalide.");
  }
  const factNames=new Set();
  for(const fact of d.facts??[]){
   assert(obj(fact)&&safeKey(fact.name)&&!factNames.has(fact.name),"fait invalide ou dupliqué.");factNames.add(fact.name);
   if(fact.query){validateQuery(fact.query);validatePredicate(fact);}
   else assert(str(fact.evidenceId)&&evidence.some(e=>e.id===fact.evidenceId&&e.kind==="verification"),"fait sans preuve.");
  }
  if(d.closure!==undefined){
   assert(obj(d.closure)&&!!d.diagnostic,"clôture invalide.");
   assert(!own(d.closure,"requireVerifications")||Array.isArray(d.closure.requireVerifications)&&d.closure.requireVerifications.every(x=>checks.has(x)),"vérification de clôture inconnue.");
   assert(!own(d.closure,"facts")||obj(d.closure.facts)&&Object.entries(d.closure.facts).every(([k,v])=>factNames.has(k)&&scalar(v)),"fait de clôture inconnu.");
   assert((d.closure.requireVerifications??[]).length||Object.keys(d.closure.facts??{}).length,"clôture sans condition.");
  }
  if(d.ticketClosure!==undefined){
   const c=d.ticketClosure;
   assert(obj(c)&&str(d.ticketId)&&(!own(c,"requireDiagnostic")||typeof c.requireDiagnostic==="boolean")&&(!c.requireDiagnostic||!!d.diagnostic),"condition D3 invalide.");
   assert(!own(c,"confirmation")||obj(c.confirmation)&&messages.has(c.confirmation.messageId)&&typeof c.confirmation.reply==="string"&&(!own(c.confirmation,"fact")||factNames.has(c.confirmation.fact)&&scalar(c.confirmation.equals)),"confirmation D3 invalide.");
   assert(c.requireDiagnostic===true||!!c.confirmation,"condition D3 vide.");
  }
 }
 return clone(raw);
}
function safeObservation(v){
 if(scalar(v))return v;
 if(Array.isArray(v))return v.map(safeObservation);
 if(obj(v))return Object.fromEntries(Object.entries(v).filter(([k])=>safeKey(k)).map(([k,x])=>[k,safeObservation(x)]));
 return null;
}
function compile(d){
 const projectFacts=({assembly,observations})=>{
  const result={},revision=assembly.getSnapshot().revision;
  for(const fact of d.facts??[]){
   if(fact.query)result[fact.name]=passes(assembly.query(fact.query),fact);
   else result[fact.name]=observations.some(o=>o.id===fact.evidenceId&&o.result.executed&&o.result.passed===true&&o.result.revision===revision);
  }
  return result;
 };
 const projectEvidence=({assetId,kind,request,result,revision})=>{
  const rules=(d.evidence??[]).filter(e=>e.assetId===assetId&&e.source===kind&&(kind==="windows.command"?normalize(request.command)===normalize(e.match.command)&&(!e.match.portId||e.match.portId===request.portId):subset(request,e.match)));
  if(!rules.length)return null;
  if(rules.length!==1)throw Error("Observation correspondant à plusieurs preuves.");
  const e=rules[0],executed=kind==="dispatch"?result?.status==="applied":kind==="query"?!!result&&result.status!=="unavailable"&&result.status!=="rejected":typeof result?.success==="boolean";
  const changed=kind==="dispatch"&&executed&&result.changed===true;
  const passed=executed&&(e.pass?passes(result,e.pass):kind==="dispatch"?result.result?.success!==false:result.success===true||result.status==="ok");
  const observation=kind==="windows.command"?{type:"command",text:String(result.output??"")}:e.observationPath?safeObservation(pick(result,e.observationPath)):{type:"text",text:String(result?.message??result?.code??result?.status??(passed?"Contrôle effectué.":"Contrôle non confirmé."))};
  return {id:e.id,kind:e.kind,result:{executed,changed,passed,revision,observation}};
 };
 const chatAuthorization=({messageId,facts})=>{
  const a=d.access?.authorizations?.find(x=>x.messageId===messageId&&(!x.when||facts[x.when.fact]===x.when.equals));
  return a?{assetId:a.assetId,allowed:a.allowed}:null;
 };
 const diagnostic=d.diagnostic?{...d.diagnostic,canClose:({assembly,observations,verifications,revision})=>{
  const closure=d.closure;if(!closure)return {allowed:false,feedback:"Conditions de validation non définies."};
  const facts=projectFacts({assembly,observations});
  const allowed=(closure.requireVerifications??[]).every(id=>verifications.some(v=>v.id===id&&v.passed&&v.revision===revision))&&Object.entries(closure.facts??{}).every(([k,v])=>facts[k]===v);
  return {allowed,feedback:allowed?closure.successFeedback??"Contrôles attendus validés.":closure.failureFeedback??"Poursuis les vérifications."};
 }}:null;
 return {...d,chat:d.chat??null,diagnostic,projectFacts,projectEvidence,chatAuthorization};
}
export function createDiagnosticCatalog(raw){
 const definitions=normalizeDiagnosticDefinitions(raw),map=new Map(definitions.map(d=>[key(d),compile(d)]));
 const list=definitions.map(d=>({scenarioId:d.id,scenarioVersion:d.version,ticketId:d.ticketId??null,label:d.label??d.chat?.clientName??"Diagnostic"}));
 function canCloseTicket(ticketId,observe){
  return definitions.filter(d=>d.ticketId===ticketId&&d.ticketClosure).every(d=>{
   const state=observe({scenarioId:d.id,scenarioVersion:d.version,ticketId}),condition=d.ticketClosure;
   if(!state||condition.requireDiagnostic&&state.diagnostic?.phase!=="finished")return false;
   if(condition.confirmation){
    const c=condition.confirmation,turn=state.turns.filter(t=>t.messageId===c.messageId).at(-1);
    if(!turn||state.chat?.history[turn.historyIndex+1]?.role!=="client"||state.chat.history[turn.historyIndex+1].text!==c.reply)return false;
    if(c.fact!==undefined&&state.chat.facts[c.fact]!==c.equals)return false;
   }
   return true;
  });
 }
 return Object.freeze({list:()=>clone(list),resolveDefinition:k=>map.get(key(k))??null,canCloseTicket,describe:k=>{const d=definitions.find(x=>key(x)===key(k));return d?clone({access:d.access??null,technicalTargets:d.technicalTargets??[],queryControls:(d.evidence??[]).filter(e=>e.source==="query").map(e=>({id:e.id,assetId:e.assetId,query:e.match,label:d.diagnostic?.groups.flatMap(g=>g.checks).find(c=>c.id===e.id)?.label??e.id}))}):null;}});
}
