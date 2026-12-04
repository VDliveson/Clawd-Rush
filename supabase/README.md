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

## 3. Check it

```bash
curl https://erybygydgzvmfsquoiak.supabase.co/functions/v1/leaderboard
```

You should get `[]`, or a list of scores.

The game's URL is the `LEADERBOARD` constant in `clawd-3d.html`. Set it to `''` to hide the leaderboard.

## Notes

- **What's sent:** the nickname the player types, their best score and the app version. Nothing else.
- **What's public:** anyone with the URL can read the top 20 and post a score.
- **Not built in:** there is no anti-cheat and no rate limit (see the `ponytail:` note in `functions/leaderboard/index.ts`).
