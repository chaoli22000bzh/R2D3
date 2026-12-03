/* A2.4.1 : observation bornée du domaine Ethernet simple, par port.
 * Réutilise la continuité historique. Aucun état de service ni routage.
 * Les frontières actives et les boucles attendent A2.4.2/3.
 */
import {ethernetPortReachable} from "./ethernet-switching-v1.js?v=1.3.0";
import {createEngine} from "./r2d3-core.js?v=1.3.0";

const unknown=reason=>({status:"unavailable",success:false,reason});
const blocked=reason=>({status:"ok",success:false,reason});
const active=a=>!!a.boxConfig||a.networkCapabilities?.some(c=>/vlan|router|routing|wifi-ap|box|stp/i.test(c));
const simple=a=>a.networkCapabilities?.includes("ethernet-switching")&&!active(a);
export function observeAssemblyEthernet(registry,source,target){
 if(!source||!target||source.medium!=="ethernet-rj45"||target.medium!=="ethernet-rj45"||
    source.configurationDeferred||target.configurationDeferred||source.objectId===target.objectId)
  return unknown("Interfaces Ethernet clientes explicites requises");
 const a=registry.getAsset(source.assetId),b=registry.getAsset(target.assetId);
 if(!a||!b)return unknown("Équipement introuvable");
 if(a.status!=="En service"||b.status!=="En service")return blocked("Équipement hors service");
 const endpoints=[source,target].map(m=>registry.listAssetNetworkInterfaces(m.assetId).find(p=>p.id===m.portId));
 if(endpoints.some(p=>!p?.ipv4))return unknown("Configuration IPv4 absente");
 if(endpoints.some(p=>!p.ipv4.address))return blocked("Adresse IPv4 non attribuée");
 // Frontières et boucles : examiner uniquement les composants effectivement
 // reliés à chacun des deux ports, sans traverser les équipements clients.
 const assets=registry.listAssets();
 const component=port=>assets.filter(x=>x.ports.some(p=>p.type==="ethernet-rj45"&&
  ethernetPortReachable(registry,port,p.id)));
 const ca=component(source.portId),cb=component(target.portId);
 if([...ca,...cb].some(active))return unknown("Infrastructure active non encore raccordée");
 // Une boucle de switchs simples est hors de cette première tranche.
 // Les segments passifs servent à compter les arêtes entre commutateurs,
 // y compris les boucles locales et les chemins via prises/panneaux.
 for(const group of [ca,cb]){
  const switches=group.filter(x=>simple(x)&&x.status==="En service");
  const parent=new Map(switches.map(x=>[x.id,x.id]));
  const root=id=>{while(parent.get(id)!==id)id=parent.get(id);return id;};
  const ports=switches.flatMap(x=>x.ports.filter(p=>p.type==="ethernet-rj45").map(p=>({assetId:x.id,portId:p.id})));
  for(let i=0;i<ports.length;i++)for(let j=i+1;j<ports.length;j++){
   const x=ports[i],y=ports[j];
   if(!registry.explorePhysicalPath(x.portId,y.portId).connected)continue;
   const r=root(x.assetId),s=root(y.assetId);
   if(r===s)return unknown("Boucle Ethernet à évaluer en A2.4.2");
   parent.set(r,s);
  }
 }
 const connected=ethernetPortReachable(registry,source.portId,target.portId);
 if(!connected)return blocked("Liaison Ethernet interrompue");
 // Un scénario de lecture éphémère ne possède ni bail, ni cache ni horloge
 // métier. Le Core contrôle les masques et les conflits des deux interfaces.
 const objects=[source,target].map((m,i)=>({id:m.objectId,kind:"network-interface",name:m.objectId,
  ports:[{id:m.portId,type:"rj45"}],config:{ipv4:{mode:"static",interfaceId:m.portId,
   address:endpoints[i].ipv4.address,prefix:endpoints[i].ipv4.prefix}}}));
 const scenario={format:"r2d3-scenario",schemaVersion:1,scenarioId:"assembly-ethernet-observation",
  scenarioVersion:"1",capabilities:{network:true},objects,links:[{id:"derived-ethernet-path",connected:true,
   endpoints:objects.map(o=>({objectId:o.id,portId:o.ports[0].id}))}]};
 try{return createEngine(scenario).query({type:"network.ping",sourceId:source.objectId,targetId:target.objectId});}
 catch{return unknown("Adressage IPv4 non pris en charge");}
}
