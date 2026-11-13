# Deprecation Campaign Manager — clickable mockup

A high-fidelity, clickable mockup of an internal tool that replaces email-thread
deprecations with **campaigns**: usage signals detect consumers, teams commit to
dates, and a **fail-closed retire gate** decides when a service/API/library can
be shut down.

**No backend.** All data is mock data in `js/data.js`; state lives in memory and
persists to `localStorage` (wrapped in try/catch). Use **Demo controls → Reset
demo data** (or the sidebar footer link) to restore the seed.

## How to open

- **Double-click `index.html`** — plain scripts, no modules, no build step, no
  network calls. Works offline in any modern browser.
- Or serve it: `python3 -m http.server 8000` → http://localhost:8000

Routes are hash-based (`#/campaigns`, `#/campaigns/:id`, …), so the browser
back/forward buttons work.

## Screen map

| Route | Screen |
|---|---|
| `#/campaigns` | List — KPI tiles, tabs (All / Active / Retiring soon / My team's / Retired / Drafts), sortable table, search |
| `#/campaigns/new` | 5-step wizard — Target → **Owners & contacts** (person search, local times, coverage line, Slack/email editor) → Usage signals → Timeline → Review → Submit for review / Approve & announce |
| `#/campaigns/:id` | Detail — header with both owners + main channel + **Settings**, KPI tiles, 30-day usage chart (inline SVG), **retire gate panel**, tabs: Consumers (Reassign action + bulk select) / Signals / **Channel feed** / Activity / Comments |
| `#/campaigns/:id/settings` | Campaign settings — owners table (swap, hand over), owner history, contacts editor |
| `#/campaigns/:id/retire` | Retirement — green checklist, approvers, cooldown countdown, "Simulate new usage", break-glass modal (2 approvers + reason) |
| `#/campaigns/:id/notifications` | Slack-style previews — announcement, reminder, manager escalation, reassignment notices — each with an owners/contacts footer (also reachable from the bell) |
| `#/consumers/:id` | Consumer — evidence, Acknowledge / Request extension / Dispute forms, "Not our team? Request reassignment", **Questions?** contacts box, assignment history, plan checklist, tickets, Mark as done, comments |
| `#/my-team` | Team inbox — the team's consumers across campaigns, pending-request status, bulk acknowledge, weekly-digest preview, collapsed "Moved to another team" section |
| `#/unowned` | Unowned queue — unmapped callers, CODEOWNERS suggestions, Assign & notify (shared reassignment flow) / Mark N/A |
| `#/approvals` | Approvals inbox — campaign reviews, retirement approvals, extension requests, disputes, **reassignment requests** |
| `#/audit` | Immutable audit log — filter by campaign/action/text |
| `#/admin` | Data sources (incl. a degraded `gateway-logs`), catalog sync/outage toggle, default policies (incl. **reassignment grace days**, same-time-zone warning) |

**Top bar:** global search (`/` to focus), theme toggle, notifications bell
(shows "Handled by <other owner>" for owner pairs), role switcher (8 roles —
primary vs secondary owner are separate), current user. **Demo controls**
(bottom-right): role, fast-forward N days, set a consumer's usage → 0, spike
usage, fail/repair a signal, simulate a reassignment request, hand over the
primary owner, try to clear the secondary owner (blocked), reset.

## Seeded campaigns

`Payments API v1` (Migrating, high risk, 14/20 migrated) · `legacy-auth-svc`
(Ready to retire, 8/8, gate open) · `lib-http-client 2.x` (Announced, 3/41
acknowledged, 2 unowned) · `Search API /v2/query` (Retiring — cooldown day 4/7)
· `kv-cache-svc` (Draft) · `billing-exporter` (Retired) · `geo-lookup-svc`
(Paused, signal stale) · `reports-export-svc` (Migrating — **failing signal +
unowned caller → gate closed "Unknown"**).

## Guided demo script

Run top to bottom to hit every flow:

1. **Create** — `+ New campaign` → Step 1: type *Service*, pick `kv-cache-svc`
   (or any), fill reason/replacement → Step 2 **Owners & contacts**: pick two
   owners in different time zones (search a name — each pick shows location and
   live local time), watch the coverage line; try pairing two Hanoi owners to
   see the non-blocking same-time-zone warning; add a second `#`-channel and
   an email → Step 3: fill a query, **Run preview** (watch for unmapped
   callers) → Step 4: defaults are policy-clean (try a 10-day migrate
   deadline to see the override path) → Step 5: **Submit for review**
   (try submitting with a missing/duplicate owner or no Slack channel —
   it is blocked).
2. **Announce** — switch role to **Owner Approver** (top bar) →
   **Approve & announce** (on the submitted panel, or Approvals inbox) →
   consumers flip Detected → Notified; teams + managers get notifications
   (bell). Check **Audit log** — every step is there.
3. **Acknowledge + ticket** — switch to **Priya Nair** (Checkout) → *My team* →
   open a consumer → Acknowledge (owner + expected date ≤ deadline — try a
   later date to see inline validation) → **Create ticket** → status moves to
   *In progress*.
4. **Dispute** — on `lib-http-client`, open `svc-batch-ml` (or file a dispute
   on any consumer) → as **Hanh Pham** (primary owner), resolve it in
   **Approvals** or on the consumer page — accept marks it *Not applicable*.
5. **Unowned** — *Unowned* → assign `report-cron` / `10.2.14.7` / `etl-legacy`
   to the CODEOWNERS suggestion → Assign & notify; or Mark N/A with a reason.
   Watch the campaign's gate conditions update.
6. **Request reassignment (as a team)** — switch to **Marcus Chen**
   (Checkout dev) → open `svc-mail` on `lib-http-client` (or use demo
   controls → *Simulate reassignment request*) → *Not our team? Request
   reassignment* → pick a suggested team + reason → the consumer keeps its
   current team and shows a pending badge. A team member **cannot** reassign
   directly — the row action only requests.
7. **Approve reassignment (as secondary owner)** — switch to **Sam Katz**
   (secondary owner) → **Approvals** → the request is there → *Review* →
   Approve & notify. Watch: new deadline = `max(original, today + grace)`
   with a *grace* pill, old team's commitment kept read-only in assignment
   history, new team notified, catalog-update suggestion card. Switch to
   **Hanh Pham** (primary) → the same notification shows **Handled by
   Sam Katz**. Old team's *My team* shows it under *Moved to another team*.
8. **Hand over primary owner** — on `Payments API v1` → **Settings** →
   *Hand over…* → pick role + new person + reason (cannot pick the other
   owner) → owner history updates, channel feed posts the change. Try
   *Swap primary ↔ secondary*. Demo control *Clear secondary owner* shows
   the validation error — a campaign can never have one owner.
9. **Usage → 0, gate opens** — open a consumer → **Mark as done** →
   *Pending verification* (it can **not** jump to Migrated). Demo controls →
   **usage → 0** on that consumer → system verifies the full 14-day window →
   *Migrated*. Repeat/seeded state: `legacy-auth-svc` already shows
   **Ready to retire** with all four gate conditions green.
10. **Retire** — campaign → **Propose retirement** → **Request retirement** →
    switch to **Owner Approver** (and **SRE** for high risk) → approve →
    **Retiring**, cooldown starts.
11. **Cooldown regression** — on `Search API /v2/query` (Retiring) → retire
    page → **⚡ Simulate new usage** → red alert, campaign returns to
    *Migrating* with a notification to both owners + a channel-feed post.
12. **Fail-closed** — open `reports-export-svc`: the production signal is
    failing, so the usage condition reads *Unknown* and the gate stays closed
    even though traffic looks low. Repair it in Admin → data sources (or demo
    controls → repair signal) then Run signals.
13. **Break-glass** — on the retire page bottom: *Break-glass retire* → two
    distinct approvers + reason → enters cooldown bypassing the gate, clearly
    flagged and audited.
14. **Audit + channel feed** — open **Audit log**: owner handover, contacts
    change, every reassignment request/approval/rejection with before →
    after. On the campaign detail, the **Channel feed** tab shows the same
    events as posts to the main Slack channel.

## Rules the mockup enforces

- Gate opens only when **all production consumers closed** (Migrated or
  Not applicable), **no unowned callers**, **usage = 0 for the whole
  observation window**, and **all production signals healthy & fresh**.
  A failing/stale signal makes usage *Unknown* → closed (fail-closed).
- "Mark as done" → *Pending verification* only; the **system** marks Migrated
  after a full zero-usage window.
- No force-retire anywhere; break-glass is a separate, discouraged path
  requiring two approvers (and still runs the cooldown).
- Approved extensions move the effective deadline but do not close a consumer.
- Every campaign needs **two different owners** at all times — submit/announce
  is blocked without them; there is no UI path to a single-owner campaign
  (hand over, never clear). Owners have equal rights and share owner
  notifications; when one acts, the other's copy is marked *Handled by*.
- Slack channels are validated (`#` + lowercase/digits/`-` and must exist in
  the workspace list); emails are optional and format-checked. Exactly one
  channel is *main* — it receives the channel feed.
- Reassignment is **owner/admin-only**; consumer team members can only
  *request* (reason required, stays with the old team until approved).
  Reassigning resets the consumer to *Notified*, sets its ack deadline to
  `max(original, today + grace)` (Admin-tunable, default 7d), snapshots the
  old commitment/tickets/plan read-only into assignment history, notifies
  both teams, and posts to the channel feed.
- Cooldown regression → back to Migrating + owner alert. Everything is
  audited; KPIs/progress/gate are **derived** from data, never hard-coded.
