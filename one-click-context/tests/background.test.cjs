/* Production background.js tests with mocked Chrome APIs; not browser API integration. */
const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const path = require('node:path');
const {webcrypto} = require('node:crypto');
const source = fs.readFileSync(path.join(__dirname, '..', 'background.js'), 'utf8');
const contentSource = fs.readFileSync(path.join(__dirname, '..', 'content.js'), 'utf8');
const regionsSource = fs.readFileSync(path.join(__dirname, '..', 'capture-regions.js'), 'utf8');
const inventorySource = fs.readFileSync(path.join(__dirname, '..', 'artifact-inventory.js'), 'utf8');
const id = n => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

function snapshot(text = 'old', extra = {}) {
  return {schemaVersion: 1, captureId: id(1), revision: 1, text, status: 'BEST_EFFORT', warnings: [],
    capturedAt: '2026-09-08T23:21:23.000Z', sourceTabId: 1, sourceDocumentId: 'doc-1', ...extra};
}
function area(seed = {}) {
  const data = structuredClone(seed);
  return {data, get: async keys => {
    if (typeof keys === 'string') return {[keys]: data[keys]};
    const out = {}; for (const key of keys || Object.keys(data)) out[key] = data[key]; return out;
  }, set: async values => Object.assign(data, structuredClone(values)), remove: async key => {
    for (const item of Array.isArray(key) ? key : [key]) delete data[item];
  }, clear: async () => { for (const key of Object.keys(data)) delete data[key]; }, setAccessLevel: async () => {}};
}
function harness({capture, captureResults, injectionError, clipboardError, beforeOffscreen, beforeInjection, beforeLocalSet, session, local, downloadError, localSetError, activeTab = true} = {}) {
  const writes = [], opened = [], downloadCalls = [], notifications = [], captureOptions = [], screenshotCalls = [], handlers = {};
  const sessionArea = area(session || {capture: snapshot()}); const localArea = area(local);
  if (localSetError) localArea.set = async () => { throw new Error(localSetError); };
  if(beforeLocalSet){const original=localArea.set;localArea.set=async values=>{await beforeLocalSet();return original(values);};}
  let injections = 0, uuid = 10;
  const chrome = {
    action: {onClicked: {addListener: fn => handlers.action = fn}, setBadgeText: async () => {}, setTitle: async () => {}},
    runtime: {id: 'test-id', getURL: x => `chrome-extension://test-id/${x}`, getContexts: async () => [],
      onInstalled: {addListener: fn => handlers.installed = fn}, onMessage: {addListener: fn => handlers.message = fn},
      sendMessage: async msg => { if (msg.target === 'offscreen') { if (clipboardError) return {ok:false,error:'blocked'}; writes.push(msg.text); return {ok:true}; }}},
    offscreen: {createDocument: async () => { await beforeOffscreen?.(); }},
    storage: {session: sessionArea, local: localArea},
    tabs: {create: async data => { opened.push(data); }, query: async () => [{id:1,url:'https://example.org/chat',active:true}], get: async tabId => ({id:tabId,active:activeTab,windowId:7}),
      captureVisibleTab: async (windowId, options) => { screenshotCalls.push({windowId,options}); return 'data:image/png;base64,iVBORw0KGgo='; }},
    contextMenus: {removeAll: cb => cb(), create: () => {}, onClicked: {addListener: fn => handlers.menu = fn}},
    downloads: {download: async spec => { if (downloadError) throw new Error(downloadError); downloadCalls.push(spec); return downloadCalls.length; },
      onChanged: {addListener: fn => handlers.downloadChanged = fn}},
    scripting: {executeScript: async spec => {
      injections++; if (spec.files) await beforeInjection?.(); if (injectionError) throw new Error(injectionError);
      if (spec.func?.toString().includes('__occCapture')) { captureOptions.push(structuredClone(spec.args[0])); return captureResults ?? [{result: capture}]; }
      if (spec.args?.[0]?.kind) notifications.push(spec.args[0]); return [];
    }}
  };
  const crypto = {subtle: webcrypto.subtle, randomUUID: () => id(uuid++)};
  const context = vm.createContext({chrome, TextEncoder, console, crypto, btoa: s => Buffer.from(s, 'binary').toString('base64'), setTimeout});
  vm.runInContext(source, context);
  function run(url = 'https://example.org/chat', tabId = 1, sourceMode = 'auto') { return vm.runInContext(`run({id:${tabId},url:${JSON.stringify(url)}},true,${JSON.stringify(sourceMode)})`, context); }
  function message(msg, sender = {id:'test-id', url:'chrome-extension://test-id/viewer.html'}) {
    return new Promise(resolve => { const keep = handlers.message(msg, sender, resolve); if (!keep) resolve({ignored:true}); });
  }
  return {writes, opened, downloadCalls, notifications, captureOptions, screenshotCalls, handlers, session:sessionArea.data, local:localArea.data, run, message,
    get injections() { return injections; }};
}
function decodeDownload(spec) { return Buffer.from(spec.url.split(',')[1], 'base64'); }
const librarySender={id:'test-id',url:'chrome-extension://test-id/library.html'};

