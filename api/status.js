const { db, cors } = require('./_db');

const DAY_MS = 24 * 3600 * 1000;

// GET /api/status  everything the Overview screen needs in one call.
// state: ok | idle (never received a job) | quiet (no job in 24h) | nodest (no active destination) | failed
module.exports = async (req, res) => {
  cors(res);
  if (req.method === 'OPTIONS') return res.status(200).end();

  try {
    const since = new Date(Date.now() - DAY_MS).toISOString();
    const d = db();
    const [jobsR, failedR, delivR, destR, recentJobsR, recentDelivR, srcR] = await Promise.all([
      d.from('jobs').select('search,received_at').order('received_at', { ascending: false }).limit(10000),
      d.from('deliveries').select('id', { count: 'exact', head: true }).eq('status', 'failed'),
      d.from('deliveries').select('destination_id,status').gte('created_at', since).limit(10000),
      d.from('destinations').select('id,title,active').order('created_at', { ascending: true }),
      d.from('jobs').select('id,title,company,search,received_at').order('received_at', { ascending: false }).limit(15),
      d
        .from('deliveries')
        .select('id,job_id,status,http_status,created_at,job_title:payload->primary->>title,destinations(title)')
        .order('created_at', { ascending: false })
        .limit(15),
      d.from('sources').select('name'),
    ]);
    for (const r of [jobsR, failedR, delivR, destR, recentJobsR, recentDelivR, srcR]) {
      if (r.error) throw r.error;
    }

    // Incoming: saved names plus any search that has ever sent a job.
    const incoming = {};
    for (const s of srcR.data) incoming[s.name] = { name: s.name, saved: true, count_24h: 0, total: 0 };
    for (const j of jobsR.data) {
      if (!j.search) continue;
      const row = incoming[j.search] || (incoming[j.search] = { name: j.search, saved: false, count_24h: 0, total: 0 });
      row.total += 1;
      if (j.received_at >= since) row.count_24h += 1;
    }

    // Outgoing: per destination, last 24h.
    const outgoing = destR.data.map((x) => ({ id: x.id, title: x.title, active: x.active, sent_24h: 0, failed_24h: 0 }));
    const byId = Object.fromEntries(outgoing.map((o) => [o.id, o]));
    for (const dl of delivR.data) {
      const o = byId[dl.destination_id];
      if (!o) continue;
      if (dl.status === 'failed') o.failed_24h += 1;
      else o.sent_24h += 1; // sent or retried both reached the destination
    }

    const lastJobAt = jobsR.data.length ? jobsR.data[0].received_at : null;
    const failedTotal = failedR.count || 0;
    const jobs24 = jobsR.data.filter((j) => j.received_at >= since).length;
    const anyActive = outgoing.some((o) => o.active);

    let state = 'ok';
    if (failedTotal > 0) state = 'failed';
    else if (!lastJobAt) state = 'idle';
    else if (lastJobAt < since) state = 'quiet';
    else if (!anyActive) state = 'nodest';

    const activity = [
      ...recentJobsR.data.map((j) => ({
        t: j.received_at,
        kind: 'job',
        text: [j.title || '(untitled)', j.company].filter(Boolean).join(' · '),
        extra: j.search,
      })),
      ...recentDelivR.data.map((x) => ({
        t: x.created_at,
        kind: x.status,
        text: x.job_title || 'job ' + x.job_id,
        extra: (x.destinations && x.destinations.title) || '(deleted)',
        http_status: x.http_status,
      })),
    ]
      .sort((a, b) => (a.t < b.t ? 1 : -1))
      .slice(0, 20);

    res.status(200).json({
      state,
      last_job_at: lastJobAt,
      jobs_24h: jobs24,
      jobs_total: jobsR.data.length,
      failed_total: failedTotal,
      incoming: Object.values(incoming).sort((a, b) => b.count_24h - a.count_24h || a.name.localeCompare(b.name)),
      outgoing,
      activity,
    });
  } catch (e) {
    res.status(500).json({ error: e.message || String(e) });
  }
};
