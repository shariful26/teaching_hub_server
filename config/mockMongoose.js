const bcrypt = require('bcryptjs');

// In-memory data stores
const mockDbStore = {
  users: [],
  courses: [],
  exams: [],
  submissions: [],
  payments: [],
  matches: []
};

// Seed mock users with distinct study compatibility vibes
const seedMockUsers = async () => {
  const salt = await bcrypt.genSalt(10);
  const passHash = await bcrypt.hash('password123', salt);
  const adminPassHash = await bcrypt.hash('admin123password', salt);
  
  const mockStudents = [
    {
      _id: 'usr_superadmin',
      name: 'Super Admin',
      email: 'admin@teachinghub.com',
      password: adminPassHash,
      role: 'admin',
      createdAt: new Date()
    },
    {
      _id: 'usr_farhana',
      name: 'Farhana Begum',
      email: 'farhana@example.com',
      password: passHash,
      role: 'teacher',
      createdAt: new Date()
    },
    {
      _id: 'usr_sarah123',
      name: 'Sarah Jenkins',
      email: 'sarah@example.com',
      password: passHash,
      role: 'student',
      studyHours: 'night_owl',
      studyVibe: 'casual',
      skillGoals: 'projects',
      subjects: ['Tech & Coding', 'UI/UX Design'],
      socialStyle: 'friendly',
      bio: 'Fullstack developer student. Love building apps in Node.js & React at 2 AM. Looking for a partner to hack code with!',
      hasVibeQuiz: true,
      createdAt: new Date()
    },
    {
      _id: 'usr_alex456',
      name: 'Alex Chen',
      email: 'alex@example.com',
      password: passHash,
      role: 'student',
      studyHours: 'early_bird',
      studyVibe: 'silent',
      skillGoals: 'exams',
      subjects: ['Tech & Coding', 'Mathematics'],
      socialStyle: 'business',
      bio: 'Computer Science and Mathematics major. Usually studying around 6 AM with zero distractions. Let\'s practice algorithms!',
      hasVibeQuiz: true,
      createdAt: new Date()
    },
    {
      _id: 'usr_elena789',
      name: 'Elena Rostova',
      email: 'elena@example.com',
      password: passHash,
      role: 'student',
      studyHours: 'flexible',
      studyVibe: 'collaborative',
      skillGoals: 'career',
      subjects: ['Language & Arts', 'Tech & Coding'],
      socialStyle: 'flirty',
      bio: 'Hi study buddy! Learning web design to switch careers. I talk a lot and love explaining code concepts. Let\'s vibe! ✨',
      hasVibeQuiz: true,
      createdAt: new Date()
    },
    {
      _id: 'usr_devon012',
      name: 'Devon Miller',
      email: 'devon@example.com',
      password: passHash,
      role: 'student',
      studyHours: 'night_owl',
      studyVibe: 'collaborative',
      skillGoals: 'projects',
      subjects: ['Tech & Coding', 'Science & Math'],
      socialStyle: 'friendly',
      bio: 'Always studying late at night. Looking for someone to chat about tech stack ideas and learn together. Down to match!',
      hasVibeQuiz: true,
      createdAt: new Date()
    },
    {
      _id: 'usr_sofia345',
      name: 'Sofia Martinez',
      email: 'sofia@example.com',
      password: passHash,
      role: 'student',
      studyHours: 'flexible',
      studyVibe: 'casual',
      skillGoals: 'career',
      subjects: ['Language & Arts', 'UI/UX Design'],
      socialStyle: 'flirty',
      bio: 'Learning interface patterns and basic scripting. Let\'s support each other, chat about design, and make studying fun!',
      hasVibeQuiz: true,
      createdAt: new Date()
    }
  ];

  mockDbStore.users.push(...mockStudents);
};

seedMockUsers().catch(console.error);

