const { db, cors } = require('./_db');

const NAME = /^[a-z0-9][a-z0-9_-]{0,39}$/;

// GET    /api/sources           saved incoming names
// POST   /api/sources           { name }  create one (lowercased, spaces become -)
// DELETE /api/sources?name=x    remove a saved name (jobs already received are kept)
module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  const body = req.body && typeof req.body === 'object' ? req.body : {};

  try {
    if (req.method === 'GET') {
      const { data, error } = await db().from('sources').select('*').order('created_at', { ascending: false });
      if (error) throw error;
      return res.status(200).json(data);
    }
    if (req.method === 'POST') {
      const name = String(body.name || '').trim().toLowerCase().replace(/\s+/g, '-');
      if (!NAME.test(name)) {
        return res.status(400).json({ error: 'name must be 1-40 characters: letters, numbers, - or _' });
      }
      const { error } = await db().from('sources').upsert({ name }, { onConflict: 'name' });
      if (error) throw error;
      return res.status(201).json({ name });
    }
    if (req.method === 'DELETE') {
      const name = (req.query && req.query.name) || '';
      if (!name) return res.status(400).json({ error: 'name is required' });
      const { error } = await db().from('sources').delete().eq('name', name);
      if (error) throw error;
      return res.status(200).json({ ok: true });
    }
    return res.status(405).json({ error: 'method not allowed' });
  } catch (e) {
    return res.status(500).json({ error: e.message || String(e) });
  }
};
