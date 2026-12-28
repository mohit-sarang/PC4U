const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');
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

const COMPONENT_MODELS = [CPU, Motherboard, RAM, Storage, GPU, PSU, Cooler, Case];

function getPartImg(part) {
  if (!part || typeof part !== 'object') return '';
  return part.imageURL || part.imageUrl || part.image || part.img || '';
}

async function hydrateSavedBuildImages(builds) {
  if (!Array.isArray(builds) || builds.length === 0) return builds;

  const needsHydration = builds.some((build) => {
    const comps = build.components;
    if (!comps || typeof comps !== 'object') return false;
    const items = Array.isArray(comps) ? comps : Object.values(comps);
    return items.some(
      (part) =>
        part &&
        typeof part === 'object' &&
        (!getPartImg(part) || !part.specs || Object.keys(part.specs).length === 0)
    );
  });

  if (!needsHydration) return builds;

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

  return builds.map((build) => {
    const plain = typeof build.toObject === 'function' ? build.toObject() : { ...build };
    if (!plain.components || typeof plain.components !== 'object') return plain;

    const hydratePart = (part) => {
      if (!part || typeof part !== 'object') return part;
      const existingImg = getPartImg(part);
      const hasSpecs = part.specs && Object.keys(part.specs).length > 0;
      if (existingImg && hasSpecs) {
        return { ...part, imageURL: existingImg, image: existingImg };
      }

      const idKey = part._id || part.id ? String(part._id || part.id) : '';
      const nameKey = part.name ? String(part.name).trim().toLowerCase() : '';
      const matchedDoc = (idKey && byId.get(idKey)) || (nameKey && byName.get(nameKey)) || null;
      if (!matchedDoc) return part;

      const resolvedImg = existingImg || matchedDoc.imageURL || '';
      const resolvedSpecs = hasSpecs ? part.specs : (matchedDoc.specs || {});
      return {
        ...matchedDoc,
        ...part,
        _id: part._id || matchedDoc._id,
        id: part.id || String(part._id || matchedDoc._id),
        imageURL: resolvedImg,
        image: resolvedImg,
        specs: resolvedSpecs,
        wattage: part.wattage ?? matchedDoc.wattage ?? matchedDoc.tdp ?? 0,
        tdp: part.tdp ?? matchedDoc.tdp ?? matchedDoc.wattage ?? 0,
      };
    };

    if (Array.isArray(plain.components)) {
      plain.components = plain.components.map(hydratePart);
    } else {
      const nextComps = {};
      for (const [key, val] of Object.entries(plain.components)) {
        nextComps[key] = hydratePart(val);
      }
      plain.components = nextComps;
    }
    return plain;
  });
}

const router = express.Router();

const savedBuildSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, trim: true },
  components: { type: mongoose.Schema.Types.Mixed, default: {} },
  totalPrice: { type: Number, default: 0 },
  estimatedWattage: { type: Number, default: 0 },
  sourcePreBuiltId: { type: String, default: null },
  createdAt: { type: Date, default: Date.now },
});

const SavedBuild = mongoose.models.SavedBuild || mongoose.model('SavedBuild', savedBuildSchema);

async function createSavedBuild(req, res) {
  try {
    const {
      name,
      components = {},
      totalPrice = 0,
      estimatedWattage,
      totalWattage,
      sourcePreBuiltId = null,
    } = req.body || {};

    const trimmedName = String(name || '').trim();
    if (!trimmedName) {
      return res.status(400).json({ error: 'Build name is required.' });
    }

    const normalizedSourceId = sourcePreBuiltId ? String(sourcePreBuiltId).trim() : null;
    if (normalizedSourceId) {
      const existing = await SavedBuild.findOne({
        userId: req.user.id,
        sourcePreBuiltId: normalizedSourceId,
      });
      if (existing) {
        return res.status(200).json(existing);
      }
    }

    const doc = await SavedBuild.create({
      userId: req.user.id,
      name: trimmedName,
      components,
      totalPrice,
      estimatedWattage: typeof estimatedWattage === 'number' ? estimatedWattage : (totalWattage || 0),
      sourcePreBuiltId: normalizedSourceId,
      createdAt: new Date(),
    });

    return res.status(201).json(doc);
  } catch (error) {
    console.error('Save Build Error:', error);
    return res.status(500).json({ error: 'Failed to save build.' });
  }
}

router.post('/saved', auth, createSavedBuild);
router.post('/save', auth, createSavedBuild);

router.get('/saved', auth, async (req, res) => {
  try {
    const builds = await SavedBuild.find({ userId: req.user.id }).sort({ createdAt: -1 }).lean();
    const hydrated = await hydrateSavedBuildImages(builds);
    return res.json(hydrated);
  } catch (error) {
    console.error('Fetch Saved Builds Error:', error);
    return res.status(500).json({ error: 'Failed to fetch saved builds.' });
  }
});

router.delete('/saved/:id', auth, async (req, res) => {
  try {
    const { id } = req.params;
    const deleted = await SavedBuild.findOneAndDelete({
      _id: id,
      userId: req.user.id,
    });

    if (!deleted) {
      return res.status(404).json({ error: 'Saved build not found.' });
    }

    return res.json({ deletedId: id });
  } catch (error) {
    console.error('Delete Saved Build Error:', error);
    return res.status(500).json({ error: 'Failed to delete saved build.' });
  }
});

module.exports = router;