// Helper: Populate match details
const populateMatch = (match) => {
  if (!match) return null;
  const mObj = { ...match };
  if (mObj.users) {
    mObj.users = mObj.users.map(id => {
      const u = mockDbStore.users.find(usr => usr._id.toString() === id.toString());
      return u ? {
        _id: u._id,
        name: u.name,
        email: u.email,
        role: u.role,
        studyHours: u.studyHours,
        studyVibe: u.studyVibe,
        skillGoals: u.skillGoals,
        subjects: u.subjects,
        socialStyle: u.socialStyle,
        bio: u.bio,
        hasVibeQuiz: u.hasVibeQuiz
      } : id;
    });
  }
  return mObj;
};

// Match Mock Model
const MockMatch = {
  find: (query = {}) => {
    let matches = [...mockDbStore.matches];
    if (query.users) {
      if (query.users.$all) {
        const uids = query.users.$all.map(id => id.toString());
        matches = matches.filter(m => 
          m.users.some(u => u.toString() === uids[0]) &&
          m.users.some(u => u.toString() === uids[1])
        );
      } else {
        // Simple search
        matches = matches.filter(m => m.users.some(u => u.toString() === query.users.toString()));
      }
    }
    const populated = matches.map(m => populateMatch(m));
    return new MockQuery(populated);
  },

  findOne: (query = {}) => {
    let matches = [...mockDbStore.matches];
    if (query.users && query.users.$all) {
      const uids = query.users.$all.map(id => id.toString());
      const match = matches.find(m => 
        m.users.some(u => u.toString() === uids[0]) &&
        m.users.some(u => u.toString() === uids[1])
      );
      if (!match) return new MockQuery(null);
      return new MockQuery(populateMatch(match));
    }
    
    const found = matches.find(m => {
      if (query._id && m._id.toString() !== query._id.toString()) return false;
      return true;
    });
    if (!found) return new MockQuery(null);
    return new MockQuery(populateMatch(found));
  },

  findById: (id) => {
    const match = mockDbStore.matches.find(m => m._id.toString() === id.toString());
    if (!match) return new MockQuery(null);
    
    const matchWithSave = {
      ...populateMatch(match),
      save: async function() {
        const idx = mockDbStore.matches.findIndex(m => m._id.toString() === this._id.toString());
        if (idx !== -1) {
          mockDbStore.matches[idx] = {
            ...mockDbStore.matches[idx],
            status: this.status,
            swipes: this.swipes,
            messages: this.messages
          };
        }
        return this;
      }
    };
    return new MockQuery(matchWithSave);
  },

  create: async (data) => {
    const newMatch = {
      _id: 'mtch_' + Math.random().toString(36).substr(2, 9),
      swipes: [],
      messages: [],
      status: 'pending',
      createdAt: new Date(),
      ...data
    };
    mockDbStore.matches.push(newMatch);
    return populateMatch(newMatch);
  }
};

// Helper: Populate course details
const populateCourse = (course) => {
  if (!course) return null;
  const courseObj = { ...course };
  
  // Populate teacher
  if (courseObj.teacher) {
    const t = mockDbStore.users.find(u => u._id.toString() === courseObj.teacher.toString());
    if (t) {
      courseObj.teacher = { _id: t._id, name: t.name, email: t.email };
    }
  }
  
  // Populate pendingStudents
  if (courseObj.pendingStudents) {
    courseObj.pendingStudents = courseObj.pendingStudents.map(id => {
      const u = mockDbStore.users.find(usr => usr._id.toString() === id.toString());
      return u ? { _id: u._id, name: u.name, email: u.email } : id;
    });
  }

  // Populate enrolledStudents
  if (courseObj.enrolledStudents) {
    courseObj.enrolledStudents = courseObj.enrolledStudents.map(id => {
      const u = mockDbStore.users.find(usr => usr._id.toString() === id.toString());
      return u ? { _id: u._id, name: u.name, email: u.email } : id;
    });
  }

  return courseObj;
};

// Helper: Populate submissions details
const populateSubmission = (sub) => {
  if (!sub) return null;
  const subObj = { ...sub };
  if (subObj.student) {
    const u = mockDbStore.users.find(usr => usr._id.toString() === subObj.student.toString());
    if (u) {
      subObj.student = { _id: u._id, name: u.name, email: u.email };
    }
  }
  return subObj;
};

// Helper: Chainable Mock Query Object
class MockQuery {
  constructor(data) {
    this.data = data;
  }

