const { createHash } = require('node:crypto');

const ROUTER = 'arena-auto';
const preferred = [
  'gpt-4.1-mini', 'gpt-4.1-mini-2025-04-14',
  'gemini-2.5-flash', 'gemini-3-flash', 'gemini-3-flash-preview', 'gemini-3.8-flash', 'gemini-3.6-flash', 'gemini-3.5-flash',
  'gpt-5-mini', 'gpt-5.1-mini', 'gpt-6-luna',
  'claude-haiku-4-5', 'claude-haiku-4-5-20251001', 'claude-haiku-4.5',
  'gemini-2.5-flash-lite', 'gpt-4o-mini', 'gpt-5-nano',
];
const normalize = value => String(value || '').trim().replace(/^arena\s+auto$/i, ROUTER);
const isRouter = value => normalize(value).toLowerCase() === ROUTER;
const reasoning = value => /(?:^|\/)(?:o\d|gpt-(?:5|6)(?:[.-]|$))/i.test(String(value || ''));

function choose(entries) {
  const available = (Array.isArray(entries) ? entries : []).map(entry => {
    if (typeof entry === 'string') return entry;
    if (!entry || typeof entry !== 'object' || entry.available === false || entry.enabled === false || entry.supported_in_api === false || entry.status === 'disabled') return null;
    return entry.id || entry.slug || entry.model || null;
  }).filter(id => typeof id === 'string' && id.trim());
  for (const name of preferred) {
    const id = available.find(value => value === name || value.endsWith('/' + name));
    if (id) return id;
  }
  return ROUTER;
}

function createResolver(fetchImpl = global.fetch, clock = Date.now) {
  const cache = new Map();
  return async ({ endpoint, apiKey, configured, timeoutMs = 1200 }) => {
    const explicit = normalize(configured);
    if (explicit && !isRouter(explicit)) return explicit;
    const url = endpoint.replace(/\/chat\/completions\/?$/, '/models');
    if (url === endpoint) return ROUTER;
    const key = url + ':' + createHash('sha256').update(apiKey || '').digest('hex').slice(0, 12);
    const saved = cache.get(key);
    if (saved && saved.until > clock()) return saved.model;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetchImpl(url, { method: 'GET', headers: { Authorization: `Bearer ${apiKey}` }, signal: controller.signal });
      if (!response.ok) { cache.set(key, { model: ROUTER, until: clock() + 60_000 }); return ROUTER; }
      const data = await response.json();
      const model = choose(data?.data || data?.models || data);
      cache.set(key, { model, until: clock() + (model === ROUTER ? 60_000 : 600_000) });
      return model;
    } catch {
      cache.set(key, { model: ROUTER, until: clock() + 60_000 });
      return ROUTER;
    } finally { clearTimeout(timer); }
  };
}

module.exports = { ROUTER, choose, createResolver, isRouter, normalize, reasoning };
