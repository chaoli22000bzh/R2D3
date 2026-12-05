import test from "node:test";
import assert from "node:assert/strict";
import {OUI_MANUFACTURERS,OUI_REGISTRY_SOURCE,findManufacturerOui} from "../src/mac-oui-registry-v1.js";

test("MAC/OUI : 38 associations MA-L distinctes, unicast universelles",()=>{
 assert.equal(OUI_MANUFACTURERS.length,38);
 assert.equal(new Set(OUI_MANUFACTURERS.map(e=>e.manufacturer)).size,38);
 assert.equal(new Set(OUI_MANUFACTURERS.map(e=>e.prefix)).size,38);
 for(const entry of OUI_MANUFACTURERS){
  assert.match(entry.prefix,/^[0-9A-F]{6}$/);
  assert.equal(parseInt(entry.prefix.slice(0,2),16)&3,0);
  assert.ok(entry.ieeeOrganization.trim());
  assert.equal(findManufacturerOui(entry.manufacturer),entry);
  assert.equal(findManufacturerOui(entry.ieeeOrganization),entry);
 }
});
test("MAC/OUI : références pédagogiques vérifiées dans le CSV IEEE",()=>{
 for(const [name,prefix] of Object.entries({Dell:"D0431E",HP:"644ED7",HPE:"1402EC",Acer:"000124",Lenovo:"10C595",Asus:"002618",Apple:"F0EE7A",Samsung:"641B2F",Brother:"008077",Canon:"84BA3B",Epson:"A4D73C",Cisco:"E80AB9",Netgear:"405D82","TP-Link":"34F716","D-Link":"BC2228",Ubiquiti:"F09FC2",Fortinet:"7478A6",Stormshield:"000DB4",Axis:"00408C",Hanwha:"E43022",Hikvision:"0C75D2",Dahua:"74C929",Sony:"AC800A",LG:"AC5AF0",Panasonic:"B8208E",BenQ:"8065E9",ViewSonic:"000B14",Philips:"E8C1D7",Xiaomi:"CCEB5E",Motorola:"5016F4",Google:"60706C",Microsoft:"70F8AE",Huawei:"E00630",Fujitsu:"34FE9E",Zyxel:"F80DA9",Synology:"9009D0",QNAP:"245EBE",Sharp:"8C5219"}))
  assert.equal(findManufacturerOui(name)?.prefix,prefix,name);
 assert.equal(OUI_REGISTRY_SOURCE.records,40636);
 assert.equal(OUI_REGISTRY_SOURCE.sha256,"ad14d5874118e02217d31f03a789b345e38f9c3e78f8e55ae6b86b4b02c618cb");
});
test("MAC/OUI : alias, casse et séparation HP/HPE",()=>{
 for(const [alias,name] of [["  dELL ","Dell"],["Hewlett-Packard","HP"],["HP Enterprise","HPE"],["Hewlett Packard Enterprise","HPE"],["TP LINK","TP-Link"],["ASUSTeK","Asus"],["NETASQ","Stormshield"],["Hanwha Vision","Hanwha"]])
  assert.equal(findManufacturerOui(alias)?.manufacturer,name);
 for(const value of ["","  ",null,undefined,"Fabricant inconnu","HP inconnu","MikroTik","Palo Alto Networks"])
  assert.equal(findManufacturerOui(value),null);
 assert.notEqual(findManufacturerOui("HP"),findManufacturerOui("HPE"));
});
test("MAC/OUI : bibliothèque et entrées en lecture seule",()=>{
 assert.ok(Object.isFrozen(OUI_MANUFACTURERS));
 assert.ok(Object.isFrozen(OUI_REGISTRY_SOURCE));
 assert.ok(OUI_MANUFACTURERS.every(Object.isFrozen));
});
