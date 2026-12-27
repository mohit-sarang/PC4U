const express = require('express');
const mongoose = require('mongoose');
const auth = require('../middleware/auth');

const router = express.Router();

const savedBuildSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  name: { type: String, required: true, trim: true },
  components: { type: mongoose.Schema.Types.Mixed, default: {} },
  totalPrice: { type: Number, default: 0 },
  estimatedWattage: { type: Number, default: 0 },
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
    } = req.body || {};

    const trimmedName = String(name || '').trim();
    if (!trimmedName) {
      return res.status(400).json({ error: 'Build name is required.' });
    }

    const doc = await SavedBuild.create({
      userId: req.user.id,
      name: trimmedName,
      components,
      totalPrice,
      estimatedWattage: typeof estimatedWattage === 'number' ? estimatedWattage : (totalWattage || 0),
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
    const builds = await SavedBuild.find({ userId: req.user.id }).sort({ createdAt: -1 });
    return res.json(builds);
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
