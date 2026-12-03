const { db, cors } = require('./_db');

// GET /api/jobs?search=&since=&limit=&id=&light=1
//   light=1  smaller rows for lists (adds "salary"), without the full job
//   id=...   one job, with the full job in "raw"
module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { search, since, limit, light, id } = req.query || {};
  const base = 'id,search,title,company,location,url,date_posted,received_at';
  const cols = light ? base + ',salary:raw->>salary_string' : base + ',raw';
  let q = db()
    .from('jobs')
    .select(cols)
    .order('received_at', { ascending: false })
    .limit(Math.min(parseInt(limit, 10) || 100, 1000));

  if (id) q = q.eq('id', id);
  if (search) q = q.eq('search', search);
  if (since) q = q.gt('received_at', since);

  const { data, error } = await q;
  if (error) return res.status(500).json({ error: error.message });
  res.status(200).json(data);
};
