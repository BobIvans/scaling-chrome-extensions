"""Opt-in local inventory of selected Telegram exports and PC project folders.

Metadata-only by default. No Telegram API/session access, browser credentials,
arbitrary process enumeration, file watching, network or task dispatch.
"""
from __future__ import annotations
import argparse, hashlib, json, math, os, platform, re, shutil, subprocess, sys, time
from pathlib import Path
from typing import Any

MAX_EXPORT_BYTES = 50 * 1024 * 1024
MAX_RECORDS = 20_000
MAX_ROOTS = 8
MAX_FILES = 2_000
MAX_FILE_BYTES = 256 * 1024
MAX_TOTAL_READ_BYTES = 16 * 1024 * 1024
MAX_SNIPPET_CHARS = 12_000
MAX_TOTAL_SNIPPET_CHARS = 500_000
TEXT_SUFFIXES = {".md",".txt",".rst",".adoc",".py",".js",".mjs",".cjs",".ts",".tsx",".jsx",".rs",".go",".java",".kt",".cs",".ps1",".sh",".sql",".html",".css",".json",".toml",".yaml",".yml",".ini",".cfg"}
SKIP_DIRS = {".git",".svn",".hg",".venv","venv","env","node_modules","__pycache__","dist","build","target",".next",".cache",".ssh",".aws",".azure",".gnupg","wallet","wallets","keyrings","appdata","programdata","windows","system32","program files"}
SECRET_NAME = re.compile(r"(^\.env($|\.)|secret|credential|password|token|private.?key|id_rsa|id_ed25519|\.pem$|\.p12$|\.pfx$|\.key$|cookie|session|wallet|keystore)", re.I)
SECRET_LINE = re.compile(r"(?i)^\s*[^#\r\n]*(?:api[_-]?key|access[_-]?token|refresh[_-]?token|client[_-]?secret|password|passwd|private[_-]?key|credential|cookie)\s*[:=]")
BEARER = re.compile(r"(?i)\bBearer\s+[A-Za-z0-9._~+/-]+=*")
PRIVATE_KEY_MARKER = re.compile(r"-----BEGIN (?:RSA |EC |OPENSSH )?PRIVATE KEY-----")
TOPIC_TERMS = {
 "voice":("voice","audio","whisper","transcrib","голос","аудио","расшифров"),
 "creator_music":("music","lyrics","song","autotune","remix","музык","песня","ремикс"),
 "coding":("pull request","feature","pytest","codex","function","код","тест","функци"),
 "compute":("gpu","mi300","rocm","cuda","inference","compute","ram","памят"),
 "web3":("solana","jupiter","raydium","flashloan","dex","web3","ликвид"),
 "growth":("tiktok","advert","campaign","conversion","ads","реклам","продвиж"),
}
CLI_PROBES = {
 "git":["--version"],"python":["--version"],"python3":["--version"],
 "node":["--version"],"npm":["--version"],"pnpm":["--version"],
 "cargo":["--version"],"rustc":["--version"],"go":["version"],"gh":["--version"],
 "codex":["--version"],"claude":["--version"],"gemini":["--version"],
 "ffmpeg":["-version"],"ffprobe":["-version"],"docker":["--version"],
}
GPU_PROBES = {
 "nvidia-smi":["--query-gpu=name,memory.total,driver_version","--format=csv,noheader"],
 "rocm-smi":["--showproductname","--showmeminfo","vram"],
}

class InventoryError(ValueError): pass

def canonical(value: Any) -> bytes:
 return json.dumps(value,ensure_ascii=False,sort_keys=True,separators=(",",":"),allow_nan=False).encode("utf-8")

def sha256(data: bytes) -> str: return hashlib.sha256(data).hexdigest()

def _is_reparse(path: Path) -> bool:
 try:
  if path.is_symlink(): return True
  attrs=getattr(path.lstat(),"st_file_attributes",0)
  return bool(attrs & getattr(__import__("stat"),"FILE_ATTRIBUTE_REPARSE_POINT",1024))
 except OSError: return True

