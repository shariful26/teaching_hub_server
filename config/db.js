const mongoose = require('mongoose');

const connectDB = async () => {
  try {
    // Configure mongoose to timeout quickly if database is down (default is 30s, we set to 2.5s)
    const conn = await mongoose.connect(process.env.MONGO_URI || 'mongodb://localhost:27017/teaching_hub', {
      serverSelectionTimeoutMS: 2500
    });
    console.log(`MongoDB Connected: ${conn.connection.host}`);
    global.useMockDB = false;
  } catch (error) {
    console.log(`\n⚠️  MongoDB connection refused at ${process.env.MONGO_URI || 'mongodb://localhost:27017/teaching_hub'}`);
    console.log(`⚠️  SYSTEM WILL RUN IN LOCAL IN-MEMORY MOCK DATABASE MODE.`);
    console.log(`⚠️  You can fully register accounts, create courses, upload videos, and complete exams.\n`);
    global.useMockDB = true;
  }
};

module.exports = connectDB;
