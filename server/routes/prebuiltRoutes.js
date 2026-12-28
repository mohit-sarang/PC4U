const express = require('express');
const mongoose = require('mongoose');
const jwt = require('jsonwebtoken');
const auth = require('../middleware/auth');
const User = require('../models/User');
const {
  CPU,
  Motherboard,
  RAM,
  Storage,
  GPU,
  PSU,
  Cooler,
  Case,
} = require('../models/Component');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'pc4u-dev-secret';
const COMPONENT_MODELS = [CPU, Motherboard, RAM, Storage, GPU, PSU, Cooler, Case];

const SLOT_ALIAS_MAP = {
  cpu: ['cpu', 'processor', 'CPU', 'Processor'],
  mobo: ['mobo', 'motherboard', 'Mobo', 'Motherboard'],
  ram: ['ram', 'memory', 'RAM', 'Memory'],
  storage: ['storage', 'ssd', 'Storage'],
  gpu: ['gpu', 'graphics', 'graphicsCard', 'videoCard', 'GPU', 'Graphics Card'],
  psu: ['psu', 'powerSupply', 'power_supply', 'PSU', 'Power Supply'],
  case: ['case', 'cabinet', 'chassis', 'Case'],
  cooler: ['cooler', 'cooling', 'cpuCooler', 'Cooler', 'Cooling'],
};

const ratingEntrySchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    value: { type: Number, min: 1, max: 5, required: true },
  },
  { _id: false }
);

const commentEntrySchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true, trim: true },
  text: { type: String, required: true, trim: true, maxlength: 500 },
  createdAt: { type: Date, default: Date.now },
});

const preBuiltSchema = new mongoose.Schema({
  name: { type: String, required: true, trim: true },
  title: { type: String, trim: true },
  builder: { type: String, required: true, trim: true },
  authorId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  authorName: { type: String, required: true, trim: true },
  isCommunity: { type: Boolean, default: true },
  source: { type: String, default: 'community' },
  ratings: { type: [ratingEntrySchema], default: [] },
  comments: { type: [commentEntrySchema], default: [] },
  averageRating: { type: Number, default: 0 },
  rating: { type: Number, default: 0 },
  ratingCount: { type: Number, default: 0 },
  components: { type: mongoose.Schema.Types.Mixed, default: {} },
  totalPrice: { type: Number, default: 0 },
  totalWattage: { type: Number, default: 0 },
  createdAt: { type: Date, default: Date.now },
  publishedAt: { type: Date, default: Date.now },
});

const PreBuilt = mongoose.models.PreBuilt || mongoose.model('PreBuilt', preBuiltSchema);

function getOptionalUserId(req) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;
  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    return decoded?.id ? String(decoded.id) : null;
  } catch {
    return null;
  }
}

function formatPreBuiltResponse(doc, viewerUserId) {
  const ratings = Array.isArray(doc.ratings) ? doc.ratings : [];
  const comments = Array.isArray(doc.comments) ? doc.comments : [];
  const commentCount = comments.length > 0 ? comments.length : (doc.commentCount || 0);
  const ratingCount = ratings.length > 0 ? ratings.length : (doc.ratingCount || 0);
  const rawAvg =
    ratings.length > 0
      ? ratings.reduce((sum, r) => sum + (Number(r.value) || 0), 0) / ratings.length
      : (doc.averageRating ?? doc.rating ?? 0);
  const averageRating = ratingCount > 0 ? Number(rawAvg.toFixed(1)) : 0;
  const userRating =
    viewerUserId && ratings.length > 0
      ? (ratings.find((r) => String(r.userId) === String(viewerUserId))?.value || 0)
      : 0;

  const isOwner = Boolean(
    viewerUserId && doc.authorId && String(doc.authorId) === String(viewerUserId)
  );

  const rest = { ...doc };
  delete rest.ratings;
  delete rest.comments;

  return {
    ...rest,
    averageRating,
    rating: averageRating,
    ratingCount,
    commentCount,
    userRating,
    isOwner,
  };
}

function normalizeSlotKeys(rawComponents) {
  if (!rawComponents || typeof rawComponents !== 'object') return {};
  const normalized = {};

  if (Array.isArray(rawComponents)) {
    for (const item of rawComponents) {
      if (!item || typeof item !== 'object') continue;
      const cat = String(item.category || item.slot || item.type || '').trim().toLowerCase();
      for (const [canonicalKey, aliases] of Object.entries(SLOT_ALIAS_MAP)) {
        if (aliases.some((a) => a.toLowerCase() === cat)) {
          normalized[canonicalKey] = item;
          break;
        }
      }
    }
    return normalized;
  }

  for (const [canonicalKey, aliases] of Object.entries(SLOT_ALIAS_MAP)) {
    for (const alias of aliases) {
      if (rawComponents[alias]) {
        normalized[canonicalKey] = rawComponents[alias];
        break;
      }
    }
  }
  return normalized;
}

