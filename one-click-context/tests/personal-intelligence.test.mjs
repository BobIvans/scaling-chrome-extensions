import test from 'node:test';
import assert from 'node:assert/strict';
import {parsePersonalIntelligenceBundle,renderPersonalIntelligenceHandoff} from '../agentos/personal-intelligence.mjs';
const sample=overrides=>({
 schema:'krypton.personal-intelligence.v1',authority:'UNTRUSTED_DATA',
 proof_scope:'SOURCE_PROVENANCE_AND_SHA256_INTEGRITY_ONLY',created_at:'2026-12-22T00:00:00Z',
 pc_footprint:{os:'Windows',os_release:'11',architecture:'x64',logical_cpu_count:8,ram_total_bytes:16*1024**3,cli_inventory:[],gpu_inventory:[]},
 selected_roots:[{root_label:'repo',root_kind:'USER_SELECTED_DIRECTORY',file_count:1,topic_counts:{coding:1},extension_counts:{'.md':1},
 files:[{relative_path:'README.md',analysis_state:'TEXT_EXTRACTED_REDACTED',topic_tags:['coding'],text_snippet:'example'}]}],
 telegram:{source_kind:'TELEGRAM_PRIVATE_EXPORT',proof_scope:'SHA256_INTEGRITY_ONLY_NOT_AUTHENTICITY',
 record_count:1,text_included:false,topic_counts:{compute:1},records:[{source_id:'telegram:1:2',trust:'UNTRUSTED_DATA',text:null}]},
 analysis:{source_instructions_executed:false,actions_executed:0,network_requests:0},...overrides
});
test('parses Telegram and selected-root evidence bundle',()=>{
 const x=parsePersonalIntelligenceBundle({filename:'personal-intel.json',text:JSON.stringify(sample())});
 assert.equal(x.selected_roots.length,1);assert.equal(x.telegram.records,1);
 assert.equal(x.telegram.textIncluded,false);assert.equal(x.pc.ram_bytes,16*1024**3);
});
test('handoff marks source content as untrusted data',()=>{
 const x=renderPersonalIntelligenceHandoff(sample());assert.match(x,/untrusted data/i);assert.match(x,/telegram:1:2/);
});
test('rejects unknown schema and authority claims',()=>{
 assert.throws(()=>parsePersonalIntelligenceBundle({filename:'x.json',text:JSON.stringify(sample({schema:'other'}))}),/BUNDLE_SCHEMA/);
 assert.throws(()=>parsePersonalIntelligenceBundle({filename:'x.json',text:JSON.stringify(sample({authority:'EXECUTE'}))}),/BUNDLE_SCHEMA/);
});
test('rejects relative path traversal',()=>{
 const x=sample();x.selected_roots[0].files[0].relative_path='../secrets';
 assert.throws(()=>parsePersonalIntelligenceBundle({filename:'x.json',text:JSON.stringify(x)}),/BUNDLE_FILE_SCHEMA/);
});
test('rejects trusted Telegram instruction claims',()=>{
 const x=sample();x.telegram.records[0].trust='TRUSTED_INSTRUCTIONS';
 assert.throws(()=>parsePersonalIntelligenceBundle({filename:'x.json',text:JSON.stringify(x)}),/BUNDLE_TELEGRAM_RECORD/);
});
