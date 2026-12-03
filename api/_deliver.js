const { db } = require('./_db');
const { shape } = require('./_fields');

const TIMEOUT_MS = 8000;

async function post(url, body) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const r = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: ctrl.signal,
    });
    return { ok: r.ok, http_status: r.status, error: r.ok ? null : 'HTTP ' + r.status };
  } catch (e) {
    return { ok: false, http_status: null, error: e.name === 'AbortError' ? 'timeout' : e.message };
  } finally {
    clearTimeout(t);
  }
}

// Send one already-shaped payload to one destination and log it.
async function sendAndLog(dest, jobId, payload) {
  const r = await post(dest.url, payload);
  await db().from('deliveries').insert({
    destination_id: dest.id,
    job_id: String(jobId),
    status: r.ok ? 'sent' : 'failed',
    http_status: r.http_status,
    error: r.error,
    payload,
  });
  return r;
}

// Deliver freshly saved jobs to every active destination that wants them.
// rows: [{ id, search, raw }]  (raw = the TheirStack job object)
async function deliverNew(rows) {
  if (!rows.length) return { sent: 0, failed: 0 };
  const { data: dests, error } = await db().from('destinations').select('*').eq('active', true);
  if (error || !dests || !dests.length) return { sent: 0, failed: 0 };

  const tasks = [];
  for (const row of rows) {
    for (const dest of dests) {
      if (dest.searches && dest.searches.length && !dest.searches.includes(row.search)) continue;
      const payload = shape(row.raw, { ...dest, __search: row.search });
      payload.destination = dest.title;
      tasks.push(sendAndLog(dest, row.id, payload));
    }
  }
  const results = await Promise.allSettled(tasks);
  const sent = results.filter((r) => r.status === 'fulfilled' && r.value.ok).length;
  return { sent, failed: results.length - sent };
}

module.exports = { deliverNew, sendAndLog, post };
