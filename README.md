# Between Us

The existing Vercel project serves the chat. Supabase Auth verifies passwords and Postgres stores the shared history. Membership is pinned to two Auth user IDs by database policies.

In a dedicated Supabase project disable new user signups. Create confirmed Auth users kiss@between-us.invalid and divi@between-us.invalid with separate passwords through the administrator dashboard. Run chat.sql once in the SQL editor after both accounts exist.

In the existing Vercel project configure VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY for production and redeploy. Use the public publishable key only. Never put service-role keys or passwords in Git or frontend variables.

Both users see stored messages after signing in. Historic browser-only conversations can be exported from the prior version and imported as messages from the importing account. Import assigns new server timestamps.
