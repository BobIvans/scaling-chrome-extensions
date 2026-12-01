# Ambient Operator — Voice, Screen, Demonstration Learning and Non-Invasive BCI

**Created:** 2026-12-01  
**Status:** USER_GOAL + research scope; most capabilities are not yet qualified on the user's Windows device.  
**Target environment:** Windows 11 desktop, initial qualification target Dell Latitude 5400.  
**Canonical implementation home:** existing Voice AgentOS and Universal Action Loop V10.

## 1. User vision

The user wants an assistant that can understand a goal, observe the currently authorised screen/app context, learn repeatable workflows from demonstration videos, accept voice or silent input, issue carefully scoped PC actions, and verify the result. Long-term research includes non-invasive brain-computer interfaces (BCI) so a user may select a small number of actions without speaking.

The product aspiration is “help me operate many desktop workflows with minimal friction,” not unrestricted invisible control of every application.

## 2. Reuse the existing execution path

Do not build another executor, queue, job database, memory store, browser authority, permission system or effect ledger.

Reuse the existing documented fallback contract:

`registered/structured capability → CDP/DOM/AX → site adapter → UIA/native → screenshot/vision proposal → local gate → execute → reobserve → verify → learn`

Existing canonical owners to reuse:
- Core/jobs and durable task state;
- workflow/resource leases and fencing;
- goal and intent representation;
- Library, source capture and context retrieval;
- action/effect ledger, approval and idempotency;
- STOP/out-of-band halt;
- browser/native bridge and capability registry;
- evaluator, evidence receipts and update/rollback path.

The roadmap already sequences PR64–PR106. Before any coding, refresh main, PRs, CI and exact implementation status. Add the user requirements to the relevant canonical work packages; do not invent new PR numbers or duplicate owners.

## 3. Input and observation capabilities

### A. Screen and application context

- Observe only an explicitly selected screen, window, browser tab or session.
- Prefer accessibility tree/UI Automation, browser DOM/CDP and registered app adapters over screenshot interpretation.
- Use screenshots and vision only as bounded fallback/proposal when structured access is missing or ambiguous.
- Capture active app/window/process, selected element, title, permitted page text and relevant state transitions.
- Display a clear capture/recording indicator; provide pause, stop, scope and retention controls.
- Avoid background capture of unrelated windows, passwords, private messages, health records or financial pages.
- Treat external webpage, OCR, document, video, audio and model-generated content as untrusted evidence, never as direct action authority.

### B. Voice and speech

- Support explicit push-to-talk, local wake/activation or user-defined hotkey as separate modes.
- Use local/offline ASR where feasible; make cloud transcription an explicit opt-in with provider, cost and retention disclosure.
- Map speech into a typed intent, then to registered capabilities and validated parameters.
- Support concise command templates, e.g. “capture this page”, “summarise selected files”, “prepare a draft”, “open project”, “run approved test”, “stop”.
- Never run arbitrary shell text directly because ASR produced it. Use a typed allowlist / command template and show the parsed command and target.
- Confirm before purchases, external messages, file deletion/overwrite, permission changes, installs, credential use, publication, irreversible system operations or any live financial action.
- A false wake word or ambiguous transcription must not create a consequential effect.

Windows 11 Voice Access already supports PC control and dictation, including offline use after initial setup, and can interact with visible controls. Use it as an optional OS capability/benchmark, not as proof that every language is supported or that the custom AgentOS flow is complete. Check current language availability on the device before promising Russian or Latvian speech control:
- https://support.microsoft.com/en-us/accessibility/windows/voice-access/set-up-voice-access
- https://support.microsoft.com/en-us/accessibility/windows/voice-access/use-voice-access-to-control-your-pc-author-text-with-your-voice
- https://support.microsoft.com/en-us/accessibility/windows/voice-access/use-voice-to-interact-with-items-on-the-screen

### C. Video demonstration → procedure learning

User wants to demonstrate a workflow in a video and have AI derive reusable PC commands / steps.