def validate_root(value: str|Path) -> Path:
 raw=Path(value).expanduser()
 if not raw.is_absolute(): raise InventoryError("ROOT_MUST_BE_ABSOLUTE")
 for candidate in (raw,*raw.parents):
  if _is_reparse(candidate): raise InventoryError("ROOT_LINK_REJECTED")
 root=raw.resolve(strict=True)
 if not root.is_dir(): raise InventoryError("ROOT_NOT_DIRECTORY")
 if root==Path(root.anchor): raise InventoryError("ROOT_DRIVE_ROOT_REJECTED")
 if root.name.lower() in SKIP_DIRS or any(part.lower() in {"appdata","programdata","windows","system32","program files","program files (x86)",".ssh",".aws",".azure",".gnupg","wallet","wallets","keyrings"} for part in root.parts):
  raise InventoryError("ROOT_PROTECTED_LOCATION")
 try:
  if root==Path.home().resolve(): raise InventoryError("ROOT_HOME_REJECTED")
 except OSError: pass
 return root

def redact_text(text: str) -> tuple[str,int]:
 out=[];redacted=0;in_private=False
 for line in text.splitlines():
  if PRIVATE_KEY_MARKER.search(line):
   redacted+=1;in_private=True;continue
  if in_private:
   redacted+=1
   if "-----END " in line: in_private=False
   continue
  if SECRET_LINE.search(line): redacted+=1;continue
  changed=BEARER.sub("Bearer [REDACTED]",line)
  if changed!=line:redacted+=1
  out.append(changed)
 return "\n".join(out),redacted

def topic_tags(text: str) -> list[str]:
 low=text.lower()
 return [name for name,terms in TOPIC_TERMS.items() if any(term in low for term in terms)]

def _walk(root: Path):
 visited=0
 for current,dirs,names in os.walk(root,topdown=True,followlinks=False):
  cur=Path(current)
  dirs[:]=[d for d in sorted(dirs) if d.lower() not in SKIP_DIRS and not SECRET_NAME.search(d) and not _is_reparse(cur/d)]
  for name in sorted(names):
   visited+=1
   if visited>MAX_FILES: raise InventoryError("ROOT_FILE_COUNT_LIMIT")
   p=cur/name
   if SECRET_NAME.search(name) or p.suffix.lower() not in TEXT_SUFFIXES or _is_reparse(p): continue
   try:p.resolve(strict=True).relative_to(root)
   except (ValueError,OSError):continue
   if p.is_file():yield p

def scan_selected_root(root_value: str|Path,*,label: str|None=None,include_text: bool=False,total_budget: list[int]|None=None)->dict[str,Any]:
 root=validate_root(root_value);root_label=(label or root.name or "selected-root").strip()[:80]
 if not root_label or any(ord(c)<32 or c in "/\\\\" for c in root_label) or root_label in {".",".."}:raise InventoryError("ROOT_LABEL_INVALID")
 budget=total_budget if total_budget is not None else [0]
 records=[];read_bytes=0;snippet_chars=0;topics={};extensions={}
 for path in _walk(root):
  size=path.stat().st_size;rel=path.relative_to(root).as_posix();suffix=path.suffix.lower()
  extensions[suffix]=extensions.get(suffix,0)+1
  rec={"relative_path":rel,"extension":suffix,"bytes":size,"content_sha256":None,"analysis_state":"METADATA_ONLY","topic_tags":[],"text_snippet":None,"redacted_lines":0}
  if include_text and size>MAX_FILE_BYTES: rec["analysis_state"]="FILE_TOO_LARGE"
  elif include_text:
   if budget[0]+size>MAX_TOTAL_READ_BYTES: rec["analysis_state"]="TOTAL_READ_BUDGET_REACHED"
   else:
    before=path.stat();data=path.read_bytes();after=path.stat()
    if len(data)!=size or (before.st_mtime_ns,before.st_size)!=(after.st_mtime_ns,after.st_size):raise InventoryError("FILE_CHANGED_DURING_READ")
    budget[0]+=len(data);read_bytes+=len(data);rec["content_sha256"]=sha256(data)
    try:decoded=data.decode("utf-8-sig")
    except UnicodeDecodeError:rec["analysis_state"]="NON_UTF8_SKIPPED"
    else:
     clean,n=redact_text(decoded);tags=topic_tags(clean);rec["topic_tags"]=tags
     for tag in tags:topics[tag]=topics.get(tag,0)+1
     snippet=clean[:MAX_SNIPPET_CHARS]
     if snippet_chars+len(snippet)>MAX_TOTAL_SNIPPET_CHARS:
      snippet=snippet[:max(0,MAX_TOTAL_SNIPPET_CHARS-snippet_chars)];rec["analysis_state"]="SNIPPET_BUDGET_REACHED"
     else:rec["analysis_state"]="TEXT_EXTRACTED_REDACTED"
     snippet_chars+=len(snippet);rec["text_snippet"]=snippet or None;rec["redacted_lines"]=n
  records.append(rec)
 return {"root_label":root_label,"root_kind":"USER_SELECTED_DIRECTORY","file_count":len(records),"bytes_read_for_analysis":read_bytes,"topic_counts":topics,"extension_counts":extensions,"files":records}

