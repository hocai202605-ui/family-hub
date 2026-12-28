# Monthly asset history deployment

1. Apply the new migration to the intended database using
   `npx prisma migrate deploy`, after reviewing pending migrations. Do not run
   `migrate reset` or seed production data.
2. Set a long random `CRON_SECRET` in Vercel Production environment variables.
   Vercel sends it as the bearer token for the scheduled request. Never use a
   `NEXT_PUBLIC_` variable for this secret.
3. Deploy the application. `vercel.json` schedules a capture at 00:00 UTC on
   calendar day 1 (07:00 Vietnam). Vercel Hobby may run within the scheduled hour.
4. Verify the cron job is registered in Vercel and inspect its invocation logs
   on day 1. A missing secret returns 503, a wrong token 401, database errors 500.

History starts at the first successful capture after deployment. There is no
backfill because past holdings and past prices cannot be reconstructed reliably
from the current investment rows. A repeated invocation returns `exists` without
changing the saved total. Off-date invocations return `skipped`.

Prices must be updated in the application before capture if fresher prices are
desired. No browser session is needed. Monthly cron failures are not automatically
retried by this application; a retry on the same Vietnam day is safe. Never rerun
a missed month on a later date and label current values as past values.

References: [Vercel cron management](https://vercel.com/docs/cron-jobs/manage-cron-jobs),
[Vercel scheduling limits](https://vercel.com/docs/cron-jobs/usage-and-pricing).