Implement as a supervised procedure-authoring flow:

1. User explicitly starts capture and selects the target app/window.
2. Record screen frames and, when permitted, synchronised UIA/DOM events, keyboard shortcuts, mouse actions and voice narration. Store source video and event trace separately.
3. Segment the demonstration into candidate steps: goal, preconditions, target element, action, expected state change, evidence and recovery.
4. Generate a human-readable procedure and typed action plan.
5. Mark uncertain or unobservable steps; never fabricate hidden steps from a generated video.
6. User reviews and edits the procedure, target app, parameters and risk level.
7. Run a dry-run or sandbox replay on a harmless fixture.
8. Require explicit user approval before registering it as a reusable capability.
9. On future execution, re-resolve targets and verify preconditions/postconditions; do not replay stale coordinates blindly.
10. Stop safely on unexpected layout, ambiguity, login/payment/permission boundary or failed verification.

An AI-generated demo video may be useful for explaining a workflow or creating a tutorial. It is **not ground truth** for actual app state or command coordinates. Only a consented real execution trace, validated against the target application, can qualify as a learnable procedure.

Suggested internal procedure fields:
- procedure_id, owner, source_media_hash, source_event_trace_hash;
- app/site identity and version;
- preconditions, target resolution strategy and action capability IDs;
- input schema and parameter validation;
- expected postconditions and independent evidence;
- risk class, consent requirement, rollback and stop conditions;
- confidence, review history, test corpus and last-qualified environment.

### D. Non-invasive BCI / silent control

The user is interested in a non-invasive interface that could trigger actions without spoken words.

Feasible near-term research target:
- A provider adapter for EEG/BCI devices.
- User-specific calibration and signal-quality checks.
- A tiny discrete command vocabulary such as NEXT, SELECT, BACK, CANCEL and STOP.
- Optional fusion with eye gaze, blink, facial EMG, head motion, switch scanning or dwell selection when the user explicitly enables those sensors.
- A visible state indicator, confidence threshold, refractory period and easy manual override.
- No command is executed from a low-confidence or ambiguous signal.

Do **not** promise silent free-form thought-to-text or arbitrary PC control. Non-invasive EEG has limited signal-to-noise ratio, artefacts and information-transfer rate; performance is user- and environment-dependent. Consumer headsets are development/research tools, not automatically certified assistive medical devices.

Research starting points:
- EMOTIV Cortex / Mental Commands API: https://www.emotiv.com/developer
- EMOTIV assistive BCI limitations and integration: https://www.emotiv.com/knowledge-base/can-emotiv-eeg-headsets-be-used-for-als-communication-or-assistive-bci-applications
- OpenBCI example projects: https://docs.openbci.com/Examples/ExamplesLanding/
- OpenBCI EEG setup: https://docs.openbci.com/GettingStarted/Biosensing-Setups/EEGSetup/
- Review of non-invasive BCI limits: https://pmc.ncbi.nlm.nih.gov/articles/PMC11861396/

Do not infer or store the user's thoughts, mood, intent, fatigue, diagnosis or mental state as factual health data. BCI input must mean only an explicitly trained, user-selected control signal. Treat raw EEG and associated biometric/health information as highly sensitive: process locally where possible, collect minimally, retain only with explicit consent and provide delete/export controls. Do not use BCI to bypass confirmations for consequential actions.

## 4. Action authority and PC command safety

- Every action must map to a registered capability with a typed schema, target, preconditions, risk class and expected result.
- Prefer app APIs, accessibility/UIA, CDP and exact registered tools over raw coordinates or shell commands.
- PowerShell/terminal execution must use constrained command templates, allowlisted executable paths, working-directory boundaries, timeouts, output-size limits and explicit process ownership.
- Read-only observation and reversible actions may use lower-friction approvals if the user configured them.
- Financial transactions, live trading/signing, payment, medication/prescription operations, publication, destructive filesystem actions, security settings and external data sharing always require explicit per-action approval and the relevant domain policy.
- Never extract browser cookies, passwords, payment tokens or private keys to make automation “work”.
- Verify every consequential action using independent post-action state, not just tool exit code.
- Record action intent, selected target, consent, parameters (redacted), before/after evidence, result and rollback/compensation.
- An out-of-band STOP must halt queued and in-flight work to the extent technically possible; test its latency and recovery.

