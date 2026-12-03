/* A2.4.6c : façade compatible avec les composants d'administration historiques.
 * Chaque écriture passe par le coordinateur ; aucune référence mutable au registre.
 * Le DHCP de gestion autonome n'est pas raccordé à l'autorité persistante : ne pas
 * accepter un bail produit par un moteur temporaire.
 */
export const adminConfigMethods=Object.freeze({"setAssetVlanConfig":"vlanConfig","setAssetRoutingConfig":"routingConfig","setAssetIpHelperConfig":"ipHelperConfig","setAssetDhcpServerConfig":"dhcpServerConfig","setAssetRouterConfig":"routerConfig","setAssetWifiConfig":"wifiConfig","setAssetManagementConfig":"managementConfig"});
export function createAssemblyAdminRegistry({assembly,commandId}){
 if(!assembly?.query||!assembly?.dispatch||typeof commandId!=="function")throw TypeError("Coordinateur ou identifiant de commande absent");
 const query=(type,params={})=>assembly.query({type,...params});
 const dispatch=(targetId,operation,args)=>{
  const response=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.admin.configure",targetId,params:{operation,args},expectedRevision:assembly.getSnapshot().revision});
  return response.status==="applied"?response.result:{success:false,code:response.code,message:response.message};
 };
 const registry={
  getAsset:assetId=>query("asset.get",{targetId:assetId}).asset??null,
  listAssets:()=>query("asset.list").assets,
  listCables:()=>query("cable.list").cables,
  explorePhysicalPath:(fromPortId,toPortId)=>query("cable.path",{fromPortId,toPortId}),
  updateAsset:(id,info)=>dispatch(id,"updateAsset",[info]),
  updateAssetVlanDefinition:(id,...args)=>dispatch(id,"updateAssetVlanDefinition",args),
  removeAssetVlanDefinition:(id,...args)=>dispatch(id,"removeAssetVlanDefinition",args)
 };
 for(const method of Object.keys(adminConfigMethods))registry[method]=(id,configuration)=>dispatch(id,method,[configuration]);
 return Object.freeze(registry);
}
