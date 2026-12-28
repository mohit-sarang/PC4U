const express = require('express');
const { GoogleGenAI, Type } = require('@google/genai');
const auth = require('../middleware/auth');
const { aiReviewLimiter } = require('../middleware/rateLimiters');

const GEMINI_TIMEOUT_MS = 22000;

const router = express.Router();

const MODEL_CHAIN = [
  ...new Set(
    [
      process.env.GEMINI_MODEL,
      'gemini-3.5-flash-lite',
      'gemini-3.1-flash-lite',
      'gemini-3.8-flash',
      'gemini-4-hydrogen',
    ].filter(Boolean)
  ),
];

const AUDIT_CACHE_TTL_MS = 15 * 60 * 1000;
const auditCache = new Map();

const AUDIT_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    headline: { type: Type.STRING },
    aiScore: { type: Type.INTEGER },
    targetTier: { type: Type.STRING },
    bottleneckAnalysis: { type: Type.STRING },
    gamingOutlook: { type: Type.STRING },
    productivityOutlook: { type: Type.STRING },
    recommendedSwaps: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          slot: { type: Type.STRING },
          currentPart: { type: Type.STRING },
          suggestedChange: { type: Type.STRING },
          reason: { type: Type.STRING },
        },
        required: ['slot', 'currentPart', 'suggestedChange', 'reason'],
      },
    },
  },
  required: [
    'headline',
    'aiScore',
    'targetTier',
    'bottleneckAnalysis',
    'gamingOutlook',
    'productivityOutlook',
    'recommendedSwaps',
  ],
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getErrorDetails(err) {
  const status = err?.status || err?.code || err?.error?.code || '';
  const message = String(err?.message || err?.error?.message || '');
  return { status: String(status), message, combined: `${status} ${message}`.toUpperCase() };
}

function isAuthError(err) {
  const { combined } = getErrorDetails(err);
  return (
    combined.includes('401') ||
    combined.includes('403') ||
    combined.includes('API_KEY_INVALID') ||
    combined.includes('INVALID API KEY') ||
    combined.includes('PERMISSION_DENIED')
  );
}

function isRetryableBusyError(err) {
  const { combined } = getErrorDetails(err);
  return (
    combined.includes('503') ||
    combined.includes('429') ||
    combined.includes('UNAVAILABLE') ||
    combined.includes('RESOURCE_EXHAUSTED') ||
    combined.includes('OVERLOADED')
  );
}

async function generateWithTimeout(ai, model, requestOptions) {
  let timeoutId;
  const timeoutPromise = new Promise((_, reject) => {
    timeoutId = setTimeout(() => {
      const err = new Error('Gemini request timed out.');
      err.code = 'GEMINI_TIMEOUT';
      reject(err);
    }, GEMINI_TIMEOUT_MS);
  });

  try {
    return await Promise.race([
      ai.models.generateContent({ model, ...requestOptions }),
      timeoutPromise,
    ]);
  } finally {
    clearTimeout(timeoutId);
  }
}

async function generateWithFallback(ai, requestOptions) {
  let lastError = null;
  let allBusy = true;

  for (let i = 0; i < MODEL_CHAIN.length; i += 1) {
    const model = MODEL_CHAIN[i];
    try {
      const response = await generateWithTimeout(ai, model, requestOptions);
      return { response, modelUsed: model };
    } catch (err) {
      lastError = err;
      if (isAuthError(err)) {
        throw err;
      }

      if (isRetryableBusyError(err)) {
        console.warn(`[PC4U AI] ${model} busy (503/429), falling back...`);
        if (i < MODEL_CHAIN.length - 1) {
          await sleep(400);
        }
        continue;
      }

      allBusy = false;
      throw err;
    }
  }

  if (allBusy) {
    const busyError = new Error('All Gemini models are currently experiencing high demand.');
    busyError.code = 'ALL_MODELS_BUSY';
    throw busyError;
  }

  throw lastError || new Error('Failed to generate AI response.');
}

