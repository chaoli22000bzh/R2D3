/* Lecteurs V2 : contenu local dans le registre, USB dans StorageCore V1. */
export function createVolumeExplorerStorage({registry,usbStorage}){
 const fail=code=>({success:false,code});
 const local=(assetId,letter)=>registry.listVolumeReaders(assetId).find(r=>r.letter+":"===letter);
 function listReaders(assetId){return [...registry.listVolumeReaders(assetId).map(r=>({letter:r.letter+":",spaceId:r.volumeId,name:r.name,type:"local",available:r.available})),...usbStorage.listReaders(assetId)].sort((a,b)=>a.letter.localeCompare(b.letter));}
 function listFiles({assetId,letter}={}){return local(assetId,letter)?registry.listVolumeFiles(assetId,letter.slice(0,1)):usbStorage.listFiles({assetId,letter});}
 function writeFile({assetId,letter,file}={}){return local(assetId,letter)?registry.writeVolumeFile(assetId,letter.slice(0,1),file):usbStorage.writeFile({assetId,letter,file});}
 function setVolumeReader(assetId,volumeId,letter){if(letter!==null&&usbStorage.listReaders(assetId).some(r=>r.letter===letter+":"))return {...fail("letter_in_use"),message:"Cette lettre est déjà utilisée."};return registry.setVolumeReader(assetId,volumeId,letter);}
 function mountUsb(args={}){if(local(args.assetId,args.letter))return fail("letter_conflict");return usbStorage.mountUsb(args);}
 function firstUsbLetter(assetId){const used=new Set(listReaders(assetId).map(r=>r.letter));return [..."DEFGHIJKLMNOPQRSTUVWXYZ"].map(l=>l+":").find(l=>!used.has(l))??null;}
 // Compatibilité du contrôleur USB V1 : il demande D:, mais le montage physique choisit la première lettre libre.
 function mountFirstAvailableUsb(args={}){const letter=firstUsbLetter(args.assetId);return letter?mountUsb({...args,letter}):fail("letter_conflict");}
 function insertUsb({assetId,spaceId}={}){const mounts=usbStorage.exportState().mounts,port=(registry.getAsset(assetId)?.ports??[]).find(p=>p.type==="usb-a"&&!p.connectedCableIds?.length&&!mounts.some(m=>m.assetId===assetId&&m.portId===p.id));if(!port)return fail("port_unavailable");return mountFirstAvailableUsb({assetId,spaceId,portId:port.id});}
 for(const a of registry.listAssets()){const letters=listReaders(a.id).map(r=>r.letter);if(new Set(letters).size!==letters.length)throw Error("Conflit de lettres USB et volumes");}
 return {listReaders,listFiles,writeFile,setVolumeReader,mountUsb, mountFirstAvailableUsb,insertUsb,removeUsb:args=>usbStorage.removeUsb(args),exportState:()=>usbStorage.exportState()};
}
