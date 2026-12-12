/* A3.6 : autorités Cloud natives et sessions personnelles du parc. */
import {createCloudCore} from "./cloud-core-v1.js";
import {createCloudScanClient} from "./cloud-scan-client-v1.js";
const obj=v=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const exact=(v,keys)=>obj(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.hasOwn(v,k));
const id=v=>typeof v==="string"&&v.length>0&&v===v.trim();
const normalize=v=>{try{const u=new URL(v);return u.protocol==="https:"&&!u.username&&!u.password&&!u.search&&!u.hash?u.href.replace(/\/$/,""):null;}catch{return null;}};
const missing=()=>({success:false,code:"session_invalid",message:"Connexion utilisateur requise."});
export function createAssemblyCloud({assembly,definition,saved}){
 const fail=()=>{throw Error("Configuration ou sauvegarde Cloud incompatible.");};
 if(!exact(definition,["services","sources"])||!Array.isArray(definition.services)||!Array.isArray(definition.sources))fail();
 const services=new Map(),sources=new Map(),urls=new Map(),clients=new Map();
 for(const s of definition.services){
  if(!exact(s,["assetId","portId","service","accounts"])||!id(s.assetId)||!id(s.portId)||services.has(s.assetId)||!exact(s.service,["url","enabled"])||!Array.isArray(s.accounts))fail();
  const url=normalize(s.service.url);if(!url||urls.has(url))fail();
  services.set(s.assetId,s);urls.set(url,s.assetId);
 }
 for(const s of definition.sources){
  if(!exact(s,["assetId","portId"])||!id(s.assetId)||!id(s.portId)||sources.has(s.assetId)||services.has(s.assetId))fail();
  sources.set(s.assetId,s);
 }
 const mapping=end=>assembly.query({type:"network.projection"}).mapping.find(m=>m.assetId===end.assetId&&m.portId===end.portId);
 function validate(){for(const end of [...services.values(),...sources.values()]){const m=mapping(end);if(!m||m.configurationDeferred||!["ethernet-rj45","ethernet-fibre","wifi","cellular"].includes(m.medium))fail();}}
 validate();
 function observe(target,{sourceId,url}){
  const source=sources.get(sourceId);if(!source)return {status:"unknown"};
  const m=mapping(target),address=assembly.query({type:"network.snapshot"}).state.objectsById[m?.objectId]?.config?.ipv4?.address;
  const ping=assembly.query({type:"network.ping",sourceId,sourcePortId:source.portId,targetId:target.assetId,targetPortId:target.portId});
  if(ping.status!=="ok"||!ping.success)return {status:ping.status==="ok"?"unreachable":"unknown",code:"network_unreachable"};
  const dns=assembly.query({type:"network.dns.resolve",targetId:sourceId,portId:source.portId,name:new URL(url).hostname,recordType:"A"});
  if(!address||dns.status!=="ok"||!dns.found||dns.address!==address)return {status:"unreachable",code:"dns_failed"};
  const r=assembly.query({type:"network.applicationReachability",sourceId,sourcePortId:source.portId,targetId:target.assetId,targetPortId:target.portId,service:"https"});
  return {status:["reachable","unreachable"].includes(r.status)?r.status:"unknown",code:"https"};
 }
 if(saved!==undefined&&!exact(saved,[...services.keys()]))fail();
 const engines=new Map();
 for(const [key,s] of services){
  const initial=createCloudCore({service:s.service,accounts:s.accounts,observe:req=>observe(s,req)}).exportState();
  const state=saved===undefined?initial:saved[key];
  if(!exact(state,["version","service","accounts"])||state.version!==1||!exact(state.service,["url","enabled"])||!Array.isArray(state.accounts))fail();
  // Seuls les fichiers et l'état de service sont mutables dans ce périmètre.
  const shape=x=>JSON.stringify({url:x.service.url,accounts:x.accounts.map(a=>({...a,folders:a.folders.map(f=>({...f,files:[]}))}))});
  if(shape(state)!==shape(initial)||state.accounts.some(a=>!exact(a,["id","login","password","label","enabled","folders"])||a.folders.some(f=>!exact(f,["id","path","files"]))))fail();
  engines.set(key,createCloudCore({saved:state,observe:req=>observe(s,req)}));
 }
 function disconnect(source){clients.get(source)?.disconnect();clients.delete(source);return {success:true};}
 function authenticate(source,credentials){
  disconnect(source);
  const engine=engines.get(urls.get(normalize(credentials.url)));
  if(!engine)return {success:false,code:"invalid_url",message:"Adresse du service Cloud incorrecte."};
  const client=createCloudScanClient({cloudEngine:engine,sourceId:source}),r=client.authenticate(credentials);
  if(r.success)clients.set(source,client);return r;
 }
 return {has:key=>sources.has(key),sourceIds:()=>[...sources.keys()],validate,authenticate,disconnect,
  identity:key=>clients.get(key)?.getIdentity()??null,
  folders:key=>clients.get(key)?.listFolders()??missing(),
  files:(key,folderId)=>clients.get(key)?.listFiles(folderId)??missing(),
  scanClient:key=>({getIdentity:()=>clients.get(key)?.getIdentity()??null,deposit:(config,file)=>clients.get(key)?.deposit(config,file)??missing()}),
  begin(){for(const e of engines.values())e.begin();},
  commit(){for(const e of engines.values())e.commit();},
  rollback(){for(const e of engines.values())e.rollback();},
  exportState:()=>Object.fromEntries([...engines].map(([key,e])=>[key,e.exportState()]))
 };
}
