const mongoose = require('mongoose');
const mockMongoose = require('../config/mockMongoose');

const PaymentSchema = new mongoose.Schema({
  student: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true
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
  method: {
    type: String,
    enum: ['bkash', 'nagad', 'rocket', 'stripe', 'paypal', 'razorpay', 'mollie', 'flutterwave', 'paystack', 'applepay', 'googlepay'],
    required: true
  },
  transactionId: {
    type: String,
    required: [true, 'Transaction ID is required'],
    trim: true
  },
  amount: {
    type: Number,
    required: true
  },
  status: {
    type: String,
    enum: ['pending', 'verified', 'rejected'],
    default: 'pending'
  },
  note: {
    type: String,
    default: ''
  },
  createdAt: {
    type: Date,
    default: Date.now
  }
});

const RealPaymentModel = mongoose.model('Payment', PaymentSchema);

module.exports = new Proxy(RealPaymentModel, {
  get: function(target, prop) {
    if (global.useMockDB) {
      return mockMongoose.Payment[prop];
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