  populate() {
    // Return same query for chainability
    return this;
  }

  select() {
    return this;
  }

  sort() {
    // Simple sort for submissions by score descending
    if (Array.isArray(this.data)) {
      this.data.sort((a, b) => b.score - a.score);
    }
    return this;
  }

  // Allow returning data directly when resolving promise or via standard methods
  then(onResolve) {
    return Promise.resolve(this.data).then(onResolve);
  }
}

// User Mock Model
const MockUser = {
  findOne: ({ email }) => {
    const user = mockDbStore.users.find(u => u.email === email);
    if (!user) return new MockQuery(null);
    
    // Add matchPassword method to returned user object
    const userObj = {
      ...user,
      matchPassword: async function(enteredPassword) {
        return await bcrypt.compare(enteredPassword, this.password);
      }
    };
    return new MockQuery(userObj);
  },

  findById: (id) => {
    const user = mockDbStore.users.find(u => u._id.toString() === id.toString());
    if (!user) return new MockQuery(null);
    return new MockQuery(user);
  },

  create: async (data) => {
    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(data.password, salt);
    
    const newUser = {
      _id: 'usr_' + Math.random().toString(36).substr(2, 9),
      ...data,
      password: hashedPassword,
      createdAt: new Date()
    };
    mockDbStore.users.push(newUser);
    return newUser;
  }
};

// Course Mock Model
const MockCourse = {
  find: (query = {}) => {
    let courses = [...mockDbStore.courses];
    if (query.teacher) {
      courses = courses.filter(c => c.teacher.toString() === query.teacher.toString());
    } else if (query.enrolledStudents) {
      courses = courses.filter(c => c.enrolledStudents.includes(query.enrolledStudents));
    } else if (query.pendingStudents) {
      courses = courses.filter(c => c.pendingStudents.includes(query.pendingStudents));
    }

    const populated = courses.map(c => populateCourse(c));
    return new MockQuery(populated);
  },

  findById: (id) => {
    const course = mockDbStore.courses.find(c => c._id.toString() === id.toString());
    if (!course) return new MockQuery(null);
    
    const courseWithSave = {
      ...populateCourse(course),
      save: async function() {
        // Sync back to dbStore
        const idx = mockDbStore.courses.findIndex(c => c._id.toString() === this._id.toString());
        if (idx !== -1) {
          // Extract plain fields before saving
          mockDbStore.courses[idx] = {
            _id: this._id,
            title: this.title,
            description: this.description,
            thumbnail: this.thumbnail,
            teacher: this.teacher._id || this.teacher,
            isFree: this.isFree,
            price: this.price,
            bkashNumber: this.bkashNumber || '',
            nagadNumber: this.nagadNumber || '01871126026',
            rocketNumber: this.rocketNumber || '',
            playlist: this.playlist,
            enrolledStudents: this.enrolledStudents.map(s => s._id || s),
            pendingStudents: this.pendingStudents.map(s => s._id || s),
            createdAt: this.createdAt
          };
        }
        return this;
      }
    };
    return new MockQuery(courseWithSave);
  },

  create: async (data) => {
    const newCourse = {
      _id: 'crs_' + Math.random().toString(36).substr(2, 9),
      playlist: [],
      enrolledStudents: [],
      pendingStudents: [],
      bkashNumber: '',
      nagadNumber: '01871126026',
      rocketNumber: '',
      createdAt: new Date(),
      ...data
    };
    mockDbStore.courses.push(newCourse);
    return populateCourse(newCourse);
  },

  findByIdAndDelete: async (id) => {
    const idx = mockDbStore.courses.findIndex(c => c._id.toString() === id.toString());
    if (idx !== -1) mockDbStore.courses.splice(idx, 1);
    return true;
  }
};

// Exam Mock Model
const MockExam = {
  find: (query = {}) => {
    let exams = [...mockDbStore.exams];
    if (query.course) {
      exams = exams.filter(e => e.course.toString() === query.course.toString());
    }
    return new MockQuery(exams);
  },

  findById: (id) => {
    const exam = mockDbStore.exams.find(e => e._id.toString() === id.toString());
    if (!exam) return new MockQuery(null);
    
    // Add populate simulated results
    const examObj = {
      ...exam,
      populate: function() { return this; }
    };
    return new MockQuery(examObj);
  },

  create: async (data) => {
    const newExam = {
      _id: 'exm_' + Math.random().toString(36).substr(2, 9),
      questions: [],
      createdAt: new Date(),
      ...data
    };
    mockDbStore.exams.push(newExam);
    return newExam;
  }
};

