const { db, cors } = require('./_db');

module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { search, since, limit } = req.query || {};
  let q = db()
    .from('jobs')
    .select('id,search,title,company,location,url,date_posted,received_at,raw')
    .order('received_at', { ascending: false })
    .limit(Math.min(parseInt(limit, 10) || 100, 1000));

  if (search) q = q.eq('search', search);
  if (since) q = q.gt('received_at', since);

  const { data, error } = await q;
  if (error) return res.status(500).json({ error: error.message });
  res.status(200).json(data);
};
