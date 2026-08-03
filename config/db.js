const mongoose = require('mongoose');

let isConnected = false;

const connectDB = async () => {
  if (isConnected || mongoose.connection.readyState >= 1) {
    isConnected = true;
    return;
  }

  try {
    const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/teaching_hub';
    const conn = await mongoose.connect(mongoUri, {
      serverSelectionTimeoutMS: 5000
    });
    isConnected = true;
    global.useMockDB = false;
    console.log(`MongoDB Connected: ${conn.connection.host}`);
  } catch (error) {
    console.log(`\n⚠️  MongoDB connection error: ${error.message}`);
    console.log(`⚠️  SYSTEM WILL RUN IN LOCAL IN-MEMORY MOCK DATABASE MODE.\n`);
    global.useMockDB = true;
  }
};

module.exports = connectDB;
