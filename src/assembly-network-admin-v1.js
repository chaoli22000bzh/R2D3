/* A2.4.6c : façade compatible avec les composants d'administration historiques.
 * Chaque écriture passe par le coordinateur ; aucune référence mutable au registre.
 * Les demandes DHCP de gestion passent par le Core persistant du coordinateur.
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
  usesExplicitInternet:()=>assembly.getSnapshot().registry.explicitInternet===true,
  getProfile:id=>query("profile.list").profiles.find(p=>p.id===id)??null,
  getAsset:assetId=>query("asset.get",{targetId:assetId}).asset??null,
  listAssetNetworkInterfaces:id=>{
   const state=query("network.snapshot").state;
   return (query("network.interfaces",{targetId:id}).interfaces??[]).map(port=>({
    ...port,lease:state.objectsById[id+"/interface/"+port.id]?.config.ipv4?.lease
   }));
  },
  listAssets:()=>query("asset.list").assets,
  listVpnTunnels:()=>query("network.vpn.tunnels").tunnels??[],
  listCables:()=>query("cable.list").cables,
  explorePhysicalPath:(fromPortId,toPortId)=>query("cable.path",{fromPortId,toPortId}),
  requestManagementDhcp:id=>{
   const r=assembly.dispatch({commandVersion:1,id:commandId(),type:"network.management.dhcp.request",targetId:id,params:{},expectedRevision:assembly.getSnapshot().revision});
   return r.status==="applied"?{...r.result,success:true,code:r.result.dhcpStatus,message:r.result.dhcpStatus==="apipa"?"Aucun bail DHCP : APIPA attribuée par le Core.":"Bail DHCP attribué par le Core."}:{success:false,code:r.code,message:r.message};
  },
  getBoxWanEffective:id=>query("network.box.wan",{targetId:id}).configuration??null,
  setBoxMode:(id,mode)=>dispatch(id,"setBoxMode",[mode]),
  setBoxLanConfig:(id,config)=>dispatch(id,"setBoxLanConfig",[config]),
  setBoxWanConfig:(id,config)=>dispatch(id,"setBoxWanConfig",[config]),
  setBoxWifiConfig:(id,config)=>dispatch(id,"setBoxWifiConfig",[config]),
  setBoxPatRules:(id,rules)=>dispatch(id,"setBoxPatRules",[rules]),
  updateAsset:(id,info)=>dispatch(id,"updateAsset",[info]),
  updateAssetVlanDefinition:(id,...args)=>dispatch(id,"updateAssetVlanDefinition",args),
  removeAssetVlanDefinition:(id,...args)=>dispatch(id,"removeAssetVlanDefinition",args)
 };
 for(const method of Object.keys(adminConfigMethods))registry[method]=(id,configuration)=>dispatch(id,method,[configuration]);
 return Object.freeze(registry);
}
