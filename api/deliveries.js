const { db, cors } = require('./_db');
const { sendAndLog } = require('./_deliver');

// GET  /api/deliveries?destination=&status=failed&limit=   delivery log (newest first)
// POST /api/deliveries?retry=<delivery id>                 resend a failed delivery
module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  const { destination, status, limit, retry } = req.query || {};

  try {
    if (req.method === 'POST' && retry) {
      const { data: d, error } = await db().from('deliveries').select('*').eq('id', retry).single();
      if (error || !d) return res.status(404).json({ error: 'delivery not found' });
      const { data: dest } = await db().from('destinations').select('*').eq('id', d.destination_id).single();
      if (!dest) return res.status(404).json({ error: 'destination no longer exists' });
      const r = await sendAndLog(dest, d.job_id, d.payload);
      return res.status(200).json({ sent: r.ok, http_status: r.http_status, error: r.error });
    }

    let q = db()
      .from('deliveries')
      .select('id,destination_id,job_id,status,http_status,error,created_at')
      .order('created_at', { ascending: false })
      .limit(Math.min(parseInt(limit, 10) || 100, 1000));
    if (destination) q = q.eq('destination_id', destination);
    if (status) q = q.eq('status', status);
    const { data, error } = await q;
    if (error) throw error;
    return res.status(200).json(data);
  } catch (e) {
    return res.status(500).json({ error: e.message || String(e) });
  }
};