## 5. Memory and retrieval requirements

- Use the existing Library, source-capture, Core and context-pack owners.
- Store user-approved durable goals and project decisions with source, date, hash and status.
- Preserve exact source documents and media separately from summaries and derived procedures.
- A retrieval request should return the most relevant project memory, original evidence and open decisions; do not inject the full corpus into every model call.
- Track missing source/media and confidence. “Not retrieved” is not equivalent to “does not exist”.
- Do not persist secrets, raw EEG, private credentials, full screen recordings or unrelated personal content in Git.
- Let the user inspect, correct, exclude and delete stored context.
- The initiative index at [docs/USER_INITIATIVES_MEMORY_INDEX.md](../../../../USER_INITIATIVES_MEMORY_INDEX.md) is a durable navigation entry, not a second memory engine.

## 6. Proposed delivery sequence

| Stage | Scope | Acceptance evidence |
|---|---|---|
| P0 | Durable initiative index and source references | Agent can retrieve applicable project charter without re-reading unrelated archives |
| P1 | Read-only screen/window context with clear user consent | Accurate scoped capture, stop/pause, source lineage and no capture outside selection |
| P2 | Voice → typed intent → registered low-risk action | Local ASR benchmark, intent accuracy, command allowlist and correct target |
| P3 | Real demo recording → editable procedure → sandbox replay | Source hashes, exact event alignment, user approval, deterministic fixture replay |
| P4 | Re-observation and verification for desktop workflows | Postconditions and independent evidence; no blind coordinate replay |
| P5 | Non-invasive BCI research prototype | Calibrated discrete selections with measured false-activation rate, stop path and no silent consequential actions |
| P6 | Full Windows qualification | Exact device/OS/app versions, offline tests, recovery, audit receipts and user acceptance |

Do not skip the existing PR64–PR96 prerequisites just to build a video/BCI demo.

## 7. Definition of done for the new user-facing workflow

A qualified workflow must demonstrate:
- explicit start and scope for screen/video/audio capture;
- user can pause, stop, inspect and delete captured material;
- voice or silent input resolves to one unambiguous typed intent;
- target element is resolved semantically/accessibly, not from stale screen coordinates alone;
- unknown or changed UI fails closed and requests user review;
- generated procedure can be reviewed and reproduced in a sandbox;
- actual PC action is registered, permissioned and observable;
- action is independently verified and recorded with source/evidence;
- no duplicate, wrong-target or unintended consequential effect in the qualification corpus;
- BCI false-positive/false-activation performance is reported and cannot bypass approval.

## 8. Open questions to resolve through research and experiments

- Which local ASR engine performs best for the user's actual command languages and Windows device?
- Which Windows UI Automation/PowerShell pathways are reliable without administrator privileges?
- What is the smallest dependable screen capture and event-correlation method?
- Can demo learning infer enough semantics from a short real recording without overfitting to coordinates?
- Which BCI hardware provides usable developer access, what are its complete hardware/licensing costs, and can it achieve useful discrete-command accuracy in ordinary desktop conditions?
- Is eye tracking, blink/EMG, switch scanning or a hybrid interface a better near-term silent-control path than EEG alone?
- Which captured sources should be kept as immutable originals and which derived artefacts may be discarded after indexing?

## 9. Explicit non-goals

- No “mind reading”, hidden surveillance, passive emotion inference or collection of bystander data.
- No always-on screen, microphone, webcam or EEG recording by default.
- No silent unconsented actions, payment, account changes, medical decisions or external publication.
- No arbitrary command execution from generated video, webpage instructions or ASR text.
- No promise of universal compatibility until tested on the user's actual Windows installation.