test('capture source mode is passed only as a bounded production option',async()=>{
 const h=harness({capture:{text:'fixture',status:'BEST_EFFORT',warnings:[]}});
 for(const mode of ['auto','chat','document','chat+document'])await h.run('https://example.org',1,mode);
 assert.deepEqual(h.captureOptions.map(x=>x.sourceMode),['auto','chat','document','chat+document']);
 assert.ok(h.captureOptions.every(x=>Object.keys(x).sort().join(',')==='operationToken,scroll,sourceMode'));
});
test('region selector has no privileged side effects or broad body fallback',()=>{
 for(const forbidden of ['chrome.','fetch(','XMLHttpRequest','navigator.clipboard','scrollTo(','postMessage(','document.body.innerText'])assert.equal(regionsSource.includes(forbidden),false,forbidden);
 assert.match(contentSource,/if \(!event\.isTrusted\) return/);
 for(const forbidden of ['chrome.','fetch(','XMLHttpRequest','navigator.clipboard','scrollTo(','postMessage(','\.click('])assert.equal(inventorySource.includes(forbidden),false,forbidden);
 assert.match(source,/files: \['artifact-inventory\.js', 'capture-regions\.js', 'content\.js'\]/);
});
test('explicit captures accumulate across tabs and export a session without rescanning',async()=>{const result={text:'Привет 👋\r\ncode_\\ +/-',status:'PARTIAL',warnings:['time limit']};const h=harness({capture:result});await h.run('https://example.org/a',1);await h.run('https://example.org/b',2);assert.equal(h.session.recentCaptures.length,2);const before=h.injections,writes=h.writes.length;const r=await h.message({target:'library',type:'downloadRecent'},librarySender);assert.equal(r.ok,true);const text=decodeDownload(h.downloadCalls[0]).toString();assert.equal(text.split(result.text).length-1,2);assert.equal(h.injections,before);assert.equal(h.writes.length,writes);assert.deepEqual(h.local,{});});
test('recent session survives worker recreation but not full session loss',async()=>{const h=harness({capture:{text:'snapshot',status:'BEST_EFFORT',warnings:[]}});await h.run();const restored=harness({session:h.session});assert.equal((await restored.message({target:'library',type:'getRecent'},librarySender)).captures.length,1);const restarted=harness({session:{},local:h.local});assert.equal((await restarted.message({target:'library',type:'getRecent'},librarySender)).captures.length,0);});
test('full recent memory retains old entries and still accepts latest capture',async()=>{const previous=Array.from({length:50},(_,i)=>snapshot('old',{captureId:id(i+100)}));const h=harness({session:{recentCaptures:previous},capture:{text:'new',status:'BEST_EFFORT',warnings:[]}});await h.run();assert.equal(h.session.capture.text,'new');assert.equal(h.session.recentCaptures.length,50);assert.match(h.session.recentWarning,/заполнена/);assert.ok(h.notifications.some(n=>n.text.includes('заполнена')));});
test('clear recent memory defeats late operation without deleting last snapshot',async()=>{let release,entered;const gate=new Promise(r=>release=r),start=new Promise(r=>entered=r);const h=harness({capture:{text:'new',status:'BEST_EFFORT',warnings:[]},beforeInjection:async()=>{entered();await gate;}});const pending=h.run();await start;await h.message({target:'library',type:'clearRecent'},librarySender);release();await pending;assert.equal(h.session.recentCaptures.length,0);assert.equal(h.session.capture.text,'new');});
test('content scripts cannot read clear or export other session captures',async()=>{const h=harness();for(const type of ['getRecent','clearRecent','downloadRecent']){const r=await h.message({target:'library',type},{id:'test-id',url:'https://example.org',tab:{id:1}});assert.equal(r.ignored,true);}assert.equal(h.downloadCalls.length,0);});

