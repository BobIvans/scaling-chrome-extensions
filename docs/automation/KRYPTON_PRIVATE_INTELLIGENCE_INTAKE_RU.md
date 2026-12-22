# Authorized Private Telegram + PC Intelligence Intake

## Purpose
Create a private, local knowledge index from two user-selected sources:
1. A Telegram Desktop export already processed by the opt-in importer into the versioned `occ.telegram-ingest.v1` `records.json`.
2. A user-initiated Windows PC metadata report emitted by `tools/pc_footprint_inventory.ps1`.

## Telegram scope
- Select only chats/channels the user is authorized to export and process.
- The Chrome side panel does not log in to Telegram, read Telegram credentials, or query hidden channels.
- The JSON file remains local. The user must explicitly check the consent box before building the index.
- Messages are untrusted evidence. Secret-shaped patterns are redacted before handoff.
- Source IDs, source hashes and timestamps are retained for provenance.
- No automatic network upload or message sending occurs. Copy-to-clipboard is an explicit user action.

## PC footprint scope
The PowerShell collector reads only:
- Windows OS caption/version/architecture;
- CPU model and core counts;
- physical RAM totals/free memory;
- GPU model/driver and OS-reported adapter-memory metadata;
- presence and executable file-version metadata for a fixed CLI allowlist (Git, Python, Node, FFmpeg, Codex, Claude, Aider, OpenCode, Gemini, Ollama, Rust tools).

It does not execute the discovered tools. It does not collect usernames, hostnames, absolute paths, running processes, browser history, cookies, environment variables, secrets, SSH keys, wallet files, recent files or entire directory trees. The output path is supplied explicitly by the user; existing output files are never overwritten.

## Result
The browser module combines consented inputs into `krypton.private-intelligence.v1`, produces category counts and candidate automation labels, and records the source trust of every imported Telegram document. The index is transient side-panel state unless the user manually copies it. No model is invoked by the index builder.

## Control-plane boundary
Miniature Inference remains the single scheduler, policy, budget and dispatch owner. The index is read-only. Suggested tasks carry `SUGGESTED_NOT_AUTHORIZED`; no shell, repo write, publish, ad spend, wallet signing or transaction send is enabled.

## Run the PC collector
In PowerShell:
```powershell
.\one-click-context\tools\pc_footprint_inventory.ps1 -OutputPath "$HOME\Krypton\pc-footprint.json"
```
Create the output directory first. Then select the resulting JSON file in the Chrome panel together with the Telegram `records.json`.

## Tests
Run the repository Node test workflow for `private-intelligence.test.mjs`. Fixtures are synthetic and do not contain real account or machine data.
