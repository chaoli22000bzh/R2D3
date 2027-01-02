// Accessoires proposés à l'installation. La capacité seule ne prouve pas la référence.
const profiles=[{
 matches:a=>/^canon$/i.test(a.manufacturer?.trim())&&/^(?:imageRUNNER ADVANCE DX )?C3826i$/i.test(a.model?.trim()),
 options:[
  {key:"ba1",label:"DADF-BA1 · 100 feuilles",capacity:100},
  {key:"c1",label:"Single Pass DADF-C1 · 200 feuilles",capacity:200},
  {key:"none",label:"Sans chargeur · Vitre seule",capacity:0}
 ]
}];

function accessories(asset){
 return profiles.find(p=>p.matches(asset))?.options;
}

export function feederChoices(asset){
 const c=asset.scanner,options=accessories(asset);
 if(!options||!c)return null;
 const current=c.type==="À plat"||c.adfFeuilles===0?"Sans chargeur":
  c.adfFeuilles==null?"Non renseigné":c.adfFeuilles+" feuilles · modèle non renseigné";
 return [["","Conserver · "+current],...options.map(o=>[o.key,o.label])];
}

// La commande component.update conserve le schéma historique. Aucun remplacement
// implicite des anciens composants, y compris si leur capacité est atypique.
export function feederChange(asset,key){
 const option=accessories(asset)?.find(o=>o.key===key);
 if(!option||!asset.scanner)return null;
 const {format,resolution}=asset.scanner;
 return {format,resolution,type:option.capacity?"Mixte":"À plat",
  adfFeuilles:option.capacity,rectoVerso:option.capacity>0};
}
