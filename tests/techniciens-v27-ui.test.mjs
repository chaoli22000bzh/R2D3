import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const sources=["src/users-ui-v1.js","src/d3-ui-v1.js","src/parc-ui-v1.js","src/c2-editor-v1.js","src/assembly-park-ui-v1.js","src/assembly-cabling-ui-v1.js","src/assembly-services-ui-v1.js","src/wifi-admin-ui-v1.js","src/outlook.js","recette-convergence-fonctionnelle-v26/main.js","src/c2-modal-v1.js"];
test("E06 : absence de dialogues JavaScript natifs dans les interfaces corrigées",()=>{for(const path of sources)assert.doesNotMatch(readFileSync(new URL("../"+path,import.meta.url),"utf8"),/\b(?:alert|confirm|prompt)\s*\(/,path);});
