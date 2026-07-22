const express = require('express');
const User = require('../models/User');
const Match = require('../models/Match');
const { protect } = require('../middleware/auth');

const router = express.Router();

// @desc    Save vibe quiz compatibility details
// @route   POST /api/matches/quiz
// @access  Private
router.post('/quiz', protect, async (req, res) => {
  try {
    const { studyHours, studyVibe, skillGoals, subjects, socialStyle, bio } = req.body;

    const user = await User.findById(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    user.studyHours = studyHours || 'flexible';
    user.studyVibe = studyVibe || 'casual';
    user.skillGoals = skillGoals || 'career';
    user.subjects = subjects || [];
    user.socialStyle = socialStyle || 'friendly';
    user.bio = bio || '';
    user.hasVibeQuiz = true;

    await user.save();

    res.status(200).json({
      success: true,
      message: 'Quiz compatibility profile saved successfully',
      user: {
        id: user._id,
        name: user.name,
        hasVibeQuiz: user.hasVibeQuiz
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get potential study matches with compatibility scoring
// @route   GET /api/matches/potential
// @access  Private
router.get('/potential', protect, async (req, res) => {
  try {
    const currentUser = await User.findById(req.user.id);
    if (!currentUser) {
      return res.status(404).json({ success: false, message: 'User not found' });
    }

    // Fetch all other students who have completed the quiz
    const allUsers = await User.find({
      _id: { $ne: currentUser.id },
      role: 'student',
      hasVibeQuiz: true
    });

    // Fetch matches containing current user to filter out swiped profiles
    const existingMatches = await Match.find({
      users: currentUser.id
    });

    // Extract user IDs that the current user has already swiped on
    const swipedUserIds = new Set();
    existingMatches.forEach(m => {
      // Find if current user has already swiped
      const mySwipe = m.swipes.find(s => s.user.toString() === currentUser.id.toString());
      if (mySwipe) {
        // If swiped, add other user's ID
        const otherId = m.users.find(uid => uid.toString() !== currentUser.id.toString());
        if (otherId) swipedUserIds.add(otherId.toString());
      }
    });

    const potentialMatches = [];

    allUsers.forEach(other => {
      // Filter out if already swiped
      if (swipedUserIds.has(other._id.toString())) return;

      // Calculate compatibility score
      let score = 20; // Base score

      if (currentUser.studyHours === other.studyHours) score += 25;
      if (currentUser.studyVibe === other.studyVibe) score += 25;
      if (currentUser.skillGoals === other.skillGoals) score += 20;
      if (currentUser.socialStyle === other.socialStyle) score += 15;

      // Subject overlap
      if (currentUser.subjects && other.subjects && currentUser.subjects.length > 0 && other.subjects.length > 0) {
        const shared = currentUser.subjects.filter(s => other.subjects.includes(s));
        const combined = new Set([...currentUser.subjects, ...other.subjects]);
        const overlapRatio = shared.length / Math.max(1, combined.size);
        score += Math.round(overlapRatio * 15);
      }

      // Clamp between 45% and 98% for realistic vibe matching
      const finalScore = Math.min(98, Math.max(45, score));

      potentialMatches.push({
        _id: other._id,
        name: other.name,
        bio: other.bio || 'No bio written yet.',
        studyHours: other.studyHours,
        studyVibe: other.studyVibe,
        skillGoals: other.skillGoals,
        subjects: other.subjects,
        socialStyle: other.socialStyle,
        compatibility: finalScore
      });
    });

    // Sort by compatibility descending
    potentialMatches.sort((a, b) => b.compatibility - a.compatibility);

    res.status(200).json({ success: true, data: potentialMatches });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Submit swipe action (like or pass)
// @route   POST /api/matches/swipe
// @access  Private
router.post('/swipe', protect, async (req, res) => {
  try {
    const { targetUserId, action } = req.body; // action: 'like' or 'pass'
    const currentUserId = req.user.id;

    if (!['like', 'pass'].includes(action)) {
      return res.status(400).json({ success: false, message: 'Invalid swipe action' });
    }

    // Look for an existing match document between these two users
    let match = await Match.findOne({
      users: { $all: [currentUserId, targetUserId] }
    });

    if (!match) {
      // Create new match document
      match = await Match.create({
        users: [currentUserId, targetUserId],
        swipes: [{ user: currentUserId, action }],
        status: 'pending'
      });
    } else {
      // Check if current user has already swiped to prevent duplicates
      const hasSwiped = match.swipes.some(s => s.user.toString() === currentUserId.toString());
      if (!hasSwiped) {
        match.swipes.push({ user: currentUserId, action });
      }

      // Check if there is a mutual match
      const otherSwipe = match.swipes.find(s => s.user.toString() === targetUserId.toString());
      if (action === 'like' && otherSwipe && otherSwipe.action === 'like') {
        match.status = 'matched';
      } else if (action === 'pass') {
        match.status = 'rejected';
      }

      await match.save();
    }

    res.status(200).json({
      success: true,
      status: match.status
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get all active matches (mutually liked)
// @route   GET /api/matches/active
// @access  Private
router.get('/active', protect, async (req, res) => {
  try {
    const matches = await Match.find({
      users: req.user.id,
      status: 'matched'
    });

    // Populate and format other user info
    const formattedMatches = matches.map(m => {
      const otherUser = m.users.find(u => (u._id || u).toString() !== req.user.id.toString());
      return {
        _id: m._id,
        user: otherUser,
        lastMessage: m.messages && m.messages.length > 0 ? m.messages[m.messages.length - 1] : null,
        createdAt: m.createdAt
      };
    });

    res.status(200).json({ success: true, data: formattedMatches });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get chat message history
// @route   GET /api/matches/chat/:matchId
// @access  Private
router.get('/chat/:matchId', protect, async (req, res) => {
  try {
    const match = await Match.findById(req.matchId || req.params.matchId);
    if (!match) {
      return res.status(404).json({ success: false, message: 'Match chat room not found' });
    }

    // Verify user belongs to match
    const belongs = match.users.some(u => (u._id || u).toString() === req.user.id.toString());
    if (!belongs) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    res.status(200).json({ success: true, data: match.messages });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Send a chat message
// @route   POST /api/matches/chat/:matchId
// @access  Private
router.post('/chat/:matchId', protect, async (req, res) => {
  try {
    const { content } = req.body;
    const currentUserId = req.user.id;

    const match = await Match.findById(req.params.matchId);
    if (!match) {
      return res.status(404).json({ success: false, message: 'Match chat room not found' });
    }

    // Verify user belongs to match
    const belongs = match.users.some(u => (u._id || u).toString() === currentUserId.toString());
    if (!belongs) {
      return res.status(403).json({ success: false, message: 'Access denied' });
    }

    const newMessage = {
      sender: currentUserId,
      content,
      createdAt: new Date()
    };

    match.messages.push(newMessage);
    await match.save();

    // Visual trigger: if chatting with one of the seeded mock study buddies, trigger simulated response
    const otherUser = match.users.find(u => (u._id || u).toString() !== currentUserId.toString());
    const otherUserIdStr = (otherUser._id || otherUser).toString();

    const mockResponses = {
      'usr_sarah123': [
        "Oh hey study buddy! Glad we matched. Node and React at 2 AM is my jam. What project are you working on right now?",
        "Sounds interesting! I am building a custom dashboard. Do you want to pair program this weekend?",
        "Awesome! Let me know if you want to hop on a Discord/Zoom study call. I have some cool UI modules ready."
      ],
      'usr_alex456': [
        "Hello. Thanks for messaging. I study early mornings (around 6 AM) focusing on algorithms. Do you want to do silent study blocks?",
        "I find that studying in 25-minute Pomodoro sessions helps concentration. Let's schedule one soon.",
        "Good work! I'll share my GitHub notes with you. Let's keep focusing."
      ],
      'usr_elena789': [
        "Oh my gosh, hi! 💖 I was hoping we would match. I talk a lot and love explaining code. What is your goal in tech?",
        "That's so cool! I am learning frontend transitions. Let's code together, it makes learning way more fun!",
        "Yay! Let's do a virtual coffee study session tomorrow!"
      ],
      'usr_devon012': [
        "Hey buddy! Thanks for the ping. I study late night too. What subjects are you currently studying?",
        "Nice! I have a background in Science and Math. Let me know if you get stuck on database queries.",
        "Perfect. Talk to you soon!"
      ],
      'usr_sofia345': [
        "Hi! Design and coding is the ultimate combination. Let's help each other. What is your favorite styling framework?",
        "Figma is awesome for wireframing. Let's design some layouts together!",
        "Fabulous. Let's coordinate a quick call tomorrow to sync up vibes!"
      ]
    };

    // If it's one of our seeded mock users, add a response after a tiny delay in the store
    if (mockResponses[otherUserIdStr]) {
      setTimeout(async () => {
        try {
          // Fetch match again to ensure we don't overwrite concurrent saves
          const freshMatch = await Match.findById(match._id);
          if (freshMatch) {
            // Pick response based on message index
            const responsesList = mockResponses[otherUserIdStr];
            const senderMessagesCount = freshMatch.messages.filter(m => m.sender.toString() === currentUserId.toString()).length;
            const responseText = responsesList[Math.min(responsesList.length - 1, senderMessagesCount - 1)] || "Let's study together soon!";

            freshMatch.messages.push({
              sender: otherUserIdStr,
              content: responseText,
              createdAt: new Date()
            });
            await freshMatch.save();
          }
        } catch (err) {
          console.error('Failed to save mock reply', err);
        }
      }, 1500); // 1.5 seconds mock latency for realistic feel
    }

    res.status(200).json({ success: true, data: newMessage });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