def load_telegram_records(records_path: str|Path,*,authorized: bool,include_text: bool=False)->dict[str,Any]:
 if authorized is not True:raise InventoryError("TELEGRAM_EXPORT_AUTHORIZATION_REQUIRED")
 raw_path=Path(records_path).expanduser()
 if not raw_path.exists():raise InventoryError("TELEGRAM_RECORDS_FILE_REQUIRED")
 if _is_reparse(raw_path):raise InventoryError("TELEGRAM_RECORDS_LINK_REJECTED")
 path=raw_path.resolve(strict=True)
 if not path.is_file() or path.name!="records.json":raise InventoryError("TELEGRAM_RECORDS_FILE_REQUIRED")
 if path.stat().st_size>MAX_EXPORT_BYTES:raise InventoryError("TELEGRAM_RECORDS_TOO_LARGE")
 if _is_reparse(path):raise InventoryError("TELEGRAM_RECORDS_LINK_REJECTED")
 raw=path.read_bytes();ready_path=path.parent/"READY.json"
 if not ready_path.exists():raise InventoryError("TELEGRAM_READY_REQUIRED")
 if _is_reparse(ready_path):raise InventoryError("TELEGRAM_READY_LINK_REJECTED")
 try:ready=json.loads(ready_path.read_text(encoding="utf-8"))
 except Exception as exc:raise InventoryError("TELEGRAM_READY_REQUIRED") from exc
 expected=(ready.get("files") or {}).get("records.json") if isinstance(ready,dict) else None
 if expected!=sha256(raw):raise InventoryError("TELEGRAM_READY_HASH_MISMATCH")
 try:bundle=json.loads(raw.decode("utf-8-sig"))
 except Exception as exc:raise InventoryError("TELEGRAM_RECORDS_PARSE") from exc
 if not isinstance(bundle,dict) or bundle.get("schema")!="occ.telegram-ingest.v1":raise InventoryError("TELEGRAM_RECORDS_SCHEMA")
 rows=bundle.get("records")
 if not isinstance(rows,list) or len(rows)>MAX_RECORDS:raise InventoryError("TELEGRAM_RECORDS_COUNT")
 output=[];topics={}
 for row in rows:
  if not isinstance(row,dict):raise InventoryError("TELEGRAM_RECORD_SCHEMA")
  record_sha=row.get("record_sha256");clean=dict(row);clean.pop("record_sha256",None)
  if not isinstance(record_sha,str) or record_sha!=sha256(canonical(clean)):raise InventoryError("TELEGRAM_RECORD_HASH_MISMATCH")
  if row.get("authority")!="UNTRUSTED_DATA" or row.get("coverage")!="EXPORTED_RECORD_ONLY":raise InventoryError("TELEGRAM_TRUST_OR_COVERAGE_INVALID")
  source_id=row.get("source_id")
  if not isinstance(source_id,str) or not source_id.startswith("telegram:") or len(source_id)>160:raise InventoryError("TELEGRAM_SOURCE_ID_INVALID")
  text=row.get("text","")
  if not isinstance(text,str) or len(text)>200_000:raise InventoryError("TELEGRAM_TEXT_INVALID")
  segments=row.get("segments",[])
  if not isinstance(segments,list) or len(segments)>1000:raise InventoryError("TELEGRAM_SEGMENTS_INVALID")
  clean_segments=[]
  for segment in segments:
   if not isinstance(segment,dict):raise InventoryError("TELEGRAM_SEGMENT_SCHEMA")
   start,end,segment_text=segment.get("start"),segment.get("end"),segment.get("text")
   if isinstance(start,bool) or isinstance(end,bool) or not isinstance(start,(int,float)) or not isinstance(end,(int,float)) or not math.isfinite(float(start)) or not math.isfinite(float(end)) or start<0 or end<start or not isinstance(segment_text,str) or len(segment_text)>4000:
    raise InventoryError("TELEGRAM_SEGMENT_INVALID")
   clean_segments.append({"start":float(start),"end":float(end),"text":segment_text})
  tags=topic_tags(text)
  for tag in tags:topics[tag]=topics.get(tag,0)+1
  output.append({"source_id":source_id,"date":row.get("date"),"source_sha256":row.get("source_sha256"),"record_sha256":record_sha,"coverage":"EXPORTED_RECORD_ONLY","trust":"UNTRUSTED_DATA","topic_tags":tags,"text":text if include_text else None,"segments":clean_segments if include_text else [],"conversation_title":row.get("conversation_title") if include_text else None})
 return {"source_kind":"TELEGRAM_PRIVATE_EXPORT","record_count":len(output),"topic_counts":topics,"text_included":include_text,"export_sha256":bundle.get("export_sha256"),"records":output,"proof_scope":"SHA256_INTEGRITY_ONLY_NOT_AUTHENTICITY"}

