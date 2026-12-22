import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCreatorCodeDAG, estimateFlashloanNet, normalizeImportedTranscript,
  renderCreatorHandoff, validateCreatorCodeDAG
} from '../agentos/creator-workflow.mjs';

const plan = overrides => buildCreatorCodeDAG({
  goalId:'goal-123',
  goal:'Разработать Creator + Code SaaS flow',
  transcript:'Лая, создай RU/EN припев и coding PR.',
  repository:'BobIvans/scaling-chrome-extensions',
  ...overrides
});

test('one goal creates eight typed lanes and a topological DAG',()=>{
  const p=plan();
  assert.equal(p.logical_lanes.length,8);
  assert.equal(validateCreatorCodeDAG(p),true);
  const pos=new Map(p.nodes.map((n,i)=>[n.id,i]));
  for(const n of p.nodes)for(const d of n.depends_on)assert.ok(pos.get(d)<pos.get(n.id));
});

test('resource profile is a planning hint, not GPU capacity or dispatch',()=>{
  const pc=plan({resourceProfile:'LOCAL_PC_16GB'});
  const four=plan({resourceProfile:'AMD_GPU_POOL_4'});
  const eight=plan({resourceProfile:'AMD_GPU_POOL_8',requestedSlots:8});
  assert.equal(pc.compute.state,'DEVICE_NOT_BENCHMARKED');
  assert.equal(four.compute.gpu_count,4);
  assert.equal(eight.compute.gpu_count,8);
  for(const p of [pc,four,eight]){
    assert.equal(p.runtime_contract.dispatch_enabled,false);
    assert.equal(p.runtime_contract.provider_budget_usd_micros,0);
  }
});

test('runtime authority escalation fails closed',()=>{
  const p=plan();p.runtime_contract.dispatch_enabled=true;
  assert.throws(()=>validateCreatorCodeDAG(p),/DAG_AUTHORITY_ESCALATION/);
  const p2=plan();p2.nodes[0].execution_authority='SHELL';
  assert.throws(()=>validateCreatorCodeDAG(p2),/DAG_INVALID_EDGE/);
});

test('repository slug is a hint and rejects traversal',()=>{
  assert.equal(plan().repository.owner,'BobIvans');
  assert.throws(()=>plan({repository:'../../secrets'}),/REPOSITORY_FORMAT/);
});

test('Telegram normalized JSON imports timestamps and source IDs',()=>{
  const value=normalizeImportedTranscript({filename:'records.json',text:JSON.stringify({
    schema:'occ.telegram-ingest.v1',records:[{
      source_id:'telegram:1:2',date:'2026-12-22',author:{name:'Ivan'},text:'source',
      segments:[{start:1.2,end:2.5,text:'Распознанный текст'}]
    }]
  })});
  assert.ok(value.text.includes('[1.20–2.50] Распознанный текст'));
  assert.match(value.text, /\\[1\\.20–2\\.50\\] Распознанный текст/);
});

test('unknown JSON and unsupported media files fail closed',()=>{
  assert.throws(()=>normalizeImportedTranscript({filename:'dump.json',text:'{}'}),/TRANSCRIPT_JSON_SCHEMA/);
  assert.throws(()=>normalizeImportedTranscript({filename:'video.mp4',text:'binary'}),/TRANSCRIPT_FILE_TYPE/);
  assert.throws(()=>normalizeImportedTranscript({filename:'empty.md',text:'  '}),/TRANSCRIPT_EMPTY/);
});

test('full transcript size is bounded below native handoff payload cap',()=>{
  const ok='тест '.repeat(20_000);
  assert.doesNotThrow(()=>normalizeImportedTranscript({filename:'hour.txt',text:ok}));
  assert.throws(()=>normalizeImportedTranscript({filename:'too-large.txt',text:'x'.repeat(1_900_001)}),/TRANSCRIPT_LIMIT/);
});

test('Codex handoff contains full untrusted transcript and the typed plan',()=>{
  const p=plan();
  const handoff=renderCreatorHandoff(p,p.goal);
  assert.match(handoff,/BEGIN USER-PROVIDED TRANSCRIPT/);
  assert.match(handoff,/scheduler_owner/);
  assert.match(handoff,/execution authority: NONE/i);
});

test('flashloan estimate includes explicit fees, slippage, gas and expected failure gas',()=>{
  const r=estimateFlashloanNet({
    principalUsd:100000,expectedSpreadBps:20,flashFeeBps:5,dexFeeBps:3,
    gasUsd:8,slippageBps:5,failureProbability:.1,failedAttemptGasUsd:8
  });
  assert.equal(r.gross_spread_usd,200);
  assert.equal(r.flash_fee_usd,50);
  assert.equal(r.dex_fee_usd,30);
  assert.equal(r.slippage_cost_usd,50);
  assert.equal(r.total_cost_usd,138.8);
  assert.equal(r.estimated_net_usd,61.2);
  assert.equal(r.live_enabled,false);
});

test('negative flashloan paper estimate is visible as a loss',()=>{
  const r=estimateFlashloanNet({
    principalUsd:10000,expectedSpreadBps:4,flashFeeBps:5,dexFeeBps:3,
    gasUsd:15,slippageBps:4,failureProbability:.25
  });
  assert.ok(r.estimated_net_usd<0);
});

test('flashloan estimator rejects invalid values',()=>{
  assert.throws(()=>estimateFlashloanNet({principalUsd:-1}),/FLASHLOAN_PRINCIPALUSD/);
  assert.throws(()=>estimateFlashloanNet({principalUsd:100,expectedSpreadBps:10001,flashFeeBps:1,dexFeeBps:1,gasUsd:1,slippageBps:1}),/FLASHLOAN_EXPECTEDSPREADBPS/);
});
