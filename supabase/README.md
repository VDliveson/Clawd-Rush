# Claude Rush leaderboard (Supabase)

The game talks to one Supabase Edge Function, `leaderboard`. The function is the only thing that reads or writes the `scores` table. It runs on Supabase's free tier, and no key or password ships with the game.

## 1. Create the table (once)

Either:
- **Dashboard:** open your Supabase project, go to **SQL Editor**, paste [schema.sql](schema.sql) and click **Run**.
- **psql:** run the command below. psql asks for the database password, so it never lands in a file or your shell history.

  ```bash
  psql "postgresql://postgres@db.erybygydgzvmfsquoiak.supabase.co:5432/postgres" -f supabase/schema.sql
  ```

  The direct `db.` host only answers over IPv6. If psql can't connect, use the dashboard, or the "Session pooler" connection string from **Connect** in the dashboard.

## 2. Deploy the function (once, and again after you edit it)

```bash
brew install supabase/tap/supabase
supabase login
supabase functions deploy leaderboard --project-ref erybygydgzvmfsquoiak --no-verify-jwt
```

Run the deploy from the `clawd-jump` folder. `supabase login` opens your browser. `--no-verify-jwt` lets the game call the function without an API key.

## Upgrading to player ids (name changes)

Builds from this one on send a private per-device id with each score, so the board keeps one row per player and a new name replaces the old one. Do these in order: the new function fails to save until the column exists.

1. In **SQL Editor**, run:

   ```sql
   alter table public.scores add column if not exists player uuid unique;
   ```

2. Optional: clear the board, so rows posted by older builds (which have no id) don't stay next to the new ones. This permanently deletes every score:

   ```sql
   truncate table public.scores restart identity;
   ```

3. Deploy the function again (step 2 above).

## Upgrading to device icons

The board shows a small phone or laptop icon after each name. Do these in order: the new function can't read or save scores until the column exists.

1. In **SQL Editor**, run:

   ```sql
   alter table public.scores add column if not exists device text check (device in ('phone', 'laptop'));
   ```

2. Deploy the function again (step 2 above).

Existing rows get their icon the next time that device finishes a game.

## 3. Check it

```bash
curl https://erybygydgzvmfsquoiak.supabase.co/functions/v1/leaderboard
```

You should get `[]`, or a list of scores.

The game's URL is the `LEADERBOARD` constant in `clawd-3d.html`. Set it to `''` to hide the leaderboard.

## Notes

- **What's sent:** the nickname the player types, their best score, the app version, whether it's a phone or a laptop, and a random id the game makes on each device (never shown on the board). Nothing else.
- **Clear all data:** Settings > Clear all data deletes that device's row (matched by its private id) through the function, then wipes the game's saved data on the device. Needs the function deployed from this version, or the game says it couldn't reach the leaderboard and clears nothing. Rows from builds before player ids can only be deleted in the SQL Editor.
- **What's public:** anyone with the URL can read the top 20 and post a score.
- **Not built in:** there is no anti-cheat and no rate limit (see the `ponytail:` note in `functions/leaderboard/index.ts`).
