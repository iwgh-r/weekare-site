import fs from 'node:fs';
import path from 'node:path';
import {gzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
const routes={},objects={};
const types={'.html':'text/html; charset=utf-8','.js':'application/javascript','.css':'text/css','.png':'image/png','.ico':'image/x-icon','.jpg':'image/jpeg','.apk':'application/vnd.android.package-archive','.exe':'application/octet-stream','.json':'application/json','.webmanifest':'application/manifest+json'};
function visit(dir) {
  for(const name of fs.readdirSync(dir)) {
    if(name.startsWith('.') || name==='server') continue;
    const file=path.join(dir,name);
    if(fs.statSync(file).isDirectory()) {visit(file);continue;}
    const bytes=fs.readFileSync(file);
    const id=createHash('sha256').update(bytes).digest('hex');
    routes['/'+path.relative('dist',file).split(path.sep).join('/')]=[id,types[path.extname(name)] || 'application/octet-stream'];
    objects[id] ??= gzipSync(bytes).toString('base64');
  }
}
visit('dist');
const handler=fs.readFileSync('worker/sync.mjs','utf8');
const serve=fs.readFileSync('worker/assets.mjs','utf8');
fs.mkdirSync('dist/server',{recursive:true});
fs.mkdirSync('dist/.openai',{recursive:true});
fs.copyFileSync('.openai/hosting.json','dist/.openai/hosting.json');
fs.writeFileSync('dist/server/index.js',handler+'\nconst routes='+JSON.stringify(routes)+';\nconst objects='+JSON.stringify(objects)+';\n'+serve);
