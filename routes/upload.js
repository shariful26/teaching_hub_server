const express = require('express');
const multer = require('multer');
const path = require('path');
const fs = require('fs');
const { protect, authorize } = require('../middleware/auth');

const router = express.Router();

// Configure multer storage for videos
const videoStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../uploads/videos');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `video-${uniqueSuffix}${ext}`);
  }
});

// Configure multer storage for thumbnails
const thumbnailStorage = multer.diskStorage({
  destination: (req, file, cb) => {
    const dir = path.join(__dirname, '../uploads/thumbnails');
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    cb(null, dir);
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
    const ext = path.extname(file.originalname);
    cb(null, `thumbnail-${uniqueSuffix}${ext}`);
  }
});

// File filter for videos
const videoFilter = (req, file, cb) => {
  const allowedTypes = ['video/mp4', 'video/webm', 'video/ogg', 'video/avi', 'video/mkv', 'video/mov', 'video/quicktime'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only video files are allowed (MP4, WebM, OGG, AVI, MKV, MOV)'), false);
  }
};

// File filter for images
const imageFilter = (req, file, cb) => {
  const allowedTypes = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
  if (allowedTypes.includes(file.mimetype)) {
    cb(null, true);
  } else {
    cb(new Error('Only image files are allowed (JPG, PNG, GIF, WebP)'), false);
  }
};

const uploadVideo = multer({
  storage: videoStorage,
  fileFilter: videoFilter,
  limits: { fileSize: 500 * 1024 * 1024 }, // 500MB max
});

const uploadThumbnail = multer({
  storage: thumbnailStorage,
  fileFilter: imageFilter,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5MB max
});

// @desc    Upload a video file
// @route   POST /api/upload/video
// @access  Private (Teacher or Admin)
router.post('/video', protect, authorize('teacher', 'admin'), (req, res) => {
  uploadVideo.single('video')(req, res, (err) => {
    if (err) {
      if (err instanceof multer.MulterError) {
        if (err.code === 'LIMIT_FILE_SIZE') {
          return res.status(400).json({ success: false, message: 'ভিডিও ফাইল ৫০০ MB এর বেশি হতে পারবে না।' });
        }
        return res.status(400).json({ success: false, message: err.message });
      }
      return res.status(400).json({ success: false, message: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'কোনো ভিডিও ফাইল আপলোড করা হয়নি।' });
    }

    const videoUrl = `/uploads/videos/${req.file.filename}`;
    
    res.status(200).json({
      success: true,
      message: 'ভিডিও সফলভাবে আপলোড হয়েছে!',
      data: {
        filename: req.file.filename,
        originalname: req.file.originalname,
        size: req.file.size,
        videoUrl: videoUrl,
        fullUrl: `${req.protocol}://${req.get('host')}${videoUrl}`,
      }
    });
  });
});

// @desc    Upload a thumbnail image
// @route   POST /api/upload/thumbnail
// @access  Private (Teacher or Admin)
router.post('/thumbnail', protect, authorize('teacher', 'admin'), (req, res) => {
  uploadThumbnail.single('thumbnail')(req, res, (err) => {
    if (err) {
      return res.status(400).json({ success: false, message: err.message });
    }

    if (!req.file) {
      return res.status(400).json({ success: false, message: 'কোনো ছবি আপলোড করা হয়নি।' });
    }

    const thumbnailUrl = `/uploads/thumbnails/${req.file.filename}`;

    res.status(200).json({
      success: true,
      message: 'থাম্বনেইল সফলভাবে আপলোড হয়েছে!',
      data: {
        filename: req.file.filename,
        thumbnailUrl: thumbnailUrl,
        fullUrl: `${req.protocol}://${req.get('host')}${thumbnailUrl}`,
      }
    });
  });
});

// @desc    Delete an uploaded file
// @route   DELETE /api/upload/:type/:filename
// @access  Private (Teacher or Admin)
router.delete('/:type/:filename', protect, authorize('teacher', 'admin'), (req, res) => {
  const { type, filename } = req.params;

  if (!['videos', 'thumbnails'].includes(type)) {
    return res.status(400).json({ success: false, message: 'Invalid file type' });
  }

  // Sanitize filename to prevent path traversal
  const safeFilename = path.basename(filename);
  const filePath = path.join(__dirname, '../uploads', type, safeFilename);

  if (!fs.existsSync(filePath)) {
    return res.status(404).json({ success: false, message: 'File not found' });
  }

  fs.unlink(filePath, (err) => {
    if (err) {
      return res.status(500).json({ success: false, message: 'Error deleting file' });
    }
    res.status(200).json({ success: true, message: 'File deleted successfully' });
  });
});

module.exports = router;
