# Sync — the app build's background sync, contract and implementation notes

This document describes the two-way sync of the **app build** (the
Muse Space version of Ten Thousand Things) exactly as implemented in
that build's source (`server/src/actions.ts`, `server/src/schema.ts`,
and the client trigger in `client/src/App.tsx`), extracted December
20, 2026. It is the reference a builder needs to replicate the sync —
including writing the small external worker, whose contract is fully
specified here even though the original worker's own code is not part
of this repo (see "What is not in this document" at the end).

The standalone build (`tracker.html`) does **not** use this sync; it
has Export / Import (JSON) and an optional single-file sync token
instead.

## Shape of the system

- The app keeps its sets in its own database. A tiny external
  **sync store** (the original used a Cloudflare Worker + Durable
  Object) holds the same sets keyed by a stable identity (`uid`).
- Sync is a **serialized pull-then-push cycle**: pull merges remote
  changes in, then push sends local changes out. One cycle runs at a
  time; a second attempt while one is running is skipped.
- A scheduled refresh runs a cycle about **every 15 minutes** on
  platforms that support scheduling, and the client also runs one
  pull-then-push once when the app loads.
- **Identity is minted once**: every set gets its sync identity
  (`externalId`, a random UUID) at the moment it is first saved, and
  it is never re-minted. This is the rule that makes duplicates
  impossible; everything else follows from it.

## Configuration

One config row, set through the `setsyncconfig` action:

| Field | Rules |
| --- | --- |
| `workerUrl` | URL, max 500 chars; trailing slashes are stripped when read |
| `token` | string, 1–500 chars |
| `cursor` | pull cursor, managed by sync itself; preserved across config updates |

- The action returns only `{ok: true}`.
- **The token is write-only.** It is never returned by any action,
  never displayed anywhere, and no read path exposes it. (The
  original build's token and worker URL are credentials and are not
  published; a builder supplies their own.)
- If URL or token is missing, sync reads as "not configured" and
  every cycle is a no-op that reports `{skipped: true}`.

## The actions

| Published action | What it does |
| --- | --- |
| `setsyncconfig` | Stores worker URL + token (see above) |
| `syncpull` | One pull (below); returns `{added, deleted, cursor}`, or `{skipped: true}` |
| `syncpush` | One push (below); returns `{pushed, deletedPushed}`, or `{skipped: true}` |
| `syncnow` | A full cycle: pull, then push, under one lock; returns `{pull, push}` |
| `seedmap` | One-time linking of pre-existing local history: given `[{id, externalId}]` (max 10,000), sets each local row's identity and marks it already-pushed |
| `getlogs` | Returns every logged set as structured data — `{id, externalId, exercise, reps, logDate, createdAt (epoch ms), addedWeightLb}` ordered by id — for external tools and reconciliation. It never exposes the token, cursor, or worker URL |

## Pull

```
GET {workerUrl}/sets?since={cursor}
Authorization: Bearer {token}
```

Response shape (validated before anything is merged):

```json
{
  "entries": [
    {"uid": "string 1-200", "exercise": "string 1-60", "reps": 0,
     "log_date": "YYYY-MM-DD", "ts": 0, "added_weight_lb": null,
     "deleted": 0}
  ],
  "cursor": "string or number"
}
```

Merge rules, in order:

1. **Identity first.** If a local row already carries `entry.uid` as
   its `externalId`, the entry is skipped and the existing row is
   never modified.
2. **Second duplicate guard.** Even with a brand-new `uid`, an entry
   is refused when a local row matches on exercise + reps + log date
   + the **exact creation timestamp** (`ts`). This guard exists
   because an earlier version of the system re-minted identities and
   produced duplicate clusters; it makes re-importing the same
   history harmless.
3. New entries are inserted with `externalId = uid` and
   `createdAt = ts`, and are immediately marked as pushed (below) so
   they are never echoed back to the store.
4. Entries with `deleted: 1` delete the local row with that identity
   (if present) and un-mark it as pushed.
5. Entries missing exercise, reps, log date, or ts are skipped.
6. The new cursor is stored **only after the whole batch merges**.
   Any network, HTTP, or shape error aborts the pull, changes
   nothing, and returns `{error: "sync pull failed: …"}`.

## Push

Pending = local rows whose `externalId` is not in the local
`sync_pushed_ids` table.

```
POST {workerUrl}/sets
Authorization: Bearer {token}
Content-Type: application/json

{"entries": [
  {"uid": "...", "exercise": "push-ups", "reps": 20,
   "log_date": "2026-12-20", "ts": 1760000000000,
   "added_weight_lb": null, "source": "muse"}
]}
```

- The store answers `{"accepted": [uid, …]}`. **Only accepted uids**
  are marked pushed and counted. If `accepted` is missing or not an
  array, all pending uids are treated as accepted.
- On HTTP/network error, unconfirmed sets stay pending and are
  retried next cycle.
- Legacy rows saved before identities existed (`externalId` null)
  get a UUID minted **and written to the row before any network
  call**, so a retry reuses the same identity.
- `sync_pushed_ids` is a local optimization, not a correctness
  dependency: if it is ever unreadable, push falls back to re-sending
  sets with their stable identities and the store dedupes on `uid`.

## Deletes (tombstones)

- Deleting a set that has an identity first inserts the identity into
  `sync_tombstones`, then deletes the local row.
- Push, after the sets push, sends all tombstones:

```
POST {workerUrl}/deletes
Authorization: Bearer {token}
Content-Type: application/json

{"uids": ["...", "..."]}
```

- Same acceptance rule: only store-accepted uids have their tombstone
  cleared (and are un-marked as pushed), counted as `deletedPushed`.
  Failures leave tombstones queued for the next cycle.
- Known asymmetry in the original build: deleting a whole exercise
  removes its sets directly **without** tombstoning them, so that
  path does not propagate deletes to the store. Replicating the build
  faithfully means keeping (or consciously fixing) this.

## Serialization

Pull, push, and full cycles share one module-level running flag with
a synchronous check-and-set. Whoever loses the race gets
`{skipped: true}`. Cycles therefore never overlap, and the client's
on-load pull-then-push cannot collide with the scheduled refresh.

## What a replacement worker must do

The contract above is all the app build assumes:

1. Store entries keyed by `uid`; an upsert of an existing `uid` must
   not create a second copy.
2. `GET /sets?since={cursor}` returns entries changed since the
   cursor (including `deleted: 1` tombstones) plus a new cursor.
   The cursor is opaque to the app; it is stored as a string.
3. `POST /sets` and `POST /deletes` accept the bodies above and
   answer with `{"accepted": [...]}` (or omit it to accept all).
4. Check the `Authorization: Bearer` token on every route.
5. Keep `ts` (epoch ms) and `log_date` exactly as sent — the dedupe
   guard compares timestamps exactly.

## What is NOT in this document

- **The original worker's source code.** It was never part of the
  app build's source tree; only its HTTP contract (above) is
  observable from the build. A builder writes their own worker
  against this contract — a few dozen lines on any serverless
  platform.
- **The scheduler definition** that fires the 15-minute cycle. It is
  a platform scheduler outside the build's source; the cadence is
  asserted by the `syncnow` action's description and the client's
  on-load cycle is in the client source.
- **Any live credentials.** The worker URL and token of the original
  are secrets by design (the token is write-only even inside the
  app) and are not published anywhere in this repo.
