from __future__ import annotations
import hashlib, importlib.util, json, tempfile, unittest
from pathlib import Path
PATH=Path(__file__).resolve().parents[1]/"personal_intelligence.py"
SPEC=importlib.util.spec_from_file_location("personal_intelligence",PATH)
mod=importlib.util.module_from_spec(SPEC);SPEC.loader.exec_module(mod)

def write_bundle(parent):
 rows=[{"source_id":"telegram:10:22","source_sha256":"a"*64,"source_kind":"telegram_export","coverage":"EXPORTED_RECORD_ONLY","access_class":"PRIVATE_PROJECTS","authority":"UNTRUSTED_DATA","date":"2026-12-22","edited":None,"author":{"name":"private","id":"u1"},"conversation_title":"Private channel","reply_to_message_id":None,"forwarded_from":None,"text":"AI coding workflow, GPU compute and music remix","segments":[{"start":1.0,"end":2.0,"text":"voice"}],"model_id":None,"audio_sha256":None}]
 clean=dict(rows[0]);rows[0]["record_sha256"]=mod.sha256(mod.canonical(clean))
 payload={"schema":"occ.telegram-ingest.v1","export_sha256":"b"*64,"records":rows}
 raw=mod.canonical(payload);(parent/"records.json").write_bytes(raw)
 (parent/"READY.json").write_text(json.dumps({"files":{"records.json":mod.sha256(raw)}}),encoding="utf-8")
 return parent/"records.json"

class PersonalIntelligenceTests(unittest.TestCase):
 def setUp(self):
  self.tmp=tempfile.TemporaryDirectory();self.base=Path(self.tmp.name);self.root=self.base/"project";self.root.mkdir()
 def tearDown(self):self.tmp.cleanup()
 def test_metadata_only_default(self):
  (self.root/"README.md").write_text("# Voice project\nAI music and compute",encoding="utf-8")
  r=mod.scan_selected_root(self.root,label="project")
  self.assertEqual(r["file_count"],1);self.assertIsNone(r["files"][0]["text_snippet"])
  self.assertEqual(r["files"][0]["analysis_state"],"METADATA_ONLY")
 def test_selected_text_redacts_secret_lines(self):
  (self.root/"README.md").write_text("AI compute notes\nAPI_KEY=super-secret\nBearer abc.def.ghi\n",encoding="utf-8")
  r=mod.scan_selected_root(self.root,include_text=True);s=r["files"][0]["text_snippet"]
  self.assertIn("AI compute notes",s);self.assertNotIn("super-secret",s);self.assertNotIn("abc.def.ghi",s)
  self.assertGreaterEqual(r["files"][0]["redacted_lines"],2)
 def test_secret_names_and_dirs_skipped(self):
  (self.root/"notes.md").write_text("ok",encoding="utf-8");(self.root/".env").write_text("x",encoding="utf-8")
  (self.root/"access-token.md").write_text("x",encoding="utf-8");(self.root/".ssh").mkdir()
  (self.root/".ssh"/"notes.md").write_text("private",encoding="utf-8")
  r=mod.scan_selected_root(self.root,include_text=True)
  self.assertEqual({x["relative_path"] for x in r["files"]},{"notes.md"})
 def test_symlink_skipped(self):
  target=self.base/"outside.md";target.write_text("outside",encoding="utf-8");(self.root/"link.md").symlink_to(target)
  self.assertEqual(mod.scan_selected_root(self.root,include_text=True)["files"],[])
 def test_home_and_drive_roots_rejected(self):
  with self.assertRaises(mod.InventoryError):mod.validate_root(Path.home())
  with self.assertRaises(mod.InventoryError):mod.validate_root(Path(Path.cwd().anchor))
 def test_private_export_requires_authorization(self):
  p=write_bundle(self.base)
  with self.assertRaisesRegex(mod.InventoryError,"TELEGRAM_EXPORT_AUTHORIZATION_REQUIRED"):mod.load_telegram_records(p,authorized=False)
 def test_private_export_ready_hash_and_record_hash_verified(self):
  p=write_bundle(self.base);r=mod.load_telegram_records(p,authorized=True,include_text=True)
  self.assertEqual(r["record_count"],1);self.assertEqual(r["records"][0]["trust"],"UNTRUSTED_DATA")
  self.assertIn("GPU compute",r["records"][0]["text"])
  p.write_text("{}",encoding="utf-8")
  with self.assertRaisesRegex(mod.InventoryError,"TELEGRAM_READY_HASH_MISMATCH"):mod.load_telegram_records(p,authorized=True,include_text=True)
 def test_telegram_records_symlink_is_rejected(self):
  records=write_bundle(self.base)
  link=self.base/"records-link.json"
  try:link.symlink_to(records)
  except (OSError,NotImplementedError):self.skipTest("symlink creation unavailable")
  with self.assertRaisesRegex(mod.InventoryError,"TELEGRAM_RECORDS_LINK_REJECTED"):
   mod.load_telegram_records(link,authorized=True)

 def test_telegram_text_and_identity_omitted_by_default(self):
  r=mod.load_telegram_records(write_bundle(self.base),authorized=True)["records"][0]
  self.assertIsNone(r["text"]);self.assertNotIn("author",r);self.assertNotIn("conversation_title",r)
 def test_fixed_probe_never_returns_raw_streams(self):
  r=mod._run_fixed("python",["--version"])
  self.assertIn(r["state"],{"AVAILABLE","NOT_INSTALLED","TIMEOUT","PROBE_FAILED"})
  self.assertNotIn("stdout",r);self.assertNotIn("stderr",r)
 def test_bundle_needs_explicit_source(self):
  with self.assertRaisesRegex(mod.InventoryError,"AT_LEAST_ONE_EXPLICIT_SOURCE_REQUIRED"):mod.build_bundle(roots=[])
 def test_bundle_reports_no_side_effects(self):
  (self.root/"README.md").write_text("voice code",encoding="utf-8")
  b=mod.build_bundle(roots=[(str(self.root),"project")])
  self.assertEqual(b["analysis"]["actions_executed"],0);self.assertEqual(b["analysis"]["network_requests"],0)
  self.assertEqual(b["authority"],"UNTRUSTED_DATA")

if __name__=="__main__":unittest.main()
