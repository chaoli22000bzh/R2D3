import test from "node:test";
import assert from "node:assert/strict";
import {createStorageCore} from "../src/storage-core-v1.js";
import {createReaderExplorer} from "../src/storage-explorer-ui-v1.js";
function fixture(){const s=createStorageCore({spaces:[{id:"key",name:"Clé USB",type:"usb",files:[]},{id:"local",name:"Disque local",type:"local",files:["notes.txt"]}],mounts:[{spaceId:"local",assetId:"pc",portId:null,letter:"C:"}],checkPort:()=>true});return {s,mfc:createReaderExplorer({getStorage:()=>s,assetId:"mfc"}),pc:createReaderExplorer({getStorage:()=>s,assetId:"pc"})};}
const mount=(s,assetId)=>s.mountUsb({spaceId:"key",assetId,portId:"usb1",letter:"D:"});
test("exploration automatique à insertion et dépôt",()=>{const {s,mfc}=fixture();mount(s,"mfc");assert.equal(mfc.openUsb("key"),true);assert.equal(mfc.snapshot().selected,"D:");assert.deepEqual(mfc.snapshot().files.files,[]);s.writeFile({assetId:"mfc",letter:"D:",file:"scan001.pdf"});mfc.openUsb("key");assert.deepEqual(mfc.snapshot().files.files,["scan001.pdf"]);});
test("retrait ferme le lecteur, transfert ouvre le même contenu",()=>{const {s,mfc,pc}=fixture();mount(s,"mfc");mfc.openUsb("key");s.writeFile({assetId:"mfc",letter:"D:",file:"scan001.pdf"});s.removeUsb({spaceId:"key",assetId:"mfc"});assert.equal(mfc.snapshot().selected,null);assert.equal(mfc.snapshot().files,null);mount(s,"pc");pc.openUsb("key");assert.deepEqual(pc.snapshot().files.files,["scan001.pdf"]);pc.select("C:");assert.deepEqual(pc.snapshot().files.files,["notes.txt"]);});
test("une clé absente ne change pas la sélection locale",()=>{const {pc}=fixture();pc.select("C:");assert.equal(pc.openUsb("key"),false);assert.equal(pc.snapshot().selected,"C:");pc.reset();assert.equal(pc.snapshot().selected,null);});
