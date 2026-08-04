const mongoose = require('mongoose');
const mockMongoose = require('../config/mockMongoose');

const PlaylistSchema = new mongoose.Schema({
  title: {
    type: String,
    required: true
  },
  videoUrl: {
    type: String,
    required: true
  },
  description: {
    type: String
  }
});

const CourseSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please add a course title'],
    trim: true
  },
  description: {
    type: String,
    required: [true, 'Please add a course description']
  },
  thumbnail: {
    type: String,
    default: 'https://images.unsplash.com/photo-1516321318423-f06f85e504b3?q=80&w=600&auto=format&fit=crop'
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  isFree: {
    type: Boolean,
    default: true
  },
  price: {
    type: Number,
    default: 0
  },
  discountPrice: {
    type: Number,
    default: 0
  },
  bkashNumber: {
    type: String,
    default: ''
  },
  nagadNumber: {
    type: String,
    default: '01871126026'
  },
  rocketNumber: {
    type: String,
    default: ''
  },
  playlist: [PlaylistSchema],
  enrolledStudents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  pendingStudents: [{
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User'
  }],
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const RealCourseModel = mongoose.model('Course', CourseSchema);

// Export Proxy to switch dynamically between real and mock models
module.exports = new Proxy(RealCourseModel, {
  get: function(target, prop) {
    if (global.useMockDB) {
      return mockMongoose.Course[prop];
    }
    return target[prop];
  },
  construct: function(target, args) {
    if (global.useMockDB) {
      return args[0];
    }
    return new target(...args);
  }
});
