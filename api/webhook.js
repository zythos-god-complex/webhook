const { db, cors } = require('./_db');
const { deliverNew } = require('./_deliver');

// Pull the list of jobs out of whatever shape the webhook sends.
function extractJobs(body) {
  if (!body) return [];
  // TheirStack envelope: { id, type: "job.new", payload: { ...job }, version }
  if (body.payload && Array.isArray(body.payload)) return body.payload;
  if (body.payload && typeof body.payload === 'object') return [body.payload];
  if (Array.isArray(body)) return body;
  if (Array.isArray(body.data)) return body.data;
  if (Array.isArray(body.jobs)) return body.jobs;
  if (body.data && typeof body.data === 'object') return [body.data];
  if (body.job && typeof body.job === 'object') return [body.job];
  return [body];
}

function pick(...vals) {
  for (const v of vals) if (v !== undefined && v !== null && v !== '') return v;
  return null;
}

function mapJob(j, search) {
  const company = pick(
    j.company,
    j.company_name,
    j.company_object && j.company_object.name
  );
  return {
    id: String(pick(j.id, j.job_id, j.url, j.final_url, JSON.stringify(j).slice(0, 80))),
    search: search || null,
    title: pick(j.job_title, j.title),
    company: typeof company === 'string' ? company : null,
    location: pick(j.location, j.short_location, j.long_location),
    url: pick(j.final_url, j.url, j.source_url),
    date_posted: pick(j.date_posted, j.posted_at),
    raw: j,
  };
}

module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const body = req.body || {};
  const search = (req.query && req.query.search) || null;
  const isNewEvent = !body.type || body.type === 'job.new';
  const jobs = extractJobs(body).filter((j) => j && typeof j === 'object');
  const rows = jobs.map((j) => mapJob(j, search));

  let delivered = { sent: 0, failed: 0 };

  if (rows.length) {
    // Which of these jobs have we never seen? Only those go to destinations,
    // so a retried delivery from TheirStack never double-sends.
    const { data: existing } = await db().from('jobs').select('id').in('id', rows.map((r) => r.id));
    const seen = new Set((existing || []).map((r) => r.id));
    const fresh = rows.filter((r) => !seen.has(r.id));

    const { error } = await db().from('jobs').upsert(rows, { onConflict: 'id' });
    if (error) console.error('SUPABASE ERROR:', error);

    if (!error && isNewEvent && fresh.length) {
      try {
        delivered = await deliverNew(fresh);
      } catch (e) {
        console.error('DELIVERY ERROR:', e.message);
      }
    }
  }

  res.status(200).json({ ok: true, saved: rows.length, delivered });
};
