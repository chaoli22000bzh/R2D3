import {nativeProfileName} from "./profile-kind-v28.js?v=28.1";
const computerIcons={
 "PC fixe":"computer", "Tout-en-un":"computer", "PC portable":"laptop",
 Serveur:"server", Smartphone:"phone", Tablette:"tablet",
};

export function assetIcon(asset,profile){
 const caps=asset.networkCapabilities??[],fields=new Set(profile?.fields?.map(field=>field.key));
 if(asset.boxConfig||caps.includes("box-internet"))return "box";
 if(caps.includes("ethernet-switching"))return "switch";
 if(caps.includes("ipv4-router"))return "router";
 if(caps.includes("wifi-ap")||asset.wifiConfig)return "wifi";
 if(asset.netCamera||profile?.netcamProfile)return "camera";
 if(profile?.name==="Écran")return "computer";
 if(["Serveur DHCP","Serveur DNS"].includes(nativeProfileName(profile)))return "server";
 if(asset.printerConsumables||fields.has("printer_bac1"))return "printer";
 const subtype=asset.values?.type_ordinateur;
 if(Object.hasOwn(computerIcons,subtype))return computerIcons[subtype];
 if(caps.includes("dns-server")||asset.ports?.some(p=>p.type==="cellular")&&
  !asset.ports.some(p=>p.type==="ethernet-rj45"||p.type==="ethernet-fibre")){
  return caps.includes("dns-server")?"server":"phone";
 }
 return "device";
}

export const glyphs={
 group:"M2 3H15V13H2ZM9 11H22V21H9Z",
 internet:"M6 19H19A4 4 0 0 0 19 11A6 6 0 0 0 8 8A5.5 5.5 0 0 0 6 19Z",
 computer:"M2 3H22V16H2ZM8 21H16M12 16V21",
 laptop:"M5 4H19V16H5ZM5 16L2 20H22L19 16M10 19H14",
 phone:"M8 1.5H16Q18 1.5 18 3.5V20.5Q18 22.5 16 22.5H8Q6 22.5 6 20.5V3.5Q6 1.5 8 1.5ZM10 19H14",
 tablet:"M5 2H19Q21 2 21 4V20Q21 22 19 22H5Q3 22 3 20V4Q3 2 5 2ZM11 19H13",
 switch:"M1 4H42V20H1ZM25 4V20M4 7H8V11H4ZM11 7H15V11H11ZM18 7H22V11H18ZM4 13H8V17H4ZM11 13H15V17H11ZM18 13H22V17H18Z",
 box:"M3 10H21V19H3ZM7 10V3M17 10V3M7 15H9M12 15H14M17 15H19",
 router:"M12 2A10 10 0 1 0 12 22A10 10 0 1 0 12 2M10 10L6 6M6 9V6H9M14 10L18 6M15 6H18V9M10 14L6 18M6 15V18H9M14 14L18 18M15 18H18V15",
 wifi:"M2 8Q12 -1 22 8M5 12Q12 5 19 12M9 16Q12 13 15 16M12 20H12.1",
 server:"M3 2H21V8H3ZM3 9H21V15H3ZM3 16H21V22H3ZM6 5H8M6 12H8M6 19H8",
 camera:"M2 5H16V15H2ZM16 8L22 5V15L16 12M8 15V20H3",
 panel:"M2 5H22V19H2ZM5 9H8V15H5ZM11 9H14V15H11ZM17 9H20V15H17Z",
 outlet:"M3 3H21V21H3ZM8 8H16V15H8Z",
 printer:"M6 8V2H18V8M6 17H2V8H22V17H18M6 14H18V22H6ZM17 11H19",
 device:"M3 3H21V21H3ZM7 7H17V13H7Z",
};