function buildCacheKey(build = {}) {
  return Object.entries(build || {})
    .filter(([, v]) => Boolean(v))
    .map(([k, v]) => `${k}:${v?.id || v?._id || v?.name || ''}`)
    .sort()
    .join('|');
}

function formatBuildSummary(build = {}) {
  const entries = Object.entries(build || {}).filter(([, item]) => Boolean(item));
  if (entries.length === 0) return 'No components selected.';

  return entries
    .map(([slot, item]) => {
      const specsStr = item.specs && Object.keys(item.specs).length > 0
        ? ` | specs: ${JSON.stringify(item.specs)}`
        : '';
      const wattage = item.wattage ?? item.tdp ?? 0;
      const price = typeof item.price === 'number' ? `₹${item.price.toLocaleString('en-IN')}` : 'N/A';
      return `- [${slot.toUpperCase()}] ${item.brand || ''} ${item.name || ''} | ${price} | draw: ${wattage}W${specsStr}`;
    })
    .join('\n');
}

function buildLocalFallbackAudit(build = {}, compatibility = {}, balance = {}) {
  const cpu = build.cpu;
  const mobo = build.mobo;
  const ram = build.ram;
  const gpu = build.gpu;
  const psu = build.psu;

  const totalPrice = Object.values(build || {})
    .filter(Boolean)
    .reduce((sum, item) => sum + (item.price || 0), 0);

  const errorCount = compatibility.errorCount || 0;
  const warningCount = compatibility.warningCount || 0;
  const estW = compatibility.estimatedWattage || 0;
  const psuW = psu?.specs?.psuWattage || 0;
  const aiScore = typeof balance.score === 'number' ? balance.score : 75;

  const headline =
    errorCount > 0
      ? `${errorCount} compatibility ${errorCount === 1 ? 'issue' : 'issues'} to resolve before ordering`
      : aiScore >= 85
        ? `Well-balanced ₹${totalPrice.toLocaleString('en-IN')} configuration`
        : `₹${totalPrice.toLocaleString('en-IN')} build with optimization opportunities`;

  const bottleneckParts = [];
  if (cpu && gpu) {
    const gpuShare = totalPrice > 0 ? Math.round((gpu.price / totalPrice) * 100) : 0;
    bottleneckParts.push(
      `${cpu.name} paired with ${gpu.name} (${gpuShare}% of total spend).`
    );
  } else if (cpu && !gpu) {
    bottleneckParts.push(`${cpu.name} selected without a dedicated graphics card.`);
  }
  if (errorCount > 0 && Array.isArray(compatibility.issues) && compatibility.issues.length > 0) {
    bottleneckParts.push(compatibility.issues[0].message);
  } else if (Array.isArray(balance.verdicts) && balance.verdicts.length > 0) {
    bottleneckParts.push(balance.verdicts[0]);
  }

  const gamingOutlook = gpu
    ? `${gpu.name} (${gpu.specs?.vram || gpu.vram || 'dedicated VRAM'}) handles modern gaming well at this budget.`
    : 'No dedicated GPU selected; best suited for desktop tasks if the CPU includes integrated graphics.';

  const productivityOutlook = [
    cpu ? `${cpu.name}` : 'CPU pending',
    ram ? `${ram.name}` : 'Memory pending',
    psu
      ? `${psuW}W PSU comfortably covers the estimated ${estW}W draw.`
      : `Estimated ${estW}W draw (no PSU selected yet).`,
  ].join(' · ');

  const recommendedSwaps = [];
  if (cpu && mobo && mobo.price > cpu.price * 1.15) {
    recommendedSwaps.push({
      slot: 'Motherboard',
      currentPart: `${mobo.brand || ''} ${mobo.name}`.trim(),
      suggestedChange: 'Mid-tier B-series board',
      reason: `Motherboard (₹${mobo.price.toLocaleString('en-IN')}) costs more than your CPU (₹${cpu.price.toLocaleString('en-IN')}); a simpler board frees budget for the processor.`,
    });
  }
  if (warningCount > 0 || errorCount > 0) {
    const firstIssue = compatibility.issues?.[0];
    if (firstIssue) {
      recommendedSwaps.push({
        slot: String(firstIssue.slots?.[0] || 'Build'),
        currentPart: 'Current selection',
        suggestedChange: 'Compatible alternative',
        reason: firstIssue.message,
      });
    }
  }

  return {
    headline,
    aiScore,
    targetTier: '',
    bottleneckAnalysis: bottleneckParts.join(' '),
    gamingOutlook,
    productivityOutlook,
    recommendedSwaps,
  };
}

