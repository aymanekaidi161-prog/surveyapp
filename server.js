const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
require('dotenv').config();

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// MongoDB Connection
mongoose.connect(process.env.MONGODB_URI || 'mongodb://localhost:27017/surveyapp', {
  useNewUrlParser: true,
  useUnifiedTopology: true,
});

const db = mongoose.connection;
db.on('error', console.error.bind(console, 'connection error:'));
db.once('open', () => {
  console.log('Connected to MongoDB');
});

// Schemas
const UserSchema = new mongoose.Schema({
  username: { type: String, unique: true, required: true },
  email: { type: String, unique: true, required: true },
  password: { type: String, required: true },
  isAdmin: { type: Boolean, default: false },
  createdAt: { type: Date, default: Date.now }
});

const QuestionSchema = new mongoose.Schema({
  text: { type: String, required: true },
  type: { type: String, default: 'checkbox' },
  options: [{ type: String }],
  required: { type: Boolean, default: false },
  order: { type: Number, default: 0 }
});

const SurveySchema = new mongoose.Schema({
  title: { type: String, required: true, default: 'School Survey' },
  description: { type: String, default: 'Please complete this survey' },
  questions: [QuestionSchema],
  createdAt: { type: Date, default: Date.now },
  updatedAt: { type: Date, default: Date.now }
});

const ResponseSchema = new mongoose.Schema({
  userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  surveyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Survey' },
  answers: [{
    questionId: String,
    answer: [String]
  }],
  submittedAt: { type: Date, default: Date.now }
});

const User = mongoose.model('User', UserSchema);
const Survey = mongoose.model('Survey', SurveySchema);
const Response = mongoose.model('Response', ResponseSchema);

// Authentication middleware
const authenticate = async (req, res, next) => {
  try {
    const token = req.header('Authorization')?.replace('Bearer ', '');
    if (!token) throw new Error();

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    const user = await User.findById(decoded.userId);
    
    if (!user) throw new Error();
    
    req.user = user;
    req.token = token;
    next();
  } catch (error) {
    res.status(401).json({ error: 'Please authenticate' });
  }
};

// Initialize default survey if none exists
const initializeSurvey = async () => {
  const surveyCount = await Survey.countDocuments();
  if (surveyCount === 0) {
    const defaultSurvey = new Survey({
      title: 'School Feedback Survey',
      description: 'Please provide your feedback about the course',
      questions: [
        {
          text: 'How satisfied are you with the course content?',
          type: 'checkbox',
          options: ['Very Satisfied', 'Satisfied', 'Neutral', 'Dissatisfied', 'Very Dissatisfied'],
          required: true,
          order: 0
        },
        {
          text: 'Which topics did you find most useful?',
          type: 'checkbox',
          options: ['HTML/CSS', 'JavaScript', 'React', 'Node.js', 'MongoDB', 'Git'],
          required: false,
          order: 1
        }
      ]
    });
    await defaultSurvey.save();
    console.log('Default survey created');
  }
};

// Routes

