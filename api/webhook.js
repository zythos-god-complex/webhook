const { db, cors } = require('./_db');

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

  console.log('WEBHOOK BODY:', JSON.stringify(req.body));

  const search = (req.query && req.query.search) || null;
  const jobs = extractJobs(req.body).filter((j) => j && typeof j === 'object');
  const rows = jobs.map((j) => mapJob(j, search));

  if (rows.length) {
    const { error } = await db().from('jobs').upsert(rows, { onConflict: 'id' });
    if (error) console.error('SUPABASE ERROR:', error);
  }

  if (process.env.FORWARD_URL && rows.length) {
    for (const row of rows) {
      try {
        await fetch(process.env.FORWARD_URL, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(row),
        });
      } catch (e) {
        console.error('FORWARD FAILED:', e.message);
      }
    }
  }

  res.status(200).json({ ok: true, saved: rows.length });
};
