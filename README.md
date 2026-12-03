# job-feed

Receives new job postings from a TheirStack webhook, stores them in Supabase,
shows them on a plain page, and forwards each new job to any destinations you
create. No auth, no security, no polish. It only has to work.

## Env vars (set in Vercel)
- `SUPABASE_URL`
- `SUPABASE_KEY` (the public publishable key works, the tables have open policies) or `SUPABASE_SERVICE_ROLE_KEY`

## Database
Tables: `jobs`, `destinations`, `deliveries` (see `schema.sql`).

## Inbound: TheirStack webhook
`POST /api/webhook?search=<name>` — TheirStack sends `{ id, type: "job.new", payload: {job}, version }`.
Each job is saved once. Only jobs never seen before are sent on to destinations.

## The screens (PC only, plain)
Open `/`. Sidebar: Overview (is anything wrong?), Jobs, Endpoints (create incoming
and outgoing), Log (every delivery, retry failed ones). `/destinations.html` redirects to Endpoints.

## Reading jobs
- `GET /api/jobs?search=&since=&limit=` newest first (since = ISO timestamp)
- `GET /api/jobs?light=1` smaller rows for lists; `GET /api/jobs?id=<id>` one job with the full data
- `GET /api/searches` distinct search names with counts
- `GET /api/status` health summary used by the Overview screen

## Incoming names
- `GET /api/sources`, `POST /api/sources {"name":"ca-swe"}`, `DELETE /api/sources?name=ca-swe`
- The webhook URL for a name is `https://<your-domain>/api/webhook?search=<name>`

## Destinations (where jobs get sent)
Screen: Endpoints, in the sidebar

- `GET    /api/destinations` list
- `GET    /api/destinations?catalog=1` fields you can choose from
- `POST   /api/destinations` create `{ "title", "url", "searches": [..], "more_fields": [..], "active": true }`
- `PATCH  /api/destinations?id=<id>` edit any of those
- `DELETE /api/destinations?id=<id>` delete
- `POST   /api/destinations?id=<id>&test=1` send a sample job to it

Destination URLs are masked in API responses (the part after "?" is hidden), because it can hold a secret key.

`searches` empty or missing = every search. `more_fields` empty or missing = the default set.
`more_fields: ["*"]` = the whole job, untouched.

### What a destination receives
```json
{
  "id": "998823668",
  "search": "ca-swe",
  "destination": "My title",
  "primary": {
    "title": "...", "company": "...", "url": "...",
    "salary": { "text": "...", "min": 150000, "max": 180000, "currency": "USD", "period": "year" }
  },
  "more": { "description": "...", "location": "...", "remote": false, "seniority": "senior" }
}
```
`primary` is always sent. `more` holds whichever fields the destination chose.

### Delivery log
- `GET  /api/deliveries?destination=&status=failed&job=&limit=` newest first
- `GET  /api/deliveries?id=<id>` one row with what was sent
- `POST /api/deliveries?retry=<id>` resend a failed delivery (the same log row is updated: `retried` on success, `failed` with the new error otherwise)
- `POST /api/deliveries?retry=all` resend every failed delivery (max 25)

## Test it
```
curl -X POST "https://<your-domain>/api/webhook?search=test" \
  -H "content-type: application/json" \
  -d '{"id":1,"type":"job.new","payload":{"id":123,"job_title":"Test Engineer","company":"Acme","final_url":"https://example.com/job/1"}}'
```
