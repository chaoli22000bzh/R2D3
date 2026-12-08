/* R2D3 Core V1 - moteur autonome, sans DOM ni stockage. */
const clone = value => JSON.parse(JSON.stringify(value));
const fail = (code, message) => ({status:"rejected", code, message});
const isObj = x => x !== null && typeof x === "object" && !Array.isArray(x);
export function ipv4ToInt(s) {
  if (typeof s !== "string" || !/^(\d{1,3}\.){3}\d{1,3}$/.test(s)) return null;
  const a = s.split(".").map(Number);
  if (a.some(n => n > 255)) return null;
  return a.reduce((v,n) => ((v << 8) | n) >>> 0, 0);
}
const apipaFirst=ipv4ToInt("169.254.1.0"),apipaLast=ipv4ToInt("169.254.254.255");
// Allocation pure dans la plage RFC 3927, indépendante de la taille du parc.
export function selectApipaAddress(occupied,prior,rank){
  const n=ipv4ToInt(prior);
  if(n!==null&&n>=apipaFirst&&n<=apipaLast&&!occupied.has(n))return prior;
  const count=apipaLast-apipaFirst+1;
  const start=(ipv4ToInt("169.254.10.20")-apipaFirst+rank)%count;
  for(let i=0;i<count;i++){
    const candidate=apipaFirst+(start+i)%count;
    if(!occupied.has(candidate))return [24,16,8,0].map(k=>(candidate>>>k)&255).join(".");
  }
  return null;
}
function sameSubnet(a,b,p) {
  const x=ipv4ToInt(a), y=ipv4ToInt(b);
  if (x===null || y===null || !Number.isInteger(p) || p<0 || p>32) return false;
  const mask = p===0 ? 0 : (0xffffffff << (32-p)) >>> 0;
  return (x & mask) === (y & mask);
}
function validNetworkOptions(v) {
  return isObj(v) && (v.gateway===null || ipv4ToInt(v.gateway)!==null) &&
    Array.isArray(v.dns) && v.dns.length<=2 &&
    v.dns.every(address=>ipv4ToInt(address)!==null) &&
    new Set(v.dns).size===v.dns.length;
}
// Les exclusions historiques restent des IPv4 individuelles. Une grande
// plage peut aussi être conservée sous forme "début-fin", sans expansion.
function exclusionInterval(entry){
 if(typeof entry!=="string")return null;
 const parts=entry.split("-").map(x=>x.trim());
 if(parts.length>2)return null;
 const lo=ipv4ToInt(parts[0]),hi=ipv4ToInt(parts[1]??parts[0]);
 return lo!==null&&hi!==null&&lo<=hi?{lo,hi}:null;
}
export function validDhcpExclusions(entries,start,end){
 if(entries===undefined)return true;
 if(!Array.isArray(entries))return false;
 const lo=ipv4ToInt(start),hi=ipv4ToInt(end);
 if(lo===null||hi===null)return false;
 const intervals=entries.map(exclusionInterval);
 if(intervals.some(x=>!x||x.lo<lo||x.hi>hi))return false;
 intervals.sort((a,b)=>a.lo-b.lo);
 return intervals.every((x,i)=>i===0||intervals[i-1].hi<x.lo);
}
export function dhcpExcluded(entries,address){
 const n=ipv4ToInt(address);
 return n!==null&&(entries??[]).some(entry=>{const x=exclusionInterval(entry);return x&&n>=x.lo&&n<=x.hi;});
}
function validDhcpPool(p) {
  return isObj(p) && ipv4ToInt(p.start)!==null && ipv4ToInt(p.end)!==null &&
    ipv4ToInt(p.start)<=ipv4ToInt(p.end) &&
    Number.isInteger(p.prefix) && p.prefix>=1 && p.prefix<=30 &&
    sameSubnet(p.start,p.end,p.prefix) &&
    validNetworkOptions({gateway:p.gateway??null,dns:p.dns??[]}) &&
    Number.isInteger(p.leaseSeconds) && p.leaseSeconds>=60 && p.leaseSeconds<=2592000 &&
    validDhcpExclusions(p.exclusions,p.start,p.end) &&
    (p.reservations===undefined || Array.isArray(p.reservations) &&
      p.reservations.every(r=>isObj(r) && typeof r.mac==="string" && /^([0-9A-F]{2}-){5}[0-9A-F]{2}$/i.test(r.mac) &&
        ipv4ToInt(r.address)!==null && ipv4ToInt(r.address)>=ipv4ToInt(p.start) && ipv4ToInt(r.address)<=ipv4ToInt(p.end) &&
        !dhcpExcluded(p.exclusions,r.address)) &&
      new Set(p.reservations.map(r=>r.mac.toUpperCase())).size===p.reservations.length &&
      new Set(p.reservations.map(r=>r.address)).size===p.reservations.length);
}
// Une étendue reste un intervalle numérique, jamais un tableau d'adresses.
function dhcpBounds(pool){
 const first=ipv4ToInt(pool.start),last=ipv4ToInt(pool.end),size=2**(32-pool.prefix);
 const network=Math.floor(first/size)*size;
 return {lo:Math.max(first,network+1),hi:Math.min(last,network+size-2)};
}
function dhcpAddressUsable(pool,address){
 const n=ipv4ToInt(address);
 if(n===null)return false;
 const {lo,hi}=dhcpBounds(pool);
 return n>=lo&&n<=hi&&(pool.gateway==null||n!==ipv4ToInt(pool.gateway));
}
function dhcpPools(config){return Array.isArray(config.dhcpPools)?config.dhcpPools:(config.dhcpPool?[{id:"default",...config.dhcpPool}]:[]);}
const isDhcpServer=config=>!!config&&(config.dhcpPool!==undefined||Array.isArray(config.dhcpPools));
function selectedPool(config,id){const ps=dhcpPools(config);return id===undefined?(ps.length===1?ps[0]:null):ps.find(p=>p.id===id)??null;}
function validPools(config){
 if(config.dhcpPools===undefined)return config.dhcpPool===undefined||validDhcpPool(config.dhcpPool);
 if(config.dhcpPool!==undefined||!Array.isArray(config.dhcpPools))return false;
 const ids=new Set();
 for(const p of config.dhcpPools){if(typeof p.id!=="string"||!/^[a-zA-Z0-9_-]+$/.test(p.id)||ids.has(p.id)||!validDhcpPool(p))return false;ids.add(p.id);}
 for(let i=0;i<config.dhcpPools.length;i++)for(let j=i+1;j<config.dhcpPools.length;j++){const a=config.dhcpPools[i],b=config.dhcpPools[j];if(ipv4ToInt(a.start)<=ipv4ToInt(b.end)&&ipv4ToInt(b.start)<=ipv4ToInt(a.end))return false;}
 return true;
}
function validIpv4(v){
  return isObj(v) && (v.mode==="static"
    ? ipv4ToInt(v.address)!==null && Number.isInteger(v.prefix) && v.prefix>=0 && v.prefix<=32
    : v.mode==="dhcp" && (v.address===null || ipv4ToInt(v.address)!==null) &&
      (v.prefix===null || Number.isInteger(v.prefix) && v.prefix>=0 && v.prefix<=32) &&
      (v.lease===null || isObj(v.lease) && typeof v.lease.serverId==="string" &&
       Number.isInteger(v.lease.start) && Number.isInteger(v.lease.expires) && v.lease.expires>v.lease.start && (v.lease.poolId===undefined || typeof v.lease.poolId==="string" && v.lease.poolId.length>0)));
}

