const { db, cors } = require('./_db');
const { post } = require('./_deliver');

const LIST_COLS =
  'id,destination_id,job_id,status,http_status,error,created_at,job_title:payload->primary->>title,destinations(title)';

// Resend one failed delivery and update that same row (no new row), so the
// failure count never inflates: "retried" = it got through on a retry,
// "failed" = still failing, with the newest error.
async function retryOne(d) {
  const { data: dest } = await db().from('destinations').select('*').eq('id', d.destination_id).single();
  if (!dest) return { sent: false, http_status: null, error: 'destination no longer exists' };
  const r = await post(dest.url, d.payload);
  await db()
    .from('deliveries')
    .update({ status: r.ok ? 'retried' : 'failed', http_status: r.http_status, error: r.error })
    .eq('id', d.id);
  return { sent: r.ok, http_status: r.http_status, error: r.error };
}

// GET  /api/deliveries?destination=&status=failed&job=&limit=   log, newest first
// GET  /api/deliveries?id=<id>                                  one row, with what was sent
// POST /api/deliveries?retry=<id>                               resend one failed delivery
// POST /api/deliveries?retry=all                                resend every failed delivery (max 25)
module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();
  const { destination, status, limit, retry, job, id } = req.query || {};

  try {
    if (req.method === 'POST' && retry === 'all') {
      const { data: rows, error } = await db()
        .from('deliveries')
        .select('*')
        .eq('status', 'failed')
        .order('created_at', { ascending: true })
        .limit(25);
      if (error) throw error;
      const results = await Promise.all(rows.map(retryOne));
      const ok = results.filter((r) => r.sent).length;
      return res.status(200).json({ tried: rows.length, sent: ok, failed: rows.length - ok });
    }

    if (req.method === 'POST' && retry) {
      const { data: d, error } = await db().from('deliveries').select('*').eq('id', retry).single();
      if (error || !d) return res.status(404).json({ error: 'delivery not found' });
      return res.status(200).json(await retryOne(d));
    }

    if (id) {
      const { data, error } = await db().from('deliveries').select('*,destinations(title)').eq('id', id).single();
      if (error || !data) return res.status(404).json({ error: 'not found' });
      return res.status(200).json(data);
    }

    let q = db()
      .from('deliveries')
      .select(LIST_COLS)
      .order('created_at', { ascending: false })
      .limit(Math.min(parseInt(limit, 10) || 100, 1000));
    if (destination) q = q.eq('destination_id', destination);
    if (status) q = q.eq('status', status);
    if (job) q = q.eq('job_id', job);
    const { data, error } = await q;
    if (error) throw error;
    return res.status(200).json(data);
  } catch (e) {
    return res.status(500).json({ error: e.message || String(e) });
  }
};
