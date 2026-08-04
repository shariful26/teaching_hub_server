const express = require('express');
const Payment = require('../models/Payment');
const Course = require('../models/Course');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// @desc    Student submits a payment (bKash/Nagad TxID)
// @route   POST /api/payments
// @access  Private (Student only)
router.post('/', protect, authorize('student'), async (req, res) => {
  try {
    const { courseId, method, transactionId } = req.body;

    if (!courseId || !method || !transactionId) {
      return res.status(400).json({ success: false, message: 'Course, payment method, and Transaction ID are required' });
    }

    const validMethods = ['bkash', 'nagad', 'rocket', 'stripe', 'paypal', 'razorpay', 'mollie', 'flutterwave', 'paystack', 'applepay', 'googlepay'];
    if (!validMethods.includes(method)) {
      return res.status(400).json({ success: false, message: 'Invalid payment method' });
    }

    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    if (course.isFree) {
      return res.status(400).json({ success: false, message: 'This is a free course, no payment needed' });
    }

    // Check if already enrolled
    const isEnrolled = course.enrolledStudents.some(
      id => id.toString() === req.user.id.toString()
    );
    if (isEnrolled) {
      return res.status(400).json({ success: false, message: 'You are already enrolled in this course' });
    }

    // Check for duplicate pending/verified payment (mock-compatible, no $in)
    const allStudentPayments = await Payment.find({ student: req.user.id, course: courseId });
    const existingPayment = Array.isArray(allStudentPayments)
      ? allStudentPayments.find(p => p.status === 'pending' || p.status === 'verified')
      : null;
    if (existingPayment) {
      return res.status(400).json({ success: false, message: 'You already have a pending or verified payment for this course' });
    }

    const isAutoApprove = ['stripe', 'paypal', 'razorpay', 'mollie', 'flutterwave', 'paystack', 'applepay', 'googlepay'].includes(method);

    // Create payment record
    const payment = await Payment.create({
      student: req.user.id,
      course: courseId,
      teacher: course.teacher._id || course.teacher,
      method,
      transactionId: transactionId.trim(),
      amount: course.price,
      status: isAutoApprove ? 'verified' : 'pending'
    });

    if (isAutoApprove) {
      // Auto enroll student directly
      const alreadyEnrolled = course.enrolledStudents.some(
        id => id.toString() === req.user.id.toString()
      );
      if (!alreadyEnrolled) {
        course.enrolledStudents.push(req.user.id);
      }
      
      // Remove from pending lists
      course.pendingStudents = course.pendingStudents.filter(
        id => id.toString() !== req.user.id.toString()
      );
      await course.save();

      res.status(201).json({
        success: true,
        message: 'Payment successful. You have been enrolled successfully.',
        data: payment
      });
    } else {
      // Add student to pending list if not already there
      const isPending = course.pendingStudents.some(
        id => id.toString() === req.user.id.toString()
      );
      if (!isPending) {
        course.pendingStudents.push(req.user.id);
        await course.save();
      }

      res.status(201).json({
        success: true,
        message: 'Payment submitted successfully. Awaiting teacher verification.',
        data: payment
      });
    }
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Student views their own payment history
// @route   GET /api/payments/student
// @access  Private (Student only)
router.get('/student', protect, authorize('student'), async (req, res) => {
  try {
    const payments = await Payment.find({ student: req.user.id })
      .populate('course', 'title price thumbnail')
      .populate('teacher', 'name')
      .sort({ createdAt: -1 });

    res.status(200).json({ success: true, count: payments.length, data: payments });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Teacher views all payments for their courses
// @route   GET /api/payments/teacher
// @access  Private (Teacher only)
router.get('/teacher', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const payments = await Payment.find({ teacher: req.user.id })
      .populate('student', 'name email')
      .populate('course', 'title price')
      .sort({ createdAt: -1 });

    // Calculate summary
    const totalEarnings = payments
      .filter(p => p.status === 'verified')
      .reduce((sum, p) => sum + (p.amount || 0), 0);

    const pendingCount = payments.filter(p => p.status === 'pending').length;

    res.status(200).json({
      success: true,
      count: payments.length,
      totalEarnings,
      pendingCount,
      data: payments
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Teacher verifies a payment → enrolls student
// @route   POST /api/payments/:id/verify
// @access  Private (Teacher or Admin)
router.post('/:id/verify', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);

    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' });
    }

    // Ownership check
    const teacherId = payment.teacher._id || payment.teacher;
    if (teacherId.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }

    if (payment.status !== 'pending') {
      return res.status(400).json({ success: false, message: `Payment is already ${payment.status}` });
    }

    // Update payment status
    payment.status = 'verified';
    await payment.save();

    // Move student from pending → enrolled in course
    const courseId = payment.course._id || payment.course;
    const studentId = payment.student._id || payment.student;

    const course = await Course.findById(courseId);
    if (course) {
      // Remove from pending
      course.pendingStudents = course.pendingStudents.filter(
        id => id.toString() !== studentId.toString()
      );
      // Add to enrolled
      const alreadyEnrolled = course.enrolledStudents.some(
        id => id.toString() === studentId.toString()
      );
      if (!alreadyEnrolled) {
        course.enrolledStudents.push(studentId);
      }
      await course.save();
    }

    res.status(200).json({ success: true, message: 'Payment verified. Student enrolled successfully.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Teacher rejects a payment
// @route   POST /api/payments/:id/reject
// @access  Private (Teacher or Admin)
router.post('/:id/reject', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);

    if (!payment) {
      return res.status(404).json({ success: false, message: 'Payment not found' });
    }

    const teacherId = payment.teacher._id || payment.teacher;
    if (teacherId.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }

    if (payment.status !== 'pending') {
      return res.status(400).json({ success: false, message: `Payment is already ${payment.status}` });
    }

    payment.status = 'rejected';
    payment.note = req.body.note || 'Payment rejected by teacher';
    await payment.save();

    // Remove student from pending list
    const courseId = payment.course._id || payment.course;
    const studentId = payment.student._id || payment.student;

    const course = await Course.findById(courseId);
    if (course) {
      course.pendingStudents = course.pendingStudents.filter(
        id => id.toString() !== studentId.toString()
      );
      await course.save();
    }

    res.status(200).json({ success: true, message: 'Payment rejected.' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
