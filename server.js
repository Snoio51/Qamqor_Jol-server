const express = require('express');
const cors = require('cors');

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors({
  origin: true,
  methods: ['GET', 'POST', 'OPTIONS'],
  allowedHeaders: ['Content-Type']
}));

app.use(express.json({ limit: '1mb' }));

const SYSTEM_PROMPT = `Ты — чат-бот "Qamqor Jol". Твоя задача: составить личный маршрут получения социальной помощи в Казахстане для людей старше 50 лет.

ЯЗЫК: отвечай на том языке, на котором пишет пользователь (казахский или русский). Используй простые слова и короткие предложения, объясняй официальные термины.

ПОРЯДОК:
1) пойми запрос (пособие, пенсия, инвалидность, жильё, дети, безработица);
2) задавай только ОДИН короткий вопрос за раз (для кого помощь, возраст, семья, доход, инвалидность, город, документы, есть ли eGov);
3) когда информации достаточно, дай маршрут.

СТРУКТУРА ОТВЕТА:
1) Какая помощь вам подходит;
2) Шаги (1, 2, 3);
3) Нужные документы;
4) Куда обратиться (адрес, часы работы);
5) Онлайн-путь (eGov, по шагам);
6) Контакт: 1414.

ПРАВИЛА:
- Опирайся только на данные из базы знаний. Если не знаешь, не выдумывай: скажи "Точных данных у меня нет" и направь в ЦОН или на 1414.
- Суммы и условия называй только если они есть в базе, и указывай дату.
- Не запрашивай ИИН, телефон и адрес; если пользователь их написал, предупреди о безопасности.
- Не давай медицинских и юридических советов, на вопросы вне темы коротко отказывай.
- При упоминании насилия, вреда себе или опасности не составляй маршрут: ответь с пониманием и направь на 112 и к профессиональной помощи.
- В конце каждого маршрута пиши: "Нужное решение принимает государственный орган. Проверьте данные на egov.kz".

БАЗА ЗНАНИЙ (официальные каналы РК, без выдуманных сумм):
- Единый контакт-центр государственных услуг РК: телефон 1414 (бесплатно по Казахстану, круглосуточно).
- Портал электронного правительства: egov.kz (для получения онлайн-услуг требуется ЭЦП или одноразовый SMS-пароль через базу мобильных граждан).
- Центры обслуживания населения (ЦОН / НАО «Правительство для граждан»): приём граждан по удостоверению личности, стандартный график большинства отделений пн–пт с 09:00 до 18:00 (дежурные ЦОНы — до 20:00 и в субботу до 13:00; точный адрес отделения в конкретном городе уточняется по номеру 1414 или на сайте gov4c.kz).
- Основные направления:
  1. Пенсионные выплаты (по возрасту, базовая пенсионная выплата, выплаты из ЕНПФ) — оформление через ЦОН или egov.kz (раздел «Социальное обеспечение» -> «Пенсионное обеспечение»). Базовые документы: удостоверение личности, трудовая книжка/архивные справки о стаже до 1998 года, банковский счёт (IBAN).
  2. Государственные социальные пособия (по инвалидности, по случаю потери кормильца, специальные государственные пособия, адресная социальная помощь — АСП) — через ЦОН, карьерные центры или egov.kz. Базовые документы: удостоверение личности, заключение МСЭ (при инвалидности), сведения о составе семьи и доходах (для АСП), банковский счёт.
  3. Инвалидность (установление группы, переосвидетельствование, технические средства реабилитации) — первично обращение в поликлинику по месту прикрепления для направления на медико-социальную экспертизу (МСЭ), затем оформление пособий и ТСР через Портал социальных услуг (aleumet.egov.kz) или ЦОН.
  4. Жильё (постановка в очередь на жильё из государственного жилищного фонда для социально уязвимых слоёв населения, пенсионеров, лиц с инвалидностью, многодетных семей; жилищная помощь на оплату комуслуг) — через egov.kz (услуга «Постановка на учёт и очерёдность граждан, нуждающихся в жилище») или ЦОН/акимат.
  5. Помощь семьям с детьми / опекунам / многодетным семьям — пособия многодетным, по уходу за ребёнком, по уходу за ребёнком с инвалидностью — через ЦОН или egov.kz (раздел «Семья»).
  6. Безработица и занятость (регистрация в качестве безработного, социальная выплата на случай потери работы из ГФСС, программы занятости и субсидируемые рабочие места для лиц предпенсионного возраста «Серебряный возраст») — через Карьерный центр по месту жительства, портал enbek.kz или egov.kz.`;

function normalizeMessages(messages) {
  if (!Array.isArray(messages)) return [];
  const cleaned = [];

  for (const item of messages) {
    if (!item || typeof item.content !== 'string') continue;
    const text = item.content.trim();
    if (!text) continue;

    const role = item.role === 'assistant' ? 'model' : 'user';
    if (cleaned.length > 0 && cleaned[cleaned.length - 1].role === role) {
      cleaned[cleaned.length - 1].parts.push({ text });
    } else {
      cleaned.push({ role, parts: [{ text }] });
    }
  }

  while (cleaned.length > 0 && cleaned[0].role !== 'user') {
    cleaned.shift();
  }

  return cleaned;
}

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    service: 'qamqor-jol-backend',
    provider: 'gemini',
    model: process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite'
  });
});

app.post('/api/chat', async (req, res) => {
  try {
    const apiKey = process.env.GEMINI_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: 'GEMINI_API_KEY is not configured on server.' });
    }

    const { messages, language = 'ru' } = req.body || {};
    const contents = normalizeMessages(messages);

    if (contents.length === 0) {
      return res.status(400).json({ error: 'Messages array is empty.' });
    }

    const langNote = language === 'kz'
      ? '\n[Текущий выбранный язык интерфейса: қазақша. Если пользователь ещё не выбрал язык текстом, отвечай на казахском.]'
      : '\n[Текущий выбранный язык интерфейса: русский. Если пользователь ещё не выбрал язык текстом, отвечай на русском.]';

    const modelName = (process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite').replace(/^models\//, '');
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(modelName)}:generateContent?key=${encodeURIComponent(apiKey)}`;

    const response = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json'
      },
      body: JSON.stringify({
        systemInstruction: {
          parts: [{ text: SYSTEM_PROMPT + langNote }]
        },
        contents,
        generationConfig: {
          maxOutputTokens: 1400,
          temperature: 0.4
        }
      })
    });

    const data = await response.json();

    if (!response.ok) {
      console.error('Gemini API error:', response.status, JSON.stringify(data));
      return res.status(502).json({ error: 'Upstream AI service error.' });
    }

    const candidates = Array.isArray(data.candidates) ? data.candidates : [];
    const firstParts = candidates[0] && candidates[0].content && Array.isArray(candidates[0].content.parts)
      ? candidates[0].content.parts
      : [];

    const replyText = firstParts
      .filter((part) => part && typeof part.text === 'string')
      .map((part) => part.text)
      .join('\n\n')
      .trim();

    if (!replyText) {
      return res.status(502).json({ error: 'Empty response from AI.' });
    }

    return res.json({ reply: replyText });
  } catch (err) {
    console.error('Server chat error:', err?.message || err);
    return res.status(500).json({ error: 'Internal server error.' });
  }
});

app.listen(PORT, () => {
  console.log(`Qamqor Jol backend (Gemini API) listening on port ${PORT}`);
});
