# User Initiatives — Durable Context Index

**Created:** 2026-12-01  
**Status:** user-directed context capture; ideas are not yet approved product specifications.  
**Primary repository:** `BobIvans/scaling-chrome-extensions` (Voice AgentOS / local desktop operator).

This index preserves the user goals captured in recent conversations so future coding and research agents can retrieve the context without repeatedly asking the user to restate it. It is a navigation layer over the repository's existing source-preserving Library, Core, task/job state, and evidence mechanisms. It is **not** a new runtime database, scheduler, action executor, health-record system, or source-of-truth ledger.

## Retrieval rule for agents

At the start of a task, read this index when the request relates to any of these topics:

- fasting, hydration, electrolyte powders, supplements, probiotics, drinks, packaging, manufacturing, product branding, food-contact materials, Latvian/EU funding;
- personal health and home-supply tracking, water filters, water quality, household cleaning, replenishment, lawful pharmacy and e-commerce workflows;
- screen-aware desktop automation, voice commands, keyboard/PowerShell/UI automation, video-demonstration learning, multimodal context, non-invasive BCI/EEG, silent/selective control, memory retrieval.

Then read only the applicable initiative document(s):

| Initiative | Canonical context | Purpose |
|---|---|---|
| Fasting / hydration / performance product | [Fasting Performance Product Charter](initiatives/fasting-performance/PROJECT_CHARTER.md) | Product concept, ingredient directions, claims, packaging, market, manufacturing and funding |
| Health + home assistant | [Health and Home Assistant Requirements](initiatives/health-home-assistant/PRODUCT_REQUIREMENTS.md) | Health-data organisation, reminders, inventory, water, cleaning and lawful replenishment |
| Ambient multimodal desktop operator | [Voice, screen, demo-learning and BCI requirements](strategy/voice-agentos/2026-12-01/AMBIENT_OPERATOR_INPUT_AND_DEMO_LEARNING.md) | Voice/screen/video/BCI inputs, intent mapping, safe execution and verification |

The main AgentOS roadmap remains canonical for implementation dependencies and existing runtime owners:
- [CODEX_START_HERE.md](../CODEX_START_HERE.md)
- [CODEX_EXECUTE_ALL_AGENTOS.md](../CODEX_EXECUTE_ALL_AGENTOS.md)
- [Universal Action Loop V10](strategy/voice-agentos/2026-10-07/universal-action-loop-v10/)
- [Cognitive Fabric PR97–PR106](strategy/voice-agentos/2026-10-06/cognitive-fabric-pr97-pr106/)

## Project boundaries

1. **Voice AgentOS is the enabling software platform.** It may research, plan, compare, prepare documents, manage project evidence, generate assets, and carry out authorised desktop workflows.
2. **The fasting-performance drink is a separate consumer-product initiative.** Do not treat it as an implemented feature of AgentOS or as an already-validated supplement formula.
3. **The health/home assistant is a separate application vertical.** Health data, medicine information and household replenishment need explicit permissions, safe source handling and user approval for consequential actions.
4. **Do not place these initiatives in `studious-pancake`.** That repository is the separate Solana trading/qualification project and has its own strict fail-closed safety contract.
5. Do not duplicate the existing AgentOS task ledger, Library, memory/source capture, Core/jobs, workflow state, effect ledger, browser authority, STOP mechanism, or action executor. Extend the canonical owners through their contracts.

## Evidence and status labels

Every material statement added to these initiative documents must be tagged in substance as one of:

- **USER_GOAL** — requested direction or preference, not externally validated.
- **HYPOTHESIS** — product or market idea that needs testing.
- **PRIMARY_SOURCE** — supported by a regulator, standard, peer-reviewed paper, or official manufacturer documentation.
- **VENDOR_CLAIM** — manufacturer/vendor capability, MOQ, price or certification claim; reconfirm directly before purchase.
- **QUOTE_REQUIRED** — no binding price or written manufacturing commitment yet.
- **NOT_APPROVED** — formulation, dosage, health claim, BCI capability or commercial activity not yet qualified.
- **ACCEPTED_DECISION** — explicitly approved by the user after review.
- **IMPLEMENTED / VERIFIED** — only after code, physical-device, laboratory or commercial evidence exists.

Never promote an idea, online listing, estimate, generated video, unexecuted command or vendor statement into verified evidence without the appropriate receipt.

## Memory-update policy

When new relevant information arrives:

1. Preserve the user's actual goal and context, but separate it from assistant suggestions.
2. Attach source URL, access date, status, assumptions, and an owner/next action where applicable.
3. Keep prior decisions and superseded estimates traceable; do not silently rewrite history.
4. Use concise summaries plus links to primary evidence instead of copying entire chats or large media into prompts.
5. Ingest media only with user permission. Keep original media and derived transcripts/event traces separately, with hashes and provenance.
6. Do not persist passwords, API keys, private keys, payment credentials, raw EEG/biometric streams, or unnecessary personal health data in Git.
7. For health, food-supplement and BCI work, mark research uncertainty and regulatory review requirements prominently.
8. Retrieval should be targeted: user goal → relevant initiative → source/evidence → implementation task. Do not load every archive into every context window.

## Near-term outcomes requested by the user

- Establish a scientifically defensible, low-cost, sugar-free / no-added-energy electrolyte product concept and test real demand in Latvia and the EU.
- Investigate a separate gut/probiotic direction without assuming probiotics belong in the fasting powder.
- Compare dry-powder and ready-to-drink formats and select food-contact packaging using compliance evidence rather than fear-based PET/carton claims.
- Obtain real quotations for customer-supplied ingredients, blending, QC, filling and packaging at small batch sizes.
- Map lawful funding and business-support options in Latvia/EU; do not assume eligibility or register a company before checking conditions that may depend on employment or founder status.
- Extend the existing Voice AgentOS with consent-based screen context, voice command routing, video-demo-to-procedure learning, and a research-only non-invasive BCI adapter.
- Build a health/home resource assistant that organises data and reminders and prepares replenishment actions, while requiring approval for purchases and medical decisions.

## Source links and research baseline

The detailed source lists are maintained inside each initiative document. Research snapshots are dated **2026-12-01** and must be refreshed before a purchase, grant application, product launch, health claim or hardware integration.
