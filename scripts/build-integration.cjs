#!/usr/bin/env node
'use strict';
/** Build tooling requires Node 24+. The emitted UMD has no strip-TS dependency;
 * it can be imported in Node >=20 for tests or loaded directly in the browser.
 * This removes TypeScript syntax and checks generated JavaScript syntax.
 * It is NOT a complete tsc type check.
 * Usage: node scripts/build-integration.cjs [--check]
 */
if (typeof require('node:module').stripTypeScriptTypes !== 'function') {
  throw new Error('Building the PDS integration adapter requires Node with stripTypeScriptTypes (tested Node 22.16+). Use the checked-in pds-integrate.js with Node 20+ at runtime.');
}
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { stripTypeScriptTypes } = require('node:module');
const root = path.resolve(__dirname, '..');
const source = fs.readFileSync(path.join(root, 'src', 'integration.ts'), 'utf8');
const stripped = stripTypeScriptTypes(source, { mode: 'strip' }).replace(/^export /gm, '').replace(/[ \t]+$/gm, '');
const output = '/* PDS integration adapter 2.8.0. Generated from src/integration.ts using Node stripTypeScriptTypes. */\n' +
  '(function(root){\n"use strict";\n' + stripped +
  '\nif(typeof module==="object"&&module.exports){module.exports={createIntegration,mountComponent,mountMotion,mountSVG};}' +
  'else if(!root.PDSIntegrate){root.PDSIntegrate=createIntegration(root);}\n' +
  '})(typeof window!=="undefined"?window:globalThis);\n';
new vm.Script(output, { filename: 'pds-integrate.js' });
const destination = path.join(root, 'pds-integrate.js');
if (process.argv.includes('--check')) {
  if (fs.readFileSync(destination, 'utf8') !== output) throw new Error('pds-integrate.js is stale; run node scripts/build-integration.cjs.');
  process.stdout.write('PDS integration UMD matches TypeScript source; JavaScript syntax passed.\n');
} else {
  fs.writeFileSync(destination, output);
  process.stdout.write('Built pds-integrate.js from src/integration.ts; JavaScript syntax passed. No tsc type check was performed.\n');
}
