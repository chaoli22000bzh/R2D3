   // Un geste explicite, une preuve. Les rafraîchissements restent silencieux.
   let r,result
   const inspect=()=>{
    r=ask('access.evaluateSmb',{...args,operation:write?'write':'read'})
    result=!write&&r.success?ask('smb.folderBrowse',args):r
    return {success:result.success,code:result.code}
   }
   if(assembly.traceOperation){
    const request={type:'access.evaluateSmb',actorSessionId:client.id,
     params:{shareId:selected,operation:write?'write':'read'}}
    const outcome=assembly.traceOperation({source:'assembly',action:'identity.query',
     request:{params:{request}}},inspect)
    if(!result)r=result=outcome
   }else inspect()
