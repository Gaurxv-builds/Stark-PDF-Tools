const fs=require('node:fs'),path=require('node:path'),{execFileSync}=require('node:child_process');
fs.rmSync('dist',{recursive:true,force:true});fs.mkdirSync('dist/assets',{recursive:true});fs.mkdirSync('dist/vendor',{recursive:true});
const copy=(from,to)=>{fs.mkdirSync(path.dirname(to),{recursive:true});fs.copyFileSync(from,to)};
copy('index.html','dist/index.html');for(const f of ['app.js','bootstrap.js'])copy('./'+f,'dist/assets/'+f);
execFileSync(process.execPath,['node_modules/tailwindcss/lib/cli.js','-c','tailwind.config.cjs','-i','./styles.css','-o','dist/assets/styles.css','--minify'],{stdio:'inherit'});
const assets=['pdf-lib/dist/pdf-lib.min.js','pdfjs-dist/build/pdf.min.mjs','pdfjs-dist/build/pdf.worker.min.mjs','jszip/dist/jszip.min.js','mammoth/mammoth.browser.min.js','docx/build/index.umd.js','xlsx/dist/xlsx.full.min.js','pptxgenjs/dist/pptxgen.bundle.js','html2canvas/dist/html2canvas.min.js','tesseract.js/dist/tesseract.min.js','tesseract.js/dist/worker.min.js','sql.js/dist/sql-wasm.js','sql.js/dist/sql-wasm.wasm','dompurify/dist/purify.min.js'];
for(const f of assets)copy('node_modules/'+f,'dist/vendor/'+path.basename(f));
for(const f of fs.readdirSync('node_modules/tesseract.js-core').filter(x=>x.endsWith('.wasm.js')||x.endsWith('.wasm')))copy('node_modules/tesseract.js-core/'+f,'dist/vendor/tesseract-core/'+f);
copy('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz','dist/vendor/ocr/eng.traineddata.gz');
fs.cpSync('node_modules/pdfjs-dist/cmaps','dist/vendor/cmaps',{recursive:true});fs.cpSync('node_modules/pdfjs-dist/standard_fonts','dist/vendor/standard_fonts',{recursive:true});
const licenseDir='dist/vendor/licenses';fs.mkdirSync(licenseDir,{recursive:true});
for(const key of Object.keys(require('./package.json').dependencies)){const d=path.join('node_modules',key);for(const f of fs.readdirSync(d).filter(n=>/^licen[cs]e/i.test(n)&&fs.statSync(path.join(d,n)).isFile()))copy(path.join(d,f),path.join(licenseDir,key.replaceAll('/','_')+'-'+f));}