function validDnsName(value) {
  return typeof value==="string" && value.length<=253 &&
    /^(?=.{1,253}$)[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*$/i.test(value);
}
function dnsTtl(value,defaultValue=300) {return value===undefined?defaultValue:value;}
function validDnsTtl(value) {return value===undefined || Number.isInteger(value) && value>=1 && value<=86400;}
function dnsCacheEntries(current,clientId) {
  const cache=current.domainState.dnsCaches?.[clientId]??{};
  return Object.values(cache).filter(entry=>entry.expires>current.simulationClock)
    .map(entry=>({...clone(entry),remainingTtl:entry.expires-current.simulationClock}));
}
function dnsCacheKey(name){return name.trim().toLowerCase().replace(/\\.$/,"");}
const dnsTypes=["A","AAAA","CNAME","MX","TXT","PTR"];
const dnsRecordType=type=>typeof type==="string"?type.toUpperCase():"A";
const dnsTypedCacheKey=(name,type)=>type==="A"?name:type+"|"+name;
function dnsQueryName(name,type){
  if(typeof name!=="string")return null;
  const plain=dnsCacheKey(name);
  if(type==="PTR"&&ipv4ToInt(plain)!==null)return plain.split(".").reverse().join(".")+".in-addr.arpa";
  return plain;
}
function validIpv6(value){
  if(typeof value!=="string" || !/^[0-9a-f:]+$/i.test(value) || value.includes(":::"))return false;
  const parts=value.split("::");
  if(parts.length>2)return false;
  const left=parts[0]?parts[0].split(":"):[],right=parts.length===2&&parts[1]?parts[1].split(":"):[];
  if([...left,...right].some(x=>!/^[0-9a-f]{1,4}$/i.test(x)))return false;
  return parts.length===2?left.length+right.length<8:left.length===8;
}
function validDnsRecord(record,domain){
  if(!isObj(record)||!validDnsName(record.name)||!dnsTypes.includes(record.type)||
     typeof record.value!=="string"||!validDnsTtl(record.ttl))return false;
  const name=record.name.toLowerCase();
  if(name!==domain&&!name.endsWith("."+domain)&&!(record.type==="PTR"&&name.endsWith(".in-addr.arpa")))return false;
  if(record.type==="A")return ipv4ToInt(record.value)!==null;
  if(record.type==="AAAA")return validIpv6(record.value);
  if(record.type==="TXT")return record.value.length>0&&record.value.length<=255;
  if(record.type==="MX")return validDnsName(record.value)&&Number.isInteger(record.priority)&&record.priority>=0&&record.priority<=65535;
  if(record.type==="PTR")return name.endsWith(".in-addr.arpa")&&validDnsName(record.value);
  return validDnsName(record.value)&&(record.value.toLowerCase()===domain||record.value.toLowerCase().endsWith("."+domain));
}
export function validDnsConfig(c) {
  if(c.dnsZones!==undefined){
    return c.dnsZone===undefined&&typeof c.dnsEnabled==="boolean"&&Array.isArray(c.dnsZones)&&
      c.dnsZones.every(z=>z&&validDnsConfig({dnsEnabled:c.dnsEnabled,dnsZone:z}))&&
      new Set(c.dnsZones.map(z=>z.domain.toLowerCase())).size===c.dnsZones.length;
  }
  if(c.dnsZone===undefined && c.dnsEnabled===undefined)return true;
  if(typeof c.dnsEnabled!=="boolean"||!isObj(c.dnsZone)||
     !validDnsName(c.dnsZone.domain)||!Array.isArray(c.dnsZone.records)||!validDnsTtl(c.dnsZone.negativeTtl))return false;
  const domain=c.dnsZone.domain.toLowerCase(),keys=new Set(),cnames=new Set(),ordinary=new Set();
  for(const record of c.dnsZone.records){
    if(!validDnsRecord(record,domain))return false;
    const name=record.name.toLowerCase();
    if(record.type==="CNAME")cnames.add(name);else ordinary.add(name);
    const key=name+"|"+record.type+"|"+(["MX","TXT"].includes(record.type)?(record.priority??"")+"|"+record.value:"");
    if(keys.has(key))return false;
    keys.add(key);
    // Only MX and TXT can repeat with the same name and type in this pedagogical model.
    if(!["MX","TXT"].includes(record.type)&&c.dnsZone.records.filter(r=>r.name.toLowerCase()===name&&r.type===record.type).length>1)return false;
  }
  return ![...cnames].some(name=>ordinary.has(name));
}

// États pédagogiques explicites d'AD DS et SMB : aucun service n'est supposé actif.
// Les clés sont l'identité du service ; la configuration demeure sur la machine réseau.
const applicationServiceNames=new Set(["ad-ds","smb","http","https","smtp","pop3","imap","m365"]);
const validApplicationServices=value=>value===undefined || (isObj(value)&&
 Object.entries(value).every(([name,enabled])=>applicationServiceNames.has(name)&&typeof enabled==="boolean"));

function checkScenario(s) {
  if (!isObj(s) || s.format!=="r2d3-scenario" || s.schemaVersion!==1 ||
      typeof s.scenarioId!=="string" || !s.scenarioId ||
      typeof s.scenarioVersion!=="string" || !s.scenarioVersion ||
      !Array.isArray(s.objects) || !Array.isArray(s.links) || !isObj(s.capabilities))
    throw new Error("Scénario R2D3 V1 incompatible");
  const ids=new Set(), ports=new Set(), occupied=new Set();
  for (const o of s.objects) {
    if (!o.id || ids.has(o.id) || !Array.isArray(o.ports) || !isObj(o.config)) throw new Error("Objet ou identifiant invalide");
    ids.add(o.id);
    if(o.config.networkOptions!==undefined && !validNetworkOptions(o.config.networkOptions)) throw new Error("Paramètres réseau invalides");
    if(o.config.ipv4!==undefined && !validIpv4(o.config.ipv4))throw new Error("Configuration IPv4 invalide");
    if(!validDnsConfig(o.config))throw new Error("Configuration DNS invalide");
    if(!validApplicationServices(o.config.applicationServices))throw new Error("Services applicatifs invalides");
    if((o.config.dhcpPool!==undefined || o.config.dhcpPools!==undefined) && (!validPools(o.config) || typeof o.config.dhcpEnabled!=="boolean"))
      throw new Error("Serveur DHCP invalide");
    for (const p of o.ports) {
      const key=o.id+":"+p.id;
      if (!p.id || ports.has(key)) throw new Error("Port invalide");
      ports.add(key);
    }
  }
  const linkIds=new Set();
  for(const l of s.links) {
    if(!l.id || linkIds.has(l.id) || !Array.isArray(l.endpoints) || l.endpoints.length!==2 || typeof l.connected!=="boolean")
      throw new Error("Liaison invalide");
    linkIds.add(l.id);
    for(const e of l.endpoints) {
      const key=e.objectId+":"+e.portId;
      if(!ports.has(key) || occupied.has(key)) throw new Error("Raccordement impossible");
      occupied.add(key);
    }
  }
}
function initialState(s) {
  return {
    format:"r2d3-state", schemaVersion:1,
    scenario:{scenarioId:s.scenarioId,scenarioVersion:s.scenarioVersion},
    revision:0,
    objectsById:Object.fromEntries(s.objects.map(o=>[o.id,clone(o)])),
    linksById:Object.fromEntries(s.links.map(l=>[l.id,clone(l)])),
    runtime:{}, domainState:{}, simulationClock:0, technicalEvidence:[]
  };
}
function validRestoredDnsState(state) {
  const domain=state.domainState;
  if(domain.dnsCaches!==undefined){
    if(!isObj(domain.dnsCaches))return false;
    for(const [clientId,cache] of Object.entries(domain.dnsCaches)){
      if(!state.objectsById[clientId]?.config.ipv4||!isObj(cache))return false;
      for(const [key,entry] of Object.entries(cache)){
        if(!isObj(entry)||typeof entry.name!=="string"||
           !validDnsName(entry.name)||!dnsTypes.includes(entry.recordType??"A")||
           key!==dnsTypedCacheKey(entry.name,entry.recordType??"A")||
           typeof entry.found!=="boolean"||
           !Number.isSafeInteger(entry.ttl)||entry.ttl<1||entry.ttl>86400||
           !Number.isSafeInteger(entry.expires)||entry.expires<0||
           !Array.isArray(entry.chain)||entry.chain.some(record=>!isObj(record)||!validDnsName(record.name)||!dnsTypes.includes(record.type)||typeof record.value!=="string"||!validDnsTtl(record.ttl)||
             (record.type==="A"&&ipv4ToInt(record.value)===null)||
             (record.type==="AAAA"&&!validIpv6(record.value))||
             (["CNAME","PTR"].includes(record.type)&&!validDnsName(record.value))||
             (record.type==="MX"&&(!validDnsName(record.value)||!Number.isInteger(record.priority))))||
           (entry.serverAddress!==undefined&&ipv4ToInt(entry.serverAddress)===null))return false;
        if(entry.found){
          if(entry.reason!==null||entry.chain.length===0)return false;
          if((entry.recordType??"A")==="A"&&
             (ipv4ToInt(entry.address)===null||entry.chain.at(-1).type!=="A"||entry.chain.at(-1).value!==entry.address))return false;
          if((entry.recordType??"A")!=="A"&&(!Array.isArray(entry.records)||entry.records.length===0))return false;
        }else if(entry.address!==null||!["name_not_found","name_outside_zone"].includes(entry.reason))return false;
      }
    }
  }
  if(domain.dnsLastResults!==undefined){
    if(!isObj(domain.dnsLastResults))return false;
    for(const [clientId,result] of Object.entries(domain.dnsLastResults)){
      if(!state.objectsById[clientId]?.config.ipv4||!isObj(result)||
         !["ok","unavailable"].includes(result.status)||typeof result.fromCache!=="boolean"||
         (result.found!==undefined&&typeof result.found!=="boolean")||
         (result.address!==undefined&&ipv4ToInt(result.address)===null)||
         (result.ttl!==undefined&&(!Number.isInteger(result.ttl)||result.ttl<0||result.ttl>86400))||
         (result.chain!==undefined&&(!Array.isArray(result.chain)||result.chain.some(record=>!isObj(record)))))return false;
    }
  }
  return true;
}
function validateState(s, state) {
  if (!isObj(state) || state.format!=="r2d3-state" || state.schemaVersion!==1 ||
      state.scenario?.scenarioId!==s.scenarioId || state.scenario?.scenarioVersion!==s.scenarioVersion ||
      !Number.isSafeInteger(state.revision) || state.revision<0 || !isObj(state.objectsById) ||
      !isObj(state.linksById) || !isObj(state.runtime) || !isObj(state.domainState) ||
      !Array.isArray(state.technicalEvidence) || !Number.isFinite(state.simulationClock))
    throw new Error("État exporté incompatible");
  if (Object.keys(state.objectsById).sort().join("|")!==s.objects.map(x=>x.id).sort().join("|") ||
      Object.keys(state.linksById).sort().join("|")!==s.links.map(x=>x.id).sort().join("|"))
    throw new Error("Inventaire incohérent");
  if(!validRestoredDnsState(state))throw new Error("Cache DNS restauré invalide");
  const arp=state.domainState.arpCaches;
  if(arp!==undefined&&(!isObj(arp)||Object.entries(arp).some(([id,entries])=>
    !state.objectsById[id]?.config.ipv4||!Array.isArray(entries)||
    entries.some(e=>!isObj(e)||ipv4ToInt(e.address)===null||!/^([0-9a-f]{2}-){5}[0-9a-f]{2}$/i.test(e.mac??"")||e.type!=="dynamique")||
    new Set(entries.map(e=>e.address)).size!==entries.length)))throw new Error("Cache ARP restauré invalide");
  const test={...s,objects:Object.values(state.objectsById),links:Object.values(state.linksById)};
  checkScenario(test);
  for(const o of Object.values(state.objectsById)){
    if(o.config.ipv4){
      const v=o.config.ipv4;
      if(!validIpv4(v))
        throw new Error("IPv4 restaurée invalide");
    }
  }
}
function makeEngine(scenario, existing, options={}) {
  const s=clone(scenario);
  checkScenario(s);
  let state=existing ? clone(existing) : initialState(s);
  if(existing) validateState(s,state);
  const listeners=new Set(), seenIds=new Set();
  function getSnapshot(){return clone(state);}
  function networkPing(sourceId,targetId,requestedAddress) {
    if(typeof options.observeIpReachability==="function"){
      const a=state.objectsById[sourceId],b=state.objectsById[targetId];
      if(!a||!b)return {status:"unknown",success:false,reason:"Objet inconnu"};
      const r=options.observeIpReachability({sourceId,targetId,sourceAssetId:a.assetId,targetAssetId:b.assetId,targetAddress:requestedAddress??b.config.ipv4?.address});
      return r&&["ok","unknown","unavailable"].includes(r.status)&&typeof r.success==="boolean"?r:{status:"unknown",success:false,reason:"Observation IP indisponible"};
    }
    if(requestedAddress!==undefined&&state.objectsById[targetId]?.config.ipv4?.address!==requestedAddress)
      return {status:"ok",success:false,reason:"Adresse IPv4 de destination non attribuée à cette interface"};
    return elementaryPing(sourceId,targetId);
  }
  function elementaryPing(sourceId,targetId) {
    const a=state.objectsById[sourceId], b=state.objectsById[targetId];
    if(!a || !b) return {status:"unknown",success:false,reason:"Objet inconnu"};
    if(!a.config.ipv4 || !b.config.ipv4) return {status:"unavailable",success:false,reason:"Interface IPv4 absente"};
    const av=a.config.ipv4, bv=b.config.ipv4;
    if(!av.address || !bv.address || av.prefix===null || bv.prefix===null)return {status:"ok",success:false,reason:"Adresse IPv4 non attribuée"};
    const physical=physicalPath(sourceId,targetId);
    if(!physical) return {status:"ok",success:false,reason:"Liaison physique interrompue"};
    const duplicates=ipv4Conflicts().filter(x=>x.ids.includes(sourceId)||x.ids.includes(targetId));
    if(duplicates.length)return {status:"ok",success:false,reason:"Conflit d'adresse IPv4 détecté, communication non fiable dans cette simulation",conflict:true};
    if(!sameSubnet(av.address,bv.address,av.prefix) || !sameSubnet(av.address,bv.address,bv.prefix))
      return {status:"ok",success:false,reason:"Adressage IPv4 incompatible sans routeur"};
    if(av.address===bv.address) return {status:"ok",success:false,reason:"Conflit d'adresse IPv4"};
    return {status:"ok",success:true,reason:"Réponse reçue",source:av.address,target:bv.address};
  }
  function physicalComponent(from,current=state) {
    const adjacent=new Map();
    for(const l of Object.values(current.linksById)){
      if(!l.connected)continue;
      const [x,y]=l.endpoints.map(e=>e.objectId);
      if(!adjacent.has(x))adjacent.set(x,[]);
      if(!adjacent.has(y))adjacent.set(y,[]);
      adjacent.get(x).push(y);adjacent.get(y).push(x);
    }
    const visited=new Set([from]),queue=[from];
    for(let i=0;i<queue.length;i++)for(const peer of adjacent.get(queue[i])??[]){
      if(!visited.has(peer)){visited.add(peer);queue.push(peer);}
    }
    return visited;
  }
  function physicalPath(from,to){return physicalComponent(from).has(to);}
  // Transport DHCP spécifique : ne modifie ni le graphe Ethernet ni le ping.
  function dhcpPath(clientId,serverId,poolId){
    if(typeof options.observeDhcpReachability==="function")
      return options.observeDhcpReachability({clientId,serverId,poolId})===true;
    return physicalPath(clientId,serverId);
  }
  function ipv4Conflicts() {
    const groups=new Map();
    for(const o of Object.values(state.objectsById)){
      const address=o.config.ipv4?.address;
      if(!address)continue;
      if(!groups.has(address))groups.set(address,[]);
      groups.get(address).push(o.id);
    }
    return [...groups.entries()].flatMap(([address,ids])=>{
      if(ids.length<2)return [];
      // Un doublon sur un segment isolé ne constitue pas un conflit visible.
      const remaining=new Set(ids),conflicts=[];
      while(remaining.size){
        const id=remaining.values().next().value;
        const domain=physicalComponent(id);
        const connected=[...remaining].filter(other=>domain.has(other));
        for(const member of connected)remaining.delete(member);
        if(connected.length>=2)conflicts.push({address,ids:connected});
      }
      return conflicts;
    });
  }
  function query(q){
    if(!isObj(q))return {status:"unavailable",reason:"Requête non prise en charge"};
    if(s.capabilities.network!==true)return {status:"unavailable",reason:"Capacité réseau désactivée"};
    if(q.type==="dhcp.pools" || q.type==="dhcp.leases"){
      const server=state.objectsById[q.serverId];
      if(!server || !isDhcpServer(server.config))return {status:"unavailable",reason:"Serveur DHCP inconnu"};
      const pools=dhcpPools(server.config);
      if(q.poolId!==undefined && !pools.some(p=>p.id===q.poolId))return {status:"unavailable",reason:"Plage DHCP inconnue"};
      if(q.type==="dhcp.pools")return {status:"ok",enabled:server.config.dhcpEnabled,pools:clone(q.poolId===undefined?pools:pools.filter(p=>p.id===q.poolId))};
      const leases=Object.values(state.objectsById).flatMap(client=>{
        const ip=client.config.ipv4,lease=ip?.lease;
        if(ip?.mode!=="dhcp" || !lease || lease.serverId!==server.id ||
           lease.expires<=state.simulationClock)return [];
        const poolId=lease.poolId??"default";
        if(q.poolId!==undefined && poolId!==q.poolId)return [];
        return [{clientId:client.id,mac:client.config.macAddress??null,address:ip.address,poolId,
          start:lease.start,expires:lease.expires}];
      });
      return {status:"ok",leases:clone(leases)};
    }
    if(q.type==="dns.cache"){
      const client=state.objectsById[q.sourceId];
      if(!client?.config.ipv4)return {status:"unavailable",reason:"Poste DNS inexistant"};
      return {status:"ok",entries:dnsCacheEntries(state,q.sourceId)};
    }
    if(q.type==="dns.lastResult"){
      if(!state.objectsById[q.sourceId]?.config.ipv4)return {status:"unavailable",reason:"Poste DNS inexistant"};
      return {status:"ok",result:clone(state.domainState.dnsLastResults?.[q.sourceId]??null)};
    }
    if(q.type==="dns.resolve"){
      const client=state.objectsById[q.sourceId],type=dnsRecordType(q.recordType),
        name=dnsQueryName(q.name,type);
      if(!client?.config.ipv4||!validDnsName(name)||!dnsTypes.includes(type))
        return {status:"unavailable",reason:"Client, nom ou type DNS invalide"};
      const configured=typeof options.effectiveDnsServers==="function"?options.effectiveDnsServers({sourceId:client.id,sourceAssetId:client.assetId,configured:clone(client.config.networkOptions?.dns??[]),name}):client.config.networkOptions?.dns??[];
      const serverIp=q.serverAddress??configured[0];
      if(!serverIp||!configured.includes(serverIp))return {status:"unavailable",reason:"Serveur DNS non configure sur le poste"};
      const resolved=options.resolveVpnEndpoint?.({sourceId:client.id,sourceAssetId:client.assetId,address:serverIp});
      if(resolved?.failure)return {status:"unavailable",reason:resolved.failure.reason??"Destination VPN indéterminée"};
      const endpoints=resolved?.targetId?[state.objectsById[resolved.targetId]].filter(Boolean):
        Object.values(state.objectsById).filter(o=>o.config.ipv4?.address===serverIp);
      const candidates=endpoints.flatMap(endpoint=>{
        const services=endpoint.config.dnsEnabled!==undefined?[endpoint]:
          endpoint.assetId?Object.values(state.objectsById).filter(o=>o.assetId===endpoint.assetId&&o.config.dnsZones!==undefined):[];
        return services.map(server=>({endpoint,server}));
      });
      // Pour les objets DNS logiques, vérifier la carte qui porte l'adresse,
      // non le service dépourvu de port. Ne pas confondre deux domaines isolés.
      const logical=candidates.some(c=>c.server.config.dnsZones!==undefined);
      const reachable=logical?candidates.filter(c=>networkPing(client.id,c.endpoint.id,serverIp).success):
        candidates.length>1&&typeof options.observeIpReachability!=="function"?candidates.filter(c=>physicalPath(client.id,c.endpoint.id)):candidates;
      if(reachable.length>1)return {status:"unavailable",reason:"Adresse DNS ambiguë"};
      const selected=reachable[0],server=selected?.server;
      if(!server||!server.config.dnsEnabled)return {status:"unavailable",reason:"Serveur DNS indisponible"};
      if(!networkPing(client.id,selected.endpoint.id,serverIp).success)return {status:"unavailable",reason:"Serveur DNS inaccessible"};
      const zones=server.config.dnsZones??[server.config.dnsZone];
      const matches=zones.filter(z=>name===z.domain.toLowerCase()||name.endsWith("."+z.domain.toLowerCase()))
        .sort((a,b)=>b.domain.length-a.domain.length);
      const reverse=type==="PTR"?zones.filter(z=>z.records.some(r=>r.type==="PTR"&&r.name.toLowerCase()===name)):[];
      if(!matches.length&&reverse.length>1)return {status:"unavailable",reason:"Enregistrement PTR ambigu"};
      const zone=server.config.dnsZone??matches[0]??reverse[0];
      if(!zone)return {status:"ok",found:false,reason:"name_outside_zone",serverId:server.id,serverAddress:serverIp,chain:[],ttl:60};
      const domain=zone.domain.toLowerCase();
      const inZone=name===domain||name.endsWith("."+domain)||(type==="PTR"&&name.endsWith(".in-addr.arpa"));
      if(!inZone)return {status:"ok",found:false,reason:"name_outside_zone",serverId:server.id,serverAddress:serverIp,chain:[],ttl:dnsTtl(zone.negativeTtl,60)};
      let current=name;const visited=new Set(),chain=[];
      while(true){
        if(visited.has(current))return {status:"ok",found:false,reason:"alias_loop",serverId:server.id,serverAddress:serverIp,chain};
        visited.add(current);
        const records=zone.records.filter(r=>r.name.toLowerCase()===current);
        const matching=records.filter(r=>r.type===type);
        if(matching.length){
          const ordered=type==="MX"?matching.slice().sort((a,b)=>a.priority-b.priority):matching;
          const resultRecords=ordered.map(r=>clone(r));
          const ttl=Math.min(...[...chain,...ordered].map(r=>dnsTtl(r.ttl)));
          return {status:"ok",found:true,...(type==="A"?{address:ordered[0].value}:{}),
            records:resultRecords,recordType:type,serverId:server.id,serverAddress:serverIp,
            chain:[...chain,...resultRecords],ttl};
        }
        const cname=records.find(r=>r.type==="CNAME");
        if(!cname||type==="PTR")return {status:"ok",found:false,reason:"name_not_found",serverId:server.id,serverAddress:serverIp,chain,ttl:dnsTtl(zone.negativeTtl,60)};
        chain.push({name:cname.name,type:cname.type,value:cname.value,ttl:dnsTtl(cname.ttl)});
        current=cname.value.toLowerCase();
      }
    }
    if(q.type==="network.arpTable"){
      const pc=state.objectsById[q.sourceId];
      if(!pc?.config.ipv4)return {status:"unavailable",reason:"Poste IPv4 inexistant"};
      return {status:"ok",entries:clone(state.domainState.arpCaches?.[q.sourceId]??[])};
    }
    if(q.type==="network.ipv4Conflicts")return {status:"ok",conflicts:ipv4Conflicts()};
    if(q.type==="network.pingAddress"){
      if(ipv4ToInt(q.address)===null)return {status:"unavailable",success:false,reason:"Adresse IPv4 invalide"};
      const source=state.objectsById[q.sourceId];
      const virtual=options.resolveVpnEndpoint?.({sourceId:q.sourceId,sourceAssetId:source?.assetId,address:q.address});
      if(virtual?.failure)return virtual.failure;
      if(virtual?.targetId)return networkPing(q.sourceId,virtual.targetId,q.address);
      const targets=Object.values(state.objectsById).filter(o=>o.config.ipv4?.address===q.address);
      if(!targets.length)return {status:"ok",success:false,reason:"Aucun équipement simulé ne possède cette adresse"};
      if(targets.length===1)return networkPing(q.sourceId,targets[0].id);
      // Dans le Core autonome, le domaine local détermine la destination.
      // Un doublon isolé n'est pas un conflit sur le réseau de la source.
      if(typeof options.observeIpReachability!=="function"){
        const domain=physicalComponent(q.sourceId);
        const local=targets.filter(o=>domain.has(o.id));
        if(local.length===1)return networkPing(q.sourceId,local[0].id);
        if(local.length>1)return {status:"ok",success:false,reason:"Conflit d'adresse IPv4 sur le réseau local",conflict:true};
        return {status:"ok",success:false,reason:"Destination inaccessible sur le réseau local"};
      }
      // Le coordinateur doit fournir une sélection explicite : ne pas sonder
      // plusieurs chemins routés ou VPN jusqu'à obtenir une réponse.
      return {status:"unavailable",success:false,reason:"Destination IPv4 non déterminée dans ce contexte"};
    }
    if(q.type==="network.applicationService"){
      if(!applicationServiceNames.has(q.service)||!state.objectsById[q.targetId])
        return {status:"unknown"};
      const value=state.objectsById[q.targetId].config.applicationServices?.[q.service];
      return {status:value===true?"available":value===false?"unavailable":"unknown"};
    }
    if(q.type==="network.applicationReachability"){
      if(!applicationServiceNames.has(q.service)||!state.objectsById[q.sourceId]||!state.objectsById[q.targetId])
        return {status:"unknown"};
      const probe=networkPing(q.sourceId,q.targetId,q.targetAddress);
      if(probe.status!=="ok")return {status:"unknown"};
      if(!probe.success)return {status:"unreachable"};
      const service=state.objectsById[q.targetId].config.applicationServices?.[q.service];
      return {status:service===true?"reachable":service===false?"unreachable":"unknown"};
    }
    if(q.type==="network.ping")return networkPing(q.sourceId,q.targetId);
    return {status:"unavailable",reason:"Requête non prise en charge"};
  }
  function apipaAddress(clientId, current) {
    // Conserver les attributions existantes, sans renuméroter les autres clients.
    const domain=typeof options.observeLinkLocalDomain==="function"?null:physicalComponent(clientId,current);
    const peers=Object.values(current.objectsById).filter(o=>{
      if(o.id===clientId)return false;
      const n=ipv4ToInt(o.config.ipv4?.address);
      if(n===null||n<apipaFirst||n>apipaLast)return false;
      // Un domaine inconnu n'est pas une preuve d'isolation.
      if(typeof options.observeLinkLocalDomain==="function")
        return options.observeLinkLocalDomain({sourceId:clientId,targetId:o.id})!==false;
      return domain.has(o.id);
    });
    const used=new Set(peers.map(o=>ipv4ToInt(o.config.ipv4?.address)));
    const ids=Object.values(current.objectsById).filter(o=>o.config.ipv4?.mode==="dhcp").map(o=>o.id).sort();
    return selectApipaAddress(used,current.objectsById[clientId]?.config.ipv4?.address,Math.max(0,ids.indexOf(clientId)));
  }
  // Seules les attributions DHCP encore valides sont connues du serveur.
  // Une IPv4 statique d'un autre equipement n'est pas une exclusion implicite.
  function leasedToOther(current, clientId, serverId, poolId, address) {
    return Object.values(current.objectsById).some(o=>{
      if(o.id===clientId || o.config.ipv4?.mode!=="dhcp")return false;
      const lease=o.config.ipv4.lease;
      return o.config.ipv4.address===address && lease &&
        lease.expires>current.simulationClock && lease.serverId===serverId;
    });
  }
  // Allocation commune à une demande explicite et à une nouvelle acquisition
  // à expiration. Les exclusions restent des intervalles, même sur un /8.
  function chooseDhcpAddress(current,client,server,pool,prior){
    const ip=client.config.ipv4;
    const reservations=pool.reservations??[];
    const ownReservation=reservations.find(r=>r.mac.toUpperCase()===client.config.macAddress?.toUpperCase());
    const blocked=(pool.exclusions??[]).map(exclusionInterval);
    const block=address=>{const n=ipv4ToInt(address);if(n!==null)blocked.push({lo:n,hi:n});};
    for(const r of reservations)if(r!==ownReservation)block(r.address);
    if(pool.gateway!=null)block(pool.gateway);
    for(const other of Object.values(current.objectsById)){
      const v=other.config.ipv4;
      if(other.id!==client.id&&v?.mode==="dhcp"&&v.lease?.serverId===server.id&&v.lease.expires>current.simulationClock)block(v.address);
    }
    const free=address=>dhcpAddressUsable(pool,address)&&!blocked.some(x=>{const n=ipv4ToInt(address);return n>=x.lo&&n<=x.hi;});
    if(ownReservation)return free(ownReservation.address)?ownReservation.address:null;
    if(prior&&ip.lease.serverId===server.id&&(ip.lease.poolId===undefined||ip.lease.poolId===pool.id)&&free(ip.address))return ip.address;
    const {lo,hi}=dhcpBounds(pool);
    let n=lo;
    for(const x of blocked.sort((a,b)=>a.lo-b.lo||a.hi-b.hi)){
      if(x.hi<n)continue;
      if(x.lo>n)break;
      n=x.hi+1;
    }
    return n<=hi?[24,16,8,0].map(k=>(n>>>k)&255).join("."):null;
  }
  function assignDhcp(current,client,server,pool,address){
    const ip=client.config.ipv4;
    ip.address=address;ip.prefix=pool.prefix;
    ip.lease={serverId:server.id,...(server.config.dhcpPools?{poolId:pool.id}:{}),start:current.simulationClock,expires:current.simulationClock+pool.leaseSeconds};
    client.config.networkOptions={gateway:pool.gateway??null,dns:[...(pool.dns??[])]};
  }
  function freshDhcp(current,client){
    const candidates=[];
    // L'assemblage connaît le domaine exact et l'unique plage candidate.
    // Les moteurs autonomes continuent d'utiliser leur preuve de transport.
    const observed=typeof options.observeDhcpAcquisition==="function"?options.observeDhcpAcquisition({clientId:client.id}):null;
    if(observed&&observed.status!=="ok")return {reason:"Attribution DHCP indéterminée"};
    for(const server of Object.values(current.objectsById)){
      if(!server.config.dhcpEnabled)continue;
      if(observed&&(!observed.enabled||observed.serverId!==server.id))continue;
      for(const pool of dhcpPools(server.config)){
        if(observed&&observed.poolId!==pool.id)continue;
        // Sans observation de domaine/plage, le transport physique autonome
        // ne distingue pas les VLAN. Conserver le sous-réseau du bail expiré.
        if(!observed&&!sameSubnet(client.config.ipv4.address,pool.start,pool.prefix))continue;
        if(dhcpPath(client.id,server.id,server.config.dhcpPools?pool.id:undefined))candidates.push({server,pool});
      }
    }
    if(candidates.length!==1)return {reason:candidates.length?"Attribution DHCP indéterminée":null};
    const {server,pool}=candidates[0],address=chooseDhcpAddress(current,client,server,pool,false);
    return address?{server,pool,address}:{reason:"Plage DHCP épuisée"};
  }
  function dispatch(c) {
    if(!isObj(c) || c.commandVersion!==1 || typeof c.id!=="string" || !c.id ||
       typeof c.type!=="string" || typeof c.targetId!=="string" || !isObj(c.params))
      return fail("invalid_command","Commande invalide");
    if(seenIds.has(c.id))return {status:"rejected",code:"duplicate_command",revision:state.revision};
    if(c.expectedRevision!==undefined && c.expectedRevision!==state.revision)
      return fail("revision_conflict","Révision obsolète");
    if(s.capabilities.network!==true)return fail("capability_unavailable","Réseau désactivé");
    const next=clone(state);
    if(c.type==="dns.clientResolve"){
      const client=next.objectsById[c.targetId],name=dnsQueryName(c.params.name,dnsRecordType(c.params.recordType)),
        recordType=dnsRecordType(c.params.recordType);
      if(!client?.config.ipv4||!validDnsName(name)||!dnsTypes.includes(recordType))
        return fail("invalid_dns_request","Poste, nom ou type DNS invalide");
      if(!isObj(next.domainState.dnsCaches))next.domainState.dnsCaches={};
      if(!isObj(next.domainState.dnsCaches[c.targetId]))next.domainState.dnsCaches[c.targetId]={};
      if(!isObj(next.domainState.dnsLastResults))next.domainState.dnsLastResults={};
      const cache=next.domainState.dnsCaches[c.targetId],key=dnsTypedCacheKey(name,recordType);
      const saved=cache[key],valid=saved&&saved.expires>next.simulationClock;
      if(saved&&!valid)delete cache[key];
      let outcome;
      if(valid){
        outcome={status:"ok",found:saved.found,address:saved.address??undefined,records:clone(saved.records??[]),
          recordType,reason:saved.reason??undefined,chain:clone(saved.chain),
          serverAddress:saved.serverAddress,ttl:saved.expires-next.simulationClock,fromCache:true};
      }else{
        const raw=query({type:"dns.resolve",sourceId:c.targetId,name,recordType});
        outcome={...raw,fromCache:false};
        if(raw.status==="ok"&&(raw.found||["name_not_found","name_outside_zone"].includes(raw.reason))){
          const ttl=raw.ttl;
          cache[key]={name,...(recordType!=="A"?{recordType}:{}),found:raw.found,address:raw.address??null,
            records:clone(raw.records??[]),reason:raw.reason??null,chain:clone(raw.chain),
            serverAddress:raw.serverAddress,expires:next.simulationClock+ttl,ttl};
        }
      }
      next.domainState.dnsLastResults[c.targetId]=outcome;
    }else if(c.type==="dns.flushCache"){
      if(!next.objectsById[c.targetId]?.config.ipv4)return fail("invalid_dns_client","Poste DNS inexistant");
      if(!isObj(next.domainState.dnsCaches))next.domainState.dnsCaches={};
      next.domainState.dnsCaches[c.targetId]={};
    }else if(c.type==="network.setIPv4"){
      const o=next.objectsById[c.targetId], p=c.params;
      if(!o || !o.config.ipv4 || !o.ports.some(port=>port.id===p.interfaceId))
        return fail("unsupported_target","Interface inexistante");
      if(p.mode!=="static" || ipv4ToInt(p.address)===null ||
         !Number.isInteger(p.prefix) || p.prefix<1 || p.prefix>30)
        return fail("invalid_ipv4","Adresse IPv4 ou préfixe impossible");
      o.config.ipv4={mode:"static",address:p.address,prefix:p.prefix,interfaceId:p.interfaceId};
    }else if(c.type==="dhcp.setServerEnabled"){
      const o=next.objectsById[c.targetId];
      if(!o || !isDhcpServer(o.config) || typeof c.params.enabled!=="boolean")
        return fail("invalid_dhcp_server","Serveur DHCP ou état invalide");
      o.config.dhcpEnabled=c.params.enabled;
    }else if(c.type==="dhcp.configurePool"){
      const o=next.objectsById[c.targetId];
      if(!o?.config.dhcpPool)return fail("invalid_dhcp_server","Serveur DHCP inexistant");
      const pool={...o.config.dhcpPool,...c.params};
      if(!validDhcpPool(pool))return fail("invalid_dhcp_pool","Plage, exclusions ou réservations invalides");
      o.config.dhcpPool=pool;
    }else if(["dhcp.addPool","dhcp.updatePool","dhcp.removePool"].includes(c.type)){
      const server=next.objectsById[c.targetId],p=c.params;
      if(!server || !Array.isArray(server.config.dhcpPools))return fail("invalid_dhcp_server","Serveur multi-plage inexistant");
      const pools=server.config.dhcpPools;
      if(c.type==="dhcp.addPool"){
        if(!isObj(p.pool)||typeof p.pool.id!=="string")return fail("invalid_dhcp_pool","Nouvelle plage invalide");
        pools.push(clone(p.pool));
      }else{
        const index=pools.findIndex(pool=>pool.id===p.poolId);
        if(index<0)return fail("invalid_dhcp_pool","Plage inconnue");
        if(c.type==="dhcp.removePool"){
          pools.splice(index,1);
        }else{
          if(!isObj(p.changes)||p.changes.id!==undefined)return fail("invalid_dhcp_pool","Modification invalide");
          pools[index]={...pools[index],...p.changes};
        }
      }
      if(!validPools(server.config))return fail("invalid_dhcp_pool","Plages DHCP invalides");
    }else if(c.type==="dhcp.advanceTime" || c.type==="simulation.advanceTime"){
      // Horloge commune. L'ancienne commande DHCP reste compatible.
      const seconds=c.params.seconds;
      if(c.type==="dhcp.advanceTime" && !isDhcpServer(next.objectsById[c.targetId]?.config))
        return fail("invalid_time_step","Serveur DHCP inconnu");
      if(c.type==="simulation.advanceTime" && c.targetId!=="simulation-clock")
        return fail("invalid_time_target","Horloge de simulation inconnue");
      if(!Number.isSafeInteger(seconds) || seconds<1 || seconds>604800 ||
         !Number.isSafeInteger(next.simulationClock+seconds))
        return fail("invalid_time_step","Progression temporelle invalide");
      const until=next.simulationClock+seconds;
      // Traiter toutes les échéances dans l'ordre temporel. Deux clients
      // expirant au même instant ne doivent jamais reprendre le même bail.
      const queue=[];
      const schedule=(client,order,after,cycles=0)=>{
        const lease=client.config.ipv4.lease;if(!lease)return;
        const duration=lease.expires-lease.start;
        const stages=[
          {at:lease.start+Math.floor(duration/2),phase:"t1"},
          {at:lease.start+Math.floor(duration*0.875),phase:"t2"},
          {at:lease.expires,phase:"expiry"}
        ];
        const event=stages.find(x=>x.at>after&&x.at<=until);
        if(!event)return;
        const item={...event,client,order,cycles};
        let lo=0,hi=queue.length;
        while(lo<hi){const mid=(lo+hi)>>1,x=queue[mid];if(x.at<item.at||x.at===item.at&&x.order<=item.order)lo=mid+1;else hi=mid;}
        queue.splice(lo,0,item);
      };
      for(const [order,client] of Object.values(next.objectsById).entries())
        if(client.config.ipv4?.mode==="dhcp"&&client.config.ipv4.lease)schedule(client,order,next.simulationClock);
      while(queue.length){
        const {at,phase,client,order,cycles}=queue.shift();
        if(cycles>=30000)return fail("time_step_too_large","Progression trop importante pour ces baux");
        next.simulationClock=at;
        const ip=client.config.ipv4,currentLease=ip.lease;
        if(phase==="expiry"){
          // L'ancien bail est échu. Une seule autorité réellement éligible
          // peut maintenant attribuer un nouveau bail ; sinon aucun bail fictif.
          const fresh=freshDhcp(next,client);
          if(fresh.address){
            assignDhcp(next,client,fresh.server,fresh.pool,fresh.address);
            next.runtime[client.id]={dhcpStatus:"lease",dhcpLeasePhase:"reacquired-expiry",dhcpEventAt:at};
            schedule(client,order,at,cycles+1);
          }else{
            ip.address=apipaAddress(client.id,next);ip.prefix=ip.address===null?null:16;ip.lease=null;
            client.config.networkOptions={gateway:null,dns:[]};
            next.runtime[client.id]={dhcpStatus:ip.address===null?"apipa-exhausted":"apipa",dhcpLeasePhase:ip.address===null?"expired-apipa-exhausted":"expired-apipa",dhcpEventAt:at,...(fresh.reason?{error:fresh.reason}:{})};
          }
          continue;
        }
        const server=next.objectsById[currentLease.serverId];
        let renewed=false;
        if(server?.config.dhcpEnabled&&dhcpPath(client.id,server.id,currentLease.poolId)){
          const pool=selectedPool(server.config,currentLease.poolId);
          const reservations=pool?.reservations??[];
          const mac=client.config.macAddress?.toUpperCase();
          const ownReservation=reservations.find(r=>r.mac.toUpperCase()===mac);
          const reservedOther=reservations.some(r=>r.address===ip.address&&r.mac.toUpperCase()!==mac);
          const occupiedOther=leasedToOther(next,client.id,server.id,currentLease.poolId,ip.address);
          if(pool&&dhcpAddressUsable(pool,ip.address)&&!dhcpExcluded(pool.exclusions,ip.address)&&!reservedOther&&!occupiedOther&&(!ownReservation||ownReservation.address===ip.address)){
            assignDhcp(next,client,server,pool,ip.address);
            next.runtime[client.id]={dhcpStatus:"lease",dhcpLeasePhase:"renewed-"+phase,dhcpEventAt:at};
            renewed=true;
          }
        }
        if(!renewed)next.runtime[client.id]={dhcpStatus:"lease-retained",dhcpLeasePhase:phase+"-failed",dhcpEventAt:at};
        schedule(client,order,at,cycles+1);
      }
      next.simulationClock=until;
    }else if(c.type==="dhcp.release"){
      const client=next.objectsById[c.targetId], ip=client?.config.ipv4;
      if(!ip || ip.mode!=="dhcp")return fail("not_dhcp_client","Client DHCP inexistant");
      ip.address=null;
      ip.prefix=null;
      ip.lease=null;
      client.config.networkOptions={gateway:null,dns:[]};
      next.runtime[c.targetId]={dhcpStatus:"released"};
    }else if(c.type==="dhcp.request"){
      const client=next.objectsById[c.targetId], ip=client?.config.ipv4;
      if(!ip || ip.mode!=="dhcp")return fail("not_dhcp_client","Client DHCP inexistant");
      const prior=ip.lease!==null && ip.lease.expires>next.simulationClock;
      const candidates=c.params.serverId?[next.objectsById[c.params.serverId]]:Object.values(next.objectsById);
      const eligible=candidates.filter(o=>o&&dhcpPools(o.config).length && o.config.dhcpEnabled && dhcpPath(c.targetId,o.id,c.params.poolId));
      if(eligible.length>1)return fail("dhcp_authority_ambiguous","Plusieurs serveurs DHCP candidats : attribution indéterminée");
      const server=eligible[0];
      if(server && c.params.poolId===undefined && dhcpPools(server.config).length>1)
        return fail("dhcp_pool_required","Choisir la plage explicitement avant simulation VLAN");
      if(server){
        const pool=selectedPool(server.config,c.params.poolId);
        if(!pool)return fail("invalid_dhcp_pool","Plage DHCP inconnue");
        const chosen=chooseDhcpAddress(next,client,server,pool,prior);
        if(chosen){
          assignDhcp(next,client,server,pool,chosen);
          next.runtime[c.targetId]={dhcpStatus:"lease"};
        }else if(prior){
          next.runtime[c.targetId]={dhcpStatus:"lease-retained",error:"Plage DHCP épuisée"};
        }else{
          ip.address=apipaAddress(c.targetId,next);ip.prefix=ip.address===null?null:16;ip.lease=null;
          client.config.networkOptions={gateway:null,dns:[]};
          next.runtime[c.targetId]={dhcpStatus:ip.address===null?"apipa-exhausted":"apipa",error:"Plage DHCP épuisée"};
        }
      }else if(prior){
        next.runtime[c.targetId]={dhcpStatus:"lease-retained",error:"Serveur DHCP inaccessible"};
      }else{
        ip.address=apipaAddress(c.targetId,next);ip.prefix=ip.address===null?null:16;ip.lease=null;
        client.config.networkOptions={gateway:null,dns:[]};
        next.runtime[c.targetId]={dhcpStatus:ip.address===null?"apipa-exhausted":"apipa",error:"Serveur DHCP inaccessible"};
      }
    }else if(c.type==="dns.setNegativeTtl"){
      const server=next.objectsById[c.targetId],ttl=c.params.negativeTtl;
      if(!server?.config.dnsZone || !Number.isInteger(ttl) || ttl<1 || ttl>86400)
        return fail("invalid_dns_ttl","TTL négatif invalide");
      server.config.dnsZone.negativeTtl=ttl;
    }else if(c.type==="dns.setServerEnabled"){
      const server=next.objectsById[c.targetId];
      if(!server || server.config.dnsZone===undefined || typeof c.params.enabled!=="boolean")
        return fail("invalid_dns_server","Serveur DNS ou etat invalide");
      server.config.dnsEnabled=c.params.enabled;
    }else if(c.type==="dns.upsertRecord"){
      const server=next.objectsById[c.targetId],record=c.params.record;
      if(!server || server.config.dnsZone===undefined || !isObj(record))
        return fail("invalid_dns_record","Enregistrement DNS invalide");
      const records=server.config.dnsZone.records;
      const name=String(record.name??"").toLowerCase();
      const isMulti=["MX","TXT"].includes(record.type);
      const index=records.findIndex(r=>r.name.toLowerCase()===name&&r.type===record.type&&
        (!isMulti||(r.value===record.value&&(r.priority??null)===(record.priority??null))));
      if(index<0)records.push(clone(record));else records[index]=clone(record);
      if(!validDnsConfig(server.config))return fail("invalid_dns_record","Enregistrement DNS invalide");
    }else if(c.type==="dns.removeRecord"){
      const server=next.objectsById[c.targetId];
      if(!server || server.config.dnsZone===undefined || !validDnsName(c.params.name))
        return fail("invalid_dns_record","Enregistrement DNS invalide");
      const records=server.config.dnsZone.records;
      const index=records.findIndex(r=>r.name.toLowerCase()===c.params.name.toLowerCase()&&
        (c.params.recordType===undefined||r.type===c.params.recordType)&&
        (c.params.value===undefined||r.value===c.params.value));
      if(index<0)return fail("dns_record_not_found","Enregistrement DNS inconnu");
      records.splice(index,1);
    }else if(c.type==="network.arpClear"){
      if(!next.objectsById[c.targetId]?.config.ipv4)return fail("invalid_arp_client","Poste IPv4 inexistant");
      if(!isObj(next.domainState.arpCaches))next.domainState.arpCaches={};
      next.domainState.arpCaches[c.targetId]=[];
    }else if(c.type==="network.arpLearn"){
      const client=next.objectsById[c.targetId], peer=next.objectsById[c.params.peerId];
      if(!client?.config.ipv4?.address||!peer||client.id===peer.id)
        return fail("invalid_arp_peer","Équipement ou adresse MAC incompatible");
      const hop=typeof options.observeArpNextHop==="function"
        ?options.observeArpNextHop({sourceId:client.id,targetId:peer.id})
        :peer.config.ipv4?.address&&elementaryPing(client.id,peer.id).success
          ?{address:peer.config.ipv4.address,mac:peer.config.macAddress}:null;
      if(!hop||ipv4ToInt(hop.address)===null||!/^([0-9a-f]{2}-){5}[0-9a-f]{2}$/i.test(hop.mac??""))
        return fail("arp_unreachable","Résolution ARP non confirmée sur ce réseau");
      if(!isObj(next.domainState.arpCaches))next.domainState.arpCaches={};
      const entries=next.domainState.arpCaches[c.targetId]??[];
      next.domainState.arpCaches[c.targetId]=[...entries.filter(e=>e.address!==hop.address),
        {address:hop.address,mac:hop.mac.toLowerCase(),type:"dynamique"}];
    }else if(c.type==="network.setNetworkOptions"){
      const o=next.objectsById[c.targetId], p=c.params;
      if(!o || !o.config.ipv4)return fail("unsupported_target","Équipement IPv4 inexistant");
      if(!validNetworkOptions(p))return fail("invalid_network_options","Passerelle ou DNS invalides");
      o.config.networkOptions={gateway:p.gateway,dns:[...p.dns]};
    }else if(c.type==="network.setApplicationService"){
      const o=next.objectsById[c.targetId],p=c.params;
      if(!o||!o.config.ipv4)return fail("unsupported_target","Machine réseau inexistante");
      if(!applicationServiceNames.has(p.service)||typeof p.enabled!=="boolean")
        return fail("invalid_application_service","Service ou état invalide");
      o.config.applicationServices={...(o.config.applicationServices??{}),[p.service]:p.enabled};
    }else if(c.type==="network.setLinkConnected"){
      const l=next.linksById[c.targetId];
      if(!l || typeof c.params.connected!=="boolean")
        return fail("invalid_link","Câble inconnu ou état impossible");
      l.connected=c.params.connected;
    }else{return fail("unsupported_command","Commande non reconnue");}
    next.revision++;
    state=next; seenIds.add(c.id);
    for(const listener of [...listeners]){try{listener(state.revision);}catch(_){/* Une vue défaillante n'interrompt pas le moteur. */}}
    return {status:"applied",revision:state.revision,changes:[c.targetId],effects:["network-recomputed"],
      ...(c.type==="dns.clientResolve"?{dnsResult:clone(state.domainState.dnsLastResults[c.targetId])}:{})};
  }
  function subscribe(listener){
    if(typeof listener!=="function")throw new TypeError("Abonné invalide");
    listeners.add(listener);return ()=>listeners.delete(listener);
  }
  function exportState(){return getSnapshot();}
  return {getSnapshot,dispatch,query,subscribe,exportState};
}
export function createEngine(scenario,options={}){return makeEngine(scenario,undefined,options);}
export function restoreEngine(scenario,savedState,options={}){return makeEngine(scenario,savedState,options);}
