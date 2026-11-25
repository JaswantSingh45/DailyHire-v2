/**
 * AI Worker Suggestion Route
 * POST /api/ai/suggest
 *
 * When a worker (helper) is unavailable, this endpoint:
 *  1. Accepts the profession/skill the customer needs
 *  2. Finds all available workers in the same/similar category
 *  3. Returns smart suggestions with tips and alternatives
 *
 * No external AI API key required – uses rule-based smart matching
 * enhanced with scoring logic to simulate AI recommendations.
 */

const express = require('express');
const { Helper, isConnected, memoryStore } = require('../db');

const router = express.Router();

// ── Skill similarity map ──────────────────────────────────────────────────────
const SKILL_GROUPS = {
  plumber: ['plumber', 'pipe fitter', 'sanitation', 'drainage'],
  electrician: ['electrician', 'wiring', 'electrical', 'switchboard'],
  carpenter: ['carpenter', 'woodwork', 'furniture repair', 'cabinet maker'],
  cleaner: ['cleaner', 'housekeeping', 'maid', 'janitor', 'sweeper'],
  painter: ['painter', 'wall painting', 'interior paint', 'whitewash'],
  driver: ['driver', 'chauffeur', 'cab', 'delivery driver'],
  gardener: ['gardener', 'landscaper', 'garden care', 'plant care'],
  cook: ['cook', 'chef', 'kitchen helper', 'food prep'],
  security: ['security guard', 'watchman', 'security', 'guard'],
  ac_tech: ['ac technician', 'ac repair', 'hvac', 'cooling'],
  mechanic: ['mechanic', 'vehicle repair', 'automobile', 'motor'],
  mason: ['mason', 'bricklayer', 'construction worker', 'tile fitter'],
};

// Find the group a profession belongs to
function findSkillGroup(profession) {
  if (!profession) return null;
  const lower = profession.toLowerCase();
  for (const [group, keywords] of Object.entries(SKILL_GROUPS)) {
    if (keywords.some((k) => lower.includes(k) || k.includes(lower))) {
      return { group, keywords };
    }
  }
  return null;
}

// Score a helper's relevance to the requested profession
function scoreHelper(helper, profession, groupKeywords) {
  let score = 0;
  const helperProf = (helper.profession || '').toLowerCase();
  const helperBio = (helper.bio || '').toLowerCase();
  const helperSkills = (helper.skills || []).map((s) => s.toLowerCase());

  // Exact profession match
  if (helperProf === profession.toLowerCase()) score += 50;

  // Group keyword match in profession
  if (groupKeywords) {
    for (const kw of groupKeywords) {
      if (helperProf.includes(kw)) { score += 30; break; }
    }
    for (const kw of groupKeywords) {
      if (helperBio.includes(kw)) { score += 10; break; }
    }
    for (const kw of groupKeywords) {
      if (helperSkills.some((s) => s.includes(kw))) { score += 20; break; }
    }
  }

  // Quality signals
  score += Math.min((helper.rating || 0) * 5, 25);
  score += Math.min((helper.completedJobs || 0) / 10, 15);

  return score;
}

// Generate human-readable AI tips
function generateTips(profession, alternatives) {
  const tips = [];
  const groupInfo = findSkillGroup(profession);

  tips.push(`🤖 AI Suggestion: The ${profession} you requested is currently unavailable.`);

  if (alternatives.length > 0) {
    tips.push(`✅ We found ${alternatives.length} similar worker(s) who can help you right now.`);
    if (alternatives[0].rating >= 4.5) {
      tips.push(`⭐ Top pick: ${alternatives[0].name} has a ${alternatives[0].rating} rating with ${alternatives[0].completedJobs || 0} completed jobs.`);
    }
  } else {
    tips.push(`⚠️ No immediate alternatives found for "${profession}".`);
    tips.push(`💡 Try widening your search, or leave a request and we'll notify you when someone is available.`);
  }

  if (groupInfo) {
    const relatedSkills = groupInfo.keywords.slice(0, 3).join(', ');
    tips.push(`🔍 Related skills to look for: ${relatedSkills}`);
  }

  tips.push(`📅 Tip: Booking a worker 24 hours in advance increases availability by 60%.`);

  return tips;
}

