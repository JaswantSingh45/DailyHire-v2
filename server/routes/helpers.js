const express = require('express');
const { Helper, isConnected, memoryStore } = require('../db');

const router = express.Router();

function publicHelper(helper) {
  return {
    id: helper.customId || helper.id || helper._id?.toString(),
    _id: helper._id?.toString(),
    name: helper.name,
    profession: helper.profession,
    image: helper.image,
    rating: helper.rating,
    reviewCount: helper.reviewCount,
    distance: helper.distance,
    priceRange: helper.priceRange,
    hourlyRate: helper.hourlyRate,
    available: helper.available,
    verified: helper.verified,
    verificationStatus: helper.verificationStatus || (helper.verified ? 'verified' : 'pending'),
    bio: helper.bio,
    skills: helper.skills,
    completedJobs: helper.completedJobs,
    location: helper.location,
  };
}

// ─── GET /api/helpers ────────────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const { category, search, available, minRating, maxPrice } = req.query;

    if (isConnected()) {
      const query = { verified: true, verificationStatus: 'verified' };

      if (category && category !== 'all') {
        query.profession = new RegExp(`^${category}$`, 'i');
      }

      if (search) {
        const searchRegex = new RegExp(search, 'i');
        query.$or = [
          { name: searchRegex },
          { profession: searchRegex },
          { bio: searchRegex },
          { skills: { $in: [searchRegex] } },
        ];
      }

      if (available === 'true') query.available = true;
      if (minRating) query.rating = { $gte: Number(minRating) };
      if (maxPrice) query.hourlyRate = { $lte: Number(maxPrice) };

      const helpersList = await Helper.find(query).sort({ rating: -1, completedJobs: -1 });

      const formattedHelpers = helpersList.map(publicHelper);

      return res.json(formattedHelpers);
    }

    let results = memoryStore.helpers.filter(
      (helper) => helper.verified === true && (helper.verificationStatus === 'verified' || !helper.verificationStatus)
    );
    if (category && category !== 'all') {
      results = results.filter((h) => h.profession.toLowerCase() === category.toLowerCase());
    }
    if (search) {
      const q = search.toLowerCase();
      results = results.filter(
        (h) =>
          h.name.toLowerCase().includes(q) ||
          h.profession.toLowerCase().includes(q) ||
          h.bio.toLowerCase().includes(q)
      );
    }
    if (available === 'true') {
      results = results.filter((h) => h.available);
    }
    if (minRating) {
      results = results.filter((h) => h.rating >= Number(minRating));
    }
    if (maxPrice) {
      results = results.filter((h) => h.hourlyRate <= Number(maxPrice));
    }

    return res.json(results.map(publicHelper));

  } catch (error) {
    console.error('Error fetching helpers:', error.message);
    const fallback = memoryStore.helpers.filter(
      (helper) => helper.verified === true && (helper.verificationStatus === 'verified' || !helper.verificationStatus)
    );
    return res.json(fallback.map(publicHelper));
  }
});


// ─── GET /api/helpers/:id ───────────────────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (isConnected()) {
      const helperOrConditions = [{ customId: id }, { userId: id }];
      if (typeof id === 'string' && id.match(/^[0-9a-fA-F]{24}$/)) {
        helperOrConditions.push({ _id: id });
      }
      const helper = await Helper.findOne({
        $and: [
          { $or: helperOrConditions },
          { verified: true },
          { verificationStatus: 'verified' },
        ],
      });

      if (helper) {
        return res.json({
          id: helper.customId || helper._id.toString(),
          _id: helper._id.toString(),
          name: helper.name,
          profession: helper.profession,
          image: helper.image,
          rating: helper.rating,
          reviewCount: helper.reviewCount,
          distance: helper.distance,
          priceRange: helper.priceRange,
          hourlyRate: helper.hourlyRate,
          available: helper.available,
          verified: helper.verified,
          bio: helper.bio,
          skills: helper.skills,
          completedJobs: helper.completedJobs,
          location: helper.location,
        });
      }
    }

    // Memory store fallback lookup
    const helper = memoryStore.helpers.find(
      (h) => (h.customId === id || h.id === id || h._id === id) &&
        h.verified === true &&
        (h.verificationStatus === 'verified' || !h.verificationStatus)
    );
    if (!helper) {
      return res.status(404).json({ message: 'Helper not found.' });
    }
    res.json(publicHelper(helper));
  } catch (error) {
    console.error('Error fetching helper detail:', error.message);
    const { id } = req.params;
    const fallbackHelper = memoryStore.helpers.find(
      (h) => (h.customId === id || h.id === id || h._id === id) &&
        h.verified === true &&
        (h.verificationStatus === 'verified' || !h.verificationStatus)
    );
    if (fallbackHelper) {
      return res.json(publicHelper(fallbackHelper));
    }
    return res.status(404).json({ message: 'Helper not found.' });
  }
});


module.exports = router;
