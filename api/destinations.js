const { db, cors } = require('./_db');
const { catalog, shape } = require('./_fields');
const { post } = require('./_deliver');

function validUrl(u) {
  try {
    const x = new URL(u);
    return x.protocol === 'http:' || x.protocol === 'https:';
  } catch (e) {
    return false;
  }
}

// Destination URLs can carry secret keys in the query string, so the API never
// returns them: only origin and path, with "?..." when something was hidden.
function mask(d) {
  if (!d || !d.url) return d;
  try {
    const u = new URL(d.url);
    return { ...d, url: u.origin + u.pathname + (u.search || u.hash ? '?...' : '') };
  } catch (e) {
    return { ...d, url: '(hidden)' };
  }
}

function clean(body) {
  const out = {};
  if (body.title !== undefined) out.title = String(body.title).trim();
  if (body.url !== undefined) out.url = String(body.url).trim();
  if (body.searches !== undefined) out.searches = Array.isArray(body.searches) && body.searches.length ? body.searches.map(String) : null;
  if (body.more_fields !== undefined) out.more_fields = Array.isArray(body.more_fields) && body.more_fields.length ? body.more_fields.map(String) : null;
  if (body.active !== undefined) out.active = !!body.active;
  return out;
}

const SAMPLE_JOB = {
  id: 0,
  job_title: 'Sample Software Engineer',
  company: 'Sample Co',
  final_url: 'https://example.com/jobs/sample',
  salary_string: '$150K - $180K',
  min_annual_salary_usd: 150000,
  max_annual_salary_usd: 180000,
  description: 'This is a sample job used to test your destination.',
  location: 'San Francisco, CA',
  locations: [{ city: 'San Francisco', state: 'California' }],
  remote: false,
  hybrid: true,
  seniority: 'senior',
  employment_statuses: ['full_time'],
  date_posted: new Date().toISOString().slice(0, 10),
  company_object: { name: 'Sample Co', employee_count_range: '201-500' },
};

// GET    /api/destinations              list all
// GET    /api/destinations?catalog=1    available fields
// POST   /api/destinations              create { title, url, searches?, more_fields?, active? }
// PATCH  /api/destinations?id=...       edit any of those
// DELETE /api/destinations?id=...       delete
// POST   /api/destinations?id=...&test=1  send a sample job to it
module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  const { id, test } = req.query || {};
  const body = req.body && typeof req.body === 'object' ? req.body : {};

  try {
    if (req.method === 'GET') {
      if (req.query.catalog) return res.status(200).json(catalog());
      let q = db().from('destinations').select('*').order('created_at', { ascending: false });
      if (id) q = q.eq('id', id);
      const { data, error } = await q;
      if (error) throw error;
      return res.status(200).json(id ? mask(data[0]) || null : data.map(mask));
    }

    if (req.method === 'POST' && id && test) {
      const { data, error } = await db().from('destinations').select('*').eq('id', id).single();
      if (error || !data) return res.status(404).json({ error: 'not found' });
      const payload = shape(SAMPLE_JOB, { ...data, __search: 'test' });
      payload.destination = data.title;
      payload.test = true;
      const r = await post(data.url, payload);
      return res.status(200).json({ sent: r.ok, http_status: r.http_status, error: r.error, payload });
    }

    if (req.method === 'POST') {
      const v = clean(body);
      if (!v.title) return res.status(400).json({ error: 'title is required' });
      if (!v.url || !validUrl(v.url)) return res.status(400).json({ error: 'a valid http(s) url is required' });
      const { data, error } = await db().from('destinations').insert(v).select().single();
      if (error) throw error;
      return res.status(201).json(mask(data));
    }

    if (req.method === 'PATCH') {
      if (!id) return res.status(400).json({ error: 'id is required' });
      const v = clean(body);
      if (v.url !== undefined && !validUrl(v.url)) return res.status(400).json({ error: 'invalid url' });
      if (v.title !== undefined && !v.title) return res.status(400).json({ error: 'title cannot be empty' });
      const { data, error } = await db().from('destinations').update(v).eq('id', id).select().single();
      if (error) throw error;
      return res.status(200).json(mask(data));
    }

    if (req.method === 'DELETE') {
      if (!id) return res.status(400).json({ error: 'id is required' });
      const { error } = await db().from('destinations').delete().eq('id', id);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }

    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: e.message || String(e) });
  }
};