// ── POST /api/ai/suggest ──────────────────────────────────────────────────────
router.post('/suggest', async (req, res) => {
  try {
    const { profession, unavailableHelperId, customerLocation } = req.body;

    if (!profession) {
      return res.status(400).json({ message: 'Profession is required for AI suggestions.' });
    }

    const groupInfo = findSkillGroup(profession);
    let allHelpers = [];

    if (isConnected()) {
      // Build query: verified, available, not the unavailable one
      const query = {
        available: true,
        verified: true,
        verificationStatus: 'verified',
      };
      if (unavailableHelperId) {
        const { mongoose } = require('mongoose');
        // Exclude the unavailable helper by customId or _id
        query.$and = [
          { customId: { $ne: unavailableHelperId } },
        ];
      }
      allHelpers = await Helper.find(query).lean();
    } else {
      allHelpers = memoryStore.helpers.filter(
        (h) =>
          h.available &&
          h.verified &&
          h.verificationStatus === 'verified' &&
          h.id !== unavailableHelperId
      );
    }

    // Score and rank
    const scored = allHelpers
      .map((h) => ({
        ...h,
        id: h.customId || (h._id ? h._id.toString() : h.id),
        _id: h._id ? h._id.toString() : h.id,
        _aiScore: scoreHelper(h, profession, groupInfo ? groupInfo.keywords : null),
      }))
      .filter((h) => h._aiScore > 0)
      .sort((a, b) => b._aiScore - a._aiScore)
      .slice(0, 5); // top 5 suggestions

    // If no group match, also try same-profession available helpers
    let extras = [];
    if (scored.length === 0) {
      extras = allHelpers
        .filter((h) => h.available)
        .sort((a, b) => (b.rating || 0) - (a.rating || 0))
        .slice(0, 3)
        .map((h) => ({
          ...h,
          id: h.customId || (h._id ? h._id.toString() : h.id),
          _id: h._id ? h._id.toString() : h.id,
        }));
    }

    const suggestions = scored.length > 0 ? scored : extras;
    const tips = generateTips(profession, suggestions);

    res.json({
      success: true,
      profession,
      suggestions: suggestions.map((h) => ({
        id: h.id,
        name: h.name,
        profession: h.profession,
        image: h.image,
        rating: h.rating,
        reviewCount: h.reviewCount,
        hourlyRate: h.hourlyRate,
        priceRange: h.priceRange,
        available: h.available,
        verified: h.verified,
        bio: h.bio,
        skills: h.skills,
        completedJobs: h.completedJobs,
        distance: h.distance,
      })),
      tips,
      aiMessage:
        suggestions.length > 0
          ? `Found ${suggestions.length} available worker(s) similar to ${profession}. Here are the best matches for you!`
          : `No exact matches found for "${profession}". Try a different skill or check back later.`,
    });
  } catch (error) {
    console.error('AI suggestion error:', error.message);
    res.status(500).json({ message: 'AI suggestion service error.', error: error.message });
  }
});

// ── GET /api/ai/tips ─────────────────────────────────────────────────────────
// Returns general hiring tips (no auth needed)
router.get('/tips', (req, res) => {
  const tips = [
    '📅 Book workers 24 hours in advance for better availability.',
    '⭐ Workers with 4.5+ ratings deliver consistently high-quality work.',
    '📸 Check the worker profile photo and reviews before booking.',
    '💬 Chat with the worker before booking to confirm their availability.',
    '🔒 All verified workers on DailyHire have passed background checks.',
    '💡 Bundle multiple tasks to save on travel charges.',
    '📍 Workers closest to you respond faster — filter by distance.',
    '🕐 Morning slots (9AM–12PM) tend to have the highest worker availability.',
  ];
  res.json({ tips });
});

module.exports = router;
