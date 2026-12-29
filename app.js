
    if (window.pdfjsLib) {
      pdfjsLib.GlobalWorkerOptions.workerSrc = '/vendor/pdf.worker.min.mjs';
    }
    const { PDFDocument, rgb, degrees, StandardFonts } = PDFLib;

    let sfxEnabled = false;
    function playHudTone(freq = 640, duration = 0.06) {
      if (!sfxEnabled) return;
      try {
        const ctx = new (window.AudioContext || window.webkitAudioContext)();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, ctx.currentTime);
        gain.gain.setValueAtTime(0.03, ctx.currentTime);
        gain.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
        osc.connect(gain); gain.connect(ctx.destination);
        osc.start(); osc.stop(ctx.currentTime + duration);
      } catch {}
    }
    function toggleSfx() {
      sfxEnabled = !sfxEnabled;
      document.getElementById('sfx-toggle').textContent = `SFX: ${sfxEnabled ? 'ON' : 'OFF'}`;
      playHudTone(sfxEnabled ? 820 : 320, 0.08);
    }

    // Inline SVG icons for requested tools only; all other tools use Icons8 Fluency
    const FIXED_SVG_ICONS = {
      merge: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tool-icon-img w-7 h-7"><path d="M8 6h6v4H8zM18 6h6v4h-6zM11 10v4l5 4 5-4v-4M16 18v8"/></svg>',
      split: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tool-icon-img w-7 h-7"><path d="M16 5v22M7 9l9 7-9 7M25 9l-9 7 9 7"/></svg>',
      organize: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tool-icon-img w-7 h-7"><rect x="5" y="5" width="9" height="9" rx="1.5"/><rect x="18" y="5" width="9" height="9" rx="1.5"/><rect x="5" y="18" width="9" height="9" rx="1.5"/><rect x="18" y="18" width="9" height="9" rx="1.5"/></svg>',
      'auto-redact-pii': '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tool-icon-img w-7 h-7"><path d="M16 4l10 4.5v7.5c0 6.8-4.3 11.4-10 14-5.7-2.6-10-7.2-10-14V8.5L16 4z"/><path d="M10.5 16.5h11M13 13h6"/></svg>',
      'target-compress': '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tool-icon-img w-7 h-7"><circle cx="16" cy="16" r="10"/><circle cx="16" cy="16" r="4"/><path d="M16 3v4M16 25v4M3 16h4M25 16h4"/></svg>',
      'n-up': '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tool-icon-img w-7 h-7"><rect x="4" y="5" width="10" height="9" rx="1.2"/><rect x="18" y="5" width="10" height="9" rx="1.2"/><rect x="4" y="18" width="10" height="9" rx="1.2"/><path d="M18 22.5h10M24.5 19.5l3.5 3-3.5 3"/></svg>',
      watermark: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tool-icon-img w-7 h-7"><path d="M16 4.5c5.2 6.4 9 10.6 9 15.2a9 9 0 01-18 0c0-4.6 3.8-8.8 9-15.2z"/><path d="M11.5 21.5l9-5"/></svg>',
      ocr: '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" class="tool-icon-img w-7 h-7"><path d="M5 11V6h5M22 6h5v5M27 21v5h-5M10 26H5v-5"/><path d="M10 16h12M16 12v8"/></svg>',
    };
    function renderToolIcon(tool) {
      if (FIXED_SVG_ICONS[tool.id]) {
        return FIXED_SVG_ICONS[tool.id];
      }
      return '<svg viewBox="0 0 32 32" fill="none" stroke="currentColor" stroke-width="2" class="w-7 h-7" aria-hidden="true"><path d="M8 3h11l5 5v21H8zM19 3v7h5M12 16h8M12 21h8"/></svg>';
    }

    // SQLite Vault
    let sqlDB = null, pipeBuf = null, pipeName = 'pipeline.pdf', lastOutputBlob = null, lastOutputName = 'output.pdf';
    function openVaultIDB() {
      return new Promise((resolve, reject) => {
        const req = indexedDB.open('GaurxvPDFVerseVault', 1);
        req.onupgradeneeded = () => req.result.createObjectStore('db');
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      });
    }
    async function persistSQLVault() {
      if (!sqlDB) return;
      const bytes = sqlDB.export();
      const idb = await openVaultIDB();
      const tx = idb.transaction('db', 'readwrite');
      tx.objectStore('db').put(bytes, 'sqlite_bytes');
      return new Promise(r => { tx.oncomplete = r; });
    }
    async function initSQLVault() {
      if (!window.initSqlJs) return;
      const SQL = await initSqlJs({ locateFile: f => `/vendor/${f}` });
      const idb = await openVaultIDB();
      const saved = await new Promise(r => {
        const req = idb.transaction('db', 'readonly').objectStore('db').get('sqlite_bytes');
        req.onsuccess = () => r(req.result || null);
        req.onerror = () => r(null);
      });
      sqlDB = saved ? new SQL.Database(saved) : new SQL.Database();
      sqlDB.run(`CREATE TABLE IF NOT EXISTS documents (id INTEGER PRIMARY KEY AUTOINCREMENT, filename TEXT NOT NULL, tool_used TEXT NOT NULL, file_size INTEGER NOT NULL, mime_type TEXT NOT NULL, content BLOB NOT NULL, created_at DATETIME DEFAULT CURRENT_TIMESTAMP);`);
      refreshVaultUI();
    }
    async function saveDocToVault(filename, toolUsed, bytes, mimeType = 'application/pdf') {
      if (!sqlDB) return;
      const arr = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
      sqlDB.run(`INSERT INTO documents (filename, tool_used, file_size, mime_type, content) VALUES (?, ?, ?, ?, ?)`, [filename, toolUsed, arr.length, mimeType, arr]);
      await persistSQLVault();
      refreshVaultUI();
      toast(`Saved ${filename} to SQLite Vault`);
    }
    function refreshVaultUI() {
      if (!sqlDB) return;
      const q = (document.getElementById('vault-search')?.value || '').toLowerCase();
      const res = sqlDB.exec(`SELECT id, filename, tool_used, file_size, created_at FROM documents ORDER BY id DESC`);
      const rows = res.length ? res[0].values : [];
      document.getElementById('vault-badge').textContent = rows.length;
      const list = document.getElementById('vault-list');
      const filtered = rows.filter(r => String(r[1]).toLowerCase().includes(q) || String(r[2]).toLowerCase().includes(q));
      if (!filtered.length) {
        list.innerHTML = `<div class="text-center text-xs font-mono text-cyan-200/45 py-10">Vault empty. Save results here only when you choose Save to vault.</div>`;
        return;
      }
      list.innerHTML = filtered.map(r => `
        <div class="p-3 rounded-xl bg-slate-950/65 border border-cyan-400/20 space-y-2">
          <div class="flex items-start justify-between gap-2">
            <div class="text-xs font-bold text-white break-all">${escapeHtml(r[1])}</div>
            <span class="text-[10px] font-mono px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300 shrink-0">${escapeHtml(r[2])}</span>
          </div>
          <div class="flex justify-between text-[10px] font-mono text-cyan-100/55"><span>${fmtBytes(r[3])}</span><span>${escapeHtml(r[4])}</span></div>
          <div class="flex gap-2">
            <button onclick="downloadVaultDoc(${r[0]})" class="flex-1 py-1.5 rounded-lg bg-cyan-500/20 border border-cyan-400/40 text-xs font-bold">Download</button>
            <button onclick="deleteVaultDoc(${r[0]})" class="px-3 py-1.5 rounded-lg border border-rose-400/40 text-rose-300 text-xs font-bold">Delete</button>
          </div>
        </div>
      `).join('');
    }
    function downloadVaultDoc(id) {
      const res = sqlDB.exec(`SELECT filename, mime_type, content FROM documents WHERE id = ?`, [id]);
      if (!res.length || !res[0].values.length) return;
      const [fn, mime, content] = res[0].values[0];
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([content], { type: mime }));
      a.download = fn; a.click();
      playHudTone(880, 0.08);
    }
    async function deleteVaultDoc(id) { sqlDB.run(`DELETE FROM documents WHERE id = ?`, [id]); await persistSQLVault(); refreshVaultUI(); }
    function exportSQLiteVault() {
      if (!sqlDB) return;
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([sqlDB.export()], { type: 'application/x-sqlite3' }));
      a.download = 'gaurxv-pdf-verse.sqlite'; a.click();
      toast('Exported SQLite database');
    }
    async function importSQLiteVault(e) {
      const f = e.target.files[0]; if (!f) return;
      const SQL = await initSqlJs({ locateFile: x => `/vendor/${x}` });
      sqlDB = new SQL.Database(new Uint8Array(await f.arrayBuffer()));
      await persistSQLVault(); refreshVaultUI(); toast('Imported SQLite vault');
    }
    function runVaultSQL() {
      if (!sqlDB) return;
      const out = document.getElementById('vault-sql-out');
      out.classList.remove('hidden');
      try { out.textContent = JSON.stringify(sqlDB.exec(document.getElementById('vault-sql-input').value), null, 2) || 'OK (0 rows)'; }
      catch (err) { out.textContent = 'SQL Error: ' + err.message; }
    }
    function toggleVault(open) {
      playHudTone(open ? 720 : 420, 0.06);
      document.getElementById('vault-overlay').classList.toggle('hidden', !open);
      document.getElementById('vault-drawer').classList.toggle('translate-x-full', !open);
    }
    function openPipelineModal() {
      playHudTone(760, 0.06);
      document.getElementById('pipeline-backdrop').classList.remove('hidden');
      bindDropzone('dz-pipe', async ([f]) => { pipeBuf = await f.arrayBuffer(); pipeName = f.name; document.getElementById('pipe-status').textContent = `Loaded ${f.name} (${fmtBytes(f.size)})`; });
    }
    function closePipelineModal() { document.getElementById('pipeline-backdrop').classList.add('hidden'); }
    async function runPipeline() {
      if (!pipeBuf) return toast('Drop a PDF first', 'error');
      const st = document.getElementById('pipe-status');
      st.textContent = 'Executing Mark LXXXV pipeline...';
      const doc = await PDFDocument.load(pipeBuf);
      if (document.getElementById('pipe-clean').checked) {doc.setTitle('');doc.setAuthor('');doc.setSubject('');doc.setKeywords([]);}
      if (document.getElementById('pipe-rot').checked) doc.getPages().forEach(p => p.setRotation(degrees((p.getRotation().angle + 90) % 360)));
      const font = await doc.embedFont(StandardFonts.HelveticaBold);
      const pages = doc.getPages();
      pages.forEach((p, i) => {
        const { width, height } = p.getSize();
        if (document.getElementById('pipe-wm').checked) p.drawText('DRAFT', { x: width * 0.22, y: height * 0.45, size: 46, font, color: rgb(0.17, 0.91, 0.95), opacity: 0.2, rotate: degrees(35) });
        if (document.getElementById('pipe-num').checked) p.drawText(`Page ${i + 1} of ${pages.length}`, { x: width / 2 - 26, y: 18, size: 10, font, color: rgb(0.3, 0.4, 0.5) });
      });
      const bytes = await doc.save();
      downloadBlob(new Blob([bytes], {type: 'application/pdf'}), 'pipeline-' + pipeName);
      playHudTone(980, 0.14);
      st.textContent = `Complete! Downloaded (${fmtBytes(bytes.byteLength)})`;
    }

    const CATEGORIES = ['All', 'Create PDF', 'Organize', 'Optimize', 'Convert', 'Edit PDF', 'Security', 'Advanced'];
    const CAT_STYLE = {
      'Create PDF':  { bg: 'bg-cyan-500/12 border border-cyan-400/25', text: 'text-cyan-400' },
      'Organize':    { bg: 'bg-rose-500/12 border border-rose-400/25', text: 'text-rose-400' },
      'Optimize':    { bg: 'bg-emerald-500/12 border border-emerald-400/25', text: 'text-emerald-400' },
      'Convert':     { bg: 'bg-sky-500/12 border border-sky-400/25', text: 'text-sky-400' },
      'Edit PDF': { bg: 'bg-violet-500/12 border border-violet-400/25', text: 'text-violet-400' },
      'Security':    { bg: 'bg-amber-500/12 border border-amber-400/25', text: 'text-amber-400' },
      'Advanced':    { bg: 'bg-teal-500/12 border border-teal-400/25', text: 'text-teal-400' },
    };

    const TOOLS = [


      { id: 'unlock', name: 'Clean PDF Metadata', cat: 'Security', desc: 'Strip metadata & re-save a clean copy.', icon: 'unlock' },
      { id: 'target-compress', name: 'Target-Size Compress', cat: 'Optimize', desc: 'Try a target file size; output is rasterized.', icon: 'center-of-gravity' },
      { id: 'size-analyzer', name: 'PDF Size Analyzer', cat: 'Optimize', desc: 'Inspect page weights, dimensions & bloat.', icon: 'combo-chart' },
      { id: 'compress', name: 'Compress PDF', cat: 'Optimize', desc: 'Create a rasterized copy; text and links are lost.', icon: 'compress' },
      { id: 'repair', name: 'Re-save PDF', cat: 'Optimize', desc: 'Re-save readable PDFs with object streams.', icon: 'maintenance' },
      { id: 'merge', name: 'Merge PDF', cat: 'Organize', desc: 'Combine multiple PDFs in custom order.', icon: 'merge-files' },
      { id: 'split', name: 'Split PDF', cat: 'Organize', desc: 'Burst each page into a ZIP archive.', icon: 'split' },
      { id: 'book-slicer', name: 'Split in Half (Book Slicer)', cat: 'Organize', desc: 'Slice two-page book scans down the middle.', icon: 'open-book' },
      { id: 'alternate-mix', name: 'Alternate / Mix Pages', cat: 'Organize', desc: 'Interleave odd & even duplex scans.', icon: 'shuffle' },
      { id: 'n-up', name: 'N-up & Flip/Mirror', cat: 'Organize', desc: 'Pack 2, 4, 6, or 9 pages per sheet or mirror.', icon: 'grid-2' },
      { id: 'organize', name: 'Organize PDF', cat: 'Organize', desc: 'Reorder pages by entering a page sequence.', icon: 'thumbnails' },
      { id: 'remove-pages', name: 'Remove Pages', cat: 'Organize', desc: 'Delete unwanted pages quickly.', icon: 'trash' },
      { id: 'extract-pages', name: 'Extract Pages', cat: 'Organize', desc: 'Pick specific pages to save as a new PDF.', icon: 'export' },
      { id: 'rotate', name: 'Rotate PDF', cat: 'Organize', desc: 'Rotate all pages clockwise.', icon: 'rotate-right' },
      { id: 'img-to-pdf', name: 'Image to PDF', cat: 'Create PDF', desc: 'Convert JPG/PNG/WebP photos & scans to PDF.', icon: 'image' },
      { id: 'word-to-pdf', name: 'Word to PDF', cat: 'Create PDF', desc: 'Render .docx documents into clean PDF pages.', icon: 'ms-word' },
      { id: 'text-to-pdf', name: 'Text / Notes to PDF', cat: 'Create PDF', desc: 'Turn pasted notes, letters, or .txt/.md into PDF.', icon: 'document' },
      { id: 'excel-to-pdf', name: 'Excel / CSV to PDF', cat: 'Create PDF', desc: 'Print spreadsheets & CSV tables cleanly to PDF.', icon: 'ms-excel' },
      { id: 'html-to-pdf', name: 'HTML to PDF', cat: 'Create PDF', desc: 'Live HTML/invoice editor rendered to PDF.', icon: 'code' },
      { id: 'receipt-grid', name: 'Receipt Sheet (2-up/4-up)', cat: 'Create PDF', desc: 'Pack bills & receipts onto A4 expense sheets.', icon: 'receipt' },

      { id: 'pdf-to-word', name: 'PDF to Word', cat: 'Convert', desc: 'Convert PDF text into a real .docx file.', icon: 'ms-word' },
      { id: 'pdf-to-excel', name: 'PDF to Excel', cat: 'Convert', desc: 'Extract tables by text blocks to .xlsx.', icon: 'ms-excel' },
      { id: 'pdf-to-ppt', name: 'PDF to PowerPoint', cat: 'Convert', desc: 'Export slide images to .pptx.', icon: 'ms-powerpoint' },
      { id: 'pdf-to-img', name: 'PDF to JPG/PNG', cat: 'Convert', desc: 'Render pages as PNG images at 2x scale.', icon: 'image' },
      { id: 'pdf-to-md', name: 'PDF to Markdown', cat: 'Convert', desc: 'Extract structured text to .md or .txt.', icon: 'markdown' },
      { id: 'invert-pdf', name: 'Invert PDF Colours', cat: 'Edit PDF', desc: 'Dark Mode, Sepia, or High Contrast reading.', icon: 'contrast' },
      { id: 'watermark', name: 'Watermark PDF', cat: 'Edit PDF', desc: 'Stamp custom text across every page.', icon: 'watermark' },
      { id: 'page-numbers', name: 'Page Numbers', cat: 'Edit PDF', desc: 'Add formatted page numbers at any corner.', icon: 'numbered-list' },

      { id: 'crop', name: 'Crop PDF', cat: 'Edit PDF', desc: 'Trim margins uniformly across pages.', icon: 'crop' },
      { id: 'metadata', name: 'Edit Metadata', cat: 'Edit PDF', desc: 'Set the title and clear common metadata.', icon: 'info' },
      { id: 'flatten', name: 'Flatten PDF Form', cat: 'Edit PDF', desc: 'Convert interactive fields to static content.', icon: 'layers' },
      { id: 'ocr', name: 'OCR to Text', cat: 'Advanced', desc: 'Recognize text from scans via Tesseract.js.', icon: 'optical-scanner' },

    ];

    let activeCategory = 'All', currentTool = null, cameraStream = null, state = {};

    function toggleTheme() {
      document.documentElement.classList.toggle('dark');
      localStorage.setItem('lpdf_theme', document.documentElement.classList.contains('dark') ? 'dark' : 'light');
    }
    if (localStorage.getItem('lpdf_theme') === 'light') document.documentElement.classList.remove('dark');

    window.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); document.getElementById('tool-search')?.focus(); }
      else if (e.key === 'Escape') {

        closeWorkspace();
      }
    });

    function syncMobileSearch(v) { document.getElementById('tool-search').value = v; renderTools(); }
    function resetSearch() {
      document.getElementById('tool-search').value = '';
      const sm = document.getElementById('tool-search-mobile'); if (sm) sm.value = '';
      activeCategory = 'All'; renderCategories(); renderTools();
    }

    function fmtBytes(bytes) {
      if (!bytes) return '0 B';
      const k = 1024, sizes = ['B', 'KB', 'MB', 'GB'];
      const i = Math.floor(Math.log(bytes) / Math.log(k));
      return (bytes / Math.pow(k, i)).toFixed(i ? 1 : 0) + ' ' + sizes[i];
    }
    function toast(msg, type = 'success') {
      const wrap = document.getElementById('toast-container');
      const el = document.createElement('div');
      el.className = `${type === 'error' ? 'bg-rose-600' : 'bg-emerald-600'} text-white px-4 py-2.5 rounded-xl shadow-xl text-xs font-semibold anim-fade-up pointer-events-auto`;
      el.textContent = msg;
      wrap.appendChild(el);
      setTimeout(() => { el.style.opacity = '0'; setTimeout(() => el.remove(), 300); }, 3000);
    }
    function setProgress(pct, label = 'Processing...') {
      const wrap = document.getElementById('ws-progress');
      wrap.classList.remove('hidden');
      document.getElementById('ws-progress-label').textContent = label;
      document.getElementById('ws-progress-pct').textContent = `${Math.round(pct)}%`;
      document.getElementById('ws-progress-bar').style.width = `${Math.min(100, Math.max(0, pct))}%`;
    }
    function hideProgress() { document.getElementById('ws-progress').classList.add('hidden'); }

    let resultURL;
    function showResult(title, detail, blob, filename) {
      hideProgress();
      playHudTone(960, 0.12);
      lastOutputBlob = blob;
      lastOutputName = filename;

      const box = document.getElementById('ws-result');
      if (resultURL) URL.revokeObjectURL(resultURL); const url = resultURL = URL.createObjectURL(blob);
      box.classList.remove('hidden');
      box.innerHTML = `
        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div class="flex items-center gap-3">
            <div class="w-10 h-10 rounded-full bg-emerald-500 text-white flex items-center justify-center anim-check shrink-0">✓</div>
            <div><h4 class="font-bold text-sm sm:text-base">${title}</h4><p class="text-xs text-slate-500 dark:text-slate-300 font-mono">${detail}</p></div>
          </div>
          <div class="flex flex-wrap items-center gap-2 shrink-0">
            <a href="${url}" download="${escapeHtml(filename)}" class="px-4 py-2.5 rounded-xl bg-gradient-to-r from-[#0891b2] to-[#2be8f3] text-slate-950 text-xs font-bold">Download ${filename.split('.').pop().toUpperCase()}</a>
            ${filename.toLowerCase().endsWith('.pdf') ? `
              <select id="chain-target" class="px-2.5 py-2.5 rounded-xl bg-slate-950/80 border border-cyan-400/35 text-xs text-cyan-200 outline-none">
                <option value="target-compress">Target KB Compress</option>
                <option value="invert-pdf">Invert Colours</option>
                <option value="watermark">Watermark</option>
                <option value="page-numbers">Page Numbers</option>
              </select>
              <button onclick="sendOutputToNextTool()" class="px-3.5 py-2.5 rounded-xl bg-amber-500/20 border border-amber-400/50 text-amber-200 text-xs font-bold hover:bg-amber-500/30">Send to Next Tool</button>
            ` : ''}
            <button onclick="archiveResult()" class="px-3 py-2.5 rounded-xl border border-cyan-400/40 text-xs font-semibold">Save to vault</button><button onclick="openTool(currentTool.id)" class="px-3 py-2.5 rounded-xl border border-white/15 text-xs font-semibold">Reset</button>
          </div>
        </div>
      `;
      toast(title);
    }

    async function sendOutputToNextTool() {
      if (!lastOutputBlob) return;
      const targetId = document.getElementById('chain-target')?.value || 'compress';
      const buf = await lastOutputBlob.arrayBuffer();
      openTool(targetId);
      state = { buf, size: buf.byteLength, name: lastOutputName };
      const body = document.getElementById('ws-body');
      const notice = document.createElement('div');
      notice.className = 'mb-4 px-4 py-2.5 rounded-xl bg-cyan-500/15 border border-cyan-400/35 text-xs font-mono text-cyan-200';
      notice.textContent = `Chained in memory: ${lastOutputName} (${fmtBytes(buf.byteLength)}) — ready to process without re-uploading.`;
      body.prepend(notice);
      body.querySelectorAll('div[id$="-act"]').forEach(el => el.classList.remove('hidden'));
      toast(`Loaded ${lastOutputName} into ${targetId}`);
    }

    function dropzoneHTML(id, accept, multiple, title, sub) {
      return `
        <div id="${id}" class="dropzone rounded-2xl p-5 sm:p-8 text-center cursor-pointer hover:border-[#2be8f3]" onclick="document.getElementById('${id}-input').click()">
          <input id="${id}-input" type="file" accept="${accept}" ${multiple ? 'multiple' : ''} class="hidden" />
          <p class="text-sm font-bold">${title}</p>
          <p class="text-xs text-slate-500 dark:text-slate-400 mt-1">${sub}</p>
        </div>
      `;
    }
    function bindDropzone(id, onFiles) {
      const load = async files => { try { if (files.reduce((sum,f) => sum+f.size,0)>100*1024*1024) throw new Error('Select up to 100 MB at a time.'); await onFiles(files); } catch (err) { reportError(err); } };
      const dz = document.getElementById(id), inp = document.getElementById(`${id}-input`);
      if (!dz || !inp) return;
      inp.onchange = (e) => { if (e.target.files.length) load(Array.from(e.target.files)); inp.value = ''; };
      dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('dropzone-active'); };
      dz.ondragleave = () => dz.classList.remove('dropzone-active');
      dz.ondrop = (e) => { e.preventDefault(); dz.classList.remove('dropzone-active'); if (e.dataTransfer.files.length) load(Array.from(e.dataTransfer.files)); };
    }
    function primaryBtn(label, onClick) {
      return `<button onclick="${onClick}" class="w-full sm:w-auto px-5 py-2.5 rounded-xl bg-gradient-to-r from-[#0891b2] to-[#2be8f3] text-slate-950 text-sm font-bold shadow-lg shadow-cyan-500/25 hover:brightness-110 transition">${label}</button>`;
    }

    function renderCategories() {
      document.getElementById('category-tabs').innerHTML = CATEGORIES.map(cat => {
        const active = cat === activeCategory;
        return `<button onclick="activeCategory='${cat}';renderCategories();renderTools()" class="shrink-0 px-3.5 sm:px-4 py-1.5 rounded-full text-xs sm:text-sm font-semibold transition ${active ? 'bg-gradient-to-r from-[#0891b2] to-[#2be8f3] text-slate-950 shadow-lg shadow-cyan-500/25' : 'glass-card hover:text-[#2be8f3]'}">${cat}</button>`;
      }).join('');
    }
    function renderTools() {
      const q = (document.getElementById('tool-search').value || '').trim().toLowerCase();
      const grid = document.getElementById('tools-grid'), empty = document.getElementById('tools-empty');
      const list = TOOLS.filter(t => (activeCategory === 'All' || t.cat === activeCategory) && (!q || t.name.toLowerCase().includes(q) || t.desc.toLowerCase().includes(q) || t.cat.toLowerCase().includes(q)));
      if (!list.length) { grid.innerHTML = ''; empty.classList.remove('hidden'); return; }
      empty.classList.add('hidden');
      grid.innerHTML = list.map((t, i) => {
        const c = CAT_STYLE[t.cat];
        return `
          <button onclick="openTool('${t.id}')" style="animation-delay:${Math.min(i * 15, 220)}ms" class="glass-card anim-fade-up rounded-2xl p-4 sm:p-5 text-left flex flex-col group">
            <div class="flex items-start justify-between gap-2 mb-3">
              <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-xl ${c.bg} ${c.text} flex items-center justify-center p-2 shrink-0">
                ${renderToolIcon(t)}
              </div>
              <span class="text-[10px] sm:text-[11px] font-medium px-2 py-0.5 rounded-full bg-slate-200/60 dark:bg-cyan-500/10 text-slate-600 dark:text-cyan-200/80">${t.cat}</span>
            </div>
            <h3 class="font-hud text-sm font-bold group-hover:text-[#2be8f3] transition mb-1">${t.name}</h3>
            <p class="text-xs text-slate-500 dark:text-slate-400 leading-relaxed flex-1">${t.desc}</p>
          </button>
        `;
      }).join('');
    }

    function openTool(id) {
      const tool = TOOLS.find(t => t.id === id); if (!tool) return;
      stopCamera(); currentTool = tool; state = {};
      const c = CAT_STYLE[tool.cat];
      document.getElementById('ws-icon').className = `w-10 h-10 sm:w-12 sm:h-12 rounded-xl ${c.bg} ${c.text} flex items-center justify-center shrink-0 p-2`;
      document.getElementById('ws-icon').innerHTML = renderToolIcon(tool);
      document.getElementById('ws-title').textContent = tool.name;
      document.getElementById('ws-cat').textContent = tool.cat;
      document.getElementById('ws-desc').textContent = tool.desc;
      document.getElementById('ws-result').classList.add('hidden');
      hideProgress();
      document.getElementById('workspace-backdrop').classList.remove('hidden');
      document.body.style.overflow = 'hidden';
      const fn = TOOL_UI[id]; if (fn) fn(document.getElementById('ws-body'));
    }
    function closeWorkspace() { stopCamera(); state={}; lastOutputBlob=null; if(resultURL){URL.revokeObjectURL(resultURL); resultURL=null;} document.getElementById('workspace-backdrop').classList.add('hidden'); document.body.style.overflow = ''; }
    function stopCamera() { if (cameraStream) { cameraStream.getTracks().forEach(t => t.stop()); cameraStream = null; } }

    async function renderElementToPdf(el, filename, title) {
      setProgress(45, 'Rendering layout to canvas...');
      const canvas = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff' });
      const imgBytes = await (await fetch(canvas.toDataURL('image/png'))).arrayBuffer();
      const out = await PDFDocument.create();
      const img = await out.embedPng(imgBytes);
      const page = out.addPage([img.width, img.height]);
      page.drawImage(img, { x: 0, y: 0, width: img.width, height: img.height });
      const bytes = await out.save();
      showResult(title, fmtBytes(bytes.byteLength), new Blob([bytes], { type: 'application/pdf' }), filename);
    }

    const TOOL_UI = {
      'invert-pdf'(body) {
        body.innerHTML = `
          ${dropzoneHTML('dz-inv', '.pdf', false, 'Drop a PDF to Invert Colours', 'Dark Mode, Sepia, or High Contrast for night reading')}
          <div id="inv-act" class="hidden mt-4 flex flex-wrap items-center gap-3">
            <select id="inv-mode" class="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-slate-950/70 border border-cyan-400/30 text-xs">
              <option value="dark">Dark Mode (Invert)</option>
              <option value="sepia">Sepia Reading</option>
              <option value="contrast">High Contrast</option>
            </select>
            ${primaryBtn('Apply Colour Mode', 'runInvertPdf()')}
          </div>
        `;
        bindDropzone('dz-inv', async ([f]) => { state = { buf: await f.arrayBuffer(), name: f.name }; document.getElementById('inv-act').classList.remove('hidden'); });
      },
      'target-compress'(body) {
        body.innerHTML = `
          ${dropzoneHTML('dz-tcmp', '.pdf', false, 'Drop a PDF for Target-Size Compression', 'Automatically steps down scale & JPEG quality to fit portal caps')}
          <div id="tcmp-act" class="hidden mt-4 flex flex-wrap items-center gap-3">
            <select id="tcmp-kb" class="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-slate-950/70 border border-cyan-400/30 text-xs">
              <option value="200">200 KB</option>
              <option value="500" selected>500 KB</option>
              <option value="1024">1 MB (1024 KB)</option>
              <option value="2048">2 MB (2048 KB)</option>
            </select>
            ${primaryBtn('Compress to Target', 'runTargetCompress()')}
          </div>
        `;
        bindDropzone('dz-tcmp', async ([f]) => { state = { buf: await f.arrayBuffer(), size: f.size, name: f.name }; document.getElementById('tcmp-act').classList.remove('hidden'); });
      },
      'size-analyzer'(body) {
        body.innerHTML = `
          ${dropzoneHTML('dz-an', '.pdf', false, 'Drop a PDF to Analyze Size & Bloat', 'Breaks down page count, dimensions, metadata & estimated page weights')}
          <div id="an-out" class="hidden mt-5 space-y-2"></div>
        `;
        bindDropzone('dz-an', async ([f]) => {
          setProgress(40, 'Inspecting PDF structure...');
          const buf = await f.arrayBuffer();
          const doc = await PDFDocument.load(buf);
          const pages = doc.getPages();
          const totalBytes = buf.byteLength;
          const avgPage = Math.round(totalBytes / Math.max(1, pages.length));
          hideProgress();
          const out = document.getElementById('an-out');
          out.classList.remove('hidden');
          out.innerHTML = `
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs font-mono">
              <div class="p-3.5 rounded-xl bg-slate-950/60 border border-cyan-400/20"><div class="text-cyan-300/70">Total Size</div><div class="text-lg font-bold text-white mt-1">${fmtBytes(totalBytes)}</div></div>
              <div class="p-3.5 rounded-xl bg-slate-950/60 border border-cyan-400/20"><div class="text-cyan-300/70">Pages</div><div class="text-lg font-bold text-white mt-1">${pages.length}</div></div>
              <div class="p-3.5 rounded-xl bg-slate-950/60 border border-cyan-400/20"><div class="text-cyan-300/70">Avg / Page</div><div class="text-lg font-bold text-amber-300 mt-1">${fmtBytes(avgPage)}</div></div>
            </div>
            <div class="p-3.5 rounded-xl bg-slate-950/60 border border-cyan-400/20 text-xs font-mono space-y-1 max-h-60 overflow-auto">
              <div class="text-cyan-300 mb-1">Title: ${doc.getTitle() || '—'} • Author: ${doc.getAuthor() || '—'}</div>
              ${pages.map((p, i) => { const { width, height } = p.getSize(); return `<div class="flex justify-between text-slate-300"><span>Page ${i + 1}</span><span>${Math.round(width)} × ${Math.round(height)} pt</span><span>~${fmtBytes(avgPage)}</span></div>`; }).join('')}
            </div>
          `;
        });
      },
      'book-slicer'(body) {
        body.innerHTML = `
          ${dropzoneHTML('dz-slice', '.pdf', false, 'Drop a two-page book scan PDF', 'Slices every page vertically down the middle into left & right pages')}
          <div id="slice-act" class="hidden mt-4">${primaryBtn('Slice Book Pages', 'runBookSlicer()')}</div>
        `;
        bindDropzone('dz-slice', async ([f]) => { state = { buf: await f.arrayBuffer(), name: f.name }; document.getElementById('slice-act').classList.remove('hidden'); });
      },
      'alternate-mix'(body) {
        state.odd = null; state.even = null;
        body.innerHTML = `
          <div class="grid sm:grid-cols-2 gap-4">
            ${dropzoneHTML('dz-odd', '.pdf', false, '1. Drop Odd Pages PDF', '1, 3, 5...')}
            ${dropzoneHTML('dz-even', '.pdf', false, '2. Drop Even Pages PDF', '2, 4, 6...')}
          </div>
          <div id="mix-status" class="mt-3 text-xs font-mono text-cyan-300"></div>
          <div id="mix-act" class="hidden mt-4">${primaryBtn('Interleave & Merge', 'runAlternateMix()')}</div>
        `;
        bindDropzone('dz-odd', async ([f]) => { state.odd = await f.arrayBuffer(); updateMixReady(); });
        bindDropzone('dz-even', async ([f]) => { state.even = await f.arrayBuffer(); updateMixReady(); });
      },
      'n-up'(body) {
        body.innerHTML = `
          ${dropzoneHTML('dz-nup', '.pdf', false, 'Drop a PDF for N-up Layout', 'Pack multiple pages onto one sheet or flip/mirror')}
          <div id="nup-act" class="hidden mt-4 flex flex-wrap items-center gap-3">
            <select id="nup-grid" class="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-slate-950/70 border border-cyan-400/30 text-xs">
              <option value="2">2-up (2×1)</option>
              <option value="4" selected>4-up (2×2)</option>
              <option value="6">6-up (3×2)</option>
              <option value="9">9-up (3×3)</option>
            </select>
            <label class="flex items-center gap-1.5 text-xs font-mono"><input id="nup-mirror" type="checkbox" class="accent-cyan-400"/> Flip / Mirror</label>
            ${primaryBtn('Generate Sheet PDF', 'runNup()')}
          </div>
        `;
        bindDropzone('dz-nup', async ([f]) => { state = { buf: await f.arrayBuffer(), name: f.name }; document.getElementById('nup-act').classList.remove('hidden'); });
      },
      'word-to-pdf'(body) {
        body.innerHTML = `${dropzoneHTML('dz-w2p', '.docx', false, 'Drop a Word (.docx) file here', 'Converted locally to HTML preview, then rendered to PDF')}<div id="w2p-prev" class="hidden mt-5 p-4 sm:p-6 rounded-xl bg-white text-slate-900 border border-slate-300 max-h-96 overflow-auto"></div><div id="w2p-act" class="hidden mt-4 flex justify-end">${primaryBtn('Export as PDF', 'renderElementToPdf(document.getElementById("w2p-prev"), "word-document.pdf", "Converted Word to PDF")')}</div>`;
        bindDropzone('dz-w2p', async ([f]) => { setProgress(35, 'Reading .docx document...'); const res = await mammoth.convertToHtml({ arrayBuffer: await f.arrayBuffer() }); hideProgress(); const prev = document.getElementById('w2p-prev'); prev.innerHTML = safePreview(res.value) || '<p>No text found.</p>'; prev.classList.remove('hidden'); document.getElementById('w2p-act').classList.remove('hidden'); });
      },
      'text-to-pdf'(body) {
        body.innerHTML = `<div class="space-y-3"><div class="flex flex-wrap items-center justify-between gap-2"><label class="text-xs font-semibold">Paste text or load a .txt / .md file</label><label class="px-3 py-1.5 rounded-lg bg-cyan-500/15 border border-cyan-400/35 text-xs font-semibold cursor-pointer">Load .txt/.md<input type="file" accept=".txt,.md" class="hidden" onchange="loadTextFile(event)"/></label></div><input id="t2p-title" placeholder="Document Title (optional)" class="w-full px-3.5 py-2 rounded-xl bg-slate-950/60 border border-cyan-400/25 text-sm outline-none"/><textarea id="t2p-body" rows="8" placeholder="Type your letter, notes, or report here..." class="w-full p-3.5 rounded-xl bg-slate-950/60 border border-cyan-400/25 text-sm font-mono outline-none"></textarea><div class="flex justify-end">${primaryBtn('Generate PDF', 'runTextToPdf()')}</div></div>`;
      },
      'excel-to-pdf'(body) {
        body.innerHTML = `${dropzoneHTML('dz-x2p', '.xlsx,.xls,.csv', false, 'Drop Excel (.xlsx) or CSV file', 'First sheet rendered as a clean printable table PDF')}<div id="x2p-prev" class="hidden mt-5 p-4 sm:p-5 rounded-xl bg-white text-slate-900 border border-slate-300 overflow-auto"></div><div id="x2p-act" class="hidden mt-4 flex justify-end">${primaryBtn('Export Table PDF', 'renderElementToPdf(document.getElementById("x2p-prev"), "spreadsheet.pdf", "Converted Excel/CSV to PDF")')}</div>`;
        bindDropzone('dz-x2p', async ([f]) => { const wb = XLSX.read(await f.arrayBuffer(), { type: 'array' }); const html = XLSX.utils.sheet_to_html(wb.Sheets[wb.SheetNames[0]]); const prev = document.getElementById('x2p-prev'); prev.innerHTML = `<style>table{width:100%;border-collapse:collapse;font-size:12px}th,td{border:1px solid #cbd5e1;padding:6px 8px;text-align:left}th{background:#f1f5f9}</style>${html}`; prev.classList.remove('hidden'); document.getElementById('x2p-act').classList.remove('hidden'); });
      },
      'receipt-grid'(body) {
        state.receipts = [];
        body.innerHTML = `${dropzoneHTML('dz-rcp', 'image/*', true, 'Drop receipt or bill photos', 'Pack multiple slips onto 2-up or 4-up A4 sheets')}<div id="rcp-opts" class="hidden mt-4 flex flex-wrap items-center gap-3"><select id="rcp-grid" class="w-full sm:w-auto px-3 py-2.5 rounded-xl bg-slate-950/70 border border-cyan-400/25 text-xs"><option value="2">2-up Sheet</option><option value="4" selected>4-up Grid</option></select>${primaryBtn('Build Expense PDF', 'runReceiptGrid()')}</div><div id="rcp-list" class="mt-3 text-xs font-mono text-cyan-200/80"></div>`;
        bindDropzone('dz-rcp', (files) => { state.receipts.push(...files); document.getElementById('rcp-opts').classList.remove('hidden'); document.getElementById('rcp-list').textContent = `${state.receipts.length} receipt(s) queued`; });
      },
      'img-to-pdf'(body) {
        state.images = [];
        body.innerHTML = `${dropzoneHTML('dz-img', 'image/png,image/jpeg,image/webp', true, 'Drop JPG/PNG/WebP images', 'Combine multiple images into one PDF')}<div id="img-grid" class="mt-4 grid grid-cols-3 sm:grid-cols-5 gap-2"></div><div id="img-opts" class="hidden mt-5">${primaryBtn('Create PDF', 'runImgToPdf()')}</div>`;
        bindDropzone('dz-img', (files) => { files.forEach(f => { const r = new FileReader(); r.onload = e => { state.images.push({ name: f.name, dataUrl: e.target.result, type: f.type }); renderImgGrid(); }; r.readAsDataURL(f); }); });
      },
      'html-to-pdf'(body) {
        body.innerHTML = `<div class="grid md:grid-cols-2 gap-4"><textarea id="html-input" rows="10" oninput="updateHtmlPreview()" class="w-full p-3 rounded-xl bg-slate-950 text-emerald-300 font-mono text-xs border border-white/10">&lt;div style="font-family:sans-serif;padding:24px;color:#0f172a"&gt;&lt;h1 style="color:#0891b2"&gt;Invoice&lt;/h1&gt;&lt;p&gt;100% Local Gaurxv-PDF-Verse output.&lt;/p&gt;&lt;/div&gt;</textarea><div id="html-preview" class="w-full h-[240px] overflow-auto rounded-xl bg-white text-slate-900 border border-slate-300"></div></div><div class="mt-4 flex justify-end">${primaryBtn('Render HTML to PDF', 'renderElementToPdf(document.getElementById("html-preview"), "html-doc.pdf", "Rendered HTML to PDF")')}</div>`;
        updateHtmlPreview();
      },
      'merge'(body) {
        state.files = [];
        body.innerHTML = `${dropzoneHTML('dz-merge', '.pdf', true, 'Drop multiple PDF files', 'Merged in upload order')}<div id="merge-list" class="mt-4 text-xs font-mono break-all"></div><div id="merge-act" class="hidden mt-4">${primaryBtn('Merge PDFs', 'runMerge()')}</div>`;
        bindDropzone('dz-merge', async (files) => { for (const f of files) state.files.push({ name: f.name, buf: await f.arrayBuffer() }); document.getElementById('merge-list').textContent = state.files.map(x => x.name).join(' + '); document.getElementById('merge-act').classList.toggle('hidden', state.files.length < 2); });
      },
      'split'(body) {
        body.innerHTML = `${dropzoneHTML('dz-split', '.pdf', false, 'Select PDF to split', 'Burst all pages into a ZIP')}<div id="split-act" class="hidden mt-4">${primaryBtn('Burst to ZIP', 'runSplitBurst()')}</div>`;
        bindDropzone('dz-split', async ([f]) => { state = { buf: await f.arrayBuffer(), name: f.name }; document.getElementById('split-act').classList.remove('hidden'); });
      },
      'rotate'(body) {
        body.innerHTML = `${dropzoneHTML('dz-rot', '.pdf', false, 'Select PDF to rotate', 'Rotates all pages 90° clockwise')}<div id="rot-act" class="hidden mt-4">${primaryBtn('Rotate 90°', 'runRotate()')}</div>`;
        bindDropzone('dz-rot', async ([f]) => { state = { buf: await f.arrayBuffer() }; document.getElementById('rot-act').classList.remove('hidden'); });
      },
      'compress'(body) {
        body.innerHTML = `${dropzoneHTML('dz-cmp', '.pdf', false, 'Select PDF to compress', 'Re-encodes pages at 65% JPEG quality')}<div id="cmp-act" class="hidden mt-4">${primaryBtn('Compress PDF', 'runCompress()')}</div>`;
        bindDropzone('dz-cmp', async ([f]) => { state = { buf: await f.arrayBuffer(), size: f.size }; document.getElementById('cmp-act').classList.remove('hidden'); });
      },
      'repair'(body) {
        body.innerHTML = `${dropzoneHTML('dz-rep', '.pdf', false, 'Select PDF to repair', 'Rebuilds PDF object streams')}<div id="rep-act" class="hidden mt-4">${primaryBtn('Repair PDF', 'runRepair()')}</div>`;
        bindDropzone('dz-rep', async ([f]) => { state = { buf: await f.arrayBuffer() }; document.getElementById('rep-act').classList.remove('hidden'); });
      },
      'pdf-to-word'(body) {
        body.innerHTML = `${dropzoneHTML('dz-w', '.pdf', false, 'Select PDF for .docx', 'Extracts text into Word format')}<div id="w-act" class="hidden mt-4">${primaryBtn('Export .docx', 'runPdfToWord()')}</div>`;
        bindDropzone('dz-w', async ([f]) => { state = { buf: await f.arrayBuffer(), name: f.name }; document.getElementById('w-act').classList.remove('hidden'); });
      },
      'pdf-to-excel'(body) {
        body.innerHTML = `${dropzoneHTML('dz-x', '.pdf', false, 'Select PDF for .xlsx', 'Extracts rows into Excel')}<div id="x-act" class="hidden mt-4">${primaryBtn('Export .xlsx', 'runPdfToExcel()')}</div>`;
        bindDropzone('dz-x', async ([f]) => { state = { buf: await f.arrayBuffer(), name: f.name }; document.getElementById('x-act').classList.remove('hidden'); });
      },
      'pdf-to-ppt'(body) {
        body.innerHTML = `${dropzoneHTML('dz-p', '.pdf', false, 'Select PDF for .pptx', 'Exports slide images to PowerPoint')}<div id="p-act" class="hidden mt-4">${primaryBtn('Export .pptx', 'runPdfToPpt()')}</div>`;
        bindDropzone('dz-p', async ([f]) => { state = { buf: await f.arrayBuffer(), name: f.name }; document.getElementById('p-act').classList.remove('hidden'); });
      },
      'pdf-to-img'(body) {
        body.innerHTML = `${dropzoneHTML('dz-i', '.pdf', false, 'Select PDF for PNG ZIP', 'Renders pages at 2x')}<div id="i-act" class="hidden mt-4">${primaryBtn('Export PNG ZIP', 'runPdfToImg()')}</div>`;
        bindDropzone('dz-i', async ([f]) => { state = { buf: await f.arrayBuffer() }; document.getElementById('i-act').classList.remove('hidden'); });
      },
      'pdf-to-md'(body) {
        body.innerHTML = `${dropzoneHTML('dz-md', '.pdf', false, 'Select PDF for Markdown', 'Extracts text to .md')}<textarea id="md-out" rows="8" class="hidden w-full mt-4 p-3 rounded-xl bg-slate-950 font-mono text-xs text-cyan-200"></textarea>`;
        bindDropzone('dz-md', async ([f]) => { const pdf = await pdfjsLib.getDocument({ isEvalSupported:false, cMapUrl:'/vendor/cmaps/', cMapPacked:true, standardFontDataUrl:'/vendor/standard_fonts/', data: await f.arrayBuffer() }).promise; let txt = ''; for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i); const tc = await p.getTextContent(); txt += `## Page ${i}\n` + tc.items.map(it => it.str).join(' ') + '\n\n'; } const ta = document.getElementById('md-out'); ta.value = txt; ta.classList.remove('hidden'); showResult('Extracted Markdown', `${pdf.numPages} pages`, new Blob([txt], { type: 'text/markdown' }), 'extracted.md'); });
      },
      'ocr'(body) {
        body.innerHTML = `${dropzoneHTML('dz-ocr', 'image/*,.pdf', false, 'Drop scan or image for OCR', 'Runs Tesseract.js locally')}<textarea id="ocr-out" rows="8" class="hidden w-full mt-4 p-3 rounded-xl bg-slate-950 font-mono text-xs text-emerald-300"></textarea>`;
        bindDropzone('dz-ocr', async ([f]) => { setProgress(30, 'Running Tesseract OCR...'); const res = await recognizeFile(f); const ta = document.getElementById('ocr-out'); ta.value = res.data.text; ta.classList.remove('hidden'); showResult('OCR Complete', `${res.data.text.length} chars`, new Blob([res.data.text], { type: 'text/plain' }), 'ocr.txt'); });
      },
      'watermark'(body) {
        body.innerHTML = `${dropzoneHTML('dz-wm', '.pdf', false, 'Select PDF to watermark', 'Enter your own watermark')}<div id="wm-act" class="hidden mt-4"><label class="block mb-2 text-sm">Watermark text<input id="wm-text" value="DRAFT" maxlength="80" class="block w-full rounded-xl p-3 glass-panel"></label>${primaryBtn('Apply Watermark', 'runWatermark()')}</div>`;
        bindDropzone('dz-wm', async ([f]) => { state = { buf: await f.arrayBuffer() }; document.getElementById('wm-act').classList.remove('hidden'); });
      },
      'page-numbers'(body) {
        body.innerHTML = `${dropzoneHTML('dz-pn', '.pdf', false, 'Select PDF for page numbers', 'Adds footer numbering')}<div id="pn-act" class="hidden mt-4">${primaryBtn('Add Page Numbers', 'runPageNumbers()')}</div>`;
        bindDropzone('dz-pn', async ([f]) => { state = { buf: await f.arrayBuffer() }; document.getElementById('pn-act').classList.remove('hidden'); });
      },
      'unlock'(body) {
        body.innerHTML = `${dropzoneHTML('dz-u', '.pdf', false, 'Select PDF to clean', 'Strips metadata')}<div id="u-act" class="hidden mt-4">${primaryBtn('Clean PDF', 'runUnlock()')}</div>`;
        bindDropzone('dz-u', async ([f]) => { state = { buf: await f.arrayBuffer() }; document.getElementById('u-act').classList.remove('hidden'); });
      },
      'organize'(body) { pageActionUI(body, 'organize'); },
      'remove-pages'(body) { pageActionUI(body, 'remove-pages'); },
      'extract-pages'(body) { pageActionUI(body, 'extract-pages'); },
      'crop'(body) { pageActionUI(body, 'crop'); },
      'metadata'(body) { pageActionUI(body, 'metadata'); },
      'flatten'(body) { pageActionUI(body, 'flatten'); },
    };

    function updateMixReady() {
      const s = document.getElementById('mix-status');
      s.textContent = `Odd: ${state.odd ? 'Ready' : 'Pending'} • Even: ${state.even ? 'Ready' : 'Pending'}`;
      if (state.odd && state.even) document.getElementById('mix-act').classList.remove('hidden');
    }

    async function runInvertPdf() {
      const mode = document.getElementById('inv-mode').value;
      const pdf = await pdfjsLib.getDocument({ isEvalSupported:false, cMapUrl:'/vendor/cmaps/', cMapPacked:true, standardFontDataUrl:'/vendor/standard_fonts/', data: state.buf.slice(0) }).promise;
      const out = await PDFDocument.create();
      for (let i = 1; i <= pdf.numPages; i++) {
        setProgress((i / pdf.numPages) * 90, `Transforming page ${i}/${pdf.numPages}...`);
        const p = await pdf.getPage(i), vp = p.getViewport({ scale: 1.35 });
        const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
        const ctx = c.getContext('2d');
        await p.render({ canvasContext: ctx, viewport: vp }).promise;
        const imgData = ctx.getImageData(0, 0, c.width, c.height);
        const d = imgData.data;
        for (let k = 0; k < d.length; k += 4) {
          if (mode === 'dark') { d[k] = 255 - d[k]; d[k + 1] = 255 - d[k + 1]; d[k + 2] = 255 - d[k + 2]; }
          else if (mode === 'sepia') { const r = d[k], g = d[k + 1], b = d[k + 2]; d[k] = Math.min(255, r * 0.39 + g * 0.77 + b * 0.19); d[k + 1] = Math.min(255, r * 0.35 + g * 0.69 + b * 0.17); d[k + 2] = Math.min(255, r * 0.27 + g * 0.53 + b * 0.13); }
          else { const avg = (d[k] + d[k + 1] + d[k + 2]) / 3; const v = avg > 140 ? 255 : 0; d[k] = d[k + 1] = d[k + 2] = v; }
        }
        ctx.putImageData(imgData, 0, 0);
        const jpg = await (await fetch(c.toDataURL('image/jpeg', 0.82))).arrayBuffer();
        const emb = await out.embedJpg(jpg);
        out.addPage([vp.width, vp.height]).drawImage(emb, { x: 0, y: 0, width: vp.width, height: vp.height });
      }
      const bytes = await out.save();
      showResult(`Inverted PDF (${mode})`, fmtBytes(bytes.byteLength), new Blob([bytes], { type: 'application/pdf' }), `inverted-${mode}.pdf`);
    }

    async function runTargetCompress() {
      const targetBytes = parseInt(document.getElementById('tcmp-kb').value, 10) * 1024; if (!Number.isFinite(targetBytes) || targetBytes < 1024) throw Error('Enter a valid target size');
      const pdf = await pdfjsLib.getDocument({ isEvalSupported:false, cMapUrl:'/vendor/cmaps/', cMapPacked:true, standardFontDataUrl:'/vendor/standard_fonts/', data: state.buf.slice(0) }).promise;
      let bestBytes = null;
      const configs = [[1.2, 0.75], [1.0, 0.58], [0.85, 0.42], [0.7, 0.3]];
      for (let idx = 0; idx < configs.length; idx++) {
        const [scale, q] = configs[idx];
        setProgress(((idx + 1) / configs.length) * 85, `Testing compression pass ${idx + 1}/${configs.length}...`);
        const out = await PDFDocument.create();
        for (let i = 1; i <= pdf.numPages; i++) {
          const p = await pdf.getPage(i), vp = p.getViewport({ scale });
          const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height;
          await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise;
          const jpg = await (await fetch(c.toDataURL('image/jpeg', q))).arrayBuffer();
          const emb = await out.embedJpg(jpg);
          out.addPage([vp.width, vp.height]).drawImage(emb, { x: 0, y: 0, width: vp.width, height: vp.height });
        }
        const bytes = await out.save();
        bestBytes = bytes;
        if (bytes.byteLength <= targetBytes) break;
      }
      showResult(bestBytes.byteLength <= targetBytes ? 'Target reached' : 'Target not reached – smallest attempt', `${fmtBytes(state.size)} → ${fmtBytes(bestBytes.byteLength)} (goal ${fmtBytes(targetBytes)})`, new Blob([bestBytes], { type: 'application/pdf' }), 'target-compressed.pdf');
    }

    async function runBookSlicer() {
      const src = await PDFDocument.load(state.buf);
      const out = await PDFDocument.create();
      for (let i = 0; i < src.getPageCount(); i++) {
        const p = src.getPage(i);
        const { width, height } = p.getSize();
        const half = width / 2;
        const [left] = await out.embedPages([p], [{ left: 0, bottom: 0, right: half, top: height }]);
        const [right] = await out.embedPages([p], [{ left: half, bottom: 0, right: width, top: height }]);
        out.addPage([half, height]).drawPage(left, { x: 0, y: 0, width: half, height });
        out.addPage([half, height]).drawPage(right, { x: 0, y: 0, width: half, height });
      }
      const bytes = await out.save();
      showResult('Sliced Book Pages', `${out.getPageCount()} pages`, new Blob([bytes], { type: 'application/pdf' }), 'book-sliced.pdf');
    }

    async function runAlternateMix() {
      const oddDoc = await PDFDocument.load(state.odd);
      const evenDoc = await PDFDocument.load(state.even);
      const out = await PDFDocument.create();
      const maxLen = Math.max(oddDoc.getPageCount(), evenDoc.getPageCount());
      for (let i = 0; i < maxLen; i++) {
        if (i < oddDoc.getPageCount()) { const [p] = await out.copyPages(oddDoc, [i]); out.addPage(p); }
        if (i < evenDoc.getPageCount()) { const [p] = await out.copyPages(evenDoc, [i]); out.addPage(p); }
      }
      const bytes = await out.save();
      showResult('Interleaved Duplex PDF', `${out.getPageCount()} pages`, new Blob([bytes], { type: 'application/pdf' }), 'mixed-duplex.pdf');
    }

    async function runNup() {
      const n = parseInt(document.getElementById('nup-grid').value, 10);
      const mirror = document.getElementById('nup-mirror').checked;
      const cols = n === 2 ? 2 : n === 4 ? 2 : 3;
      const rows = n === 2 ? 1 : n === 9 ? 3 : 2;
      const src = await PDFDocument.load(state.buf);
      const out = await PDFDocument.create();
      const embedded = await out.embedPages(src.getPages());
      const sheetW = 842, sheetH = 595, pad = 16;
      const cellW = (sheetW - pad * (cols + 1)) / cols, cellH = (sheetH - pad * (rows + 1)) / rows;
      for (let i = 0; i < embedded.length; i += n) {
        const page = out.addPage([sheetW, sheetH]);
        for (let k = 0; k < n && i + k < embedded.length; k++) {
          const ep = embedded[i + k];
          const r = Math.floor(k / cols), c = k % cols;
          const x = pad + c * (cellW + pad), y = sheetH - pad * (r + 1) - r * cellH - cellH;
          const scale = Math.min(cellW / ep.width, cellH / ep.height);
          const drawW = ep.width * scale, drawH = ep.height * scale;
          if (mirror) {
            page.drawPage(ep, { x: x + drawW, y, width: -drawW, height: drawH });
          } else {
            page.drawPage(ep, { x, y, width: drawW, height: drawH });
          }
        }
      }
      const bytes = await out.save();
      showResult(`Created ${n}-up Sheet PDF`, `${out.getPageCount()} sheets`, new Blob([bytes], { type: 'application/pdf' }), `nup-${n}.pdf`);
    }

    function loadTextFile(e) { const f = e.target.files[0]; if (!f) return; const r = new FileReader(); r.onload = () => { document.getElementById('t2p-body').value = r.result; }; r.readAsText(f); }
    async function runTextToPdf() {
      const title = document.getElementById('t2p-title').value.trim(); const raw = document.getElementById('t2p-body').value;
      if (!raw.trim()) return toast('Enter some text first', 'error');
      const doc = await PDFDocument.create(); const font = await doc.embedFont(StandardFonts.Helvetica); const bold = await doc.embedFont(StandardFonts.HelveticaBold);
      const lines = raw.replace(/\r/g, '').split('\n'); let page = doc.addPage([595, 842]); let y = 790;
      if (title) { page.drawText(title, { x: 48, y, size: 18, font: bold, color: rgb(0.05, 0.1, 0.18) }); y -= 34; }
      for (const line of lines) { const chunks = line.match(/.{1,82}(\s|$)/g) || ['']; for (const ch of chunks) { if (y < 52) { page = doc.addPage([595, 842]); y = 790; } page.drawText(ch.trim(), { x: 48, y, size: 11, font, color: rgb(0.12, 0.16, 0.22) }); y -= 17; } }
      const bytes = await doc.save(); showResult('Created PDF from Text', `${doc.getPageCount()} pages • ${fmtBytes(bytes.byteLength)}`, new Blob([bytes], { type: 'application/pdf' }), 'notes.pdf');
    }
    async function runReceiptGrid() {
      const cols = parseInt(document.getElementById('rcp-grid').value, 10) === 2 ? 1 : 2; const rows = 2;
      const doc = await PDFDocument.create(); const perPage = cols * rows; const imgs = [];
      for (const f of state.receipts) { const buf = await f.arrayBuffer(); imgs.push(f.type.includes('png') ? await doc.embedPng(buf) : await doc.embedJpg(buf)); }
      for (let i = 0; i < imgs.length; i += perPage) { const page = doc.addPage([595, 842]); const pad = 28, cellW = (595 - pad * (cols + 1)) / cols, cellH = (842 - pad * (rows + 1)) / rows; for (let k = 0; k < perPage && i + k < imgs.length; k++) { const img = imgs[i + k]; const r = Math.floor(k / cols), c = k % cols; const x = pad + c * (cellW + pad), y = 842 - pad * (r + 1) - r * cellH - cellH; const scale = Math.min(cellW / img.width, cellH / img.height); page.drawImage(img, { x, y, width: img.width * scale, height: img.height * scale }); } }
      const bytes = await doc.save(); showResult('Built Expense Sheet PDF', `${doc.getPageCount()} sheets`, new Blob([bytes], { type: 'application/pdf' }), 'expense-sheet.pdf');
    }
    function renderImgGrid() { document.getElementById('img-grid').innerHTML = state.images.map(im => `<img src="${im.dataUrl}" class="w-full h-24 object-cover rounded-xl border border-white/15"/>`).join(''); document.getElementById('img-opts').classList.toggle('hidden', !state.images.length); }
    async function runImgToPdf() { const out=await PDFDocument.create(); for(const im of state.images){const image=new Image(); image.src=im.dataUrl; await image.decode();const canvas=document.createElement('canvas');canvas.width=image.naturalWidth;canvas.height=image.naturalHeight;canvas.getContext('2d').drawImage(image,0,0);const emb=await out.embedPng(canvas.toDataURL('image/png'));out.addPage([emb.width,emb.height]).drawImage(emb,{x:0,y:0,width:emb.width,height:emb.height});canvas.width=0;}const bytes=await out.save();showResult('Created PDF from Images',fmtBytes(bytes.length),new Blob([bytes],{type:'application/pdf'}),'images.pdf');}
    function updateHtmlPreview() { document.getElementById('html-preview').innerHTML = safePreview(document.getElementById('html-input').value); }
    async function runMerge() { const out = await PDFDocument.create(); for (const f of state.files) { const d = await PDFDocument.load(f.buf); (await out.copyPages(d, d.getPageIndices())).forEach(p => out.addPage(p)); } const bytes = await out.save(); showResult('Merged PDFs', fmtBytes(bytes.byteLength), new Blob([bytes], { type: 'application/pdf' }), 'merged.pdf'); }
    async function runSplitBurst() { const src = await PDFDocument.load(state.buf), zip = new JSZip(); for (let i = 0; i < src.getPageCount(); i++) { const d = await PDFDocument.create(); const [p] = await d.copyPages(src, [i]); d.addPage(p); zip.file(`page-${i + 1}.pdf`, await d.save()); } const blob = await zip.generateAsync({ type: 'blob' }); showResult('Burst to ZIP', fmtBytes(blob.size), blob, 'pages.zip'); }
    async function runRotate() { const d = await PDFDocument.load(state.buf); d.getPages().forEach(p => p.setRotation(degrees((p.getRotation().angle + 90) % 360))); const bytes = await d.save(); showResult('Rotated PDF', fmtBytes(bytes.byteLength), new Blob([bytes], { type: 'application/pdf' }), 'rotated.pdf'); }
    async function runCompress() { const pdf = await pdfjsLib.getDocument({ isEvalSupported:false, cMapUrl:'/vendor/cmaps/', cMapPacked:true, standardFontDataUrl:'/vendor/standard_fonts/', data: state.buf.slice(0) }).promise, out = await PDFDocument.create(); for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i), vp = p.getViewport({ scale: 1.2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; const img = await out.embedJpg(await (await fetch(c.toDataURL('image/jpeg', 0.65))).arrayBuffer()); out.addPage([vp.width, vp.height]).drawImage(img, { x: 0, y: 0, width: vp.width, height: vp.height }); } const bytes = await out.save(); showResult('Compressed PDF', `${fmtBytes(state.size)} → ${fmtBytes(bytes.byteLength)}`, new Blob([bytes], { type: 'application/pdf' }), 'compressed.pdf'); }
    async function runRepair() { const d = await PDFDocument.load(state.buf); const bytes = await d.save({ useObjectStreams: true }); showResult('Repaired PDF', fmtBytes(bytes.byteLength), new Blob([bytes], { type: 'application/pdf' }), 'repaired.pdf'); }
    async function runPdfToWord() { const pdf = await pdfjsLib.getDocument({ isEvalSupported:false, cMapUrl:'/vendor/cmaps/', cMapPacked:true, standardFontDataUrl:'/vendor/standard_fonts/', data: state.buf.slice(0) }).promise, children = []; for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i); const tc = await p.getTextContent(); children.push(new docx.Paragraph(tc.items.map(it => it.str).join(' '))); } const blob = await docx.Packer.toBlob(new docx.Document({ sections: [{ children }] })); showResult('Exported Word', fmtBytes(blob.size), blob, 'document.docx'); }
    async function runPdfToExcel() { const pdf = await pdfjsLib.getDocument({ isEvalSupported:false, cMapUrl:'/vendor/cmaps/', cMapPacked:true, standardFontDataUrl:'/vendor/standard_fonts/', data: state.buf.slice(0) }).promise, wb = XLSX.utils.book_new(); for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i); const tc = await p.getTextContent(); XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(tc.items.map(it => [it.str])), `Page ${i}`); } const blob = new Blob([XLSX.write(wb, { bookType: 'xlsx', type: 'array' })], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }); showResult('Exported Excel', fmtBytes(blob.size), blob, 'table.xlsx'); }
    async function runPdfToPpt() { const pdf = await pdfjsLib.getDocument({ isEvalSupported:false, cMapUrl:'/vendor/cmaps/', cMapPacked:true, standardFontDataUrl:'/vendor/standard_fonts/', data: state.buf.slice(0) }).promise, pptx = new PptxGenJS(); for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i), vp = p.getViewport({ scale: 1.4 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; pptx.addSlide().addImage({ data: c.toDataURL('image/png'), x: 0, y: 0, w: '100%', h: '100%' }); } const blob = await pptx.write({ outputType: 'blob' }); showResult('Exported PowerPoint', fmtBytes(blob.size), blob, 'slides.pptx'); }
    async function runPdfToImg() { const pdf = await pdfjsLib.getDocument({ isEvalSupported:false, cMapUrl:'/vendor/cmaps/', cMapPacked:true, standardFontDataUrl:'/vendor/standard_fonts/', data: state.buf.slice(0) }).promise, zip = new JSZip(); for (let i = 1; i <= pdf.numPages; i++) { const p = await pdf.getPage(i), vp = p.getViewport({ scale: 2 }), c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; await p.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; zip.file(`page-${i}.png`, c.toDataURL('image/png').split(',')[1], { base64: true }); } const blob = await zip.generateAsync({ type: 'blob' }); showResult('Exported Images', fmtBytes(blob.size), blob, 'pages.zip'); }
    async function runWatermark() { const d = await PDFDocument.load(state.buf), f = await d.embedFont(StandardFonts.HelveticaBold); d.getPages().forEach(p => p.drawText(document.getElementById('wm-text')?.value || 'DRAFT', { x: 90, y: 380, size: 48, font: f, color: rgb(0.9, 0.2, 0.2), opacity: 0.25, rotate: degrees(35) })); const bytes = await d.save(); showResult('Watermarked PDF', fmtBytes(bytes.byteLength), new Blob([bytes], { type: 'application/pdf' }), 'watermarked.pdf'); }
    async function runPageNumbers() { const d = await PDFDocument.load(state.buf), f = await d.embedFont(StandardFonts.Helvetica), pages = d.getPages(); pages.forEach((p, i) => p.drawText(`Page ${i + 1} of ${pages.length}`, { x: p.getSize().width / 2 - 26, y: 20, size: 10, font: f })); const bytes = await d.save(); showResult('Added Page Numbers', fmtBytes(bytes.byteLength), new Blob([bytes], { type: 'application/pdf' }), 'numbered.pdf'); }
    async function runUnlock() { const d = await PDFDocument.load(state.buf); d.setTitle(''); d.setAuthor(''); d.setSubject(''); d.setKeywords([]); d.setCreator(''); d.setProducer(''); const bytes = await d.save(); showResult('Cleaned PDF', fmtBytes(bytes.byteLength), new Blob([bytes], { type: 'application/pdf' }), 'clean.pdf'); }

    renderCategories();
    renderTools();
    initSQLVault().catch(err => console.warn('Vault unavailable', err));
  

