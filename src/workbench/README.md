# Medrae Workbench

## Phase 2 status
- Dexie schema (all modules, versioned)
- Typed repo with Zod validation + auto sync queue
- Premium gate via `WorkbenchAccessProvider` (see "Integration" below)
- Full-screen layout with internal nav
- Home dashboard with live queries
- Settings page with storage usage, export, clear

## Premium integration (Phase 6)
Only two calls need wiring:
- `getCachedPremium(userId)` → boolean | null (from `@/lib/subscription`)
- `resolveSubscription(userId)` → `{ isPremium: boolean, ... }`

Both are already imported in `access/WorkbenchAccessProvider.tsx`.
Edit **only** those two lines if your helpers change shape. Do not add
new tables or payment logic here.

## Offline behaviour
All reads/writes go through Dexie synchronously. The service worker
already precaches every `.js` chunk (see `vite.config.ts` → `globPatterns`).
Supabase calls go through the existing client (see `lib/supabaseClient.ts`)
and fast-fail with `OfflineError` when `navigator.onLine === false`.

## Testing offline (manual)
1. Open `/workbench` while online; create a task.
2. DevTools → Network → Offline.
3. Refresh. Task persists (Dexie + SW precache).
4. Create a note, edit the task, add an event.
5. Refresh again. All persist.
6. Go online. Sync queue drains (Phase 5).

**Do not mark this section "verified" until you have run step 3.**