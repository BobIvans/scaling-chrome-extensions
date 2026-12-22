import test from 'node:test';import assert from 'node:assert/strict';import fs from 'node:fs';import path from 'node:path';import {normalizedRecord} from '../library/workspace.mjs';
const root=path.resolve('one-click-context');
test('toolbar popup has compact width and explicit local-only sections',()=>{const html=fs.readFileSync(path.join(root,'quick-popup.html'),'utf8'),css=fs.readFileSync(path.join(root,'quick-popup.css'),'utf8');assert.match(html,/Quick Capture/);assert.match(html,/Контакты/);assert.match(html,/RU ↔ EN/);assert.match(css,/width:380px/);});
test('popup source does not collect history or credentials',()=>{const js=fs.readFileSync(path.join(root,'quick-popup.mjs'),'utf8');for(const denied of ['cookies','history','clipboardRead','password','sessionStorage'])assert.equal(js.includes(denied),false,denied);});

test('popup-created records use only statuses accepted by the existing Library',()=>{
  const source=fs.readFileSync(path.join(root,'quick-popup.mjs'),'utf8');
  assert.match(source,/record=\(name,text,state='EXTRACTED'\)/);
  assert.match(source,/record\('Bilingual typed request',decision,'EXTRACTED'\)/);
  const now=new Date().toISOString();
  const valid=['EXTRACTED','ORIGINAL','RAW_TEXT','PARTIAL','BEST_EFFORT'];
  for(const status of valid){
    const row=normalizedRecord({
      id:'test-'+status,name:'test',text:'safe',status,source:'quick-popup',
      warnings:[],capturedAt:now,savedAt:now
    });
    assert.equal(row.status,status);
  }
  assert.throws(()=>normalizedRecord({
    id:'bad',name:'test',text:'safe',status:'IMPORTED',source:'quick-popup',
    warnings:[],capturedAt:now,savedAt:now
  }),/INVALID_RECORD_STATUS/);
});

test('auto-queue controls are opt-in and explain that only explicit captures are queued',()=>{
 const html=fs.readFileSync(path.join(root,'quick-popup.html'),'utf8');
 const js=fs.readFileSync(path.join(root,'quick-popup.mjs'),'utf8');
 assert.match(html,/auto-queue-captures/);
 assert.match(html,/только после нажатия|только после/);
 assert.match(js,/occ-auto-queue-captures-enabled-v1/);
 assert.match(js,/confirm\(/);
});