function getPartImg(part) {
  if (!part || typeof part !== 'object') return '';
  return part.imageURL || part.imageUrl || part.image || part.img || '';
}

async function hydrateComponents(componentsMap) {
  const normalized = normalizeSlotKeys(componentsMap);
  const items = Object.values(normalized).filter(Boolean);
  if (items.length === 0) return normalized;

  const needsHydration = items.some(
    (part) => !getPartImg(part) || !part.specs || Object.keys(part.specs).length === 0
  );

  if (!needsHydration) {
    const out = {};
    for (const [k, part] of Object.entries(normalized)) {
      const img = getPartImg(part);
      out[k] = { ...part, imageURL: img, image: img };
    }
    return out;
  }

  const allDocs = await Promise.all(
    COMPONENT_MODELS.map((Model) => Model.find({}).lean())
  );

  const byId = new Map();
  const byName = new Map();
  for (const docs of allDocs) {
    for (const doc of docs) {
      byId.set(String(doc._id), doc);
      if (doc.name) {
        byName.set(String(doc.name).trim().toLowerCase(), doc);
      }
    }
  }

  const hydrated = {};
  for (const [slotKey, part] of Object.entries(normalized)) {
    if (!part) continue;
    const existingImg = getPartImg(part);
    const hasSpecs = part.specs && Object.keys(part.specs).length > 0;
    const idKey = part._id || part.id ? String(part._id || part.id) : '';
    const nameKey = part.name ? String(part.name).trim().toLowerCase() : '';
    const matchedDoc = (idKey && byId.get(idKey)) || (nameKey && byName.get(nameKey)) || null;

    if (!matchedDoc) {
      hydrated[slotKey] = { ...part, imageURL: existingImg, image: existingImg };
      continue;
    }

    const resolvedImg = existingImg || matchedDoc.imageURL || '';
    hydrated[slotKey] = {
      ...matchedDoc,
      ...part,
      _id: part._id || matchedDoc._id,
      id: part.id || String(part._id || matchedDoc._id),
      imageURL: resolvedImg,
      image: resolvedImg,
      specs: hasSpecs ? part.specs : (matchedDoc.specs || {}),
      wattage: part.wattage ?? matchedDoc.wattage ?? matchedDoc.tdp ?? 0,
      tdp: part.tdp ?? matchedDoc.tdp ?? matchedDoc.wattage ?? 0,
    };
  }

  return hydrated;
}

router.get('/', async (req, res) => {
  try {
    const viewerUserId = getOptionalUserId(req);
    const builds = await PreBuilt.find({}).sort({ createdAt: -1, publishedAt: -1 }).lean();
    return res.json(builds.map((b) => formatPreBuiltResponse(b, viewerUserId)));
  } catch (error) {
    console.error('Fetch PreBuilts Error:', error);
    return res.status(500).json({ message: 'Failed to fetch pre-builts.', error: 'Failed to fetch pre-builts.' });
  }
});

router.get('/mine', auth, async (req, res) => {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({
        message: 'Authentication required.',
        error: 'Authentication required.',
      });
    }
    const reqUserId = String(req.user._id || req.user.id);
    const builds = await PreBuilt.find({ authorId: reqUserId })
      .sort({ createdAt: -1, publishedAt: -1 })
      .lean();
    return res.json(builds.map((b) => formatPreBuiltResponse(b, reqUserId)));
  } catch (error) {
    console.error('Fetch My PreBuilts Error:', error);
    return res.status(500).json({
      message: 'Failed to fetch your published builds.',
      error: 'Failed to fetch your published builds.',
    });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Pre-built not found.', error: 'Pre-built not found.' });
    }
    const viewerUserId = getOptionalUserId(req);
    const build = await PreBuilt.findById(id).lean();
    if (!build) {
      return res.status(404).json({ message: 'Pre-built not found.', error: 'Pre-built not found.' });
    }
    return res.json(formatPreBuiltResponse(build, viewerUserId));
  } catch (error) {
    console.error('Fetch PreBuilt Detail Error:', error);
    return res.status(500).json({ message: 'Failed to fetch pre-built.', error: 'Failed to fetch pre-built.' });
  }
});

