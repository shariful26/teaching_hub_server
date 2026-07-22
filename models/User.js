const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const mockMongoose = require('../config/mockMongoose');

const UserSchema = new mongoose.Schema({
  name: {
    type: String,
    required: [true, 'Please add a name']
  },
  email: {
    type: String,
    required: [true, 'Please add an email'],
    unique: true,
    match: [
      /^\w+([\.-]?\w+)*@\w+([\.-]?\w+)*(\.\w{2,3})+$/,
      'Please add a valid email'
    ],
    lowercase: true
  },
  password: {
    type: String,
    required: [true, 'Please add a password'],
    minlength: 6,
    select: false
  },
  role: {
    type: String,
    enum: ['student', 'teacher', 'admin'],
    default: 'student'
  },
  studyHours: {
    type: String,
    enum: ['night_owl', 'early_bird', 'flexible'],
    default: 'flexible'
  },
  studyVibe: {
    type: String,
    enum: ['silent', 'collaborative', 'casual'],
    default: 'casual'
  },
  skillGoals: {
    type: String,
    enum: ['exams', 'projects', 'career'],
    default: 'career'
  },
  subjects: {
    type: [String],
    default: []
  },
  socialStyle: {
    type: String,
    enum: ['business', 'friendly', 'flirty'],
    default: 'friendly'
  },
  bio: {
    type: String,
    default: ''
  },
  hasVibeQuiz: {
    type: Boolean,
    default: false
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

// Encrypt password using bcrypt
UserSchema.pre('save', async function (next) {
  if (!this.isModified('password')) {
    next();
  }
  const salt = await bcrypt.genSalt(10);
  this.password = await bcrypt.hash(this.password, salt);
});

// Match user entered password to hashed password in database
UserSchema.methods.matchPassword = async function (enteredPassword) {
  return await bcrypt.compare(enteredPassword, this.password);
};

const RealUserModel = mongoose.model('User', UserSchema);

// Export Proxy to switch dynamically between real and mock models
module.exports = new Proxy(RealUserModel, {
  get: function(target, prop) {
    if (global.useMockDB) {
      return mockMongoose.User[prop];
    }
    return target[prop];
  },
  construct: function(target, args) {
    if (global.useMockDB) {
      // In mock mode, creation is handled via MockUser.create,
      // but if a route attempts "new User(body)", return body for simple mocking.
      return args[0];
    }
    return new target(...args);
  }
});
