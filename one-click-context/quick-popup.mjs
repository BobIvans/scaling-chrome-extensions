import{buildBilingualDecision,buildErrorRecoveryDecision}from'./agentos/bilingual-gate.mjs';import{parseVCard,parseCsvContacts,renderContactLibraryText}from'./agentos/contacts-core.mjs';
const $=id=>document.getElementById(id),KEY='occ-quick-library-import-v1',MAX=2200000,AUTO_QUEUE_ENABLED_KEY='occ-auto-queue-captures-enabled-v1',AUTO_CAPTURE_QUEUE_KEY='occ-auto-capture-library-queue-v1';let capture=null,tabs=[],contacts='',decision='';
const status=(id,t)=>$(id).textContent=t,bytes=t=>new TextEncoder().encode(t).length,record=(name,text,state='EXTRACTED')=>({id:crypto.randomUUID(),name,text,status:state,warnings:[],capturedAt:new Date().toISOString()});
function urlSafe(raw){try{const u=new URL(raw);if(!['http:','https:'].includes(u.protocol))return null;u.search='';u.hash='';return u.toString().slice(0,1500);}catch{return null;}}
async function stage(records,source){if(!records.length||records.length>20||records.reduce((n,r)=>n+bytes(r.text||''),0)>MAX)throw Error('QUICK_IMPORT_LIMIT');await chrome.storage.local.set({[KEY]:{schema:'occ.quick-library-import.v1',source,records,createdAt:new Date().toISOString()}});await chrome.tabs.create({url:chrome.runtime.getURL('library.html?importPending=1')});}
async function captureCurrent(){$('capture-current').disabled=true;status('capture-status','Захват активной вкладки…');try{const r=await chrome.runtime.sendMessage({target:'quick-popup',type:'captureActiveTab'});if(!r?.ok||!r.capture)throw Error(r?.error||'QUICK_CAPTURE_FAILED');capture=r.capture;$('capture-preview').value=capture.text;$('save-capture').disabled=false;const q=capture.libraryQueue?.state==='QUEUED'?' · добавлено в локальную очередь '+capture.libraryQueue.count+'/20':capture.libraryQueue?.state==='FULL'?' · очередь заполнена':capture.libraryQueue?.state==='ERROR'?' · очередь: '+capture.libraryQueue.reason:'';status('capture-status',capture.status+' · '+bytes(capture.text)+' bytes · скопировано'+q+'.');}catch(e){status('capture-status',e.message);}finally{$('capture-current').disabled=false;}}
async function refreshAutoQueue(){
 const s=await chrome.storage.local.get([AUTO_QUEUE_ENABLED_KEY,AUTO_CAPTURE_QUEUE_KEY]);
 $('auto-queue-captures').checked=s[AUTO_QUEUE_ENABLED_KEY]===true;
 const q=s[AUTO_CAPTURE_QUEUE_KEY],count=q?.records?.length||0,bytesValue=q?.totalBytes||0;
 status('auto-queue-status',($('auto-queue-captures').checked?'Включена':'Выключена')+' · '+count+'/20 снимков · '+bytesValue.toLocaleString()+' / 2 200 000 bytes. '+(count?'Открой Library, чтобы подтвердить перенос.':''));
}
async function setAutoQueueEnabled(){
 const enabled=$('auto-queue-captures').checked;
 if(enabled&&!confirm('Разрешить локальную очередь до 20 снимков / 2,2 MB? Она будет пополняться только после твоих нажатий «Захватить» или Alt+Shift+K. Страницы в фоне не читаются.')) {
  $('auto-queue-captures').checked=false;return;
 }
 await chrome.storage.local.set({[AUTO_QUEUE_ENABLED_KEY]:enabled});
 await refreshAutoQueue();
}
async function clearAutoQueue(){
 const s=await chrome.storage.local.get(AUTO_CAPTURE_QUEUE_KEY),q=s[AUTO_CAPTURE_QUEUE_KEY];
 if(!q?.records?.length){await refreshAutoQueue();return;}
 if(!confirm('Очистить '+q.records.length+' снимков в очереди? Постоянная Library не изменится.'))return;
 await chrome.storage.local.remove(AUTO_CAPTURE_QUEUE_KEY);
 await refreshAutoQueue();
}
async function loadTabs(){const permission=chrome.permissions.request({permissions:['tabs']});if(!await permission){status('tabs-status','Разрешение tabs не выдано.');return;}const list=await chrome.tabs.query({currentWindow:true});tabs=list.filter(t=>!t.incognito&&typeof t.id==='number'&&urlSafe(t.url||'')).slice(0,100).map(t=>({title:String(t.title||'(без заголовка)').slice(0,200),url:urlSafe(t.url),selected:false}));const root=$('tab-list');root.replaceChildren();for(const t of tabs){const row=document.createElement('div');row.className='tab-row';const check=document.createElement('input');check.type='checkbox';check.onchange=()=>{t.selected=check.checked;$('save-tabs').disabled=!tabs.some(x=>x.selected);};const label=document.createElement('label'),title=document.createElement('strong'),u=document.createElement('small');title.textContent=t.title;u.textContent=t.url;label.append(title,u);row.append(check,label);root.append(row);}status('tabs-status','Вкладок: '+tabs.length+'. Только выбранные title/URL; страницы не читались.');$('save-tabs').disabled=!tabs.some(x=>x.selected);}
async function saveTabs(){const chosen=tabs.filter(t=>t.selected);if(!chosen.length)throw Error('NO_TABS_SELECTED');const text=['KRYPTON SELECTED TAB INDEX','Captured: '+new Date().toISOString(),'Metadata only; page contents not read.',...chosen.map((t,i)=>(i+1)+'. '+t.title+'\n'+t.url)].join('\n\n');await stage([record('Selected Chrome tabs',text)],'Selected Chrome tab metadata');}
async function importContacts(){const f=$('contacts-file').files?.[0];if(!f)throw Error('CONTACT_FILE_REQUIRED');if(f.size>2*1024*1024)throw Error('CONTACT_IMPORT_LIMIT');const s=await f.text(),rows=f.name.toLowerCase().endsWith('.vcf')?parseVCard(s):parseCsvContacts(s);contacts=renderContactLibraryText(rows,f.name);$('save-contacts').disabled=false;status('contacts-status',rows.length+' контактов готовы. Сетевой отправки нет.');}
async function buildDecision(){const source=$('bilingual-source').value;if(source.trim().startsWith('ERROR:')){const r=buildErrorRecoveryDecision(source.trim().slice(6));decision=JSON.stringify(r,null,2);$('bilingual-result').value=r.explanation_ru+'\n\nСледующий шаг: '+r.next_step_ru;}else{const r=await buildBilingualDecision({text:source,direction:$('bilingual-direction').value,provider:$('bilingual-provider').value});decision=JSON.stringify(r,null,2);$('bilingual-result').value=r.prompt;status('bilingual-status',r.source_language.toUpperCase()+' → '+r.target_language.toUpperCase()+' · '+r.provider.state+' · provider calls 0 · budget $0');}$('copy-bilingual').disabled=false;$('save-bilingual').disabled=false;}
$('auto-queue-captures').onchange=()=>void setAutoQueueEnabled().catch(e=>status('auto-queue-status',e.message));
$('clear-auto-capture-queue').onclick=()=>void clearAutoQueue().catch(e=>status('auto-queue-status',e.message));
void refreshAutoQueue().catch(e=>status('auto-queue-status',e.message));
$('capture-current').onclick=()=>void captureCurrent();$('save-capture').onclick=()=>{if(!capture)return;void stage([record('Capture '+capture.capturedAt,capture.text,capture.status)],'Chrome active-tab capture').then(()=>status('capture-status','Снимок передан в Library; подтвердите локальное сохранение.')).catch(e=>status('capture-status',e.message));};
$('list-tabs').onclick=()=>void loadTabs().catch(e=>status('tabs-status',e.message));$('save-tabs').onclick=()=>void saveTabs().catch(e=>status('tabs-status',e.message));
$('contacts-file').onchange=()=>void importContacts().catch(e=>status('contacts-status',e.message));$('save-contacts').onclick=()=>void stage([record('Contacts · '+$('contacts-file').files[0].name,contacts)],'User-selected contacts export').catch(e=>status('contacts-status',e.message));
$('build-bilingual').onclick=()=>void buildDecision().catch(e=>status('bilingual-status',e.message));$('explain-error').onclick=()=>void buildDecision().catch(e=>status('bilingual-status',e.message));
$('copy-bilingual').onclick=()=>{if(!decision)return;const r=JSON.parse(decision);void navigator.clipboard.writeText(r.prompt||decision).then(()=>status('bilingual-status','Request скопирован; модель не вызывалась.')).catch(e=>status('bilingual-status','Clipboard недоступен: '+e.message));};
$('save-bilingual').onclick=()=>{if(decision)void stage([record('Bilingual typed request',decision,'EXTRACTED')],'Typed bilingual proposal').catch(e=>status('bilingual-status',e.message));};
$('open-library').onclick=()=>void chrome.tabs.create({url:chrome.runtime.getURL('library.html')});
