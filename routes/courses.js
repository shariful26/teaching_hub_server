const express = require('express');
const Course = require('../models/Course');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Helper: Check if student has access to course
const hasCourseAccess = (course, user) => {
  if (!user) return false;
  if (user.role === 'admin' || user.role === 'teacher') return true;
  if (course.isFree) return true;
  // enrolledStudents may be populated objects {_id, name, email} OR raw ObjectIds
  // Use (s._id || s).toString() to handle both cases correctly
  return course.enrolledStudents.some(
    (s) => (s._id || s).toString() === user._id.toString()
  );
};

// @desc    Get all courses
// @route   GET /api/courses
// @access  Public (Shows basic info)
router.get('/', async (req, res) => {
  try {
    const courses = await Course.find().populate('teacher', 'name email');
    
    // For list view, we don't expose video URLs to prevent scraping
    const sanitizedCourses = courses.map(course => {
      const plainCourse = course.toObject();
      if (plainCourse.playlist) {
        plainCourse.playlist = plainCourse.playlist.map(video => ({
          _id: video._id,
          title: video.title,
          description: video.description,
          isLocked: !course.isFree // locked if it's a paid course
        }));
      }
      return plainCourse;
    });

    res.status(200).json({ success: true, count: sanitizedCourses.length, data: sanitizedCourses });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get courses created by current teacher
// @route   GET /api/courses/teacher/mycourses
// @access  Private (Teacher only)
router.get('/teacher/mycourses', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const courses = await Course.find({ teacher: req.user.id })
      .populate('pendingStudents', 'name email')
      .populate('enrolledStudents', 'name email');
    res.status(200).json({ success: true, count: courses.length, data: courses });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get courses enrolled by student
// @route   GET /api/courses/student/enrolled
// @access  Private (Student only)
router.get('/student/enrolled', protect, authorize('student'), async (req, res) => {
  try {
    // Find courses where student is enrolled or pending
    const enrolled = await Course.find({ enrolledStudents: req.user.id }).populate('teacher', 'name email');
    const pending = await Course.find({ pendingStudents: req.user.id }).populate('teacher', 'name email');
    
    res.status(200).json({
      success: true,
      enrolled,
      pending
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Get single course
// @route   GET /api/courses/:id
// @access  Private (Needs token to verify access for paid courses)
router.get('/:id', protect, async (req, res) => {
  try {
    const course = await Course.findById(req.id || req.params.id)
      .populate('teacher', 'name email')
      .populate('pendingStudents', 'name email')
      .populate('enrolledStudents', 'name email');

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    const userHasAccess = hasCourseAccess(course, req.user) || course.teacher._id.toString() === req.user.id;
    const isPending = course.pendingStudents.some(
      (student) => student._id.toString() === req.user.id
    );
    const isEnrolled = course.enrolledStudents.some(
      (student) => student._id.toString() === req.user.id
    );

    // Sanitize playlist based on access
    const courseObj = course.toObject();
    if (courseObj.playlist) {
      courseObj.playlist = courseObj.playlist.map(video => {
        if (userHasAccess) {
          return { ...video, isLocked: false };
        } else {
          // Hide video url if locked
          return {
            _id: video._id,
            title: video.title,
            description: video.description,
            isLocked: true
          };
        }
      });
    }

    res.status(200).json({
      success: true,
      data: courseObj,
      accessInfo: {
        hasAccess: userHasAccess,
        isPending,
        isEnrolled
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Create new course
// @route   POST /api/courses
// @access  Private (Teacher or Admin)
router.post('/', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    req.body.teacher = req.user.id;
    
    // Set pricing defaults
    if (req.body.isFree === 'true' || req.body.isFree === true) {
      req.body.isFree = true;
      req.body.price = 0;
    } else {
      req.body.isFree = false;
    }

    const course = await Course.create(req.body);
    res.status(201).json({ success: true, data: course });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Add video to course playlist
// @route   POST /api/courses/:id/videos
// @access  Private (Teacher who owns course or Admin)
router.post('/:id/videos', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    // Make sure user is course teacher or admin
    if (course.teacher.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized to modify this course' });
    }

    const { title, videoUrl, description } = req.body;
    if (!title || !videoUrl) {
      return res.status(400).json({ success: false, message: 'Title and videoUrl are required' });
    }

    course.playlist.push({ title, videoUrl, description });
    await course.save();

    res.status(200).json({ success: true, data: course });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});
// @desc    Update course details
// @route   PUT /api/courses/:id
// @access  Private (Teacher who owns course or Admin)
router.put('/:id', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    const teacherId = (course.teacher._id || course.teacher).toString();
    if (teacherId !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized to update this course' });
    }

    const allowedFields = ['title', 'description', 'thumbnail', 'isFree', 'price', 'bkashNumber', 'nagadNumber', 'rocketNumber'];
    allowedFields.forEach(field => {
      if (req.body[field] !== undefined) course[field] = req.body[field];
    });

    // If switching to free, reset price
    if (course.isFree) course.price = 0;

    await course.save();
    res.status(200).json({ success: true, data: course });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Delete a course
// @route   DELETE /api/courses/:id
// @access  Private (Teacher who owns course or Admin)
router.delete('/:id', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    const teacherId = (course.teacher._id || course.teacher).toString();
    if (teacherId !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized to delete this course' });
    }
    await Course.findByIdAndDelete(req.params.id);
    res.status(200).json({ success: true, message: 'Course deleted successfully' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Update a video in course playlist
// @route   PUT /api/courses/:id/videos/:videoId
// @access  Private (Teacher who owns course or Admin)
router.put('/:id/videos/:videoId', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    const teacherId = (course.teacher._id || course.teacher).toString();
    if (teacherId !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }

    const video = course.playlist.id(req.params.videoId);
    if (!video) {
      // Fallback for mock: find by _id string comparison
      const idx = course.playlist.findIndex(v => v._id.toString() === req.params.videoId);
      if (idx === -1) return res.status(404).json({ success: false, message: 'Video not found' });
      if (req.body.title) course.playlist[idx].title = req.body.title;
      if (req.body.videoUrl) course.playlist[idx].videoUrl = req.body.videoUrl;
      if (req.body.description !== undefined) course.playlist[idx].description = req.body.description;
      await course.save();
      return res.status(200).json({ success: true, data: course });
    }

    if (req.body.title) video.title = req.body.title;
    if (req.body.videoUrl) video.videoUrl = req.body.videoUrl;
    if (req.body.description !== undefined) video.description = req.body.description;

    await course.save();
    res.status(200).json({ success: true, data: course });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Delete a video from course playlist
// @route   DELETE /api/courses/:id/videos/:videoId
// @access  Private (Teacher who owns course or Admin)
router.delete('/:id/videos/:videoId', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);
    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }
    const teacherId = (course.teacher._id || course.teacher).toString();
    if (teacherId !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized' });
    }

    const beforeLen = course.playlist.length;
    course.playlist = course.playlist.filter(v => v._id.toString() !== req.params.videoId);

    if (course.playlist.length === beforeLen) {
      return res.status(404).json({ success: false, message: 'Video not found in playlist' });
    }

    await course.save();
    res.status(200).json({ success: true, message: 'Video deleted', data: course });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});


// @route   POST /api/courses/:id/enroll
// @access  Private (Student only)
router.post('/:id/enroll', protect, authorize('student'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    // If course is free, enroll directly
    if (course.isFree) {
      if (course.enrolledStudents.includes(req.user.id)) {
        return res.status(400).json({ success: false, message: 'Already enrolled in this course' });
      }
      course.enrolledStudents.push(req.user.id);
      await course.save();
      return res.status(200).json({ success: true, message: 'Enrolled successfully', enrolled: true });
    }

    // If paid, put in pending list
    if (course.enrolledStudents.includes(req.user.id)) {
      return res.status(400).json({ success: false, message: 'Already enrolled in this course' });
    }

    if (course.pendingStudents.includes(req.user.id)) {
      return res.status(400).json({ success: false, message: 'Enrollment request is already pending' });
    }

    course.pendingStudents.push(req.user.id);
    await course.save();

    res.status(200).json({ success: true, message: 'Access request submitted. Awaiting approval.', enrolled: false });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Approve student enrollment
// @route   POST /api/courses/:id/approve
// @access  Private (Teacher who owns course or Admin)
router.post('/:id/approve', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    if (course.teacher.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized to manage this course' });
    }

    const { studentId } = req.body;
    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Student ID is required' });
    }

    // Check if in pending list
    const pendingIndex = course.pendingStudents.indexOf(studentId);
    if (pendingIndex === -1) {
      return res.status(400).json({ success: false, message: 'Student is not in pending list' });
    }

    // Remove from pending, add to enrolled
    course.pendingStudents.splice(pendingIndex, 1);
    if (!course.enrolledStudents.includes(studentId)) {
      course.enrolledStudents.push(studentId);
    }

    await course.save();
    res.status(200).json({ success: true, message: 'Student enrollment approved' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

// @desc    Reject/Decline student enrollment
// @route   POST /api/courses/:id/reject
// @access  Private (Teacher who owns course or Admin)
router.post('/:id/reject', protect, authorize('teacher', 'admin'), async (req, res) => {
  try {
    const course = await Course.findById(req.params.id);

    if (!course) {
      return res.status(404).json({ success: false, message: 'Course not found' });
    }

    if (course.teacher.toString() !== req.user.id && req.user.role !== 'admin') {
      return res.status(401).json({ success: false, message: 'Not authorized to manage this course' });
    }

    const { studentId } = req.body;
    if (!studentId) {
      return res.status(400).json({ success: false, message: 'Student ID is required' });
    }

    // Remove from pending if present
    const pendingIndex = course.pendingStudents.indexOf(studentId);
    if (pendingIndex !== -1) {
      course.pendingStudents.splice(pendingIndex, 1);
    }

    // Also remove from enrolled if present (for unenroll/revoking access)
    const enrolledIndex = course.enrolledStudents.indexOf(studentId);
    if (enrolledIndex !== -1) {
      course.enrolledStudents.splice(enrolledIndex, 1);
    }

    await course.save();
    res.status(200).json({ success: true, message: 'Student enrollment request rejected/revoked' });
  } catch (error) {
    res.status(500).json({ success: false, message: error.message });
  }
});

module.exports = router;