// 1. Auth Routes
app.post('/api/register', async (req, res) => {
  try {
    const { username, email, password } = req.body;
    
    // Hash password
    const hashedPassword = await bcrypt.hash(password, 10);
    
    // Check if first user is admin
    const userCount = await User.countDocuments();
    const isAdmin = userCount === 0;
    
    const user = new User({
      username,
      email,
      password: hashedPassword,
      isAdmin
    });
    
    await user.save();
    
    // Generate token
    const token = jwt.sign(
      { userId: user._id, isAdmin: user.isAdmin },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.status(201).json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        isAdmin: user.isAdmin
      },
      token
    });
  } catch (error) {
    if (error.code === 11000) {
      return res.status(400).json({ error: 'Username or email already exists' });
    }
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    
    const user = await User.findOne({ email });
    if (!user) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    const isValidPassword = await bcrypt.compare(password, user.password);
    if (!isValidPassword) {
      return res.status(400).json({ error: 'Invalid credentials' });
    }
    
    // Generate token
    const token = jwt.sign(
      { userId: user._id, isAdmin: user.isAdmin },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );
    
    res.json({
      user: {
        id: user._id,
        username: user.username,
        email: user.email,
        isAdmin: user.isAdmin
      },
      token
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 2. Survey Routes
app.get('/api/survey', async (req, res) => {
  try {
    let survey = await Survey.findOne().sort({ createdAt: -1 });
    
    if (!survey) {
      await initializeSurvey();
      survey = await Survey.findOne().sort({ createdAt: -1 });
    }
    
    res.json(survey);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.put('/api/survey/:id', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const survey = await Survey.findByIdAndUpdate(
      req.params.id,
      { ...req.body, updatedAt: Date.now() },
      { new: true }
    );
    res.json(survey);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 3. Question Routes
app.post('/api/questions', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const survey = await Survey.findOne().sort({ createdAt: -1 });
    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }
    
    const newQuestion = {
      text: req.body.text,
      type: req.body.type || 'checkbox',
      options: req.body.options || [],
      required: req.body.required || false,
      order: survey.questions.length
    };
    
    survey.questions.push(newQuestion);
    survey.updatedAt = Date.now();
    await survey.save();
    
    res.status(201).json(newQuestion);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/questions/:questionId', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const survey = await Survey.findOne().sort({ createdAt: -1 });
    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }
    
    survey.questions = survey.questions.filter(
      (q, index) => index !== parseInt(req.params.questionId)
    );
    survey.updatedAt = Date.now();
    await survey.save();
    
    res.json({ message: 'Question deleted' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 4. Response Routes
app.post('/api/responses', authenticate, async (req, res) => {
  try {
    const survey = await Survey.findOne().sort({ createdAt: -1 });
    if (!survey) {
      return res.status(404).json({ error: 'Survey not found' });
    }
    
    // Check if user already submitted
    const existingResponse = await Response.findOne({
      userId: req.user._id,
      surveyId: survey._id
    });
    
    if (existingResponse) {
      return res.status(400).json({ error: 'You have already submitted this survey' });
    }
    
    const response = new Response({
      userId: req.user._id,
      surveyId: survey._id,
      answers: req.body.answers
    });
    
    await response.save();
    res.status(201).json(response);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/responses', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const responses = await Response.find()
      .populate('userId', 'username email')
      .populate('surveyId', 'title')
      .sort({ submittedAt: -1 });
    
    res.json(responses);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 5. User Routes
app.get('/api/users', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const users = await User.find({}, 'username email isAdmin createdAt');
    res.json(users);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// 6. Admin Management Routes
app.post('/api/admin/change-password', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const { currentPassword, newPassword } = req.body;
    
    // Verify current password
    const user = await User.findById(req.user._id);
    const isValidPassword = await bcrypt.compare(currentPassword, user.password);
    if (!isValidPassword) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    
    // Hash new password
    const hashedPassword = await bcrypt.hash(newPassword, 10);
    user.password = hashedPassword;
    await user.save();
    
    res.json({ 
      message: 'Password changed successfully',
      username: user.username
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post('/api/admin/transfer', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const { newAdminEmail, currentPassword } = req.body;
    
    // Verify current password
    const currentUser = await User.findById(req.user._id);
    const isValidPassword = await bcrypt.compare(currentPassword, currentUser.password);
    if (!isValidPassword) {
      return res.status(400).json({ error: 'Current password is incorrect' });
    }
    
    // Find new admin user
    const newAdmin = await User.findOne({ email: newAdminEmail });
    if (!newAdmin) {
      return res.status(404).json({ error: 'User not found' });
    }
    
    if (newAdmin._id.toString() === req.user._id.toString()) {
      return res.status(400).json({ error: 'You are already admin' });
    }
    
    // Transfer admin rights
    currentUser.isAdmin = false;
    newAdmin.isAdmin = true;
    
    await currentUser.save();
    await newAdmin.save();
    
    res.json({ 
      message: 'Admin transferred successfully',
      newAdmin: newAdmin.username,
      currentUser: currentUser.username
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// 7. Reset Routes
app.delete('/api/reset/all', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    // Delete all data
    await User.deleteMany({});
    await Survey.deleteMany({});
    await Response.deleteMany({});
    
    // Create new default survey
    const defaultSurvey = new Survey({
      title: 'School Feedback Survey',
      description: 'Please provide your feedback about the course',
      questions: [
        {
          text: 'How satisfied are you with the course?',
          type: 'checkbox',
          options: ['Very Satisfied', 'Satisfied', 'Neutral', 'Dissatisfied'],
          required: true,
          order: 0
        }
      ]
    });
    await defaultSurvey.save();
    
    res.json({ 
      message: 'All data reset successfully. First user to register will be admin.',
      defaultSurvey: defaultSurvey.title
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/reset/responses', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    await Response.deleteMany({});
    
    res.json({ 
      message: 'All survey responses deleted',
      count: 0
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/reset/questions', authenticate, async (req, res) => {
  try {
    if (!req.user.isAdmin) {
      return res.status(403).json({ error: 'Admin access required' });
    }
    
    const survey = await Survey.findOne().sort({ createdAt: -1 });
    if (survey) {
      survey.questions = [
        {
          text: 'How satisfied are you with the course?',
          type: 'checkbox',
          options: ['Very Satisfied', 'Satisfied', 'Neutral', 'Dissatisfied'],
          required: true,
          order: 0
        }
      ];
      survey.updatedAt = Date.now();
      await survey.save();
    }
    
    res.json({ 
      message: 'Survey questions reset to default',
      questions: survey ? survey.questions.length : 0
    });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'OK', timestamp: new Date() });
});

// Initialize on start
db.once('open', async () => {
  await initializeSurvey();
  
  const PORT = process.env.PORT || 5000;
  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
    console.log(`API available at http://localhost:${PORT}/api`);
  });
});