/**
 * Login protection for every /api route of the BI Hub.
 *
 * Everything is locked unless it is listed here. A request is allowed when it carries either
 *   - a Hub staff session (cookie set at sign-in), limited by the pages of that user, or
 *   - an ERP login token of our own company, limited to what the ERP screens need.
 * A new API route must be added to RULES, otherwise only the Hub administrator can use it.
 */
const ID = '[^/]+';
const rule = (methods, path, pages) => ({ methods: methods.split(' '), path: new RegExp(`^${path}$`), pages });

const PUBLIC = [
  rule('POST', '/hub/(login|logout)'),
  rule('POST', '/auth/(send|verify)-otp'),
  rule('GET', '/(health|site-media|brochure/download|demo/open|erp/open)'),
  rule('POST', '/(rfq|rfq/pdf)') // website enquiry form
];

const ANY = null;
const ADMIN = [];
const LEADS = ['leads', 'lead-register', 'rfq', 'sales'];
const LEADS_AND_SERVICE = [...LEADS, 'services'];

// First match wins. pages: any one of them is enough; ANY = every signed-in user; ADMIN = administrator only.
const RULES = [
  rule('GET', '/hub/users', ANY),
  rule('POST', '/hub/change-password', ANY),
  rule('POST PUT DELETE', `/hub/users(/${ID})?`, ADMIN),
  rule('GET', '/erp/status', ANY),

  rule('GET', '/admin/quotation-folders(/list|/view)?', LEADS_AND_SERVICE),
  rule('POST', '/admin/quotation-folders/parse-(file|upload)', LEADS_AND_SERVICE),

  rule('DELETE', `/leads/${ID}`, LEADS),
  rule('POST', '/leads/(bulk-delete|sync|import-excel|import-excel/undo)', LEADS),
  rule('POST', `/leads/${ID}/assign-project`, [...LEADS, 'projects']),
  rule('GET POST PATCH', '/leads(/.+)?', LEADS_AND_SERVICE),
  rule('GET', '/(erp/leads|quotations/unlinked|reminders/.+|sheet-csv|jib-cost-estimate|price-catalog)', LEADS_AND_SERVICE),
  rule('POST', '/(quotations/save-pdf|reports/leads)', LEADS_AND_SERVICE),
  rule('GET POST PATCH DELETE', '/rfqs?(/.+)?', LEADS_AND_SERVICE),

  rule('GET', '/projects(/.+)?', ['projects', 'sales', 'design']),
  rule('POST PUT DELETE', '/projects(/.+)?', ['projects', 'sales']),
  rule('POST', '/reports/projects', ['projects', 'sales']),
  rule('GET POST PATCH', '/project-(workflow|planning)(/.+)?', ['projects', 'design']),
  rule('GET', '/design(/handoffs)?', ['design', 'projects', 'sales']),

  rule('GET', '/sales(/.+)?', ['sales', 'accounts', 'projects']),
  rule('POST PATCH DELETE', '/sales/.+', ['sales', 'accounts']),
  rule('GET', '/accounts', ['accounts', 'sales']),
  rule('GET', '/services', ['services', 'sales'])
];

const ERP_RULES = [
  rule('GET POST', '/leads'),
  rule('PATCH', `/leads/${ID}`),
  rule('GET', '/(sales|jib-cost-estimate|price-catalog|admin/quotation-folders(/list|/view)?)'),
  rule('POST', '/(rfq/upload-parse|quotations/save-pdf|admin/quotation-folders/parse-(file|upload))')
];
const ERP_ADMIN_RULES = [rule('POST', '/admin/quotation-folders(/sync)?')];

const matches = (rules, method, path) => rules.find(r => r.methods.includes(method) && r.path.test(path));