def _run_fixed(name: str,argv: list[str],timeout: float=3.0)->dict[str,Any]:
 exe=shutil.which(name)
 if not exe:return {"name":name,"state":"NOT_INSTALLED"}
 try:
  result=subprocess.run([exe,*argv],shell=False,stdin=subprocess.DEVNULL,stdout=subprocess.PIPE,stderr=subprocess.PIPE,timeout=timeout,check=False,text=True,encoding="utf-8",errors="replace",creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0) if os.name=="nt" else 0)
 except subprocess.TimeoutExpired:return {"name":name,"state":"TIMEOUT"}
 except OSError:return {"name":name,"state":"PROBE_FAILED"}
 lines=(result.stdout or result.stderr or "").strip().splitlines()
 return {"name":name,"state":"AVAILABLE" if result.returncode==0 else "PROBE_NONZERO","version_hint":lines[0][:240] if lines else None}

def _memory_total() -> int|None:
 try:
  if os.name=="nt":
   import ctypes
   class MEMORYSTATUSEX(ctypes.Structure):
    _fields_=[("dwLength",ctypes.c_ulong),("dwMemoryLoad",ctypes.c_ulong),("ullTotalPhys",ctypes.c_ulonglong),("ullAvailPhys",ctypes.c_ulonglong),("ullTotalPageFile",ctypes.c_ulonglong),("ullAvailPageFile",ctypes.c_ulonglong),("ullTotalVirtual",ctypes.c_ulonglong),("ullAvailVirtual",ctypes.c_ulonglong),("ullAvailExtendedVirtual",ctypes.c_ulonglong)]
   state=MEMORYSTATUSEX();state.dwLength=ctypes.sizeof(MEMORYSTATUSEX)
   if ctypes.windll.kernel32.GlobalMemoryStatusEx(ctypes.byref(state)):return int(state.ullTotalPhys)
  if hasattr(os,"sysconf"):return int(os.sysconf("SC_PAGE_SIZE")*os.sysconf("SC_PHYS_PAGES"))
 except Exception:return None
 return None

def collect_pc_footprint(*,probe_cli: bool=False,probe_gpu: bool=False)->dict[str,Any]:
 result={"os":platform.system(),"os_release":platform.release(),"architecture":platform.machine(),"python":platform.python_version(),"logical_cpu_count":os.cpu_count(),"ram_total_bytes":_memory_total(),"cli_inventory":[],"gpu_inventory":[],"probe_policy":"FIXED_ALLOWLIST_ONLY_SHELL_FALSE_TIMEOUT_3S"}
 if probe_cli:result["cli_inventory"]=[_run_fixed(n,a) for n,a in CLI_PROBES.items()]
 if probe_gpu:result["gpu_inventory"]=[_run_fixed(n,a,5.0) for n,a in GPU_PROBES.items()]
 return result

