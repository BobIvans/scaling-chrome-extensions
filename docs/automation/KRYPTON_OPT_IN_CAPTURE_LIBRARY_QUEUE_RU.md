# Opt-in local capture queue

The compact popup can optionally queue every successful capture initiated by the user with the Capture button or Alt+Shift+K. This setting is OFF by default and is enabled only after a confirmation.

- No tab navigation listener, page crawler, background content capture or browser-history access is added.
- Queue scope: at most 20 snapshots and 2,200,000 UTF-8 bytes.
- Queue lives in `chrome.storage.local` and is separate from the session recent-snapshot memory.
- A full queue is never silently evicted. The capture still remains in current-session memory and clipboard; the UI reports that local auto-queue is full.
- The next time the user opens the Library page, the pending queue is displayed via a confirmation prompt. Only after confirmation are records merged into the existing local Library.
- Existing Library limit remains 100 documents / 2,200,000 bytes. No cloud sync, encryption claim, or unlimited storage is implied.
- The user can disable future queueing or clear the pending queue without deleting already saved Library documents.
