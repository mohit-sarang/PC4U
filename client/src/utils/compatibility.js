const SLOT_ALIASES = {
  processor: 'cpu',
  motherboard: 'mobo',
  memory: 'ram',
  power_supply: 'psu',
  cooling: 'cooler',
};

export function hasIntegratedGraphics(cpu) {
  if (!cpu) return false;
  const explicit =
    cpu.specs?.integratedGraphics ??
    cpu.specs?.hasIntegratedGraphics ??
    cpu.specs?.igpu;
  if (typeof explicit === 'boolean') return explicit;

  const name = String(cpu.name || '').toUpperCase();
  const brand = String(cpu.brand || '').toUpperCase();

  if (brand === 'INTEL' || name.includes('CORE I') || name.includes('PENTIUM') || name.includes('CELERON')) {
    if (/\b\d{4,5}K?F\b/.test(name)) return false;
    return true;
  }

  if (brand === 'AMD' || name.includes('RYZEN')) {
    const match = name.match(/\b(\d{4})([A-Z0-9]*)\b/);
    if (match) {
      const series = Math.floor(Number(match[1]) / 1000);
      const suffix = match[2] || '';
      if (series >= 7) {
        return !suffix.includes('F');
      }
      if (series >= 1 && series <= 5) {
        return suffix.includes('G');
      }
    }
  }

  return false;
}

export function hasStockCooler(cpu) {
  if (!cpu) return false;
  const explicit = cpu.specs?.includesCooler ?? cpu.specs?.stockCooler;
  if (typeof explicit === 'boolean') return explicit;

  const name = String(cpu.name || '').toUpperCase();
  const tdp = cpu.tdp ?? cpu.wattage ?? 0;

  // Intel K / KF / KS series do not include a stock cooler
  if (/\b\d{4,5}K[FS]?\b/.test(name)) return false;

  // AMD 5600X includes Wraith Stealth; other X / XT / X3D chips do not
  if (name.includes('5600X')) return true;
  if (/\b\d{4}(X|XT|X3D)\b/.test(name)) return false;

  if (tdp >= 105) return false;

  return true;
}

export function normalizeSlotId(slotId) {
  if (!slotId) return slotId;
  const key = String(slotId).toLowerCase();
  return SLOT_ALIASES[key] || key;
}

function normalizeBuild(build = {}) {
  const normalized = {};
  for (const [rawKey, item] of Object.entries(build || {})) {
    if (!item) continue;
    normalized[normalizeSlotId(rawKey)] = item;
  }
  return normalized;
}

export function checkBuildCompatibility(rawBuild = {}) {
  const build = normalizeBuild(rawBuild);
  const { cpu, mobo, ram, gpu, psu, case: casePart, cooler } = build;

  const estimatedWattage = Object.entries(build).reduce((sum, [slotId, item]) => {
    if (!item || slotId === 'psu') return sum;
    return sum + (item.wattage ?? item.tdp ?? 0);
  }, 0);

  const issues = [];
  const issuesBySlot = {};

  const addIssue = (slots, severity, message) => {
    const issue = { slots, severity, message };
    issues.push(issue);
    for (const slot of slots) {
      if (!issuesBySlot[slot]) {
        issuesBySlot[slot] = [];
      }
      issuesBySlot[slot].push(issue);
    }
  };

  // 1. CPU <-> Motherboard Socket
  if (cpu?.specs?.socket && mobo?.specs?.socket && cpu.specs.socket !== mobo.specs.socket) {
    addIssue(
      ['cpu', 'mobo'],
      'error',
      `Socket mismatch: ${cpu.name} (${cpu.specs.socket}) does not fit ${mobo.name} (${mobo.specs.socket}).`
    );
  }

  // 2. Motherboard <-> RAM Generation
  if (mobo?.specs?.memoryType && ram?.specs?.memoryType && mobo.specs.memoryType !== ram.specs.memoryType) {
    addIssue(
      ['mobo', 'ram'],
      'error',
      `Memory mismatch: ${mobo.name} requires ${mobo.specs.memoryType}, but ${ram.name} is ${ram.specs.memoryType}.`
    );
  }

  // 3. Motherboard <-> Case Form Factor
  if (
    mobo?.specs?.formFactor &&
    Array.isArray(casePart?.specs?.supportedFormFactors) &&
    !casePart.specs.supportedFormFactors.includes(mobo.specs.formFactor)
  ) {
    addIssue(
      ['mobo', 'case'],
      'error',
      `Form factor conflict: ${mobo.specs.formFactor} board does not fit ${casePart.name}.`
    );
  }

  // 4. CPU <-> Cooling Socket & Stock Cooler Requirement
  if (
    cpu?.specs?.socket &&
    Array.isArray(cooler?.specs?.supportedSockets) &&
    !cooler.specs.supportedSockets.includes(cpu.specs.socket)
  ) {
    addIssue(
      ['cooler'],
      'error',
      `Mounting conflict: ${cooler.name} does not support ${cpu.specs.socket}.`
    );
  } else if (cpu && !cooler && !hasStockCooler(cpu)) {
    addIssue(
      ['cooler'],
      'error',
      `CPU cooler required: ${cpu.name} does not include a stock cooler.`
    );
  }

  // 5. PSU Wattage Headroom
  if (psu && typeof psu.specs?.psuWattage === 'number') {
    const psuWattage = psu.specs.psuWattage;
    const recommendedW = Math.max(
      Math.ceil(estimatedWattage * 1.25),
      gpu?.specs?.recommendedPsuW || 0
    );

    if (psuWattage < estimatedWattage) {
      addIssue(
        ['psu'],
        'error',
        `Insufficient power: ${psuWattage}W PSU cannot power an estimated ${estimatedWattage}W build.`
      );
    } else if (psuWattage < recommendedW) {
      addIssue(
        ['psu'],
        'warning',
        `Low PSU headroom: ${psuWattage}W PSU is below the recommended ${recommendedW}W.`
      );
    }
  }

  // 6. Dedicated GPU Requirement
  if (cpu && !gpu && !hasIntegratedGraphics(cpu)) {
    addIssue(
      ['gpu'],
      'error',
      `Dedicated GPU required: ${cpu.name} has no integrated graphics.`
    );
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    isCompatible: errorCount === 0,
    issues,
    issuesBySlot,
    errorCount,
    warningCount,
    estimatedWattage,
  };
}