// Submission Mock Model
const MockSubmission = {
  find: (query = {}) => {
    let subs = [...mockDbStore.submissions];
    if (query.exam) {
      subs = subs.filter(s => s.exam.toString() === query.exam.toString());
    }
    const populated = subs.map(s => populateSubmission(s));
    return new MockQuery(populated);
  },

  findOne: (query = {}) => {
    const sub = mockDbStore.submissions.find(
      s => s.exam.toString() === query.exam.toString() && s.student.toString() === query.student.toString()
    );
    if (!sub) return new MockQuery(null);
    return new MockQuery(sub);
  },

  create: async (data) => {
    const newSub = {
      _id: 'sub_' + Math.random().toString(36).substr(2, 9),
      submittedAt: new Date(),
      ...data
    };
    mockDbStore.submissions.push(newSub);
    return newSub;
  }
};

// Payment Mock Model
const populatePayment = (pay) => {
  if (!pay) return null;
  const p = { ...pay };
  if (p.student) {
    const u = mockDbStore.users.find(u => u._id.toString() === p.student.toString());
    if (u) p.student = { _id: u._id, name: u.name, email: u.email };
  }
  if (p.course) {
    const c = mockDbStore.courses.find(c => c._id.toString() === p.course.toString());
    if (c) p.course = { _id: c._id, title: c.title, price: c.price };
  }
  if (p.teacher) {
    const t = mockDbStore.users.find(u => u._id.toString() === p.teacher.toString());
    if (t) p.teacher = { _id: t._id, name: t.name, email: t.email };
  }
  return p;
};

const MockPayment = {
  find: (query = {}) => {
    let payments = [...mockDbStore.payments];
    if (query.student) {
      payments = payments.filter(p => p.student.toString() === query.student.toString());
    }
    if (query.teacher) {
      payments = payments.filter(p => p.teacher.toString() === query.teacher.toString());
    }
    if (query.course) {
      payments = payments.filter(p => p.course.toString() === query.course.toString());
    }
    const populated = payments.map(p => populatePayment(p));
    // Return a query-like with sort/populate support
    const q = new MockQuery(populated);
    const originalSort = q.sort.bind(q);
    q.sort = () => {
      q.data.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
      return q;
    };
    return q;
  },

  findOne: (query = {}) => {
    const pay = mockDbStore.payments.find(p => {
      if (query.student && p.student.toString() !== query.student.toString()) return false;
      if (query.course && p.course.toString() !== query.course.toString()) return false;
      if (query._id && p._id.toString() !== query._id.toString()) return false;
      return true;
    });
    if (!pay) return new MockQuery(null);
    return new MockQuery(populatePayment(pay));
  },

  findById: (id) => {
    const pay = mockDbStore.payments.find(p => p._id.toString() === id.toString());
    if (!pay) return new MockQuery(null);
    const payWithSave = {
      ...populatePayment(pay),
      save: async function() {
        const idx = mockDbStore.payments.findIndex(p => p._id.toString() === this._id.toString());
        if (idx !== -1) {
          mockDbStore.payments[idx] = {
            ...mockDbStore.payments[idx],
            status: this.status,
            note: this.note
          };
        }
        return this;
      }
    };
    return new MockQuery(payWithSave);
  },

  create: async (data) => {
    const newPayment = {
      _id: 'pay_' + Math.random().toString(36).substr(2, 9),
      status: 'pending',
      note: '',
      createdAt: new Date(),
      ...data
    };
    mockDbStore.payments.push(newPayment);
    return populatePayment(newPayment);
  }
};

module.exports = {
  User: MockUser,
  Course: MockCourse,
  Exam: MockExam,
  Submission: MockSubmission,
  Payment: MockPayment,
  Match: MockMatch,
  mockDbStore
};