function escapeHtml(s) { return String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])); }
function safePreview(html) { return DOMPurify.sanitize(html, {ALLOWED_TAGS:['div','span','p','h1','h2','h3','h4','h5','h6','table','tbody','thead','tr','td','th','ul','ol','li','strong','b','i','em','br','pre','code','hr','blockquote'], ALLOWED_ATTR:['colspan','rowspan']}); }
function reportError(err) { hideProgress(); toast(err?.message || 'Unable to process this file', 'error'); console.error(err); }
window.addEventListener('unhandledrejection', e => { e.preventDefault(); reportError(e.reason); });
function downloadBlob(blob, filename) { const url=URL.createObjectURL(blob); const a=document.createElement('a'); a.href=url; a.download=filename; a.click(); setTimeout(()=>URL.revokeObjectURL(url),60000); }
async function archiveResult() { if(!lastOutputBlob || !sqlDB) return toast('Vault is not available', 'error'); await saveDocToVault(lastOutputName, currentTool?.id || 'tool', new Uint8Array(await lastOutputBlob.arrayBuffer()), lastOutputBlob.type); }
async function recognizeFile(file) {
 const worker=await Tesseract.createWorker('eng',1,{workerPath:'/vendor/worker.min.js',corePath:'/vendor/tesseract-core',langPath:'/vendor/ocr',workerBlobURL:false});
 try {
  if(!file.name.toLowerCase().endsWith('.pdf')) return await worker.recognize(file);
  const pdf=await pdfjsLib.getDocument({data:await file.arrayBuffer(),isEvalSupported:false}).promise;
  let text='';
  try { for(let n=1;n<=pdf.numPages;n++){setProgress(10+80*n/pdf.numPages,'Recognizing page '+n);const page=await pdf.getPage(n); const viewport=page.getViewport({scale:1.5}); const canvas=document.createElement('canvas');canvas.width=viewport.width;canvas.height=viewport.height;await page.render({canvasContext:canvas.getContext('2d'),viewport}).promise;text+=(await worker.recognize(canvas)).data.text+'\n';canvas.width=0; } } finally { await pdf.destroy(); }
  return {data:{text}};
 } finally { await worker.terminate(); }
}
function pageActionUI(body,kind) {
 const prompt={organize:'Page order (e.g. 3,1,2)', 'remove-pages':'Pages to remove (e.g. 2,4-6)', 'extract-pages':'Pages to extract (e.g. 1,3-5)',crop:'Uniform crop margin in points (e.g. 18)',metadata:'Document title',flatten:'Flatten interactive form fields'}[kind];
 body.innerHTML=dropzoneHTML('dz-page','.pdf',false,'Select PDF','Processed on your device')+'<div id="page-act" class="hidden mt-4 space-y-3"><label class="block text-sm">'+prompt+'<input id="page-value" class="block w-full p-3 rounded-xl glass-panel" '+(kind==='flatten'?'hidden':'')+'></label><p id="page-count" class="text-xs"></p>'+primaryBtn('Process PDF',"runPageAction('"+kind+"')")+'</div>';
 bindDropzone('dz-page',async([f])=>{state.buf=await f.arrayBuffer();const doc=await PDFDocument.load(state.buf);document.getElementById('page-count').textContent=doc.getPageCount()+' pages';document.getElementById('page-act').classList.remove('hidden');});
}
function pageSelection(value,count) { if(!value.trim())throw Error('Enter page numbers.'); const a=[];for(const part of value.split(',')){const m=part.trim().match(/^(\d+)(?:\s*-\s*(\d+))?$/);if(!m)throw Error('Invalid page range');const start=Number(m[1]),end=Number(m[2]||m[1]);if(start<1||end>count||end<start)throw Error('Page outside document');for(let i=start;i<=end;i++)a.push(i-1);}return [...new Set(a)];}
async function runPageAction(kind) { const doc=await PDFDocument.load(state.buf);const value=document.getElementById('page-value').value;let out=doc;const count=doc.getPageCount();
 if(['organize','remove-pages','extract-pages'].includes(kind)){let pages=pageSelection(value,count);if(kind==='remove-pages')pages=Array.from({length:count},(_,i)=>i).filter(i=>!pages.includes(i));if(!pages.length)throw Error('Keep at least one page');out=await PDFDocument.create();for(const p of await out.copyPages(doc,pages))out.addPage(p);}
 else if(kind==='crop'){const n=Number(value);if(!Number.isFinite(n)||n<0)throw Error('Enter a positive margin');for(const p of doc.getPages()){const b=p.getCropBox();if(n*2>=Math.min(b.width,b.height))throw Error('Margin exceeds page size');p.setCropBox(b.x+n,b.y+n,b.width-2*n,b.height-2*n);}}
 else if(kind==='flatten')doc.getForm().flatten();else if(kind==='metadata'){doc.setTitle(value);doc.setAuthor('');doc.setSubject('');doc.setKeywords([]);}
 const bytes=await out.save();showResult('PDF processed',fmtBytes(bytes.length),new Blob([bytes],{type:'application/pdf'}),kind+'.pdf');}
