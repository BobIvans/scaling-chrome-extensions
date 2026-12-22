import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PRIVATE_INTELLIGENCE_SCHEMA,
  buildPrivateIntelligenceIndex,
  parseTelegramPrivateBundle,
  redactPrivateSecrets,
  renderPrivateIntelligenceHandoff,
  validatePcFootprint
} from '../agentos/private-intelligence.mjs';

const exportSha = 'a'.repeat(64);
const sourceSha = 'b'.repeat(64);
const telegram = {
  schema: 'occ.telegram-ingest.v1',
  export_sha256: exportSha,
  records: [{
    source_id: 'telegram:123:456',
    source_sha256: sourceSha,
    source_kind: 'telegram_export',
    coverage: 'EXPORTED_RECORD_ONLY',
    access_class: 'PRIVATE_PROJECTS',
    authority: 'UNTRUSTED_DATA',
    date: '2026-12-22T10:00:00Z',
    author: {name: 'private user', id: 'user123'},
    conversation_title: 'Private R&D channel',
    text: 'Need improve AI inference and music autotune. api_key=sk-exampleSecret12345678901234567890',
    segments: [{start:1.25,end:3.5,text:'Build voice automation for TikTok.'}],
    asr_status: 'TRANSCRIBED_UNVERIFIED'
  }]
};
const pc = {
  schema:'krypton.pc-footprint.v1',
  collected_at:'2026-12-22T10:00:00.000Z',
  consent:'USER_INITIATED_LOCAL',
  os:{caption:'Microsoft Windows 11 Pro',version:'10.0',architecture:'64-bit'},
  cpu:{model:'Intel Core i7',cores:4,logical_processors:8},
  memory:{total_physical_mb:16384,free_physical_mb:8000},
  gpu:[{model:'AMD Radeon Graphics',driver_version:'1.0',reported_adapter_ram_mb:2048}],
  tools:[
    {id:'git',found:true,file_version:'2.50'},
    {id:'python',found:true,file_version:'3.13'},
    {id:'ffmpeg',found:false,file_version:null}
  ]
};

test('private Telegram import requires explicit consent and exact source schema',()=>{
  assert.throws(()=>parseTelegramPrivateBundle({
    filename:'records.json',text:JSON.stringify(telegram),authorized:false
  }),/TELEGRAM_EXPORT_CONSENT_REQUIRED/);
  const result=parseTelegramPrivateBundle({
    filename:'records.json',text:JSON.stringify(telegram),authorized:true
  });
  assert.equal(result.record_count,1);
  assert.equal(result.records[0].source_id,'telegram:123:456');
  assert.equal(result.records[0].trust,'UNTRUSTED_PRIVATE_USER_DATA');
});

test('common credentials are redacted before text enters the knowledge index',()=>{
  const text=redactPrivateSecrets('ghp_abcdefghijklmnopqrstuvwxyz123456 api_key=secret-value password=hunter2');
  assert.doesNotMatch(text,/ghp_abcdefghijklmnopqrstuvwxyz123456/);
  assert.doesNotMatch(text,/secret-value/);
  assert.doesNotMatch(text,/hunter2/);
  assert.match(text,/REDACTED_SECRET/);
});

test('PC footprint requires local consent and uses the minimal metadata schema',()=>{
  assert.throws(()=>validatePcFootprint(pc,{authorized:false}),/PC_FOOTPRINT_CONSENT_REQUIRED/);
  const result=validatePcFootprint(pc,{authorized:true});
  assert.equal(result.memory.total_physical_mb,16384);
  assert.equal(result.tools.find(x=>x.id==='git').found,true);
  assert.equal(JSON.stringify(result).includes('C:\\\\Users'),false);
});

test('unapproved or unknown CLI inventory rows are rejected',()=>{
  const bad={...pc,tools:[{id:'password-manager',found:true}]};
  assert.throws(()=>validatePcFootprint(bad,{authorized:true}),/PC_TOOL_INVALID/);
});

test('index generates evidence-backed candidate tasks without dispatch authority',()=>{
  const index=buildPrivateIntelligenceIndex({
    telegramBundle:telegram,pcFootprint:pc,
    authorizedTelegram:true,authorizedPc:true
  });
  assert.equal(index.schema,PRIVATE_INTELLIGENCE_SCHEMA);
  assert.equal(index.telegram.record_count,1);
  assert.ok(index.telegram.topic_counts.AI>0);
  assert.ok(index.telegram.topic_counts.MUSIC>0);
  assert.equal(index.execution.scheduler_owner,'MINIATURE_INFERENCE');
  assert.equal(index.execution.scheduler_instances,1);
  assert.equal(index.execution.dispatch_enabled,false);
  assert.equal(index.execution.execution_authority,'NONE');
  assert.equal(index.candidate_tasks.some(x=>x.task_id==='DISCOVERED_COMPUTE'), false);
  assert.ok(index.recommendations.some(x=>x.id==='LOCAL_CONTROLLER_AND_INDEXER'));
});

test('private handoff labels Telegram material untrusted and never authorizes commands',()=>{
  const index=buildPrivateIntelligenceIndex({
    telegramBundle:telegram,pcFootprint:pc,
    authorizedTelegram:true,authorizedPc:true
  });
  const handoff=renderPrivateIntelligenceHandoff(index);
  assert.match(handoff,/untrusted evidence/);
  assert.match(handoff,/Execution authority: NONE/);
  assert.doesNotMatch(handoff,/sk-exampleSecret12345678901234567890/);\n  assert.match(handoff,/api_key=\\[REDACTED_SECRET\\]/);
});

test('oversized or malformed Telegram exports fail closed',()=>{
  assert.throws(()=>parseTelegramPrivateBundle({
    filename:'records.json',text:'{}',authorized:true
  }),/TELEGRAM_SCHEMA_INVALID/);
  const large={...telegram,records:[{...telegram.records[0],text:'x'.repeat(25000)}]};
  assert.throws(()=>parseTelegramPrivateBundle({
    filename:'records.json',text:JSON.stringify(large),authorized:true
  }),/TELEGRAM_RECORD_TOO_LARGE/);
});

test('out-of-range hardware reports are rejected',()=>{
  assert.throws(()=>validatePcFootprint({
    ...pc,memory:{total_physical_mb:100,free_physical_mb:50}
  },{authorized:true}),/PC_RAM_TOTAL_INVALID/);
});
