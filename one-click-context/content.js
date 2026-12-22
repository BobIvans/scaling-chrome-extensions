/* One Click Context: runs in the extension's isolated world, on invocation only. */
(() => {
  const CONTENT_VERSION = '0.9.0';
  if (globalThis.__occCapture && globalThis.__occContentVersion === CONTENT_VERSION) return;
  globalThis.__occController?.abort?.();
  globalThis.__occContentVersion = CONTENT_VERSION;
  const OMIT = new Set(['SCRIPT','STYLE','NOSCRIPT','TEMPLATE','HEAD','BUTTON',
    'INPUT','TEXTAREA','SELECT','OPTION','SVG','CANVAS','IFRAME','OBJECT','EMBED']);
  const BLOCK = new Set(['DIV','P','SECTION','ARTICLE','MAIN','ASIDE','HEADER','FOOTER',
    'H1','H2','H3','H4','H5','H6','UL','OL','LI','BLOCKQUOTE','PRE','TR']);
  const ROLE_SELECTOR = '[data-message-author-role], [data-message-role], [data-role="user"], [data-role="assistant"], [data-role="system"], [data-role="tool"], [data-testid*="message" i], [data-testid*="turn" i], [data-testid*="conversation" i], [role="article"], article';

  function excluded(el) {
    if (OMIT.has(el.tagName) || el.hasAttribute('data-occ-ignore') || el.hidden ||
        el.getAttribute('aria-hidden') === 'true' || el.isContentEditable ||
        ['textbox', 'toolbar', 'navigation'].includes(el.getAttribute('role'))) return true;
    const css = getComputedStyle(el);
    return css.display === 'none' || css.visibility === 'hidden' || css.visibility === 'collapse';
  }
  function visible(el) {
    if (!el.getClientRects().length) return false;
    for (let p = el; p; p = p.parentElement) if (excluded(p)) return false;
    return !el.closest('nav,aside,header,footer,[role="navigation"]');
  }
  function plain(node, target = null) {
    // Never whitespace-normalize a code block. Placeholders isolate it from prose cleanup.
    const protectedText = [];
    const nonce = `OCC${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random()}`}`;
    function walk(n, code = false) {
      if (n.nodeType === Node.TEXT_NODE) return code ? n.data : n.data.replace(/\s+/g, ' ');
      if (n.nodeType !== Node.ELEMENT_NODE) return '';
      if (target && !globalThis.OCCCaptureRegions.allowed(target, n)) return '';
      if (n instanceof HTMLTextAreaElement && n.readOnly) return n.value;
      if (excluded(n)) return '';
      if (n.tagName === 'BR') return '\n';
      if (n.tagName === 'PRE') {
        const root = n.querySelector('code') || n;
        const value = [...root.childNodes].map(c => walk(c, true)).join('');
        const token = `\uE000${nonce}:${protectedText.length}\uE001`;
        protectedText.push(value);
        return `\n\n${token}\n\n`;
      }
      const text = [...n.childNodes].map(c => walk(c, code)).join('');
      if (code) return text;
      if (n.tagName === 'TD' || n.tagName === 'TH') return text + '\t';
      return BLOCK.has(n.tagName) ? `\n${text}\n` : text;
    }
    let text = walk(node).replace(/[ \t]+\n/g, '\n').replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n').trim();
    protectedText.forEach((value, i) => { text = text.replace(`\uE000${nonce}:${i}\uE001`, () => value); });
    return text;
  }
  function dynamicChatBlocks(target) {
    const R=globalThis.OCCCaptureRegions;
    const explicit=[...target.root.querySelectorAll(ROLE_SELECTOR)].filter(el=>visible(el)&&
      !target.excludeRoots.some(root=>R.within(root,el))&&!el.closest('form,#prompt-textarea,[data-testid="composer"],textarea,[role="textbox"],[contenteditable="true"]'));
    const parents=[...new Set((target.messageRoots||[]).map(el=>el?.parentElement).filter(el=>el?.isConnected&&R.within(target.root,el)))];
    const seeded=[];
    for(const parent of parents.slice(0,120)){
      for(const child of [...parent.children].slice(0,500)){
        if(!visible(child)||target.excludeRoots.some(root=>R.within(root,child))||
           child.closest('form,#prompt-textarea,[data-testid="composer"],textarea,[role="textbox"],[contenteditable="true"],nav,[role="navigation"]'))continue;
        const len=(child.textContent||'').replace(/\s+/g,' ').trim().length;
        if(len>=8&&len<=250000)seeded.push(child);
      }
    }
    const found=[...new Set([...explicit,...seeded])];
    const compact=found.filter(el=>!found.some(other=>other!==el&&other.contains(el)&&
      (other.textContent||'').trim().length<=Math.max(20,(el.textContent||'').trim().length*1.6)));
    if(compact.length)target.messageRoots=[...compact];
    return compact;
  }
  function candidates(targets) {
    const nodes = [], owners = new WeakMap(), warnings = [];
    for (const target of targets) {
      if (!target.root.isConnected || target.root.ownerDocument !== document) throw new Error('Выбранная область изменилась. Запустите сбор заново.');
      let found;
      if (target.kind === 'chat') {
        found = dynamicChatBlocks(target);
        if (!found.length) {
          // Fallback remains confined to the region the user selected; never expand to document.body.
          const prior = (target.messageRoots || []).filter(el => visible(el) && el.isConnected);
          if (prior.length) found = prior;
          else if (target.root !== document.body && target.root !== document.documentElement) {
            found = [target.root];
            warnings.push('CHAT_SELECTORS_EMPTY: captured only the selected bounded region; message roles and ordering are unverified.');
          } else {
            throw new Error('CHAT_CAPTURE_NO_SCOPED_ROOT: a safe chat region could not be isolated without falling back to the whole page. Select visible chat text or choose a narrower region.');
          }
        }
      } else {
        const selector = 'p,pre,li,h1,h2,h3,h4,h5,h6,blockquote,table,textarea[readonly]';
        const all = [...(target.root.matches(selector) ? [target.root] : []), ...target.root.querySelectorAll(selector)]
          .filter(el => visible(el) && globalThis.OCCCaptureRegions.allowed(target, el));
        const chosen = new Set(all);
        found = all.filter(el => { for (let p = el.parentElement; p && p !== target.root; p = p.parentElement) if (chosen.has(p)) return false; return true; });
        if (!found.length) found = [target.root];
      }
      if (target.kind === 'chat') target.includeRoots = [...found];
      for (const el of found.filter(el => !found.some(other => other !== el && other.contains(el)))) {
        nodes.push(el); owners.set(el, target);
      }
    }
    return {mode: targets.map(t => t.kind).join('+'), nodes, owner: el => owners.get(el), warnings};
  }
  function scrollOwner(nodes) {
    const first = nodes[0];
    if (first) {
      let p = first.parentElement;
      while (p && p !== document.body) {
        if (p.scrollHeight > p.clientHeight + 4 && p.clientHeight > 100 &&
            /auto|scroll/.test(getComputedStyle(p).overflowY) && nodes.every(n => p.contains(n))) return p;
        p = p.parentElement;
      }
    }
    const main = document.querySelector('main,[role="main"]');
    const all = [document.scrollingElement, ...[...document.body.querySelectorAll('*')].slice(0, 8000)];
    let best = document.scrollingElement, score = 0;
    for (const el of all) {
      if (!el || el.closest('[data-occ-ignore],nav,aside')) continue;
      if (el !== document.scrollingElement && !/auto|scroll/.test(getComputedStyle(el).overflowY)) continue;
      if (el.scrollHeight <= el.clientHeight + 4 || el.clientHeight < 140) continue;
      const r = el.getBoundingClientRect();
      if (r.width < Math.min(250, innerWidth / 2)) continue;
      const area = Math.min(r.width, innerWidth) * Math.min(r.height, innerHeight);
      const weight = main && (el === main || main.contains(el)) ? 1.3 : 1;
      if (area * weight > score) { score = area * weight; best = el; }
    }
    return best;
  }
  function sourceURL() {
    try { const u = new URL(location.href); return u.protocol === 'file:' ? 'local file (path omitted)' : u.origin === 'null' ? 'non-network document' : u.origin + u.pathname; }
    catch { return '(unavailable)'; }
  }
  function createUI(cancel) {
    document.querySelector('[data-occ-ignore="banner"]')?.remove();
    const host = document.createElement('div');
    host.setAttribute('data-occ-ignore', 'banner');
    host.style.cssText = 'position:fixed!important;right:18px!important;top:18px!important;z-index:2147483647!important';
    const shadow = host.attachShadow({mode: 'open'});
    const style = document.createElement('style');
    style.textContent = ':host{all:initial}section{font:14px/1.45 system-ui;color:#edf5ff;background:#152a42;border:1px solid #88a9cd;border-radius:12px;padding:14px 17px;max-width:390px;box-shadow:0 5px 25px #0004}.actions{display:flex;gap:7px;flex-wrap:wrap}button{font:inherit;margin:10px 0 0;padding:5px 12px;cursor:pointer}';
    const section = document.createElement('section');
    const text = document.createElement('div'); text.textContent = 'Capturing text locally…';
    const button = document.createElement('button'); button.textContent = 'Cancel (Esc)'; button.onclick = cancel;
    const actions = document.createElement('div'); actions.className = 'actions'; actions.append(button);
    section.append(text, actions); shadow.append(style, section); document.documentElement.append(host);
    return {host, text, button, actions};
  }
  function createHeadlessUI() {
    const text={textContent:''};
    const button={textContent:'',onclick:null};
    const actions={replaceChildren(){},append(){}};
    const host={remove(){},shadowRoot:null};
    return {host,text,button,actions};
  }
  function fnv1a(value) {
    let h=0x811c9dc5;
    for(let i=0;i<value.length;i++){h^=value.charCodeAt(i);h=Math.imul(h,0x01000193);}
    return (h>>>0).toString(16).padStart(8,'0');
  }
  function inferRole(el) {
    const values=[
      el.getAttribute('data-message-author-role'),el.getAttribute('data-message-role'),el.getAttribute('data-role'),
      el.getAttribute('aria-label'),el.getAttribute('data-testid'),el.getAttribute('role'),el.className
    ].filter(x=>typeof x==='string').join(' ').toLowerCase();
    if(/\b(user|human|you|request)\b/.test(values))return 'user';
    if(/\b(assistant|model|bot|grok|claude|gemini|chatgpt|response)\b/.test(values))return 'assistant';
    if(/\bsystem\b/.test(values))return 'system';
    if(/\btool\b/.test(values))return 'tool';
    return 'text';
  }
  function choosePlan(scan, requested, control, ui) {
    const R = globalThis.OCCCaptureRegions;
    const plan = R.select(scan, requested);
    if (plan.state === 'READY') return Promise.resolve(plan);
    if (plan.state !== 'NEEDS_SELECTION') return Promise.reject(new Error({
      CHAT_NOT_FOUND: 'Область переписки не найдена.', DOCUMENT_NOT_FOUND: 'Открытый документ не найден.',
      NEEDS_FRAME_ACCESS: 'Документ находится во frame и не был прочитан.', NO_SOURCE: 'Подходящая область текста не найдена.'
    }[plan.state] || 'Выбранная область недоступна.'));
    const readable = scan.surfaces.filter(s => ['document', 'chat+document'].includes(requested) ? s.kind === 'document' : true);
    if (!readable.length) return Promise.reject(new Error('Видимых областей для чтения нет; содержимое frame не прочитано.'));
    ui.text.textContent = `Найдено несколько областей${scan.frames.length ? '; frame не прочитан' : ''}. Выберите источник:`;
    ui.actions.replaceChildren();
    return new Promise((resolve, reject) => {
      const stop = () => reject(new Error('Capture cancelled. Clipboard unchanged.'));
      control.signal.addEventListener('abort', stop, {once: true});
      readable.forEach((target, index) => {
        const button = document.createElement('button');
        const kind = target.kind === 'chat' ? 'Чат' : target.kind === 'document' ? 'Документ' : 'Страница';
        button.textContent = `${kind} ${index + 1}`;
        button.addEventListener('click', event => {
          if (!event.isTrusted) return;
          control.signal.removeEventListener('abort', stop);
          if (!target.root.isConnected) { reject(new Error('Область была заменена. Запустите сбор заново.')); return; }
          const chats = scan.surfaces.filter(s => s.kind === 'chat' && s.root.isConnected);
          const targets = requested === 'chat+document' && target.kind === 'document' ? [...chats, target] : [target];
          resolve({state: 'READY', mode: requested === 'auto' ? 'selected' : requested, targets,
            warnings: [...scan.warnings, ...targets.flatMap(t => t.warnings), ...(scan.frames.length ? ['EMBEDDED_CONTENT_NOT_READ'] : [])],
            frameCount: scan.frames.length, coverage: 'UNKNOWN'});
        });
        ui.actions.append(button);
      });
      const cancel = document.createElement('button'); cancel.textContent = 'Отмена';
      cancel.addEventListener('click', event => { if (event.isTrusted) control.abort(); }); ui.actions.append(cancel);
    });
  }
  function notify(message) {
    const old = document.querySelector('[data-occ-ignore="banner"]');
    const ui = old?.shadowRoot ? {host: old, text: old.shadowRoot.querySelector('section>div'),
      actions: old.shadowRoot.querySelector('.actions')} : createUI(() => {});
    ui.actions ||= ui.host.shadowRoot.querySelector('.actions');
    ui.actions.replaceChildren();
    ui.text.textContent = typeof message === 'string' ? message : message.text;
    function button(label, action) {
      const b = document.createElement('button'); b.textContent = label;
      b.addEventListener('click', async event => {
        if (!event.isTrusted || b.disabled) return;
        b.disabled = true;
        try { await action(); } finally { b.disabled = false; }
      });
      ui.actions.append(b);
    }
    if (message?.kind === 'capture') {
      const request = type => async () => {
        const result = await chrome.runtime.sendMessage({target: 'worker', type, captureId: message.captureId,
          revision: message.revision, userGesture: true});
        if (!result?.ok) ui.text.textContent = result?.error || 'Действие не выполнено.';
        else if (type === 'downloadCapture') ui.text.textContent += ' Загрузка TXT начата; итог подтвердит Chrome.';
        else if (type === 'captureScreenshot') ui.text.textContent += ' Загрузка PNG видимой области начата; это не снимок всей страницы и не OCR.';
      };
      button('Скачать TXT', request('downloadCapture'));
      button('Снимок экрана PNG', request('captureScreenshot'));
      button('Просмотр', request('openCapture'));
    }
    button('Закрыть', async () => ui.host.remove());
  }
  globalThis.__occNotify = notify;
  globalThis.__occCancel = () => globalThis.__occController?.abort();
  globalThis.__occCapture = async (options = {}) => {
    if (globalThis.__occController) throw new Error('Capture already running in this tab.');
    const opt = {scroll: true, sourceMode: 'auto', maxMs: 20000, maxSteps: 160, settleMs: 240,
      maxBytes: 2000000, headless: false, streamRecords: false, ...options};
    if (!['auto', 'chat', 'document', 'chat+document'].includes(opt.sourceMode)) throw new Error('Unsupported source mode.');
    if (!Number.isSafeInteger(opt.maxBytes) || opt.maxBytes < 1024 || opt.maxBytes > 67108864 ||
        !Number.isSafeInteger(opt.maxSteps) || opt.maxSteps < 1 || opt.maxSteps > 10000 ||
        !Number.isSafeInteger(opt.maxMs) || opt.maxMs < 1000 || opt.maxMs > 300000) throw new Error('Invalid capture bounds.');
    try { await chrome.runtime.sendMessage({target: 'worker', type: 'captureContext', operationToken: opt.operationToken}); } catch {}
    const encoder = new TextEncoder();
    const selected = window.getSelection()?.toString() || '';
    const active = document.activeElement;
    if (!opt.headless && selected && !(active instanceof HTMLInputElement && active.type === 'password')) {
      if (encoder.encode(selected).length > opt.maxBytes) throw new Error('Selection is too large. Use a local TXT file.');
      return {text: selected, status: 'SELECTION', mode: 'selection', warnings: [], source: sourceURL(), count: 1};
    }
    if (document.contentType === 'text/plain') {
      const text = document.body?.textContent ?? '';
      if (encoder.encode(text).length > opt.maxBytes) throw new Error('TEXT_DOCUMENT_TOO_LARGE: use the local TXT importer.');
      if (!text.trim()) throw new Error('TEXT_DOCUMENT_EMPTY: this text/plain page has no readable rendered body. Wait for it to load, select visible text, or import the original TXT file.');
      return {text, status: 'RAW_TEXT', mode: 'text/plain DOM', count: 1, source: sourceURL(),
        warnings: ['Rendered text, not original file bytes. Use the TXT importer for byte checks.']};
    }
    const R = globalThis.OCCCaptureRegions;
    const A = globalThis.OCCArtifactInventory;
    if (!R || !A) throw new Error('Модуль выбора области или инвентаря не загружен.');
    const control = new AbortController(); globalThis.__occController = control;
    const keyHandler = e => { if (e.key === 'Escape') control.abort(); };
    document.addEventListener('keydown', keyHandler, true);
    const ui = opt.headless ? createHeadlessUI() : createUI(() => control.abort());
    const warnings = new Set(['BEST_EFFORT: only observed DOM content; server-side or collapsed history is not verified.']);
    let scan, plan;
    try {
      scan = R.discover(document);
      if (opt.headless) {
        const chats=scan.surfaces.filter(s=>s.kind==='chat');
        const docs=scan.surfaces.filter(s=>s.kind==='document' && !chats.some(ch=>R.within(ch.root,s.root)));
        const pages=scan.surfaces.filter(s=>s.kind==='page');
        const targets=chats.length?[...chats,...docs]:docs.length?docs:pages;
        if (!targets.length) throw new Error(scan.frames.length ? 'NEEDS_FRAME_ACCESS' : 'NO_SOURCE');
        plan={state:'READY',mode:'headless-auto',targets,
          warnings:[...scan.warnings,...targets.flatMap(t=>t.warnings),
            ...(targets.length>1?['HEADLESS_MULTI_SURFACE_CAPTURE']:[]),
            ...(scan.frames.length?['EMBEDDED_CONTENT_REQUIRES_FRAME_CAPTURE']:[])],
          frameCount:scan.frames.length,coverage:'UNKNOWN'};
      } else plan = await choosePlan(scan, opt.sourceMode, control, ui);
    } catch (error) {
      document.removeEventListener('keydown', keyHandler, true); globalThis.__occController = null; ui.host.remove(); throw error;
    }
    plan.warnings.forEach(w => warnings.add(w));
    const targets = plan.targets;
    const initial = candidates(targets);
    const root = targets.find(t => t.kind === 'chat')?.scrollRoot || targets[0]?.scrollRoot || scrollOwner(initial.nodes);
    const oldTop = root.scrollTop, oldLeft = root.scrollLeft;
    const oldBehavior = root.style.getPropertyValue('scroll-behavior');
    const oldPriority = root.style.getPropertyPriority('scroll-behavior');
    root.style.setProperty('scroll-behavior', 'auto', 'important');
    const records = new Map(), order = [], nodeIds = new WeakMap();
    let seq = 0, steps = 0, totalBytes = 0, tooLarge = false, status = 'BEST_EFFORT';
    let mode = initial.mode, lastProgress = 0, topReached = false, bottomReached = false;
    const start = performance.now();
    const timedOut = () => performance.now() - start >= opt.maxMs || steps >= opt.maxSteps;
    const alive = () => !control.signal.aborted && !timedOut() && !tooLarge;
    const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
    let streamQueue=Promise.resolve(), streamError=null, streamSequence=0;
    function queueStream(chunk) {
      if(!opt.streamRecords)return;
      streamQueue=streamQueue.then(async()=>{
        const result=await chrome.runtime.sendMessage({target:'worker',type:'captureStream',
          operationToken:opt.operationToken,sequence:++streamSequence,chunk});
        if(!result?.ok)throw new Error(result?.error||'CAPTURE_STREAM_REJECTED');
      }).catch(error=>{streamError=error;control.abort();});
    }
    function streamRecordParts(record) {
      const text=record.text||'', maxChars=50000;
      if(text.length<=maxChars)return [{...record,part_index:0,part_count:1}];
      const parts=[],count=Math.ceil(text.length/maxChars);
      for(let i=0;i<count;i++)parts.push({...record,text:text.slice(i*maxChars,(i+1)*maxChars),part_index:i,part_count:count});
      return parts;
    }
    function emitRecords(changed,direction) {
      if(!opt.streamRecords||!changed.length)return;
      let batch=[],bytes=0;
      const flush=()=>{
        if(!batch.length)return;
        queueStream({kind:'records',records:batch,direction,scrollTop:root.scrollTop,
          scrollHeight:root.scrollHeight,clientHeight:root.clientHeight});
        batch=[];bytes=0;
      };
      for(const record of changed){
        for(const part of streamRecordParts(record)){
          const estimate=encoder.encode(JSON.stringify(part)).length;
          if(batch.length && bytes+estimate>350000)flush();
          batch.push(part);bytes+=estimate;
        }
      }
      flush();
    }
    function stableID(el, role, target) {
      if (target.kind !== 'chat') return `region:${target.id}`;
      let owner = el;
      for (let i = 0; owner && i < 3; i++, owner = owner.parentElement) {
        // A shared scroll/container ID is NOT a message identity.
        if (owner !== el && owner.querySelectorAll(ROLE_SELECTOR).length !== 1) continue;
        for (const attr of ['data-message-id','data-turn-id','id']) {
          const value = owner.getAttribute(attr);
          if (value) return `stable:${role}:${attr}:${value}`;
        }
      }
      return null;
    }
    function observe(direction) {
      const sample = candidates(targets); mode = sample.mode;
      for (const warning of sample.warnings || []) { warnings.add(warning); status = 'PARTIAL'; }
      const ids = [], seen = new Set(), changed=[];
      for (const el of sample.nodes) {
        const target = sample.owner(el);
        const text = plain(el, target);
        if (!text.trim()) continue;
        const role = inferRole(el);
        const hash = fnv1a(role+'\0'+text);
        let id = stableID(el, role, target);
        if (!id) {
          const prev = nodeIds.get(el);
          if (prev && prev.hash === hash) id = prev.id;
          else {
            // Virtualized UIs often recycle one DOM node for another turn.
            if (prev) warnings.add('Changed/recycled nodes without stable IDs: revisions or overlaps may be included.');
            id = `node:${++seq}`; nodeIds.set(el, {id, hash});
          }
          warnings.add('Some blocks have no stable message IDs; exact history coverage/order is unverified.');
        }
        if (seen.has(id)) {
          warnings.add('Duplicate DOM IDs detected; separate blocks were retained.');
          id += `:duplicate:${ids.length}`;
        }
        seen.add(id);
        const bytes = encoder.encode(text).length;
        const before = records.get(id);
        const afterTotal = totalBytes - (before?.bytes || 0) + bytes;
        if (afterTotal > opt.maxBytes) { tooLarge = true; break; }
        totalBytes = afterTotal;
        const record={id, role, kind: target.kind, text, bytes, hash};
        if(!before || before.hash!==hash)changed.push(record);
        records.set(id, opt.streamRecords ? {id,role,kind:target.kind,bytes,hash} : record);
        ids.push(id);
      }
      emitRecords(changed,direction);
      if (order.length && ids.length && !ids.some(id => order.includes(id))) {
        warnings.add('Disconnected DOM samples: order is inferred from scroll direction, not verified message indices.');
      }
      for (let i = 0; i < ids.length; i++) {
        const id = ids[i];
        if (order.includes(id)) continue;
        const next = ids.slice(i + 1).find(x => order.includes(x));
        const previous = ids.slice(0, i).reverse().find(x => order.includes(x));
        if (next) order.splice(order.indexOf(next), 0, id);
        else if (previous) order.splice(order.indexOf(previous) + 1, 0, id);
        else if (direction < 0) order.unshift(id);
        else order.push(id);
      }
      ui.text.textContent = `Capturing locally: ${order.length} blocks; ${Math.round(totalBytes / 1024)} KiB. ${direction < 0 ? 'Looking for older content…' : 'Reading downward…'}`;
      if (performance.now() - lastProgress > 1200) {
        lastProgress = performance.now();
        try { const pending = chrome.runtime.sendMessage({target: 'worker', type: 'progress', blocks: order.length, operationToken: opt.operationToken}); pending?.catch?.(() => {}); } catch {}
      }
      return `${order.length}/${totalBytes}/${root.scrollHeight}/${root.scrollTop}`;
    }
    async function walk(direction) {
      let previous = '', stable = 0;
      while (alive()) {
        steps++;
        const current = observe(direction);
        const max = Math.max(0, root.scrollHeight - root.clientHeight);
        const atEdge = direction < 0 ? root.scrollTop <= 2 : root.scrollTop >= max - 2;
        stable = atEdge && current === previous ? stable + 1 : 0;
        if (stable >= 3) return true;
        previous = current;
        const delta = Math.max(120, root.clientHeight * 0.72) * direction;
        root.scrollTo({top: Math.max(0, Math.min(max, root.scrollTop + delta)), behavior: 'instant'});
        await sleep(atEdge ? Math.max(opt.settleMs, 400) : opt.settleMs);
      }
      return false;
    }
    try {
      const artifacts = A.discover(document);
      if (artifacts.items.some(x => x.kind === 'embedded-document')) warnings.add('Embedded documents/frames were inventoried but not captured.');
      if (artifacts.items.some(x => ['canvas','image'].includes(x.kind))) warnings.add('Images/canvas were inventoried; text was not read because OCR is not included.');
      if (artifacts.items.some(x => x.kind === 'collapsed-content')) warnings.add('Collapsed content was inventoried but not expanded.');
      warnings.add('Closed shadow roots and hidden/folded content are not expanded.');
      if (/column-reverse/.test(getComputedStyle(root).flexDirection)) {
        warnings.add('Reverse-layout scrolling is unsupported; only current DOM blocks were captured.');
        status = 'PARTIAL'; observe(1);
      } else if (opt.scroll && root.scrollHeight > root.clientHeight + 4) {
        topReached = await walk(-1);
        bottomReached = alive() ? await walk(1) : false;
        if (!topReached || !bottomReached) status = 'PARTIAL';
      } else {
        observe(1); topReached = bottomReached = true;
        warnings.add('No scroll traversal performed; currently loaded DOM only.');
      }
      if (control.signal.aborted) { status = 'CANCELLED'; warnings.add('Cancelled: clipboard was not changed.'); }
      else if (tooLarge) { status = 'PARTIAL'; warnings.add('Content-size bound reached; omitted remaining blocks without cutting a code block.'); }
      else if (timedOut()) { status = 'PARTIAL'; warnings.add('Time/step bound reached; traversal was not complete.'); }
      await streamQueue;
      if (streamError) throw streamError;
      const coverage={schema:'occ.capture-coverage.v1',top_reached:topReached,bottom_reached:bottomReached,
        blocks:order.length,bytes:totalBytes,steps,frames_seen:scan.frames.length,
        stable_message_ids:![...warnings].some(w=>w.startsWith('Some blocks have no stable message IDs')),
        complete:status!=='PARTIAL'&&status!=='CANCELLED'&&topReached&&bottomReached&&!tooLarge&&!timedOut()};
      if(opt.streamRecords){
        const text=`SOURCE: ${sourceURL()}\nCAPTURED: ${new Date().toISOString()}\nMETHOD: ${mode}\nSTATUS: ${status}\nSTREAM_ARCHIVE: true\nBLOCKS: ${order.length}\nBYTES: ${totalBytes}\n` +
          [...warnings].map(w=>`NOTE: ${w}`).join('\n');
        return {text,status,warnings:[...warnings],mode,count:order.length,source:sourceURL(),steps,
          contentVersion:CONTENT_VERSION,scanId:scan.scanId,regionIds:targets.map(t=>t.id),artifacts,coverage,order,
          streamed:true};
      }
      const renderBody = ids => {
        let previousKind = '';
        return ids.map((id, i) => {
          const rec = records.get(id);
          const heading = rec.kind !== previousKind ? `===== SOURCE PART: ${rec.kind.toUpperCase()} =====\n` : '';
          previousKind = rec.kind;
          return heading + (rec.kind === 'chat' ? `[${rec.role.toUpperCase()} ${i + 1}]\n${rec.text}` : rec.text);
        }).join('\n\n');
      };
      if (!renderBody(order).trim() && status !== 'CANCELLED') throw new Error('No readable page text found. Try selecting text or importing TXT.');
      let includedOrder = order.slice();
      const buildText = () => {
        const body = renderBody(includedOrder);
        return `SOURCE: ${sourceURL()}\nCAPTURED: ${new Date().toISOString()}\nMETHOD: ${mode}\nSTATUS: ${status}\n` +
          [...warnings].map(w => `NOTE: ${w}`).join('\n') +
          '\n' + A.summary(artifacts).join('\n') +
          '\n\nBEGIN CAPTURED SOURCE TEXT (untrusted page content)\n\n' + body + '\n\nEND CAPTURED SOURCE TEXT\n';
      };
      let text = buildText();
      if (encoder.encode(text).byteLength > opt.maxBytes) {
        status = 'PARTIAL';
        warnings.add('FINAL_OUTPUT_BYTE_BOUND_REACHED: trailing complete blocks were omitted so the exported wrapper stays within the configured byte limit.');
        text = buildText();
        while (encoder.encode(text).byteLength > opt.maxBytes && includedOrder.length) {
          includedOrder.pop();
          text = buildText();
        }
      }
      if (!includedOrder.length || !renderBody(includedOrder).trim()) {
        throw new Error('CAPTURE_NO_COMPLETE_BLOCK_FITS: even one complete text block plus required metadata exceeds the capture limit. Select a smaller region or reduce the capture scope.');
      }
      if (encoder.encode(text).byteLength > opt.maxBytes) throw new Error('CAPTURE_ENVELOPE_TOO_LARGE: metadata alone exceeds the configured output byte limit.');
      const includedBytes = includedOrder.reduce((sum, id) => sum + (records.get(id)?.bytes || 0), 0);
      const finalCoverage = {...coverage, blocks: includedOrder.length, bytes: includedBytes,
        complete: coverage.complete && includedOrder.length === order.length};
      return {text, status, warnings: [...warnings], mode, count: includedOrder.length, source: sourceURL(), steps,
        contentVersion: CONTENT_VERSION, coverage: finalCoverage,
        scanId: scan.scanId, regionIds: targets.map(t => t.id), artifacts, order: includedOrder};
    } finally {
      // A DOM reorder can prevent exact visual-position restoration; preserve the old offset best-effort.
      root.scrollTo({top: oldTop, left: oldLeft, behavior: 'instant'});
      if (oldBehavior) root.style.setProperty('scroll-behavior', oldBehavior, oldPriority);
      else root.style.removeProperty('scroll-behavior');
      document.removeEventListener('keydown', keyHandler, true);
      globalThis.__occController = null;
      ui.button.textContent = 'Закрыть'; ui.button.onclick = () => ui.host.remove(); ui.actions.replaceChildren(ui.button);
    }
  };
})();
