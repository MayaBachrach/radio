// Copies the shared renderer next to the Electron main process for packaging.
const fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),out=path.join(__dirname,'build','app');
fs.rmSync(out,{recursive:true,force:true});
fs.mkdirSync(path.join(out,'desktop'),{recursive:true});
for(const f of ['index.html'])fs.copyFileSync(path.join(root,f),path.join(out,f));
fs.cpSync(path.join(root,'extension'),path.join(out,'extension'),{recursive:true});
for(const f of ['main.cjs','preload.cjs'])fs.copyFileSync(path.join(__dirname,f),path.join(out,'desktop',f));
const pkg=require('./package.json');
fs.writeFileSync(path.join(out,'package.json'),JSON.stringify({name:pkg.name,productName:pkg.productName,version:pkg.version,description:pkg.description,author:pkg.author,main:'desktop/main.cjs'},null,2));
console.log('Staged desktop app in',out);