router.post('/', auth, async (req, res) => {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({
        message: 'Authentication required to publish builds.',
        error: 'Authentication required to publish builds.',
      });
    }

    const {
      name,
      title,
      components,
      totalPrice,
      totalWattage,
      estimatedWattage,
    } = req.body || {};

    const trimmedName = String(name || title || '').trim();
    if (!trimmedName) {
      return res.status(400).json({
        message: 'Enter a build name to publish.',
        error: 'Enter a build name to publish.',
      });
    }

    const hydratedComponents = await hydrateComponents(components);
    const componentEntries = Object.entries(hydratedComponents).filter(([, item]) => Boolean(item));
    if (componentEntries.length === 0) {
      return res.status(400).json({
        message: 'Select at least one component before publishing.',
        error: 'Select at least one component before publishing.',
      });
    }

    const user = await User.findById(req.user.id).select('name email').lean();
    if (!user) {
      return res.status(401).json({
        message: 'User account not found.',
        error: 'User account not found.',
      });
    }

    const computedPrice = componentEntries.reduce((sum, [, item]) => sum + (item.price || 0), 0);
    const computedWattage = componentEntries.reduce((sum, [slotId, item]) => {
      if (slotId === 'psu') return sum;
      return sum + (item.wattage ?? item.tdp ?? 0);
    }, 0);

    const authorName = String(user.name || '').trim().toUpperCase();
    const now = new Date();

    const doc = await PreBuilt.create({
      name: trimmedName,
      title: trimmedName,
      builder: authorName,
      authorId: user._id,
      authorName,
      isCommunity: true,
      source: 'community',
      ratings: [],
      comments: [],
      averageRating: 0,
      rating: 0,
      ratingCount: 0,
      components: hydratedComponents,
      totalPrice: typeof totalPrice === 'number' && totalPrice > 0 ? totalPrice : computedPrice,
      totalWattage:
        typeof totalWattage === 'number'
          ? totalWattage
          : typeof estimatedWattage === 'number'
            ? estimatedWattage
            : computedWattage,
      createdAt: now,
      publishedAt: now,
    });

    return res.status(201).json(formatPreBuiltResponse(doc.toObject(), user._id));
  } catch (error) {
    console.error('Publish PreBuilt Error:', error);
    return res.status(500).json({
      message: 'Failed to publish build.',
      error: 'Failed to publish build.',
    });
  }
});

router.post('/:id/rate', auth, async (req, res) => {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({
        message: 'Authentication required to rate builds.',
        error: 'Authentication required to rate builds.',
      });
    }

    const { id } = req.params;
    const numericValue = Number(req.body?.value);
    if (!Number.isInteger(numericValue) || numericValue < 1 || numericValue > 5) {
      return res.status(400).json({
        message: 'Rating value must be an integer between 1 and 5.',
        error: 'Rating value must be an integer between 1 and 5.',
      });
    }

    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({
        message: 'Pre-built not found.',
        error: 'Pre-built not found.',
      });
    }

    const doc = await PreBuilt.findById(id);
    if (!doc) {
      return res.status(404).json({
        message: 'Pre-built not found.',
        error: 'Pre-built not found.',
      });
    }

    const userId = String(req.user._id || req.user.id);
    const existing = doc.ratings.find((r) => String(r.userId) === userId);
    if (existing) {
      existing.value = numericValue;
    } else {
      doc.ratings.push({ userId, value: numericValue });
    }

    const count = doc.ratings.length;
    const sum = doc.ratings.reduce((acc, r) => acc + (Number(r.value) || 0), 0);
    const avg = count > 0 ? Number((sum / count).toFixed(1)) : 0;

    doc.ratingCount = count;
    doc.averageRating = avg;
    doc.rating = avg;

    await doc.save();

    return res.status(200).json({
      _id: doc._id,
      averageRating: doc.averageRating,
      ratingCount: doc.ratingCount,
      userRating: numericValue,
    });
  } catch (error) {
    console.error('Rate PreBuilt Error:', error);
    return res.status(500).json({
      message: 'Failed to save rating.',
      error: 'Failed to save rating.',
    });
  }
});

