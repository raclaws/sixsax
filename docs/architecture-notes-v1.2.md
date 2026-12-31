# Cadence v1.2+ Architecture Notes — Sync, E2EE, Git, MCP & AI Studio Constraints

Reference notes captured after Cadence v1.0 for future sync, zero-knowledge persistence, and external tool/MCP interoperability.

---

## 1. Current v1.0 Baseline (Local-First IndexedDB)

- **Storage:** Everything (`issues`, `projects`, `labels`, `customViews`, `viewConfigs`) persists locally on disk in browser **IndexedDB** (`cadence_solo_v1`) with cross-tab `BroadcastChannel` sync and manual JSON Export/Import.
- **Privacy:** Zero server database and zero auth screen; closing the browser or restarting keeps all data intact for that browser profile + origin.
- **Origin & Device Boundaries:**
  - `ais-dev-*` (dev preview) and `ais-pre-*` / published URLs are **different web origins**, each with its own IndexedDB (move data via **Export JSON → Import JSON**).
  - Data does not sync across browsers, devices, incognito sessions, or after clearing browser site data.

---

## 2. Persistence & Sync Options (Zero/Minimal Exposure)

### Option A — End-to-End Encrypted (E2EE) Cloud Vault
Keep IndexedDB as the fast plaintext working copy (`<16ms` reads/writes/undo), and sync only ciphertext to the cloud:
- **Browser Crypto (`Web Crypto API`):** Derive an `AES-256-GCM` key inside the browser via `crypto.subtle` (`PBKDF2` + random salt). Passphrase and key never leave the browser.
- **Payload:** Compress snapshot (`CompressionStream('gzip')`) + encrypt with fresh random IV into `{ salt, iv, ciphertext, revision }`.
- **Write Protection:** Encryption prevents *reading*, but still pair with **Firebase Auth + Firestore rules** (or a write token) so unauthorized users cannot overwrite or spam the vault on a public URL.
- **Conflict Resolution:** Track monotonic `revision` / ETag; if remote revision advanced while offline, pull → decrypt → merge issues by `updatedAt` → re-encrypt → push.
- **Tradeoffs:** Losing the passphrase without a JSON backup makes the cloud vault unrecoverable; a server-side `/mcp` endpoint cannot query encrypted blobs without a local decryption bridge or key.

### Option B — Private GitHub Repo Sync (GitHub API)
Use a private GitHub repository (via 3P GitHub OAuth in `server.ts`) as the versioned remote store:
- **Two Modes:**
  1. **E2EE (`vault.enc.json`):** Encrypt before committing; GitHub holds only ciphertext + full commit history.
  2. **Plaintext Markdown/JSON (`issues/ENG-xxx.md` + `projects.json`):** Human-readable and natively editable via VS Code, Obsidian, GitHub UI, and GitHub MCP.
- **Concurrency & Rate Limits:** Use `commit SHA` checks to prevent silent overwrites, and debounce/batch updates (single snapshot commit or Git Data Trees API) rather than committing on every property toggle.

### Option C — Local Disk Folder + Normal Git (Desktop Chromium)
Use the browser **File System Access API** to read/write `cadence-workspace.json` or `issues/*.md` directly to a folder on disk:
- **Benefits:** Zero cloud auth or app backend; native compatibility with normal `git` (plus `git-crypt` / `age` for encrypted remotes), Syncthing/iCloud/Dropbox, and **local MCP servers** (Cursor, Claude Desktop, CLI) reading the exact disk files.
- **Limitation:** Desktop Chromium only; requires re-authorizing folder access after full browser restarts.

### Option D — Private Google Drive File (Client-Side OAuth)
Use AI Studio’s native client-side Google Workspace OAuth (`workspace-integration`) to store/sync `cadence-workspace.json` inside the user’s own private Google Drive—no custom backend database required.

### Option E — Full-Stack Native AI Studio (`server.ts` + Cloud SQL / Firestore + `/mcp`)
If external AI/MCP clients need live read/write access when the browser tab is closed:
- Run Express `server.ts` on port `3000` serving the React app, `/api/*`, and a Streamable HTTP `/mcp` endpoint (`@modelcontextprotocol/sdk`).
- Back it with AI Studio-provisioned **Cloud SQL (Postgres)** or **Firebase Firestore** + Auth (Firebase Auth for UI + Bearer token for `/mcp`).

---

## 3. AI Studio Platform Constraints to Keep in Mind

- **Published vs. Preview URLs for MCP:** Private preview URLs (`ais-dev-*` / `ais-pre-*`) sit behind Google auth cookies; external MCP clients require the app to be **Published** (plus Bearer token auth on `/mcp`).
- **Scale-to-Zero (No Built-In Cron):** Cloud Run containers scale to zero when idle, so in-process `setInterval`/`node-cron` jobs stop running. Periodic scheduled jobs (e.g., weekly recurring/heartbeat tasks) require an external scheduler like GitHub Actions or Google Cloud Scheduler.
- **No Self-Hosted Multi-Service Sync Engines:** Engines like PowerSync Service cannot be self-hosted inside the single Node port-3000 container.
- **Avoiding 7-Day Free-Tier Pause Traps:** PowerSync Cloud Free deprovisions after >7 days with no client connections (requiring a real client sync connection, not just DB writes, to stay active). Using AI Studio’s **Cloud SQL** (scales to zero, auto-wakes on request), **Firestore**, **GitHub**, or **Google Drive** avoids 7-day deprovisioning entirely.