export function checkItemCompatibility(candidate, slotId, currentBuild = {}) {
  const normalizedSlot = normalizeSlotId(slotId);
  const simulatedBuild = {
    ...normalizeBuild(currentBuild),
    [normalizedSlot]: candidate,
  };
  const { issues } = checkBuildCompatibility(simulatedBuild);
  const slotErrors = issues.filter(
    (issue) => issue.severity === 'error' && issue.slots.includes(normalizedSlot)
  );

  return {
    compatible: slotErrors.length === 0,
    reason: slotErrors[0]?.message || null,
  };
}

export function analyzeBuildBalance(rawBuild = {}) {
  const build = normalizeBuild(rawBuild);
  const { cpu, mobo, ram, storage, gpu, psu, case: casePart } = build;
  const compat = checkBuildCompatibility(build);

  const totalPrice = Object.values(build).reduce((sum, item) => sum + (item?.price || 0), 0);

  let score = 100;
  score -= compat.errorCount * 25;
  score -= compat.warningCount * 10;

  const coreSlots = [
    ['cpu', 'Processor', cpu],
    ['mobo', 'Motherboard', mobo],
    ['ram', 'Memory', ram],
    ['storage', 'Storage', storage],
    ['psu', 'Power Supply', psu],
    ['case', 'Case', casePart],
  ];

  const missingCore = coreSlots.filter(([, , item]) => !item).map(([, label]) => label);
  score -= missingCore.length * 8;

  const verdicts = [];

  if (missingCore.length > 0) {
    verdicts.push(`Missing core parts: ${missingCore.join(', ')}.`);
  }

  // Motherboard vs CPU Overspend
  if (cpu && mobo && mobo.price > cpu.price * 1.15) {
    score -= 15;
    verdicts.push(
      `Motherboard (₹${mobo.price.toLocaleString('en-IN')}) costs more than your CPU (₹${cpu.price.toLocaleString('en-IN')}) — a simpler board leaves more budget for the processor.`
    );
  }

  // GPU Share for Gaming/Workstation Balance
  if (gpu && totalPrice > 0) {
    const gpuShare = gpu.price / totalPrice;
    if (gpuShare < 0.22 && totalPrice > 70000) {
      score -= 10;
      verdicts.push(
        `Graphics card is only ${Math.round(gpuShare * 100)}% of total spend — a stronger GPU would improve gaming frame rates.`
      );
    } else if (gpuShare > 0.60) {
      score -= 10;
      verdicts.push(
        `GPU makes up ${Math.round(gpuShare * 100)}% of total spend — consider a stronger CPU so it doesn't hold the graphics card back.`
      );
    }
  }

  // RAM vs Budget Check
  if (ram && totalPrice > 0 && ram.price > totalPrice * 0.20 && totalPrice < 150000) {
    score -= 5;
    verdicts.push(
      `Memory takes ${Math.round((ram.price / totalPrice) * 100)}% of total spend — a simpler kit frees budget for CPU or GPU.`
    );
  }

  const clampedScore = Math.max(0, Math.min(100, score));

  if (compat.errorCount === 0 && compat.warningCount === 0 && clampedScore >= 85) {
    verdicts.unshift('Component tiers and budget allocation are well balanced.');
  }

  return {
    score: clampedScore,
    verdicts,
    recommendations: [],
  };
}
