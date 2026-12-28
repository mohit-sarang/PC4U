export function normalizeComponentsForSavedBuild(rawComponents = {}) {
  const slotSources = {
    cpu: rawComponents.cpu || rawComponents.processor || null,
    mobo: rawComponents.mobo || rawComponents.motherboard || null,
    ram: rawComponents.ram || rawComponents.memory || null,
    storage: rawComponents.storage || rawComponents.ssd || null,
    gpu: rawComponents.gpu || rawComponents.graphicsCard || rawComponents.graphics_card || null,
    psu: rawComponents.psu || rawComponents.powerSupply || rawComponents.power_supply || null,
    case: rawComponents.case || rawComponents.cabinet || rawComponents.chassis || null,
    cooler: rawComponents.cooler || rawComponents.cooling || rawComponents.cpuCooler || null,
  };

  return Object.entries(slotSources).reduce((acc, [slotKey, item]) => {
    if (!item) return acc;
    const img = item.imageURL || item.imageUrl || item.image || '';
    acc[slotKey] = {
      ...item,
      _id: item._id || item.id,
      id: item.id || item._id,
      name: item.name,
      brand: item.brand,
      price: item.price,
      wattage: item.wattage ?? item.tdp ?? 0,
      tdp: item.tdp ?? item.wattage ?? 0,
      imageURL: img,
      image: img,
    };
    return acc;
  }, {});
}

export function normalizeBuild(raw, idx = 0) {
  const components = normalizeComponentsForSavedBuild(raw.components || {});
  const computedPrice = Object.values(components).reduce((sum, item) => sum + (item?.price || 0), 0);
  const computedWattage = Object.entries(components).reduce((sum, [slotId, item]) => {
    if (!item || slotId === 'psu' || slotId === 'power_supply') return sum;
    return sum + (item.wattage ?? item.tdp ?? 0);
  }, 0);

  const avgRating =
    typeof raw.averageRating === 'number'
      ? raw.averageRating
      : typeof raw.rating === 'number'
        ? raw.rating
        : 0;

  return {
    id: String(raw._id || raw.id || `prebuilt-${idx}`),
    _id: raw._id || raw.id,
    name: raw.name || raw.title || 'CUSTOM BUILD',
    builder: raw.authorName || raw.builder || 'COMMUNITY',
    averageRating: avgRating,
    rating: avgRating,
    ratingCount: typeof raw.ratingCount === 'number' ? raw.ratingCount : 0,
    commentCount: typeof raw.commentCount === 'number' ? raw.commentCount : 0,
    userRating: typeof raw.userRating === 'number' ? raw.userRating : 0,
    isOwner: Boolean(raw.isOwner),
    components,
    totalPrice: typeof raw.totalPrice === 'number' ? raw.totalPrice : computedPrice,
    totalWattage: typeof raw.totalWattage === 'number' ? raw.totalWattage : computedWattage,
    publishedAt: raw.createdAt || raw.publishedAt || new Date().toISOString(),
  };
}
