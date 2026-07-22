const mongoose = require('mongoose');
const mockMongoose = require('../config/mockMongoose');

const SubmissionSchema = new mongoose.Schema({
  exam: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'Exam',
    required: true
  },
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
  },
  answers: [{
    type: Number,
    required: true
  }],
  score: {
    type: Number,
    required: true
  },
  totalPoints: {
    type: Number,
    required: true
  },
  submittedAt: {
    type: Date,
    default: Date.now
  }
});

const RealSubmissionModel = mongoose.model('Submission', SubmissionSchema);

// Export Proxy to switch dynamically between real and mock models
module.exports = new Proxy(RealSubmissionModel, {
  get: function(target, prop) {
    if (global.useMockDB) {
      return mockMongoose.Submission[prop];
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
