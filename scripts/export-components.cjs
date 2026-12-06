/** Export markup without a browser; this verifies render functions, not layout. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.resolve(__dirname, '..');
const context = vm.createContext({ window: {}, console, setTimeout, clearTimeout, AbortController, URL, Blob });
vm.runInContext(fs.readFileSync(path.join(root, 'pds-components.js'), 'utf8'), context, { timeout: 2000, filename: 'pds-components.js' });
const api = context.window.PDSComponents;
const previous = new Map(JSON.parse(fs.readFileSync(path.join(root, 'ui-manifest.json'), 'utf8')).map(item => [item.id, item]));
const output = [];
for (const item of api.items) {
  const markup = item.render();
  if (typeof markup !== 'string' || !markup.trim()) throw new Error('Missing markup: ' + item.id);
  fs.writeFileSync(path.join(root, 'components', item.id + '.html'), markup + '\n');
  const { render, ...metadata } = item;
  output.push({ ...previous.get(item.id), ...metadata, motionTargetFps: 60 });
}
fs.writeFileSync(path.join(root, 'ui-manifest.json'), JSON.stringify(output, null, 2) + '\n');
console.log('Exported ' + output.length + ' UI fragments.');