router.get('/:id/comments', async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Pre-built not found.', error: 'Pre-built not found.' });
    }

    const viewerUserId = getOptionalUserId(req);
    const build = await PreBuilt.findById(id).select('comments').lean();
    if (!build) {
      return res.status(404).json({ message: 'Pre-built not found.', error: 'Pre-built not found.' });
    }

    const sorted = [...(build.comments || [])]
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
      .map((c) => ({
        _id: c._id,
        authorName: c.authorName,
        text: c.text,
        createdAt: c.createdAt,
        isOwner: Boolean(viewerUserId && String(c.userId) === String(viewerUserId)),
      }));

    return res.json(sorted);
  } catch (error) {
    console.error('Fetch Comments Error:', error);
    return res.status(500).json({ message: 'Failed to load comments.', error: 'Failed to load comments.' });
  }
});

router.post('/:id/comments', auth, async (req, res) => {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({
        message: 'Authentication required to comment.',
        error: 'Authentication required to comment.',
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(404).json({ message: 'Pre-built not found.', error: 'Pre-built not found.' });
    }

    const trimmedText = String(req.body?.text || '').trim();
    if (!trimmedText || trimmedText.length > 500) {
      return res.status(400).json({
        message: 'Comment must be between 1 and 500 characters.',
        error: 'Comment must be between 1 and 500 characters.',
      });
    }

    const doc = await PreBuilt.findById(id);
    if (!doc) {
      return res.status(404).json({ message: 'Pre-built not found.', error: 'Pre-built not found.' });
    }

    const user = await User.findById(req.user.id).select('name').lean();
    if (!user) {
      return res.status(401).json({ message: 'User account not found.', error: 'User account not found.' });
    }

    const authorName = String(user.name || '').trim().toUpperCase();
    doc.comments.push({
      userId: user._id,
      authorName,
      text: trimmedText,
      createdAt: new Date(),
    });

    await doc.save();
    const created = doc.comments[doc.comments.length - 1];

    return res.status(201).json({
      comment: {
        _id: created._id,
        authorName: created.authorName,
        text: created.text,
        createdAt: created.createdAt,
        isOwner: true,
      },
      commentCount: doc.comments.length,
    });
  } catch (error) {
    console.error('Post Comment Error:', error);
    return res.status(500).json({ message: 'Failed to post comment.', error: 'Failed to post comment.' });
  }
});

router.delete('/:id/comments/:commentId', auth, async (req, res) => {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({
        message: 'Authentication required.',
        error: 'Authentication required.',
      });
    }

    const { id, commentId } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(commentId)) {
      return res.status(404).json({ message: 'Comment not found.', error: 'Comment not found.' });
    }

    const doc = await PreBuilt.findById(id);
    if (!doc) {
      return res.status(404).json({ message: 'Pre-built not found.', error: 'Pre-built not found.' });
    }

    const target = doc.comments.id(commentId);
    if (!target) {
      return res.status(404).json({ message: 'Comment not found.', error: 'Comment not found.' });
    }

    if (String(target.userId) !== String(req.user._id || req.user.id)) {
      return res.status(403).json({
        message: 'You can only delete your own comments.',
        error: 'You can only delete your own comments.',
      });
    }

    doc.comments.pull({ _id: commentId });
    await doc.save();

    return res.status(200).json({
      deletedId: commentId,
      commentCount: doc.comments.length,
    });
  } catch (error) {
    console.error('Delete Comment Error:', error);
    return res.status(500).json({ message: 'Failed to delete comment.', error: 'Failed to delete comment.' });
  }
});

router.delete('/:id', auth, async (req, res) => {
  try {
    if (!req.user || !(req.user._id || req.user.id)) {
      return res.status(401).json({
        message: 'Authentication required.',
        error: 'Authentication required.',
      });
    }

    const { id } = req.params;
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return res.status(400).json({
        message: 'Invalid build ID.',
        error: 'Invalid build ID.',
      });
    }

    const doc = await PreBuilt.findById(id);
    if (!doc) {
      return res.status(404).json({
        message: 'Pre-built not found.',
        error: 'Pre-built not found.',
      });
    }

    const reqUserId = String(req.user._id || req.user.id);
    if (!doc.authorId || String(doc.authorId) !== reqUserId) {
      return res.status(403).json({
        message: 'You can only delete your own published builds.',
        error: 'You can only delete your own published builds.',
      });
    }

    await doc.deleteOne();
    return res.status(200).json({ deletedId: String(doc._id) });
  } catch (error) {
    console.error('Delete PreBuilt Error:', error);
    return res.status(500).json({
      message: 'Failed to delete build.',
      error: 'Failed to delete build.',
    });
  }
});

module.exports = router;
