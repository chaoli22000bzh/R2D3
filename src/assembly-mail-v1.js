/* A3.5b : une autorité Mail Core par serveur et configuration par MFC. */
import {createMailEngine} from "./mail-core.js";
import {createAssemblySmtpClient} from "./assembly-smtp-client-v1.js?v=1.4.11";
const copy=v=>JSON.parse(JSON.stringify(v));
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const text=v=>typeof v==="string";
const id=v=>text(v)&&v.length>0&&v===v.trim();
const norm=v=>v.trim().toLowerCase();
const configKeys=["email","host","port","security","username","password"];
export const validAssemblySmtpConfig=c=>exact(c,configKeys)&&configKeys.every(k=>text(c[k]));
export function createAssemblyMail({assembly,definition,savedMail,savedSmtp}){
 const fail=()=>{throw Error("Configuration ou sauvegarde de messagerie incompatible.");};
 if(!exact(definition,["servers","sources","smtpConfig"])||!Array.isArray(definition.servers)||!Array.isArray(definition.sources))fail();
 const servers=new Map(),sources=new Map(),aliases=new Map();
 for(const s of definition.servers){
  if(!exact(s,["assetId","portId","hostNames","scenario"])||!id(s.assetId)||!id(s.portId)||servers.has(s.assetId)||!Array.isArray(s.hostNames)||!s.hostNames.length||s.hostNames.some(n=>!id(n)))fail();
  for(const name of s.hostNames){if(aliases.has(norm(name)))fail();aliases.set(norm(name),s.assetId);}
  servers.set(s.assetId,s);
 }
 for(const s of definition.sources){
  if(!exact(s,["assetId","portId"])||!id(s.assetId)||!id(s.portId)||sources.has(s.assetId)||servers.has(s.assetId))fail();
  sources.set(s.assetId,s);
 }
 const validateConfig=c=>{if(!exact(c,[...sources.keys()])||Object.values(c).some(v=>!validAssemblySmtpConfig(v)))fail();return copy(c);};
 validateConfig(definition.smtpConfig);
 let config=validateConfig(savedSmtp===undefined?definition.smtpConfig:savedSmtp);
 const make=(s,state)=>createMailEngine(s.scenario,state);
 const initial=Object.fromEntries([...servers].map(([key,s])=>[key,make(s).exportState()]));
 const stateKeys=["revision","nextId","configured","messages","events","mailboxes","domains","failures"];
 function validateState(key,state){
  if(!exact(state,stateKeys)||!exact(state.failures,["incomingDown","smtpDown","m365Down"])||Object.values(state.failures).some(x=>typeof x!=="boolean")||!Array.isArray(state.messages)||!Array.isArray(state.events)||!Array.isArray(state.configured)||state.configured.length!==0||!Array.isArray(state.mailboxes)||state.mailboxes.length!==0||!Array.isArray(state.domains)||state.domains.length!==0)fail();
  const msgKeys=["id","folder","accountEmail","from","to","subject","body","read","date"];
  const ids=new Set();
  for(const m of state.messages){
   if(!obj(m)||!exact(m,[...msgKeys,...(Object.hasOwn(m,"attachments")?["attachments"]:[])])||msgKeys.filter(k=>k!=="read").some(k=>!text(m[k]))||typeof m.read!=="boolean"||m.folder!=="inbox"||ids.has(m.id)||!/^mail-[1-9][0-9]*$/.test(m.id)||!Number.isFinite(Date.parse(m.date)))fail();
   ids.add(m.id);
  }
  if(!Number.isSafeInteger(state.nextId)||state.nextId!==state.messages.length+1||state.messages.some((m,i)=>m.id!=="mail-"+(i+1))||state.revision!==state.events.length)fail();
  for(const [i,e] of state.events.entries()){
   if(!obj(e)||e.id!==i+1)fail();
   if(e.type==="mail.received"){if(!exact(e,["id","type","messageId","to"])||!ids.has(e.messageId)||!text(e.to))fail();}
   else if(e.type==="smtp.submitted"){if(!exact(e,["id","type","from","to","receivedIds"])||!text(e.from)||!text(e.to)||!Array.isArray(e.receivedIds)||e.receivedIds.some(x=>!ids.has(x)))fail();}
   else fail();
  }
  return make(servers.get(key),state);
 }
 if(savedMail!==undefined&&!exact(savedMail,[...servers.keys()]))fail();
 let engines=new Map([...servers].map(([key])=>[key,validateState(key,savedMail===undefined?initial[key]:savedMail[key])]));
 let candidate=null;
 const validMapping=end=>{
  const m=assembly.query({type:"network.projection"}).mapping.find(x=>x.assetId===end.assetId&&x.portId===end.portId);
  return m&&!m.configurationDeferred&&["ethernet-rj45","wifi"].includes(m.medium);
 };
 function validate(){if([...sources.values(),...servers.values()].some(s=>!validMapping(s)))fail();}
 validate();
 return {
  has:id=>sources.has(id),
  sourceIds:()=>[...sources.keys()],
  config:id=>copy(config[id]),
  configure(id,value){config={...config,[id]:copy(value)};return {success:true};},
  begin(){if(candidate)fail();candidate=new Map(engines);},
  scanClient(id){return {send(c,to,document){
   if(!candidate)fail();
   const key=aliases.get(norm(c.host)),server=servers.get(key);
   if(!server)return {success:false,code:"smtp_invalid_config"};
   const engine=make(server,candidate.get(key).exportState());
   const client=createAssemblySmtpClient({assembly,mailEngine:engine,source:sources.get(id),target:server,hostNames:server.hostNames,requireDns:true});
   const result=client.send(c,to,document);
   if(result.success){validateState(key,engine.exportState());candidate.set(key,engine);}
   return result;
  }};},
  validate,
  commit(){if(candidate)engines=candidate;candidate=null;},
  rollback(){candidate=null;},
  exportMail:()=>Object.fromEntries([...engines].map(([id,e])=>[id,e.exportState()])),
  exportConfig:()=>copy(config)
 };
}
