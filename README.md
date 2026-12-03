# job-feed

Receives new job postings from a TheirStack webhook, stores them in Supabase,
shows them on one plain page, and exposes them through a small API.
No auth, no security, no polish. It only has to work.

## Env vars (set in Vercel)
- `SUPABASE_URL`
- `SUPABASE_KEY` (the public publishable key works, the table has open policies) or `SUPABASE_SERVICE_ROLE_KEY`
- `FORWARD_URL` (optional): each new job is POSTed here as JSON

## Database
Run `schema.sql` in Supabase (SQL editor).

## Webhook URL to paste into TheirStack
`https://<your-domain>/api/webhook?search=<name-of-your-search>`

Use a different `search=` value per saved search to keep them apart.

## API
- `GET /api/jobs?search=&since=&limit=` newest first (since = ISO timestamp)
- `GET /api/searches` distinct search names with counts
- `POST /api/webhook?search=name`

## Test it
```
curl -X POST "https://<your-domain>/api/webhook?search=test" \
  -H "content-type: application/json" \
  -d '{"id":"test-1","job_title":"Test Engineer","company":"Acme","location":"San Francisco, CA","url":"https://example.com/job/1","date_posted":"2026-12-03"}'
```
Then open `https://<your-domain>/`.
