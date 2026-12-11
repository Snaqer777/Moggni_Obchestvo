const geminiHandler = require('./gemini');

module.exports = async function checkHandler(req, res) {
  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return geminiHandler(req, res);
    }
  }
  if (body && typeof body === 'object' && !Array.isArray(body)) {
    req.body = { ...body, action: 'check' };
  }
  return geminiHandler(req, res);
};