/** Checks an ERP token with the ERP backend. Good answers are remembered for one minute. */
function createErpVerifier({ apiBase, companyCode, request = fetch }) {
  const known = new Map();
  return async token => {
    const now = Date.now();
    for (const [key, entry] of known) if (entry.until <= now) known.delete(key);
    if (known.has(token)) return known.get(token).user;
    const ask = async path => {
      const res = await request(`${apiBase}${path}`, {
        headers: { Authorization: `Bearer ${token}` }, signal: AbortSignal.timeout(8000)
      });
      return res.ok ? res.json() : null;
    };
    const [me, company] = await Promise.all([ask('/auth/me'), ask('/companies/quotation-profile')]);
    // The ERP can hold other companies: only ours may see Hub data.
    if (!me?.userId || String(company?.code || '').toUpperCase() !== companyCode.toUpperCase()) return null;
    const user = { type: 'erp', name: `erp:${me.userId}`, admin: me.role === 'ROLE_ADMIN' };
    known.set(token, { user, until: now + 60000 });
    return user;
  };
}

/** Express middleware for /api. getHubUser(req) returns { name, pages } or null. */
function createApiGate({ getHubUser, verifyErpToken }) {
  return async (req, res, next) => {
    const method = req.method === 'HEAD' ? 'GET' : req.method;
    const path = req.path.toLowerCase().replace(/\/+$/, '') || '/';
    // Only the signed-in user may be named in this header; older routes read it.
    delete req.headers['x-staff-user'];
    const hubUser = getHubUser(req);
    if (hubUser) req.headers['x-staff-user'] = hubUser.name;

    if (method === 'OPTIONS' || matches(PUBLIC, method, path)) return next();

    if (hubUser) {
      const found = matches(RULES, method, path);
      const allowed = hubUser.name === 'admin' ||
        (found && (found.pages === ANY || found.pages.some(page => hubUser.pages.includes(page))));
      if (allowed) return next();
    }

    const token = /^Bearer (\S+)$/.exec(req.get('authorization') || '')?.[1];
    if (token) {
      let erpUser = null;
      try {
        erpUser = await verifyErpToken(token);
      } catch {
        return res.status(503).json({ success: false, error: 'The ERP login could not be checked. Try again in a moment.' });
      }
      if (erpUser) {
        if (matches(ERP_RULES, method, path) || (erpUser.admin && matches(ERP_ADMIN_RULES, method, path))) return next();
        return deny(res, 403, 'Your ERP login does not have access to this.');
      }
    }

    if (hubUser) return deny(res, 403, 'Your login does not have access to this.');
    if (method === 'GET' && !token && /text\/html/.test(req.get('accept') || '')) return res.redirect('/login.html?expired=1');
    deny(res, 401, 'Please sign in to the BI Hub.');
  };
}

function deny(res, status, message) {
  res.status(status).json({ success: false, error: message, message });
}

/** Slows down password guessing: 10 wrong tries lock that login from that computer for 15 minutes. */
function createLoginLimiter({ tries = 10, minutes = 15 } = {}) {
  const failures = new Map();
  const keyOf = (req, name) => `${req.socket.remoteAddress}|${String(name || '').trim().toLowerCase()}`;
  return {
    blocked(req, name) {
      const now = Date.now();
      for (const [key, entry] of failures) if (entry.until <= now) failures.delete(key);
      return (failures.get(keyOf(req, name))?.count || 0) >= tries;
    },
    failed(req, name) {
      const key = keyOf(req, name);
      failures.set(key, { count: (failures.get(key)?.count || 0) + 1, until: Date.now() + minutes * 60000 });
    },
    succeeded(req, name) { failures.delete(keyOf(req, name)); }
  };
}

/** Browsers may only call the Hub from pages on the same computer name (the Hub itself or the ERP). */
function corsOptions(req, callback) {
  let origin = false;
  try {
    const url = new URL(req.get('origin'));
    if (url.hostname === req.hostname && ['', '3000', '5173', '4311', String(process.env.PORT || '')].includes(url.port)) origin = url.origin;
  } catch {}
  callback(null, { origin });
}

module.exports = { createApiGate, createErpVerifier, createLoginLimiter, corsOptions };
