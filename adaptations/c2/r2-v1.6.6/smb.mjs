// Le moteur notifie ses abonnés après mutation. Un abonné peut lancer
// une deuxième commande avant le retour de la première, même sur la même ACL.
function smbSegments(collect){
 let previous=collect(),failed=false;
 const rows=[],stack=[];
 function boundary(){
  if(failed)return;
  try{
   const next=collect(),index=stack.at(-1);
   for(const key of new Set([...previous.keys(),...next.keys()])){
    const x=previous.get(key),y=next.get(key);
    if(JSON.stringify(x)===JSON.stringify(y))continue;
    const {type,key:ref}=x??y;
    rows.push({type,ref,avant:x?.value??null,apres:y?.value??null,
     ...(index===undefined?{}:{effectIndex:index})});
    if(rows.length>96){failed=true;break;}
   }
   previous=next;
  }catch{failed=true;}
 }
 function finish(){
  boundary();
  const proof={v:1,rows};
  return failed||new TextEncoder().encode(JSON.stringify(proof)).length>8192?{v:1,limite:true}:proof;
 }
 finish.enter=index=>{boundary();stack.push(index);};
 finish.leave=()=>{boundary();stack.pop();};
 return finish;
}
