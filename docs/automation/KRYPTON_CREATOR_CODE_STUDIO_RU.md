# Krypton Creator + Code Studio

This Chrome side panel is a local capture/typed-proposal surface. It does not create a second scheduler or dispatch real agents.

## Workflow

1. Hold the microphone button for a short local recording (existing VoiceRecorder safety cap: 60 seconds / 16 MiB), or import a user-selected text/Markdown/SRT/VTT file.
2. For hour-long Telegram voice/video, export selected chat data in Telegram Desktop and use the local Telegram importer + Faster-Whisper tool. Import its generated transcript or records JSON into this panel.
3. Review the complete transcript, then build one typed goal with eight logical lanes: intake, code, music, video, ads, finance, compute and Web3 research.
4. Copy the full transcript + DAG into ChatGPT manually, or explicitly connect the local Native Messaging Codex host and submit an analyze-only job.
5. The local Codex action uses its existing read-only analyze mode. It is not generic ChatGPT web-page automation.

## Compute profiles

- Local PC 16 GB: device is not benchmarked; use for controller, local transcript and bounded code analysis.
- AMD pool 4 GPUs / 8 GPUs: resource requirements only, NOT CONNECTED. No instance is rented or reserved.
- Logical slots are not a claim that agents are running. Miniature Inference remains the sole production scheduler.

## Lanes

- CODE: read-only repo context -> bilingual feature spec -> test plan -> Draft PR proposal.
- MUSIC: rights/voice-consent review -> AudioSpec -> RU/EN lyrics -> autotune preset -> A/B preview.
- VIDEO: storyboard -> up to three short-form edit plans -> captions and titles.
- ADS: draft campaigns -> funnel/unit economics -> explicit platform/budget approval.
- FINANCE: user-entered cashflow/budget/COGS/runway planning only; no bank credentials or account sync.
- COMPUTE: licensed commercial compute supply, AMD credit application draft and capacity planning.
- WEB3_RESEARCH: offline/paper-only flashloan route economics; no wallet signing or transaction send.

## Flashloan model

The included paper estimator subtracts supplied flash fee, DEX fee, gas, slippage and expected failed-attempt gas from a hypothetical gross spread. It is not a profitability claim and does not model every oracle, liquidity, MEV, contract or timing risk. Live borrowing/trading is not connected.

## Authority

All nodes have execution_authority=NONE and dispatch_enabled=false. Repo writes, allowlisted tests, Draft PR creation, publication, paid ad spend, GPU rental and Web3 signing/sending require separate scopes and human approval.\n