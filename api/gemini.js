const DEFAULT_MODEL = 'gemini-3.8-flash';
const MAX_BODY_BYTES = 4_400_000;
const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

function reply(res, status, body) {
  res.status(status).json(body);
}

const DEFAULT_ALLOWED_ORIGINS = ['https://snaqer777.github.io'];

function setCors(req, res) {
  const origin = req.headers.origin;
  const configured = String(process.env.GEMINI_ALLOWED_ORIGINS || '')
    .split(',')
    .map((value) => value.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  const allowed = new Set([...DEFAULT_ALLOWED_ORIGINS, ...configured]);
  if (process.env.VERCEL_URL) allowed.add(`https://${process.env.VERCEL_URL.replace(/\/+$/, '')}`);
  res.setHeader('Vary', 'Origin');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Max-Age', '86400');
  if (origin && !allowed.has(origin)) return false;
  if (origin) res.setHeader('Access-Control-Allow-Origin', origin);
  return true;
}

function textAnswer(value) {
  if (value == null) return 'не указан';
  if (Array.isArray(value)) return value.map(String).join(', ');
  return String(value);
}

function parseJsonText(value) {
  const cleaned = String(value || '')
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  return JSON.parse(cleaned);
}

module.exports = async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store, max-age=0');
  if (!setCors(req, res)) return reply(res, 403, { error: 'Источник запроса не разрешён.' });
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return reply(res, 405, { error: 'Разрешён только POST-запрос.' });
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    return reply(res, 503, { error: 'На сервере не задан GEMINI_API_KEY.' });
  }

  let body = req.body;
  if (typeof body === 'string') {
    try {
      body = JSON.parse(body);
    } catch {
      return reply(res, 400, { error: 'Некорректный JSON.' });
    }
  }
  if (!body || typeof body !== 'object' || Array.isArray(body)) {
    return reply(res, 400, { error: 'Ожидается JSON-объект.' });
  }
  if (Buffer.byteLength(JSON.stringify(body), 'utf8') > MAX_BODY_BYTES) {
    return reply(res, 413, { error: 'Запрос слишком большой. Уменьшите размер файла.' });
  }

  const { action } = body;
  let parts;
  let generationConfig;

  if (action === 'explain') {
    const task = body.task;
    if (!task || typeof task.prompt !== 'string' || task.officialAnswer == null) {
      return reply(res, 400, { error: 'Не хватает условия задания или проверенного ответа.' });
    }
    if (task.prompt.length > 12_000 || String(task.officialExplanation || '').length > 8_000) {
      return reply(res, 413, { error: 'Текст задания слишком длинный.' });
    }

    const choices = Array.isArray(task.options)
      ? task.options.map((option, index) => `${index + 1}. ${String(option).slice(0, 1000)}`).join('\n')
      : 'Нет вариантов ответа.';
    const prompt = [
      'Ты — доброжелательный преподаватель обществознания для старшеклассника. Отвечай по-русски, ясно и по шагам.',
      'Объясни решение задания, опираясь на приведённый проверенный ключ и пояснение.',
      'Не меняй ключ, не ставь баллы и не объявляй ответ ученика правильным или неправильным: это уже проверило приложение по сохранённому ключу.',
      'Если ключ или пояснение выглядят противоречиво, прямо укажи на возможное расхождение и не выдумывай исправление.',
      '',
      `Область и тема: ${String(task.topic || 'Обществознание')} / ${String(task.subtopic || 'не указана')}`,
      `Условие: ${task.prompt}`,
      `Варианты ответа:\n${choices}`,
      `Ответ ученика: ${textAnswer(task.userAnswer)}`,
      `Проверенный правильный ответ: ${task.officialAnswer}`,
      `Пояснение из банка: ${String(task.officialExplanation || 'не задано')}`,
      '',
      'Дай законченный разбор по-русски (обычно 60–120 слов, максимум 150): сначала ключевая идея, затем объяснение правильного ответа и 2–4 коротких шага рассуждения; в конце укажи, что важно запомнить или какая ошибка типична. Для простого задания отвечай короче, но закончи мысль и предложение. Используй короткие заголовки Markdown, не повторяй условие и не добавляй неподтверждённые факты.',
    ].join('\n');
    parts = [{ text: prompt }];
    generationConfig = { temperature: 0.25, maxOutputTokens: 700 };
  } else if (action === 'extract') {
    const { mimeType, data } = body.file || {};
    if (!ALLOWED_MIME_TYPES.has(mimeType) || typeof data !== 'string' || !data.length) {
      return reply(res, 400, { error: 'Поддерживаются PDF, JPEG, PNG и WebP.' });
    }
    if (data.length > 4_200_000) {
      return reply(res, 413, { error: 'Файл слишком большой. Максимум — 3 МБ.' });
    }

    const prompt = [
      'Извлеки из загруженного материала задания по обществознанию и верни только JSON вида {"tasks":[...]}.',
      'Не решай задания и не угадывай правильные ответы. Поля answer и explanation всегда должны быть null.',
      'Для каждого задания верни поля: title, topic, subtopic, type (single, multiple или numeric), points (число или null), prompt, options (массив строк; пустой массив, если вариантов нет), sourcePage (номер страницы или null), answer: null, explanation: null.',
      'Если тип или область неясны, выбери наиболее вероятные, но не выдумывай отсутствующий текст. Сохраняй формулы, числа и структуру таблиц настолько точно, насколько возможно.',
      'Не включай ключи и критерии оценивания в answer: они должны быть проверены человеком по официальному источнику.',
      'Если заданий нет или текст нечитаем, верни {"tasks":[],"note":"..."}.',
    ].join('\n');
    parts = [
      { text: prompt },
      { inline_data: { mime_type: mimeType, data } },
    ];
    generationConfig = { temperature: 0.1, maxOutputTokens: 6000, responseMimeType: 'application/json' };
  } else {
    return reply(res, 400, { error: 'Неизвестное действие.' });
  }

  const model = process.env.GEMINI_MODEL || DEFAULT_MODEL;
  const controller = new AbortController();
  const timeoutMs = action === 'explain' ? 45_000 : 55_000;
  const timeout = setTimeout(() => controller.abort(), timeoutMs);
  let upstream;
  let result;
  try {
    upstream = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-goog-api-key': apiKey,
      },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ role: 'user', parts }],
        generationConfig,
      }),
    });
    result = await upstream.json();
  } catch (error) {
    if (error?.name === 'AbortError') {
      return reply(res, 504, { error: `Gemini не ответила за ${Math.round(timeoutMs / 1000)} секунд.` });
    }
    return reply(res, 502, {
      error: upstream ? 'Gemini API вернул неожиданный или неполный ответ.' : 'Не удалось связаться с Gemini API.',
    });
  } finally {
    clearTimeout(timeout);
  }

  if (!upstream.ok) {
    const status = upstream.status === 429 ? 429 : upstream.status === 400 ? 400 : 502;
    const providerMessage = String(result?.error?.message || '').replace(/[\r\n\t]+/g, ' ').replace(apiKey, '[скрыто]').slice(0, 260);
    const providerStatus = String(result?.error?.status || '');
    const error = upstream.status === 429
      ? `Превышена квота или лимит Gemini (${upstream.status}). ${providerMessage || 'Попробуйте позже или проверьте лимиты проекта.'}`
      : `Gemini API вернула ошибку ${upstream.status}${providerStatus ? ` (${providerStatus})` : ''}. ${providerMessage || 'Проверьте модель и настройки API.'}`;
    return reply(res, status, { error });
  }

  const candidate = result?.candidates?.[0];
  if (action === 'explain' && candidate?.finishReason && candidate.finishReason !== 'STOP') {
    const reason = String(candidate.finishReason);
    return reply(res, 502, {
      error: reason === 'MAX_TOKENS'
        ? 'Gemini оборвала разбор до завершения. Попробуйте ещё раз.'
        : `Gemini завершила ответ преждевременно (${reason}). Попробуйте ещё раз.`,
    });
  }
  const responseText = candidate?.content?.parts
    ?.map((part) => part.text || '')
    .join('\n')
    .trim();
  if (!responseText) {
    const blocked = result?.promptFeedback?.blockReason;
    return reply(res, 502, { error: blocked ? `Gemini заблокировала запрос (${blocked}).` : 'Gemini не вернула текстовый ответ.' });
  }

  if (action === 'explain') return reply(res, 200, { text: responseText, model });
  try {
    const parsed = parseJsonText(responseText);
    if (!Array.isArray(parsed.tasks)) throw new Error('Missing tasks');
    const tasks = parsed.tasks.slice(0, 40).map((task) => ({
      title: String(task.title || 'Задание из материала').slice(0, 180),
      topic: String(task.topic || 'Не определено').slice(0, 80),
      subtopic: String(task.subtopic || '').slice(0, 100),
      type: ['single', 'multiple', 'numeric'].includes(task.type) ? task.type : 'single',
      points: Number.isFinite(Number(task.points)) && task.points != null ? Number(task.points) : null,
      prompt: String(task.prompt || '').slice(0, 12_000),
      options: Array.isArray(task.options) ? task.options.slice(0, 12).map((item) => String(item).slice(0, 1000)) : [],
      sourcePage: Number.isInteger(task.sourcePage) ? task.sourcePage : null,
      answer: null,
      explanation: null,
    }));
    return reply(res, 200, { tasks, note: String(parsed.note || ''), model });
  } catch {
    return reply(res, 502, { error: 'Не удалось разобрать результат распознавания. Попробуйте ещё раз.' });
  }
};
