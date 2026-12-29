import * as pdfjsLib from '/vendor/pdf.min.mjs';
window.pdfjsLib = pdfjsLib;
const scripts=['pdf-lib.min.js','jszip.min.js','mammoth.browser.min.js','index.umd.js','xlsx.full.min.js','pptxgen.bundle.js','html2canvas.min.js','tesseract.min.js','sql-wasm.js','purify.min.js'];
try {
 for(const name of scripts){ await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/vendor/'+name;s.onload=resolve;s.onerror=()=>reject(Error('Could not load '+name));document.head.append(s)}); }
 await new Promise((resolve,reject)=>{const s=document.createElement('script');s.src='/assets/app.js';s.onload=resolve;s.onerror=reject;document.body.append(s)});
} catch(err){const p=document.createElement('p');p.textContent='The PDF toolkit could not initialize. Refresh the page to try again.';p.style.cssText='padding:16px;color:white;background:#991b1b';document.body.prepend(p);console.error(err);}