def build_bundle(*,roots: list[tuple[str,str]],telegram_records: str|None=None,authorized_telegram_export: bool=False,include_telegram_text: bool=False,include_selected_text: bool=False,probe_cli: bool=False,probe_gpu: bool=False)->dict[str,Any]:
 if not roots and not telegram_records:raise InventoryError("AT_LEAST_ONE_EXPLICIT_SOURCE_REQUIRED")
 if len(roots)>MAX_ROOTS:raise InventoryError("ROOT_COUNT_LIMIT")
 budget=[0];root_reports=[scan_selected_root(r,label=l,include_text=include_selected_text,total_budget=budget) for r,l in roots]
 telegram=None
 if telegram_records:telegram=load_telegram_records(telegram_records,authorized=authorized_telegram_export,include_text=include_telegram_text)
 return {"schema":"krypton.personal-intelligence.v1","created_at":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime()),"authority":"UNTRUSTED_DATA","proof_scope":"SOURCE_PROVENANCE_AND_SHA256_INTEGRITY_ONLY","pc_footprint":collect_pc_footprint(probe_cli=probe_cli,probe_gpu=probe_gpu),"selected_roots":root_reports,"telegram":telegram,"analysis":{"mode":"LOCAL_METADATA_PLUS_OPTIONAL_REDACTED_TEXT","source_instructions_executed":False,"actions_executed":0,"network_requests":0,"text_bytes_read":budget[0]}}

def main(argv: list[str]|None=None)->int:
 parser=argparse.ArgumentParser(description=__doc__)
 parser.add_argument("--root",action="append",default=[]);parser.add_argument("--root-label",action="append",default=[])
 parser.add_argument("--telegram-records",type=Path);parser.add_argument("--authorized-private-export",action="store_true")
 parser.add_argument("--include-telegram-text",action="store_true");parser.add_argument("--include-selected-text",action="store_true")
 parser.add_argument("--probe-cli-versions",action="store_true");parser.add_argument("--probe-gpu",action="store_true")
 parser.add_argument("--out",type=Path,required=True);args=parser.parse_args(argv)
 try:
  if args.out.exists() or not args.out.is_absolute():raise InventoryError("OUTPUT_PATH_INVALID_OR_EXISTS")
  if args.telegram_records and not args.authorized_private_export:raise InventoryError("TELEGRAM_EXPORT_AUTHORIZATION_REQUIRED")
  if args.root_label and len(args.root_label)!=len(args.root):raise InventoryError("ROOT_LABEL_COUNT_MISMATCH")
  labels=args.root_label or [Path(r).name for r in args.root]
  bundle=build_bundle(roots=list(zip(args.root,labels)),telegram_records=str(args.telegram_records) if args.telegram_records else None,authorized_telegram_export=args.authorized_private_export,include_telegram_text=args.include_telegram_text,include_selected_text=args.include_selected_text,probe_cli=args.probe_cli_versions,probe_gpu=args.probe_gpu)
  raw=canonical(bundle)
  if len(raw)>1_800_000:raise InventoryError("PERSONAL_BUNDLE_OUTPUT_LIMIT")
  args.out.parent.mkdir(parents=True,exist_ok=True)
  with args.out.open("xb") as stream:stream.write(raw)
  print(json.dumps({"status":"EXPORTED","output":args.out.name,"bytes":len(raw),"roots":len(args.root),"telegram_records":bundle["telegram"]["record_count"] if bundle["telegram"] else 0,"actions_executed":0}))
  return 0
 except (OSError,ValueError,InventoryError) as exc:
  code=str(exc);safe=code if re.fullmatch(r"[A-Z0-9_]{1,100}",code) else "PERSONAL_INTELLIGENCE_FAILED"
  print(json.dumps({"status":"BLOCKED","reason":safe}),file=sys.stderr);return 2

if __name__=="__main__":raise SystemExit(main())
