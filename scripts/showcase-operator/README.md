# Touch Padel operator shots (`tp_op_*`)

The operator screens in `remotion/public/showcase/touch-padel/op-*.jpg` are the
real staff app (TouchPadel repo, `apps/operator`) running against a throwaway
local Supabase stack filled with FAKE data: the TouchPadel dev seed and
fixtures, its bench volume, then these scripts. No real guest, staff member or
figure from the club is on any of them. Never point this at the club's project.

To make them again (Docker running, the TouchPadel repo checked out):

1. Copy `TouchPadel/packages/db/supabase` to a scratch folder. In its
   `config.toml` set `project_id = "touchpadel-showcase"`, move every port from
   543xx to 593xx, set the `test_otp` value to a dummy, and empty `functions/`.
   Then `TouchPadel/node_modules/.bin/supabase start --workdir <scratch>`.
2. Load, in order, into `supabase_db_touchpadel-showcase` (`docker exec -i ... psql -U postgres`):
   `packages/db/fixtures/{courts,menu,tables,stock,open-matches}.sql`,
   `packages/db/bench/seed.sql`, then `1-prettify.sql` and `2-live.sql` from here.
3. Run the operator against it on port 5190:
   `VITE_SUPABASE_URL=http://127.0.0.1:59321 VITE_SUPABASE_ANON_KEY=<local demo anon key> npx vite --port 5190 --strictPort`
   in `TouchPadel/apps/operator`.
4. `node snap.mjs <out> owner@dev.touch.local /ops=overview /till=floor ...`
   (1440×900 at 1.25×; `@Button` presses a button or tab first). Take the till
   as `manager@dev.touch.local` (no shift prompt) after clearing the waiter call.
5. Convert to 1600×1000 JPEG (`sips -s format jpeg -s formatOptions 82 -z 1000 1600`)
   as `op-<name>.jpg`, and list new ones in `packages/schema/src/showcase.ts`.
6. `supabase stop --workdir <scratch> --no-backup` when done.
