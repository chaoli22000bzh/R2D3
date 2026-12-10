// Photo Users U10 : WebP statique, portable, sans accès réseau.
export const PHOTO_MAX_DIM=256, PHOTO_MAX_BYTES=30*1024;
const invalid=()=>{throw Error("Photo invalide : WebP statique de 256 pixels et 30 Kio maximum.")};
export function validateUsersPhoto(value){
 if(value===undefined||value===null)return null;
 const prefix="data:image/webp;base64,";
 if(typeof value!=="string"||!value.startsWith(prefix)||value.length>prefix.length+4*Math.ceil(PHOTO_MAX_BYTES/3))return invalid();
 const encoded=value.slice(prefix.length);
 if(!/^(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?$/.test(encoded))return invalid();
 let bytes;try{bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0))}catch{return invalid()}
 if(bytes.length<30||bytes.length>PHOTO_MAX_BYTES||btoa(String.fromCharCode(...bytes))!==encoded)return invalid();
 const v=new DataView(bytes.buffer),tag=i=>String.fromCharCode(...bytes.subarray(i,i+4));
 if(tag(0)!=="RIFF"||tag(8)!=="WEBP"||v.getUint32(4,true)!==bytes.length-8)return invalid();
 let image=0,w=0,h=0,extended=null;
 for(let i=12;i<bytes.length;){
  if(i+8>bytes.length)return invalid();
  const type=tag(i),n=v.getUint32(i+4,true),p=i+8,end=p+n;
  if(end+(n%2)>bytes.length)return invalid();
  if(type==="VP8X"){
   if(i!==12||n!==10||(bytes[p]&2))return invalid();
   const u24=j=>bytes[j]+256*bytes[j+1]+65536*bytes[j+2];
   extended=[1+u24(p+4),1+u24(p+7)];
  }else if(type==="VP8 "){
   if(++image!==1||n<10||(bytes[p]&1)||bytes[p+3]!==157||bytes[p+4]!==1||bytes[p+5]!==42)return invalid();
   w=v.getUint16(p+6,true)&16383;h=v.getUint16(p+8,true)&16383;
  }else if(type==="VP8L"){
   if(++image!==1||n<5||bytes[p]!==47)return invalid();
   const bits=v.getUint32(p+1,true);if(bits>>>29)return invalid();
   w=1+(bits&16383);h=1+((bits>>>14)&16383);
  }else if(type==="ICCP"){
   // Chromium joint un profil colorimétrique sRGB au WebP produit par Canvas.
   if(!extended||image||n<128||tag(p+36)!=="acsp"||v.getUint32(p,false)!==n)return invalid();
  }else if(type!=="ALPH")return invalid();
  i=end+n%2;
 }
 if(image!==1||!w||!h||w>PHOTO_MAX_DIM||h>PHOTO_MAX_DIM||extended&&(extended[0]!==w||extended[1]!==h))return invalid();
 return value;
}
export async function compressUsersPhoto(file,doc=document){
 if(!file||file.size>20*1024*1024||!file.size)throw Error("Choisir une image JPEG, PNG ou WebP de 20 Mio maximum.");
 const head=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const jpeg=head[0]===255&&head[1]===216&&head[2]===255;
 const png=[137,80,78,71,13,10,26,10].every((b,i)=>head[i]===b);
 const webp=String.fromCharCode(...head.slice(0,4))==="RIFF"&&String.fromCharCode(...head.slice(8,12))==="WEBP";
 if(!jpeg&&!png&&!webp)throw Error("Format non pris en charge : JPEG, PNG ou WebP uniquement.");
 let bitmap;
 try{
  bitmap=await createImageBitmap(file);
  if(!bitmap.width||!bitmap.height||bitmap.width*bitmap.height>40_000_000)throw Error("Image trop grande (40 mégapixels maximum).");
  const canvas=doc.createElement("canvas"),ctx=canvas.getContext("2d");
  let max=PHOTO_MAX_DIM;
  for(;;){
   const ratio=Math.min(1,max/Math.max(bitmap.width,bitmap.height));
   canvas.width=Math.max(1,Math.round(bitmap.width*ratio));canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
   ctx.drawImage(bitmap,0,0,canvas.width,canvas.height);
   for(const quality of [.85,.72,.6,.48]){
    const data=canvas.toDataURL("image/webp",quality);
    if(!data.startsWith("data:image/webp;base64,"))throw Error("Compression WebP indisponible.");
    try{return validateUsersPhoto(data)}catch{}
   }
   if(max<=64)break;max=Math.max(64,Math.floor(max*.8));
  }
  throw Error("Impossible de compresser cette image.");
 }catch(e){throw Error("Import photo refusé : "+(e.message||"image illisible"))}
 finally{bitmap?.close()}
}
// La validation structurelle du Core est complétée par un décodage réel avant restauration navigateur.
export async function verifyUsersPhotoDecode(data){
 if(data==null)return;
 validateUsersPhoto(data);
 const bytes=Uint8Array.from(atob(data.split(",")[1]),c=>c.charCodeAt(0));
 let bitmap;
 try{bitmap=await createImageBitmap(new Blob([bytes],{type:"image/webp"}));if(bitmap.width>PHOTO_MAX_DIM||bitmap.height>PHOTO_MAX_DIM)throw Error("dimensions")}
 catch{throw Error("Photo WebP illisible dans la sauvegarde.")}
 finally{bitmap?.close()}
}
