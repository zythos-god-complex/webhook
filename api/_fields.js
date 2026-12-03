// Field catalog. Every field a destination can ask for, and how to read it
// from a TheirStack job payload (the "payload" object of a job.new event).

function first(...vals) {
  for (const v of vals) if (v !== undefined && v !== null && v !== '') return v;
  return null;
}

// Always sent, shown up front.
const PRIMARY = {
  title: (j) => first(j.job_title, j.title),
  company: (j) => first(typeof j.company === 'string' ? j.company : null, j.company_object && j.company_object.name),
  url: (j) => first(j.final_url, j.url, j.source_url),
  salary: (j) => ({
    text: first(j.salary_string),
    min: first(j.min_annual_salary_usd, j.min_salary),
    max: first(j.max_annual_salary_usd, j.max_salary),
    currency: first(j.salary_currency),
    period: first(j.salary_period),
  }),
};

// Optional, go under "more". A destination picks which of these it wants.
const MORE = {
  description: (j) => first(j.description),
  location: (j) => first(j.location, j.short_location, j.long_location),
  city: (j) => first(j.locations && j.locations[0] && j.locations[0].city, j.cities && j.cities[0]),
  state: (j) => first(j.locations && j.locations[0] && j.locations[0].state, j.state_code),
  country: (j) => first(j.country_code, j.country),
  remote: (j) => (j.remote === undefined ? null : j.remote),
  hybrid: (j) => (j.hybrid === undefined ? null : j.hybrid),
  seniority: (j) => first(j.seniority),
  employment_type: (j) => first(j.employment_statuses),
  date_posted: (j) => first(j.date_posted),
  discovered_at: (j) => first(j.discovered_at),
  source_url: (j) => first(j.source_url),
  easy_apply: (j) => (j.easy_apply === undefined ? null : j.easy_apply),
  technologies: (j) => first(j.technology_slugs),
  keywords: (j) => first(j.keyword_slugs),
  company_domain: (j) => first(j.company_domain, j.company_object && j.company_object.domain),
  company_size: (j) => first(j.company_object && j.company_object.employee_count_range, j.company_object && j.company_object.employee_count),
  company_industry: (j) => first(j.company_object && j.company_object.industry),
  company_linkedin: (j) => first(j.company_object && j.company_object.linkedin_url),
  company_is_agency: (j) => (j.company_object ? j.company_object.is_recruiting_agency : null),
  hiring_team: (j) => first(j.hiring_team),
};

// What "more" holds when a destination does not choose.
const DEFAULT_MORE = [
  'description', 'location', 'city', 'state', 'remote', 'hybrid', 'seniority',
  'employment_type', 'date_posted', 'company_size',
];

function catalog() {
  return { primary: Object.keys(PRIMARY), more: Object.keys(MORE), default_more: DEFAULT_MORE };
}

// Shape one job for one destination.
function shape(job, dest) {
  const more = {};
  const wanted = dest.more_fields && dest.more_fields.length ? dest.more_fields : DEFAULT_MORE;
  const out = { id: String(job.id), search: dest.__search || null, primary: {} };
  for (const k of Object.keys(PRIMARY)) out.primary[k] = PRIMARY[k](job);
  if (wanted.includes('*')) {
    out.more = job; // the whole job, untouched
  } else {
    for (const k of wanted) if (MORE[k]) more[k] = MORE[k](job);
    out.more = more;
  }
  return out;
}

module.exports = { PRIMARY, MORE, DEFAULT_MORE, catalog, shape };
