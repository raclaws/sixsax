# Multi-User Sync & Cost-Allocation Reference

## 1. Core Thesis
> **Server cost is only justified by *access*, *unattended action*, and *untrusted-boundary trust*—everything else should run on the edge until history size or team complexity forces compaction.**

CPU and storage are abundant on user devices; the scarce things you actually rent from the cloud are **always-on reachability, NAT traversal, background triggers, and a shared referee**.

---

## 2. Reference Sync Architecture (The Linear Model)
- **Client read/write path:** Full working copy in memory (reactive store) + IndexedDB cache. Reads, filters, grouping, sorting, search, and exports run locally in milliseconds.
- **Optimistic mutations + outbound queue:** Local edits apply immediately and queue small mutations for server delivery (with retry/rollback on failure or offline).
- **Server delta stream (`syncId` per workspace):** Server stamps every accepted change with a monotonic **per-workspace** sequence number (never a single global lock) and pushes tiny delta packets over WebSockets. Offline/sleeping clients reconnect with `lastSyncId` and catch up incrementally.
- **Two conflict strategies:**
  - **Structured fields** (status, priority, dates, links): **property-level last-write-wins** ordered by the server so concurrent edits to different fields on one row both survive.
  - **Rich text descriptions:** true **CRDT** (Yjs/ProseMirror-style) on a separate lightweight relay, checkpointed periodically so keystroke frames don’t bloat the main delta log.
- **Partial / tiered bootstrap:** Hydrate recent/active state first; fetch older/archived history lazily to keep cold starts fast.

---

## 3. Mediate Cost-Allocation Matrix

| Determinate | Trigger Question | Home | Cost Profile |
| :--- | :--- | :--- | :--- |
| **Access** | Needs to be reachable when devices sleep or sit behind NATs? | Thin relay / delta log / signaling server | Small fixed baseline (memory + egress) |
| **Unattended action** | Must run with no tab open (webhooks, push, digests, share previews)? | Scale-to-zero workers / serverless jobs | Near $0 at rest; per-event |
| **Untrusted boundary** | Auth, RBAC, revocation, billing, quotas, audit, anti-abuse? | Thin authoritative server gatekeeper | Light CPU checking rules/signatures |
| **Compaction ceiling** | Too much history/index for weakest target device? | Periodic background snapshot/index builder | Batch cost, threshold-triggered |
| **Interactive work** | Filter, sort, group, search, markdown, drafts, exports | **Client device (edge)** | **$0 marginal server cost** |

---

## 4. Server Scaling Roadmap (Baseline Issue-Tracker Activity)
*Assumes ~10–30 writes/hour per active user; reads are mostly local.*

| Tier | Concurrent Users | Compute | Data & Fan-Out | Key Additions | Ballpark |
| :--- | :--- | :--- | :--- | :--- | :--- |
| **MVP** | **< 10** | 1 small node (HTTP + WS) | Single Postgres (or SQLite / managed free tier); in-memory fan-out | Object storage for attachments | **$0–$15/mo** |
| **Startup** | **50–200** | 2 nodes behind WS-friendly LB | Managed Postgres + Redis (or `LISTEN/NOTIFY`) pub/sub | Background worker, S3/R2, automated backups | **$60–$200/mo** |
| **Scale** | **~1,000** *(~5k–15k total)* | 2–4 API nodes + 2–4 WS gateway nodes (for safe deploys) | Managed Postgres + **PgBouncer** + read replica + managed Redis/NATS | Cached/partial bootstrap snapshots, separate CRDT relay, delta-log pruning | **$400–$1,200/mo** |

**Scaling pitfalls that actually bite:**
- Global `syncId` contention (scope per workspace).
- **Reconnect storms** after deploys (mitigate with jittered backoff + paginated catch-up).
- Heavy bootstraps starving live writes (serve from read replica or cached snapshot).
- Paid egress/TURN relays for high-churn rooms.
- *Kubernetes is unnecessary through 1,000+ concurrent users.*

---

## 5. Decentralized / P2P Lessons
- **Useful patterns to borrow:** content-addressed/Merkle-style sync (fetch only missing hashed chunks), CRDT convergence for rich text, and an **always-on "blind seeder" relay** (optional E2EE blob store with minimal server logic).
- **The 3 walls in pure P2P SaaS:**
  1. **Sleepy laptops:** availability collapses when peers close their lids.
  2. **Permissions & revocation:** enforcing removal without a central referee requires complex group key rotation (e.g., UCANs/Keyhive), and cached data cannot be remotely un-sent.
  3. **NATs & corporate firewalls:** browser-to-browser WebRTC often falls back to paid TURN relays anyway.

---

## 6. Three Design Habits to Avoid "Paying Twice"
Local-first shifts cost from cloud bills to **engineering design**. Keep it cheap with:
1. **One shared contract:** Share TypeScript schemas, validation, and merge rules between client and gatekeeper—never two hand-maintained copies.
2. **Log + boundary, not a giant read API:** Server only does *authorize → validate/stamp → append delta → fan out → occasionally compact*.
3. **Additive schemas + snapshot versioning:** Assume stale offline clients exist for weeks; compact old deltas into versioned snapshots early.

---

## 7. Build vs. Managed Trade-Off
- **In-house (VMs / k8s):** Lowest raw bill at huge scale, highest DevOps/on-call cost.
- **Managed infra with SLA *(default sweet spot)*:** Own your simple backend code; outsource Postgres, Redis, TLS, restarts, and backups (Cloud Run, Fly, Render, Railway, RDS).
- **Managed sync backend / BaaS:** Fastest to ship (Convex, Firestore, Zero/Replicache hosting); higher usage cost and model lock-in.

*Note: SLAs cover uptime/hardware, not bad migrations—always keep automated backups + tested restore drills.*

---

## 8. Compliance & Security Checklist
An append-only delta log gives you strong **auditability by default**, and encrypted/minimal relays shrink breach blast radius—but enterprise compliance still requires:
- **DLP / offboarding:** Wipe local IndexedDB cache immediately on sign-out or token revoke, enforce session TTLs, and offer an **enterprise toggle to disable persistent offline caching** (in-memory only).
- **Right to erasure (GDPR):** Append-only logs and CRDT tombstones retain deleted text—support **snapshot scrubbing** or **crypto-shredding** (deleting per-record/per-user keys).
- **eDiscovery / Legal Hold:** Use **org-controlled keys / KMS escrow** for enterprise tenants rather than unrecoverable peer-only E2EE.
- **Browser attack surface & residency:** Strict CSP + safe HTML rendering (XSS exposes the entire local cache), plus explicit **regional pinning** for relays and snapshots (avoid uncontrolled global P2P routing).

---

## 9. When to Graduate to Each Piece
- **Solo / offline-first:** Keep local IndexedDB + optional encrypted vault backup.
- **First multi-user team (<50 concurrent):** Single managed node + Postgres + per-workspace `syncId` + WebSockets + shared mutation contract.
- **Multi-node / enterprise:** Add Redis pub/sub, PgBouncer, jittered reconnect, cached bootstraps, and the compliance toggles above.
- **Simultaneous doc editing / heavy integrations:** Split out a CRDT relay and scale-to-zero webhook workers.