function buildLocalFallbackAnswer(build = {}, compatibility = {}) {
  const cpu = build.cpu;
  const gpu = build.gpu;
  const psu = build.psu;
  const totalPrice = Object.values(build || {})
    .filter(Boolean)
    .reduce((sum, item) => sum + (item.price || 0), 0);

  const summaryParts = [
    `Build total is ₹${totalPrice.toLocaleString('en-IN')} with an estimated ${compatibility.estimatedWattage || 0}W draw.`,
    cpu ? `CPU: ${cpu.brand || ''} ${cpu.name} (₹${cpu.price?.toLocaleString('en-IN')}).` : 'No CPU selected yet.',
    gpu ? `GPU: ${gpu.brand || ''} ${gpu.name} (₹${gpu.price?.toLocaleString('en-IN')}).` : 'No GPU selected yet.',
    psu ? `PSU: ${psu.name} (${psu.specs?.psuWattage || 0}W).` : 'No PSU selected yet.',
  ];

  if (compatibility.errorCount > 0 && compatibility.issues?.[0]) {
    summaryParts.push(compatibility.issues[0].message);
  } else {
    summaryParts.push('No blocking compatibility conflicts detected.');
  }

  summaryParts.push('Live AI is busy right now — showing local breakdown.');

  return summaryParts.join('\n');
}

router.post('/audit', auth, aiReviewLimiter, async (req, res) => {
  if (!req.user || !(req.user._id || req.user.id)) {
    return res.status(401).json({
      message: 'Authentication required to review builds.',
      error: 'Authentication required to review builds.',
    });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      aiAvailable: false,
      aiStatus: 'unavailable',
      message: 'AI review temporarily unavailable — showing hardware checks.',
    });
  }

  const { build = {}, compatibility = {}, balance = {} } = req.body || {};
  const cacheKey = buildCacheKey(build);
  const cached = cacheKey ? auditCache.get(cacheKey) : null;

  if (cached && cached.expiresAt > Date.now()) {
    return res.json(cached.payload);
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });

    const totalPrice = Object.values(build || {})
      .filter(Boolean)
      .reduce((sum, item) => sum + (item.price || 0), 0);

    const prompt = [
      'Write like a calm, direct hardware engineer talking to a friend. Use plain, concise sentence case (never ALL-CAPS headlines). Avoid dramatic buzzwords like "abysmal", "thrashing", "married to", "massive", or "core silicon". Keep each section to 1–2 short, practical sentences.',
      'The headline must accurately match the actual bottleneck and balance state—never call a build "balanced" if there is a CPU/GPU bottleneck, overspend, or compatibility issue. Keep the headline under 12 words in plain sentence case.',
      'Audit this custom PC configuration using Indian INR pricing and return strict JSON matching the schema.',
      `Total Build Price: ₹${totalPrice.toLocaleString('en-IN')}`,
      `Estimated System Draw: ${compatibility.estimatedWattage || 0}W`,
      '',
      'Selected Components:',
      formatBuildSummary(build),
      '',
      `Compatibility Issues (${compatibility.errorCount || 0} errors, ${compatibility.warningCount || 0} warnings):`,
      Array.isArray(compatibility.issues) && compatibility.issues.length > 0
        ? compatibility.issues.map((i) => `- [${i.severity?.toUpperCase()}] ${i.message}`).join('\n')
        : '- None',
      '',
      `Deterministic Balance Score: ${balance.score ?? 'N/A'}/100`,
      Array.isArray(balance.verdicts) && balance.verdicts.length > 0
        ? balance.verdicts.map((v) => `- ${v}`).join('\n')
        : '',
      '',
      'Limit recommendedSwaps to 0-3 high-impact swaps in INR context.',
    ].join('\n');

    const { response, modelUsed } = await generateWithFallback(ai, {
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: AUDIT_SCHEMA,
      },
    });

    const parsed = JSON.parse(response.text);
    const payload = { ...parsed, source: 'LIVE_AI', modelUsed };

    if (cacheKey) {
      auditCache.set(cacheKey, {
        payload,
        expiresAt: Date.now() + AUDIT_CACHE_TTL_MS,
      });
    }

    return res.json(payload);
  } catch (error) {
    console.error('AI Audit Error:', error?.message || error);
    const isRateLimit = error?.code === 'ALL_MODELS_BUSY' || isRetryableBusyError(error);
    return res.status(isRateLimit ? 429 : 503).json({
      aiAvailable: false,
      aiStatus: isRateLimit ? 'rate_limited' : 'unavailable',
      message: 'AI review temporarily unavailable — showing hardware checks.',
    });
  }
});

