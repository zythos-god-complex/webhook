const { db, cors } = require('./_db');

module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  const { data, error } = await db().from('jobs').select('search').limit(10000);
  if (error) return res.status(500).json({ error: error.message });

  const counts = {};
  for (const r of data) {
    const k = r.search || '(none)';
    counts[k] = (counts[k] || 0) + 1;
  }
  res
    .status(200)
    .json(Object.entries(counts).map(([search, count]) => ({ search, count })));
};