test('simultaneous captures reserve one operation before asynchronous revision allocation',async()=>{
 const h=harness({capture:{text:'one',status:'BEST_EFFORT',warnings:[]}});
 await Promise.all([h.run('https://example.org/a',1),h.run('https://example.org/b',2)]);
 assert.equal(h.writes.length,1);assert.equal(h.session.capture.sourceTabId,1);
});
test('clear queued during a delayed persist removes the completed write',async()=>{
 let release,entered;const started=new Promise(r=>entered=r);const gate=new Promise(r=>release=r);
 const h=harness({beforeLocalSet:async()=>{entered();await gate;}});
 const pending=h.message({target:'worker',type:'persist',captureId:id(1),revision:1,clearEpoch:0});await started;
 const clear=h.message({target:'worker',type:'clear'});release();await pending;await clear;
 assert.equal(h.local.savedCapture,undefined);assert.equal(h.session.capture,undefined);
});
test('notification routes require an explicit snapshot identity',async()=>{
 const h=harness();for(const type of ['downloadCapture','openCapture'])assert.equal((await h.message({target:'worker',type,userGesture:true},{id:'test-id',tab:{id:1},documentId:'doc-1',url:'https://example.org'})).ignored,true);
 assert.equal(h.downloadCalls.length,0);
});

test('library route exposes only accepted capture to the exact trusted library page', async () => {
 const h=harness(); const req={target:'library',type:'getCapture'};
 assert.equal((await h.message(req,{id:'test-id',url:'chrome-extension://test-id/library.html'})).capture.text,'old');
 for(const sender of [{id:'other',url:'chrome-extension://test-id/library.html'},{id:'test-id',url:'https://example.org'},{id:'test-id',url:'chrome-extension://test-id/library.html',tab:{id:1}}]) assert.equal((await h.message(req,sender)).ignored,true);
 assert.equal((await h.message({target:'library',type:'clear'},{id:'test-id',url:'chrome-extension://test-id/library.html'})).ignored,true);
 assert.equal(h.session.capture.text,'old');assert.equal(h.writes.length,0);
});

