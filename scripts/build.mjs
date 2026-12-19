import {rm,mkdir,cp,readFile,writeFile,readdir} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const assets=['index.html','style.css','demo.jpg','manifest.webmanifest','icons','src','fonts'];
async function walk(dir){const entries=await readdir(dir,{withFileTypes:true});const lists=await Promise.all(entries.map(e=>e.isDirectory()?walk(dir+'/'+e.name):[dir+'/'+e.name]));return lists.flat();}
const files=['index.html','style.css','demo.jpg','manifest.webmanifest',...await walk('src'),...await walk('icons'),...await walk('fonts')];
const hash=createHash('sha256');for(const f of files)hash.update(await readFile(f));
let sw=await readFile('sw.js','utf8');sw=sw.replace(/const CACHE_NAME=.*;/,`const CACHE_NAME=CACHE_PREFIX+'${hash.digest('hex').slice(0,16)}';`).replace(/const ASSETS=\[[\s\S]*?\];/,`const ASSETS=${JSON.stringify(['./',...files.map(f=>'./'+f)])};`);
await writeFile('sw.js',sw);await rm('www',{recursive:true,force:true});await mkdir('www');for(const f of [...assets,'sw.js'])await cp(f,'www/'+f,{recursive:true});
console.log('Web assets synchronized → www');
