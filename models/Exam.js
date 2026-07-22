const mongoose = require('mongoose');
const mockMongoose = require('../config/mockMongoose');

const QuestionSchema = new mongoose.Schema({
  questionText: {
    type: String,
    required: true
  },
  options: [{
    type: String,
    required: true
  }],
  correctOptionIndex: {
    type: Number,
    required: true
  },
  points: {
    type: Number,
    default: 1
  }
});

const ExamSchema = new mongoose.Schema({
  title: {
    type: String,
    required: [true, 'Please add an exam title'],
    trim: true
  },
  course: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Course',
    required: true
  },
  teacher: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  questions: [QuestionSchema],
  durationMinutes: {
    type: Number,
    default: 30
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const RealExamModel = mongoose.model('Exam', ExamSchema);

// Export Proxy to switch dynamically between real and mock models
module.exports = new Proxy(RealExamModel, {
  get: function(target, prop) {
    if (global.useMockDB) {
      return mockMongoose.Exam[prop];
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