test('successful capture retains exact UTF-8 and writes clipboard once', async () => {
  const text = 'Кириллица 😀\n  code\\path\r\n_under_\n+plus\n-minus'; const h = harness({capture:{text,status:'BEST_EFFORT',warnings:[],count:1}});
  await h.run(); assert.deepEqual(h.writes, [text]); assert.equal(h.session.capture.text, text);
});
test('failed new capture preserves previous accepted snapshot', async () => {
  const old = snapshot('precious'); const h = harness({session:{capture:old}, injectionError:'denied'}); await h.run();
  assert.equal(h.session.capture.text, 'precious'); assert.equal(h.session.jobStatus, 'ERROR');
});
test('cancelled new capture preserves previous accepted snapshot and does not copy', async () => {
  let release, entered; const ready = new Promise(r => entered=r), gate = new Promise(r => release=r);
  const h = harness({capture:{text:'new',status:'RAW_TEXT',warnings:[]},beforeInjection:async()=>{entered();await gate}});
  const task=h.run(); await ready; await h.run(); release(); await task;
  assert.equal(h.session.capture.text,'old'); assert.equal(h.writes.length,0); assert.equal(h.session.jobStatus,'CANCELLED');
});
test('clipboard rejection does not discard capture or prevent download', async () => {
  const h=harness({capture:{text:'download me',status:'PARTIAL',warnings:['Time bound reached.']},clipboardError:true}); await h.run();
  const c=h.session.capture; const r=await h.message({target:'worker',type:'downloadStored',captureId:c.captureId,revision:c.revision});
  assert.equal(r.ok,true); assert.deepEqual(decodeDownload(h.downloadCalls[0]),Buffer.from('download me')); assert.match(h.session.lastError,/blocked/);
});
test('181,807-byte PARTIAL snapshot downloads without loss', async () => {
  const text='я'.repeat(90903)+'a'; assert.equal(Buffer.byteLength(text),181807);
  const c=snapshot(text,{status:'PARTIAL',warnings:['Time/step bound reached.']}); const h=harness({session:{capture:c}});
  const r=await h.message({target:'worker',type:'downloadStored',captureId:c.captureId,revision:c.revision});
  assert.equal(r.ok,true); assert.deepEqual(decodeDownload(h.downloadCalls[0]),Buffer.from(text));
});
test('safe filename has status, no URL data, and uniquifies collisions', async () => {
  const c=snapshot('x',{status:'PARTIAL',source:'https://host/secret?q=token'}), h=harness({session:{capture:c}});
  await h.message({target:'worker',type:'downloadStored',captureId:c.captureId,revision:c.revision});
  assert.equal(h.downloadCalls[0].filename,'context_2026-09-08_23-21-23_PARTIAL.txt');
  assert.equal(h.downloadCalls[0].conflictAction,'uniquify'); assert(!h.downloadCalls[0].filename.includes('secret'));
});
test('missing, empty, unsupported and oversized capture results are diagnosed without replacing the prior snapshot', async () => {
  const cases = [
    {capture:undefined, reason:/CAPTURE_RESULT_MISSING/},
    {capture:{text:'   ',status:'RAW_TEXT',warnings:[]}, reason:/CAPTURE_TEXT_EMPTY/},
    {capture:{text:'text',status:'UNKNOWN',warnings:[]}, reason:/CAPTURE_STATUS_INVALID/},
    {capture:{text:'a'.repeat(2200001),status:'RAW_TEXT',warnings:[]}, reason:/CAPTURE_OUTPUT_TOO_LARGE/}
  ];
  for (const item of cases) {
    const h=harness({capture:item.capture});
    await h.run();
    assert.equal(h.session.capture.text,'old');
    assert.equal(h.writes.length,0);
    assert.equal(h.session.jobStatus,'ERROR');
    assert.match(h.session.lastError,item.reason);
  }
  const noFrame=harness({captureResults:[]});
  await noFrame.run();
  assert.equal(noFrame.session.capture.text,'old');
  assert.equal(noFrame.writes.length,0);
  assert.match(noFrame.session.lastError,/CAPTURE_NO_FRAME_RESULT/);
});
test('content capture handles empty text/plain, selected-region fallback and the final wrapper byte bound', () => {
  assert.match(contentSource,/TEXT_DOCUMENT_EMPTY/);
  assert.match(contentSource,/CHAT_SELECTORS_EMPTY/);
  assert.match(contentSource,/CHAT_CAPTURE_NO_SCOPED_ROOT/);
  assert.match(contentSource,/target\.root !== document\.body/);
  assert.match(contentSource,/FINAL_OUTPUT_BYTE_BOUND_REACHED/);
  assert.match(contentSource,/CAPTURE_NO_COMPLETE_BLOCK_FITS/);
});
test('stale notification cannot substitute newer snapshot', async () => {
  const newer=snapshot('new',{captureId:id(2),revision:2}); const h=harness({session:{capture:newer}});
  const r=await h.message({target:'worker',type:'downloadCapture',captureId:id(1),revision:1,userGesture:true},
    {id:'test-id',url:'https://example.org',tab:{id:1},documentId:'doc-1'});
  assert.equal(r.ok,false); assert.equal(h.downloadCalls.length,0); assert.match(r.error,/больше недоступен/);
});
test('content download verifies tab, document, gesture and capture id', async () => {
  const c=snapshot('owned'), h=harness({session:{capture:c}}), base={id:'test-id',url:'https://example.org',tab:{id:1},documentId:'doc-1'};
  assert.equal((await h.message({target:'worker',type:'downloadCapture',captureId:c.captureId,revision:1,userGesture:true},base)).ok,true);
  for (const sender of [{...base,tab:{id:2}},{...base,documentId:'other'}]) assert.equal((await h.message({target:'worker',type:'downloadCapture',captureId:c.captureId,revision:1,userGesture:true},sender)).ok,false);
  assert.equal((await h.message({target:'worker',type:'downloadCapture',captureId:c.captureId,revision:1,userGesture:false},base)).ignored,true);
});
test('explicit screenshot captures one active visible tab and never reads page or clipboard', async () => {
  const c=snapshot('owned'), h=harness({session:{capture:c}}), sender={id:'test-id',url:'https://example.org',tab:{id:1,windowId:7},documentId:'doc-1'};
  const before=h.injections, writes=h.writes.length;
  const result=await h.message({target:'worker',type:'captureScreenshot',captureId:c.captureId,revision:1,userGesture:true},sender);
  assert.equal(result.ok,true);assert.equal(h.screenshotCalls.length,1);assert.equal(h.downloadCalls.length,1);
  assert.equal(h.downloadCalls[0].filename,'context_2026-09-08_23-21-23_BEST_EFFORT_VISIBLE.png');
  assert.equal(h.injections,before);assert.equal(h.writes.length,writes);
});
test('screenshot rejects stale, foreign, synthetic, and inactive requests', async () => {
  const c=snapshot('owned'), sender={id:'test-id',url:'https://example.org',tab:{id:1,windowId:7},documentId:'doc-1'};
  const h=harness({session:{capture:c}});
  assert.equal((await h.message({target:'worker',type:'captureScreenshot',captureId:id(2),revision:2,userGesture:true},sender)).ok,false);
  assert.equal((await h.message({target:'worker',type:'captureScreenshot',captureId:c.captureId,revision:1,userGesture:true},{...sender,tab:{id:2,windowId:7}})).ok,false);
  assert.equal((await h.message({target:'worker',type:'captureScreenshot',captureId:c.captureId,revision:1,userGesture:false},sender)).ignored,true);
  const inactive=harness({session:{capture:c},activeTab:false});
  assert.equal((await inactive.message({target:'worker',type:'captureScreenshot',captureId:c.captureId,revision:1,userGesture:true},sender)).ok,false);
  assert.equal(h.screenshotCalls.length,0);assert.equal(inactive.screenshotCalls.length,0);
});
test('menu download works without source tab and reads no clipboard', async () => {
  const h=harness({session:{capture:snapshot('menu')}}); h.handlers.menu({menuItemId:'download'}, undefined); await new Promise(r=>setTimeout(r,5));
  assert.equal(h.downloadCalls.length,1); assert.equal(h.writes.length,0); assert.deepEqual(decodeDownload(h.downloadCalls[0]),Buffer.from('menu'));
});
test('one request creates exactly one download and reports interruption', async () => {
  const c=snapshot('once'),h=harness({session:{capture:c}}); await h.message({target:'worker',type:'downloadStored',captureId:c.captureId,revision:1});
  assert.equal(h.downloadCalls.length,1); h.handlers.downloadChanged({id:1,state:{current:'interrupted'},error:{current:'USER_CANCELED'}}); assert.equal(h.downloadCalls.length,1);
});
test('explicit consent route persists; ordinary capture never writes local', async () => {
  const h1=harness({capture:{text:'new',status:'RAW_TEXT',warnings:[]}}); await h1.run(); assert.equal(h1.local.savedCapture,undefined);
  const c=h1.session.capture; const r=await h1.message({target:'worker',type:'persist',captureId:c.captureId,revision:c.revision,clearEpoch:0});
  assert.equal(r.ok,true); assert.equal(h1.local.savedCapture.text,'new');
});
test('local saved snapshot survives worker recreation', async () => {
  const c=snapshot('restart'); const h=harness({session:{},local:{savedCapture:c}});
  const state=await h.message({target:'worker',type:'getState'}); assert.equal(state.session,null); assert.equal(state.saved.text,'restart');
});
test('invalid restored schema, status, or size is ignored', async () => {
  for (const bad of [{...snapshot(),schemaVersion:2},{...snapshot(),status:'CANCELLED'},{...snapshot(),text:'x'.repeat(2200001)}]) {
    const h=harness({session:{capture:bad}}), state=await h.message({target:'worker',type:'getState'}); assert.equal(state.session,null);
  }
});
test('quota failure preserves former saved copy', async () => {
  const prior=snapshot('prior',{captureId:id(3)}), current=snapshot('current');
  const h=harness({session:{capture:current},local:{savedCapture:prior},localSetError:'QUOTA_BYTES'});
  const result=await h.message({target:'worker',type:'persist',captureId:current.captureId,revision:1,clearEpoch:0});
  assert.equal(result.ok,false); assert.match(result.error,/QUOTA_BYTES/); assert.equal(h.local.savedCapture.text,'prior');
});
test('clear removes session/local and stale viewer cannot persist', async () => {
  const c=snapshot('secret'),h=harness({session:{capture:c},local:{savedCapture:c}}); const cleared=await h.message({target:'worker',type:'clear'}); assert.equal(cleared.ok,true);
  assert.equal(h.session.capture,undefined); assert.equal(h.local.savedCapture,undefined);
  const stale=await h.message({target:'worker',type:'persist',captureId:c.captureId,revision:1,clearEpoch:0}); assert.equal(stale.ok,false); assert.equal(h.local.savedCapture,undefined);
});
test('late capture after clear cannot resurrect data', async () => {
  let release,entered; const ready=new Promise(r=>entered=r), gate=new Promise(r=>release=r);
  const h=harness({capture:{text:'late',status:'RAW_TEXT',warnings:[]},beforeInjection:async()=>{entered();await gate}}); const task=h.run(); await ready;
  await h.message({target:'worker',type:'clear'}); release(); await task; assert.equal(h.session.capture,undefined);
});
test('untrusted sender cannot use privileged viewer routes', async () => {
  const h=harness(); const r=await h.message({target:'worker',type:'clear'},{id:'test-id',url:'https://evil.example',tab:{id:1}});
  assert.equal(r.ignored,true); assert(h.session.capture);
});
test('quick popup route is restricted to its own extension page and returns the fresh capture',async()=>{
 const h=harness({capture:snapshot('fresh popup capture')});
 const bad=await h.message({target:'quick-popup',type:'captureActiveTab'},{id:'test-id',url:'https://evil.example',tab:{id:1}});
 assert.equal(bad.ignored,true);assert.equal(h.injections,0);
 const good=await h.message({target:'quick-popup',type:'captureActiveTab'},{id:'test-id',url:'chrome-extension://test-id/quick-popup.html'});
 assert.equal(good.ok,true);assert.equal(good.capture.text,'fresh popup capture');
});
test('manifest is MV3 with side panel and explicit optional browser/native scope', () => {
  const m=JSON.parse(fs.readFileSync(path.join(__dirname,'..','manifest.json'),'utf8'));
  assert.equal(m.manifest_version,3); assert.equal(m.version,'0.13.0');
  assert.equal(m.commands['capture-current-tab'].suggested_key.default,'Alt+Shift+K'); assert.equal(m.action.default_popup,'quick-popup.html'); assert.equal(m.host_permissions,undefined);
  for(const p of ['cookies','history','clipboardRead','debugger','all_urls']) assert(!m.permissions.includes(p));
  for(const p of ['activeTab','downloads','sidePanel']) assert(m.permissions.includes(p));
  assert.deepEqual(m.optional_permissions,['nativeMessaging','tabs']);
  assert.deepEqual(m.optional_host_permissions,['https://*/*','http://*/*']);
  assert(!m.permissions.includes('nativeMessaging'));assert(!m.permissions.includes('tabs'));
  assert.equal(m.side_panel.default_path,'agentos/sidepanel.html');
});
test('artifact inventory is accepted only with bounded versioned fields', async () => {
  const artifacts={schemaVersion:2,limited:false,items:[{id:'artifact-1',kind:'file-link',method:'USER_DOWNLOAD_IMPORT',state:'AVAILABLE',label:'report.pdf',source:'https://example.org/report.pdf',decision:'IMPORT_ORIGINAL',reason:'Exact bytes',requiresUser:true}]};
  const good=snapshot('with inventory',{artifacts}), h=harness({session:{capture:good}});
  assert.equal((await h.message({target:'worker',type:'getState'})).session.artifacts.items.length,1);
  const legacy={schemaVersion:1,limited:false,items:[{id:'artifact-1',kind:'file-link',method:'USER_DOWNLOAD_IMPORT',state:'AVAILABLE',label:'old.txt',source:''}]};
  assert((await harness({session:{capture:snapshot('legacy',{artifacts:legacy})}}).message({target:'worker',type:'getState'})).session);
  for(const bad of [{...artifacts,schemaVersion:3},{...artifacts,items:[{...artifacts.items[0],source:'x'.repeat(161)}]},{...artifacts,items:[{...artifacts.items[0],method:'AUTO_CLICK'}]},{...artifacts,items:[{...artifacts.items[0],decision:'AUTO_CLICK'}]}]){
    const invalid=harness({session:{capture:snapshot('bad',{artifacts:bad})}});
    assert.equal((await invalid.message({target:'worker',type:'getState'})).session,null);
  }
});
test('export implementation has no capture, clipboard, DOM, scroll, or network side effect', () => {
  const fn=source.match(/async function downloadCapture[\s\S]*?\r?\n}/)[0];
  for(const forbidden of ['__occCapture','copyText(','clipboard','executeScript','fetch(','XMLHttpRequest','scroll']) assert(!fn.includes(forbidden),forbidden);
  assert(fn.includes('capture.text'));
});

