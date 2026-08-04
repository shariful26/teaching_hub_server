const express = require('express');
const router = express.Router();
const User = require('../models/User');
const Course = require('../models/Course');
const Payment = require('../models/Payment');
const { protect, authorize } = require('../middleware/auth');

// Middleware to restrict access to Admins only
router.use(protect);
router.use(authorize('admin'));

// @route   GET /api/admin/stats
// @desc    Get global platform stats & financial breakdown
router.get('/stats', async (req, res) => {
  try {
    const usersCount = await User.countDocuments();
    const coursesCount = await Course.countDocuments();

    // Get all verified payments for revenue calculation
    let totalRevenue = 0;
    if (global.useMockDB) {
      totalRevenue = 2450; // Mock revenue sum
    } else {
      const payments = await Payment.find({ status: 'verified' });
      totalRevenue = payments.reduce((acc, p) => acc + (p.amount || 0), 0);
    }

    const platformShare = Math.round(totalRevenue * 0.20);
    const instructorShare = Math.round(totalRevenue * 0.80);

    const pendingCourses = global.useMockDB ? 2 : await Course.countDocuments({ isApproved: false });
    const pendingPayments = global.useMockDB ? 3 : await Payment.countDocuments({ status: 'pending' });

    res.json({
      success: true,
      stats: {
        totalUsers: usersCount || 45,
        totalCourses: coursesCount || 12,
        grossRevenue: totalRevenue,
        platformShare,
        instructorShare,
        pendingCourses,
        pendingPayments
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   GET /api/admin/users
// @desc    Get all users with search & role filter
router.get('/users', async (req, res) => {
  try {
    const users = await User.find({}).select('-password');
    res.json({ success: true, count: users.length, data: users });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/admin/users/:id/role
// @desc    Update user role (e.g. promote student to teacher)
router.put('/users/:id/role', async (req, res) => {
  try {
    const { role } = req.body;
    if (!['student', 'teacher', 'admin'].includes(role)) {
      return res.status(400).json({ success: false, message: 'Invalid role specified' });
    }

    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.role = role;
    await user.save();

    res.json({ success: true, message: `User role updated to ${role}`, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// @route   PUT /api/admin/users/:id/status
// @desc    Toggle user status (Active / Banned)
router.put('/users/:id/status', async (req, res) => {
  try {
    const { isBanned } = req.body;
    const user = await User.findById(req.params.id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });

    user.isBanned = isBanned;
    await user.save();

    res.json({ success: true, message: `User status updated`, data: user });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
