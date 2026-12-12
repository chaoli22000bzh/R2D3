/* Bibliothèque pédagogique MA-L locale. Source : CSV IEEE fourni par l'enseignant le 2026-12-05.
 * https://standards-oui.ieee.org/oui/oui.csv
 * SHA-256 du CSV : ad14d5874118e02217d31f03a789b345e38f9c3e78f8e55ae6b86b4b02c618cb
 * 40636 lignes de données. Le fabricant est celui de la fiche, non celui du contrôleur.
 * Aucun accès réseau à l'exécution. Un seul préfixe vérifié par fabricant initial.
 */
export const OUI_REGISTRY_SOURCE = Object.freeze({url:"https://standards-oui.ieee.org/oui/oui.csv",receivedOn:"2026-12-05",sha256:"ad14d5874118e02217d31f03a789b345e38f9c3e78f8e55ae6b86b4b02c618cb",records:40636});
const entries = [
  [
    "Dell",
    "D0431E",
    "Dell Inc."
  ],
  [
    "HP",
    "644ED7",
    "HP Inc."
  ],
  [
    "HPE",
    "1402EC",
    "Hewlett Packard Enterprise "
  ],
  [
    "Acer",
    "000124",
    "Acer Incorporated"
  ],
  [
    "Lenovo",
    "10C595",
    "Lenovo"
  ],
  [
    "Asus",
    "002618",
    "ASUSTek COMPUTER INC."
  ],
  [
    "Apple",
    "F0EE7A",
    "Apple, Inc."
  ],
  [
    "Samsung",
    "641B2F",
    "Samsung Electronics Co.,Ltd"
  ],
  [
    "Brother",
    "008077",
    "Brother industries, LTD."
  ],
  [
    "Canon",
    "84BA3B",
    "CANON INC."
  ],
  [
    "Epson",
    "A4D73C",
    "Seiko Epson Corporation"
  ],
  [
    "Cisco",
    "E80AB9",
    "Cisco Systems, Inc"
  ],
  [
    "Netgear",
    "405D82",
    "NETGEAR"
  ],
  [
    "TP-Link",
    "34F716",
    "TP-LINK TECHNOLOGIES CO.,LTD."
  ],
  [
    "D-Link",
    "BC2228",
    "D-Link International"
  ],
  [
    "Ubiquiti",
    "F09FC2",
    "Ubiquiti Inc"
  ],
  [
    "Fortinet",
    "7478A6",
    "Fortinet, Inc."
  ],
  [
    "Stormshield",
    "000DB4",
    "Stormshield"
  ],
  [
    "Axis",
    "00408C",
    "Axis Communications AB"
  ],
  [
    "Hanwha",
    "E43022",
    "Hanwha Vision VietNam"
  ],
  [
    "Hikvision",
    "0C75D2",
    "Hangzhou Hikvision Digital Technology Co.,Ltd."
  ],
  [
    "Dahua",
    "74C929",
    "Zhejiang Dahua Technology Co., Ltd."
  ],
  [
    "Sony",
    "AC800A",
    "Sony Corporation"
  ],
  [
    "LG",
    "AC5AF0",
    "LG Electronics"
  ],
  [
    "Panasonic",
    "B8208E",
    "Panasonic Connect Co., Ltd."
  ],
  [
    "BenQ",
    "8065E9",
    "BenQ Corporation"
  ],
  [
    "ViewSonic",
    "000B14",
    "ViewSonic Corporation"
  ],
  [
    "Philips",
    "E8C1D7",
    "Philips"
  ],
  [
    "Xiaomi",
    "CCEB5E",
    "Xiaomi Communications Co Ltd"
  ],
  [
    "Motorola",
    "5016F4",
    "Motorola Mobility LLC, a Lenovo Company"
  ],
  [
    "Google",
    "60706C",
    "Google, Inc."
  ],
  [
    "Microsoft",
    "70F8AE",
    "Microsoft Corporation"
  ],
  [
    "Huawei",
    "E00630",
    "HUAWEI TECHNOLOGIES CO.,LTD"
  ],
  [
    "Fujitsu",
    "34FE9E",
    "Fujitsu Limited"
  ],
  [
    "Zyxel",
    "F80DA9",
    "Zyxel Communications Corporation"
  ],
  [
    "Synology",
    "9009D0",
    "Synology Incorporated"
  ],
  [
    "QNAP",
    "245EBE",
    "QNAP Systems, Inc."
  ],
  [
    "Sharp",
    "8C5219",
    "SHARP Corporation"
  ]
];
export const OUI_MANUFACTURERS = Object.freeze(entries.map(([manufacturer,prefix,ieeeOrganization])=>Object.freeze({manufacturer,prefix,ieeeOrganization})));
const normalize = value => String(value??"").trim().toLowerCase().replace(/[^a-z0-9]/g,"");
const aliases = new Map(OUI_MANUFACTURERS.flatMap(e=>[[normalize(e.manufacturer),e],[normalize(e.ieeeOrganization),e]]));
for(const [alias,manufacturer] of [["Hewlett-Packard","HP"],["Hewlett Packard","HP"],["HP Enterprise","HPE"],["ASUSTeK","Asus"],["Seiko Epson","Epson"],["LG Electronics","LG"],["Axis Communications","Axis"],["Hanwha Vision","Hanwha"],["NETASQ","Stormshield"]]) aliases.set(normalize(alias),OUI_MANUFACTURERS.find(e=>e.manufacturer===manufacturer));
export function findManufacturerOui(manufacturer){return aliases.get(normalize(manufacturer))??null;}