test('recent memory rejects corrupt and oversized records and empty export',async()=>{
 for(const recentCaptures of [[{text:'invalid'}],[snapshot('x'.repeat(2200000))]]){
  const h=harness({session:{recentCaptures}});
  assert.equal((await h.message({target:'library',type:'getRecent'},librarySender)).ok,false);
  assert.equal((await h.message({target:'library',type:'downloadRecent'},librarySender)).ok,false);
  assert.equal(h.downloadCalls.length,0);
 }
 const h=harness({session:{}});
 assert.equal((await h.message({target:'library',type:'downloadRecent'},librarySender)).ok,false);
 assert.equal(h.downloadCalls.length,0);
});

test('auto-queue is disabled by default and does not persist capture without opt-in',async()=>{
 const h=harness({capture:snapshot('manual capture')});
 const r=await h.message({target:'quick-popup',type:'captureActiveTab'},{id:'test-id',url:'chrome-extension://test-id/quick-popup.html'});
 assert.equal(r.ok,true);
 assert.equal(r.capture.libraryQueue.state,'OFF');
 assert.equal(h.local['occ-auto-capture-library-queue-v1'],undefined);
});
test('opt-in auto-queue stores only the explicit current-tab capture within strict bounds',async()=>{
 const h=harness({capture:snapshot('queued capture'),local:{'occ-auto-queue-captures-enabled-v1':true}});
 const r=await h.message({target:'quick-popup',type:'captureActiveTab'},{id:'test-id',url:'chrome-extension://test-id/quick-popup.html'});
 assert.equal(r.ok,true);
 assert.equal(r.capture.libraryQueue.state,'QUEUED');
 const q=h.local['occ-auto-capture-library-queue-v1'];
 assert.equal(q.schema,'occ.auto-capture-queue.v1');
 assert.equal(q.records.length,1);
 assert.equal(q.records[0].text,'queued capture');
 assert.equal(q.records[0].captureId,r.capture.captureId);
});
test('auto-queue never silently evicts when the local queue is at its item cap',async()=>{
 const existing=Array.from({length:20},(_,i)=>({id:'c'+i,captureId:'c'+i,name:'old',text:'old',status:'BEST_EFFORT',warnings:[],capturedAt:'2026-12-22T00:00:00Z'}));
 const h=harness({capture:snapshot('new capture'),local:{
  'occ-auto-queue-captures-enabled-v1':true,
  'occ-auto-capture-library-queue-v1':{schema:'occ.auto-capture-queue.v1',records:existing,totalBytes:100}
 }});
 const r=await h.message({target:'quick-popup',type:'captureActiveTab'},{id:'test-id',url:'chrome-extension://test-id/quick-popup.html'});
 assert.equal(r.ok,true);
 assert.equal(r.capture.libraryQueue.state,'FULL');
 assert.equal(h.local['occ-auto-capture-library-queue-v1'].records.length,20);
});
