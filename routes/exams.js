const express = require('express');
const Exam = require('../models/Exam');
const Submission = require('../models/Submission');
const Course = require('../models/Course');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Helper: Check if student is enrolled/authorized for the course
const verifyCourseEnrollment = async (courseId, userId) => {
  const course = await Course.findById(courseId);
  if (!course) return false;
  if (course.isFree) return true;
  return course.enrolledStudents.some(
    (studentId) => studentId.toString() === userId.toString()
  );
};

// @desc    Create a new exam
// @route   POST /api/exams
// @access  Private (Teacher or Admin)
router.post('/', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const { title, courseId, questions, durationMinutes } = req.body;

    if (!title || !courseId || !questions || !questions.length) {
      return res.status(400).json({ success: false, message: 'Please provide all required fields' });
    }

    // Verify course exists and belongs to the teacher
    const course = await Course.findById(courseId);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    if (course.teacher.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized to create exams for this course' });
    }

    const exam = await Exam.create({
      title,
      course: courseId,
      teacher: req.user.id,
      questions,
      durationMinutes: durationMinutes || 30
    });

    res.status(201).json({ success: true, data: exam });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get all exams for a specific course
// @route   GET /api/exams/course/:courseId
// @access  Private (Registered users)
router.get('/course/:courseId', protect, async (req, res) => {
  try {
    const { courseId } = req.params;

    // Verify enrollment if user is student
    if (req.user.role === 'student') {
      const isEnrolled = await verifyCourseEnrollment(courseId, req.user.id);
      if (!isEnrolled) {
        return res.status(403).json({ success: false, message: 'Must be enrolled in the course to access exams' });
      }
    }

    const exams = await Exam.find({ course: courseId });

    // Fetch student's submissions for these exams to attach status
    const examDataList = [];

    for (const exam of exams) {
      const submission = await Submission.findOne({ exam: exam._id, student: req.user.id });
      const examObj = exam.toObject();
      
      if (req.user.role === 'student') {
        // Strip correct option index for security
        examObj.questions = examObj.questions.map(q => {
          const { correctOptionIndex, ...qRest } = q;
          return qRest;
        });
      }

      examObj.submission = submission ? {
        score: submission.score,
        totalPoints: submission.totalPoints,
        submittedAt: submission.submittedAt
      } : null;

      examDataList.push(examObj);
    }

    res.status(200).json({ success: true, data: examDataList });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get single exam details
// @route   GET /api/exams/:id
// @access  Private
router.get('/:id', protect, async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id).populate('course', 'title');

    if (!exam) {
      return res.status(404).json({ success: false, message: 'Exam not found' });
    }

    // Verify access
    if (req.user.role === 'student') {
      const isEnrolled = await verifyCourseEnrollment(exam.course._id, req.user.id);
      if (!isEnrolled) {
        return res.status(403).json({ success: false, message: 'Must be enrolled in the course to take this exam' });
      }
    }

    // Check if student has already submitted
    const submission = await Submission.findOne({ exam: exam._id, student: req.user.id });

    const examObj = exam.toObject();

    if (req.user.role === 'student' && !submission) {
      // Remove correct option details for student view if they haven't submitted yet
      examObj.questions = examObj.questions.map(q => {
        const { correctOptionIndex, ...rest } = q;
        return rest;
      });
    }

    res.status(200).json({
      success: true,
      data: examObj,
      alreadySubmitted: !!submission,
      submission: submission ? {
        score: submission.score,
        totalPoints: submission.totalPoints,
        submittedAt: submission.submittedAt,
        answers: submission.answers
      } : null
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Submit answers for an exam (Auto Grading)
// @route   POST /api/exams/:id/submit
// @access  Private (Student only)
router.post('/:id/submit', protect, authorize('student'), async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);

    if (!exam) {
      return res.status(404).json({ success: false, message: 'Exam not found' });
    }

    // Check for previous submission
    const existingSubmission = await Submission.findOne({ exam: exam._id, student: req.user.id });
    if (existingSubmission) {
      return res.status(400).json({ success: false, message: 'You have already submitted answers for this exam' });
    }

    const { answers } = req.body; // Array of selected option indices (numbers)
    if (!answers || !Array.isArray(answers)) {
      return res.status(400).json({ success: false, message: 'Answers array is required' });
    }

    // Calculate score
    let score = 0;
    let totalPoints = 0;

    exam.questions.forEach((question, index) => {
      const selectedIndex = answers[index];
      const points = question.points || 1;
      totalPoints += points;

      if (selectedIndex !== undefined && selectedIndex === question.correctOptionIndex) {
        score += points;
      }
    });

    const submission = await Submission.create({
      exam: exam._id,
      student: req.user.id,
      answers,
      score,
      totalPoints
    });

    res.status(201).json({
      success: true,
      data: {
        score,
        totalPoints,
        submittedAt: submission.submittedAt,
        answers: submission.answers
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get all submissions for a specific exam
// @route   GET /api/exams/:id/submissions
// @access  Private (Teacher or Admin)
router.get('/:id/submissions', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const exam = await Exam.findById(req.params.id);
    if (!exam) {
      return res.status(404).json({ success: false, message: 'Exam not found' });
    }

    // Check ownership
    if (exam.teacher.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }

    const submissions = await Submission.find({ exam: req.params.id })
      .populate('student', 'name email')
      .sort({ score: -1 });

    res.status(200).json({ success: true, count: submissions.length, data: submissions });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