router.post('/ask', auth, aiReviewLimiter, async (req, res) => {
  if (!req.user || !(req.user._id || req.user.id)) {
    return res.status(401).json({
      message: 'Authentication required to review builds.',
      error: 'Authentication required to review builds.',
    });
  }

  if (!process.env.GEMINI_API_KEY) {
    return res.status(503).json({
      aiAvailable: false,
      aiStatus: 'unavailable',
      message: 'AI review temporarily unavailable — showing hardware checks.',
    });
  }

  const { build = {}, compatibility = {}, question = '', history = [] } = req.body || {};
  if (typeof question !== 'string') {
    return res.status(400).json({ message: 'Invalid question format.' });
  }
  const trimmedQuestion = question.trim();
  if (!trimmedQuestion) {
    return res.status(400).json({ message: 'Question cannot be empty.', error: 'Question cannot be empty.' });
  }

  try {
    const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
    const recentHistory = Array.isArray(history) ? history.slice(-4) : [];

    const totalPrice = Object.values(build || {})
      .filter(Boolean)
      .reduce((sum, item) => sum + (item.price || 0), 0);

    const historyBlock =
      recentHistory.length > 0
        ? [
            'Recent Q&A Turns:',
            ...recentHistory.map((turn) => `Q: ${turn.question}\nA: ${turn.answer}`),
            '',
          ].join('\n')
        : '';

    const contents = [
      `Build Context (Total ₹${totalPrice.toLocaleString('en-IN')}, Est. ${compatibility.estimatedWattage || 0}W):`,
      formatBuildSummary(build),
      '',
      `Compatibility: ${compatibility.errorCount || 0} errors, ${compatibility.warningCount || 0} warnings.`,
      '',
      historyBlock,
      `User Question: ${trimmedQuestion}`,
    ].join('\n');

    const { response, modelUsed } = await generateWithFallback(ai, {
      contents,
      config: {
        systemInstruction:
          'Write like a calm, direct hardware engineer talking to a friend. Use plain, concise sentence case (never ALL-CAPS headlines). Avoid dramatic buzzwords like "abysmal", "thrashing", "married to", "massive", or "core silicon". Answer directly about THIS specific PC build in Indian INR context. Keep answers to 1–3 short, practical sentences. No markdown asterisks or pleasantries.',
      },
    });

    return res.json({
      answer: response.text || 'No response generated.',
      source: 'LIVE_AI',
      modelUsed,
    });
  } catch (error) {
    console.error('AI Ask Error:', error?.message || error);
    const isRateLimit = error?.code === 'ALL_MODELS_BUSY' || isRetryableBusyError(error);
    return res.status(isRateLimit ? 429 : 503).json({
      aiAvailable: false,
      aiStatus: isRateLimit ? 'rate_limited' : 'unavailable',
      message: 'AI review temporarily unavailable — showing hardware checks.',
    });
  }
});

module.exports = router;
