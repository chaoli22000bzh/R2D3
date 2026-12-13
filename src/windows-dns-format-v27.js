/* Formatage historique C2-Lab/shared-ui/v1, sans moteur réseau. */
/* Sortie ipconfig /displaydns pour Windows en français.
 * Représentation des enregistrements du moteur, sans logique réseau ni horloge.
 * Le cache R2D3 conserve une réponse regroupée par nom ; les enregistrements A/CNAME
 * de la chaîne sont détaillés ici avec le TTL restant conservateur du groupe.
 */
const labelWidth=21;
const field=(label,value)=>"        "+label+" ".repeat(Math.max(0,labelWidth-label.length))+" : "+String(value);
const dotted=(label,value)=>"        "+label+" ".repeat(Math.max(0,labelWidth-label.length-1))+" : "+String(value);
function recordBlock(name,type,value,ttl){
 const lines=[
   "    "+name,
   "    ----------------------------------------",
   dotted("Nom d'enregistrement.",name),
   field("Type d'enregistrement",type),
   dotted("Durée de vie  . . . .",ttl),
   dotted("Longueur de données .",4),
   dotted("Section . . . . . . .","Réponse"),
   type===5?field("Enregistrement CNAME",value):field("Enregistrement (hôte)",value),
   ""
 ];
 return lines;
}
export function formatDisplayDns({entries=[],prompt="C:\\>"}={}){
 const lines=[prompt+"ipconfig /displaydns","","Configuration IP de Windows",""];
 if(!Array.isArray(entries))throw new TypeError("Liste du cache DNS invalide");
 const displayed=new Set();
 for(const item of entries){
   if(!item || typeof item.name!=="string")continue;
   const remaining=Math.max(0,Math.floor(item.remainingTtl??0));
   if(remaining===0)continue;
   if(item.found){
     const chain=Array.isArray(item.chain)?item.chain:[];
     const records=chain.length?chain:[{name:item.name,type:"A",value:item.address}];
     for(const record of records){
       const type=record.type==="CNAME"?5:record.type==="A"?1:null;
       if(type===null || typeof record.name!=="string" || typeof record.value!=="string")continue;
       const key=record.name.toLowerCase()+"|"+type+"|"+record.value.toLowerCase();
       if(displayed.has(key))continue;
       displayed.add(key);
       lines.push(...recordBlock(record.name,type,record.value,remaining));
     }
   }else{
     // Le format des erreurs mises en cache varie selon Windows et le type de réponse.
     // Ne pas inventer un enregistrement A/CNAME pour un nom inexistant.
     lines.push("    "+item.name,"    ----------------------------------------",
       dotted("Nom d'enregistrement.",item.name),
       field("Type d'enregistrement",0),
       dotted("Durée de vie  . . . .",remaining),
       dotted("Longueur de données .",0),
       dotted("Section . . . . . . .","Réponse"),
       "        Réponse négative",
       "");
   }
 }
 lines.push(prompt);
 return lines.join("\n");
}
export function formatFlushDns({prompt="C:\\>"}={}){
 return [prompt+"ipconfig /flushdns","","Configuration IP de Windows","",
  "Cache de résolution DNS vidé.","",prompt].join("\n");
}


/* nslookup Windows (fr-FR), presentation uniquement. Le moteur fournit le resultat DNS.
 * Premiere version : requete par nom, A et CNAME, un serveur local, sans PTR/TTL.
 */
const isText=value=>typeof value==="string" && value.length>0;
const rtrim=value=>String(value??"").trim();
function heading(serverName,serverAddress){
  return ["Serveur :  "+(isText(serverName)?serverName:"UnKnown"),
    "Address:  "+(serverAddress??""),""];
}
export function formatNslookup({name,result,serverName=null,prompt="C:\\>",authoritative=true}={}){
  const requested=rtrim(name),prefix=prompt+"nslookup "+requested;
  if(!result || typeof result!=="object")throw new TypeError("Résultat DNS manquant");
  const serverAddress=result.serverAddress??null;
  const lines=[prefix,""];
  if(result.status!=="ok"){
    // Ne pas inventer un nom de serveur. Aucun PTR n'est simule actuellement.
    if(serverAddress)lines.push(...heading(serverName,serverAddress));
    if(result.reason==="Serveur DNS non configure sur le poste")
      lines.push("*** Aucun serveur DNS n'est configuré.");
    else {
      lines.push("DNS request timed out.","    timeout was 2 seconds.","*** Request to "+(serverName??serverAddress??"UnKnown")+" timed-out");
    }
    return lines.join("\n");
  }
  lines.push(...heading(serverName,serverAddress));
  if(!authoritative)lines.push("Réponse ne faisant pas autorité :","");
  if(!result.found){
    if(result.reason==="name_not_found" || result.reason==="name_outside_zone")
      lines.push("*** "+(serverName??"UnKnown")+" ne parvient pas à trouver "+requested+" : Non-existent domain");
    else if(result.reason==="alias_loop")
      lines.push("*** "+(serverName??"UnKnown")+" ne parvient pas à trouver "+requested+" : Server failed");
    else lines.push("*** "+(serverName??"UnKnown")+" ne parvient pas à trouver "+requested+" : Server failed");
    return lines.join("\n");
  }
  const chain=Array.isArray(result.chain)?result.chain:[];
  const terminal=chain.findLast?.(entry=>entry.type==="A")??chain.filter(entry=>entry.type==="A").at(-1);
  const finalName=terminal?.name??requested,aliases=chain.filter(entry=>entry.type==="CNAME").map(entry=>entry.name);
  lines.push("Nom :    "+finalName,"Address:  "+result.address);
  if(aliases.length){
    lines.push("Aliases:  "+aliases[0]);
    for(const alias of aliases.slice(1))lines.push("          "+alias);
  }
  return lines.join("\n");
}

/**
 * Affichage des recherches DNS typées, sans requête réseau réelle.
 * L'ancien formatNslookup() demeure intact pour les scénarios A/CNAME.
 */
export function formatTypedNslookup({name,recordType="A",result,serverName=null}={}){
  const type=String(recordType).toUpperCase();
  if(type==="A")return formatNslookup({name,result,serverName});
  if(!result || typeof result!=="object")throw new TypeError("Résultat DNS manquant");
  const asked=String(name??"").trim();
  const lines=["C:\\>nslookup -type="+type+" "+asked,"",...heading(serverName,result.serverAddress??null)];
  if(result.status!=="ok"){
    lines.push("*** Échec de la requête DNS : "+(result.reason??"serveur inaccessible"));
    return lines.join("\n");
  }
  if(!result.found){
    lines.push("*** Aucun enregistrement "+type+" pour "+asked+".");
    return lines.join("\n");
  }
  for(const record of result.records??[]){
    if(type==="AAAA")lines.push(record.name+"   AAAA address = "+record.value);
    else if(type==="CNAME")lines.push(record.name+"   canonical name = "+record.value);
    else if(type==="MX")lines.push(record.name+"   mail exchanger = "+record.priority+" "+record.value);
    else if(type==="TXT")lines.push(record.name+"   text = \""+record.value+"\"");
    else if(type==="PTR")lines.push(record.name+"   name = "+record.value);
  }
  return lines.join("\n");
}
