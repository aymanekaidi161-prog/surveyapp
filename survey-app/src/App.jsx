import { useState, useEffect } from 'react';

function App() {
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isAdmin, setIsAdmin] = useState(false);
  const [showRegister, setShowRegister] = useState(false);
  const [survey, setSurvey] = useState(null);
  const [responses, setResponses] = useState([]);
  const [users, setUsers] = useState([]);
  const [currentUser, setCurrentUser] = useState(null);
  const [loading, setLoading] = useState(true);
  
  // For adding new question
  const [newQuestion, setNewQuestion] = useState({
    text: '',
    options: '',
    type: 'checkbox'
  });
  
  // For survey answers
  const [answers, setAnswers] = useState({});

// This ensures that even if the Env Var fails, it tries to hit the /api route
const API_URL = import.meta.env.VITE_API_URL ? `${import.meta.env.VITE_API_URL}/api` : 'http://localhost:8080/api';

  // Check if user is logged in on load
  useEffect(() => {
    const token = localStorage.getItem('token');
    const userData = localStorage.getItem('user');
    
    if (token && userData) {
      setCurrentUser(JSON.parse(userData));
      setIsLoggedIn(true);
      setIsAdmin(JSON.parse(userData).isAdmin);
    }
    
    fetchSurvey();
  }, []);

  // Fetch survey from backend
  const fetchSurvey = async () => {
    try {
      const response = await fetch(`${API_URL}/survey`);
      if (response.ok) {
        const data = await response.json();
        setSurvey(data);
        
        // Initialize answers object
        const initialAnswers = {};
        if (data.questions) {
          data.questions.forEach((q, index) => {
            initialAnswers[index] = [];
          });
          setAnswers(initialAnswers);
        }
      }
    } catch (error) {
      console.error('Error fetching survey:', error);
    } finally {
      setLoading(false);
    }
  };

  // Fetch responses (admin only)
  const fetchResponses = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/responses`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setResponses(data);
      }
    } catch (error) {
      console.error('Error fetching responses:', error);
    }
  };

  // Fetch users (admin only)
  const fetchUsers = async () => {
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/users`, {
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(data);
      }
    } catch (error) {
      console.error('Error fetching users:', error);
    }
  };

  // Handle login
  const handleLogin = async (email, password) => {
    try {
      const response = await fetch(`${API_URL}/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        setCurrentUser(data.user);
        setIsLoggedIn(true);
        setIsAdmin(data.user.isAdmin);
        fetchSurvey();
        return true;
      } else {
        alert(data.error || 'Login failed');
        return false;
      }
    } catch (error) {
      alert('Login error: ' + error.message);
      return false;
    }
  };

  // Handle registration
  const handleRegister = async (username, email, password) => {
    try {
      const response = await fetch(`${API_URL}/register`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, email, password })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));
        setCurrentUser(data.user);
        setIsLoggedIn(true);
        setIsAdmin(data.user.isAdmin);
        fetchSurvey();
        return true;
      } else {
        alert(data.error || 'Registration failed');
        return false;
      }
    } catch (error) {
      alert('Registration error: ' + error.message);
      return false;
    }
  };

  // Handle logout
  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setCurrentUser(null);
    setIsLoggedIn(false);
    setIsAdmin(false);
    setSurvey(null);
    setResponses([]);
    setUsers([]);
  };

  // Add new question (admin only)
  const addQuestion = async () => {
    if (!newQuestion.text.trim()) {
      alert('Please enter question text');
      return;
    }
    
    const options = newQuestion.options
      .split('\n')
      .filter(opt => opt.trim())
      .map(opt => opt.trim());
    
    if (options.length === 0) {
      alert('Please enter at least one option');
      return;
    }
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/questions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          text: newQuestion.text,
          type: newQuestion.type,
          options: options
        })
      });
      
      if (response.ok) {
        await fetchSurvey(); // Refresh survey
        setNewQuestion({ text: '', options: '', type: 'checkbox' });
        alert('Question added successfully!');
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to add question');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  // Delete question (admin only)
  const deleteQuestion = async (index) => {
    if (!confirm('Are you sure you want to delete this question?')) return;
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/questions/${index}`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      if (response.ok) {
        await fetchSurvey(); // Refresh survey
        alert('Question deleted!');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  // Handle checkbox change in survey
  const handleCheckboxChange = (questionIndex, option) => {
    setAnswers(prev => {
      const currentAnswers = prev[questionIndex] || [];
      const newAnswers = currentAnswers.includes(option)
        ? currentAnswers.filter(a => a !== option)
        : [...currentAnswers, option];
      
      return {
        ...prev,
        [questionIndex]: newAnswers
      };
    });
  };

  // Submit survey responses
  const submitSurvey = async () => {
    // Validate all required questions are answered
    if (survey?.questions) {
      for (let i = 0; i < survey.questions.length; i++) {
        if (survey.questions[i].required && (!answers[i] || answers[i].length === 0)) {
          alert(`Please answer question ${i + 1}: ${survey.questions[i].text}`);
          return;
        }
      }
    }
    
    try {
      const token = localStorage.getItem('token');
      const formattedAnswers = Object.entries(answers).map(([index, answer]) => ({
        questionId: index,
        answer: Array.isArray(answer) ? answer : [answer]
      }));
      
      const response = await fetch(`${API_URL}/responses`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          answers: formattedAnswers
        })
      });
      
      if (response.ok) {
        alert('Survey submitted successfully! Thank you for your feedback.');
        // Reset answers
        const resetAnswers = {};
        survey.questions.forEach((_, index) => {
          resetAnswers[index] = [];
        });
        setAnswers(resetAnswers);
      } else {
        const data = await response.json();
        alert(data.error || 'Failed to submit survey');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  // Reset all data
  const resetAllData = async () => {
    if (!confirm('⚠️ WARNING: This will delete ALL users, questions, and responses. Are you sure?')) return;
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/reset/all`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      const data = await response.json();
      
      if (response.ok) {
        alert(data.message + ' You will be logged out.');
        handleLogout();
      } else {
        alert(data.error || 'Failed to reset data');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  // Reset survey responses only
  const resetResponses = async () => {
    if (!confirm('Delete ALL survey responses?')) return;
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/reset/responses`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      const data = await response.json();
      
      if (response.ok) {
        alert(data.message);
        setResponses([]);
      } else {
        alert(data.error || 'Failed to reset responses');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  // Reset questions only
  const resetQuestions = async () => {
    if (!confirm('Reset all questions to default?')) return;
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/reset/questions`, {
        method: 'DELETE',
        headers: {
          'Authorization': `Bearer ${token}`
        }
      });
      
      const data = await response.json();
      
      if (response.ok) {
        alert(data.message);
        fetchSurvey();
      } else {
        alert(data.error || 'Failed to reset questions');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  // Change admin password
  const changeAdminPassword = async () => {
    const currentPassword = document.getElementById('currentPassword')?.value;
    const newPassword = document.getElementById('newPassword')?.value;
    const confirmPassword = document.getElementById('confirmNewPassword')?.value;
    
    if (!currentPassword || !newPassword || !confirmPassword) {
      alert('Please fill all password fields');
      return;
    }
    
    if (newPassword !== confirmPassword) {
      alert('New passwords do not match');
      return;
    }
    
    if (newPassword.length < 6) {
      alert('Password must be at least 6 characters');
      return;
    }
    
    if (!confirm('Are you sure you want to change your password?')) return;
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/admin/change-password`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ currentPassword, newPassword })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        alert('Password changed successfully! Please login again.');
        handleLogout();
      } else {
        alert(data.error || 'Failed to change password');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  // Transfer admin to another user
  const transferAdmin = async () => {
    const email = document.getElementById('newAdminEmail')?.value;
    const password = document.getElementById('transferPassword')?.value;
    
    if (!email || !password) {
      alert('Please fill all fields');
      return;
    }
    
    if (!confirm('⚠️ WARNING: You will lose admin access. Are you sure?')) return;
    
    try {
      const token = localStorage.getItem('token');
      const response = await fetch(`${API_URL}/admin/transfer`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ newAdminEmail: email, currentPassword: password })
      });
      
      const data = await response.json();
      
      if (response.ok) {
        alert(`Admin transferred to ${data.newAdmin}. You will be logged out.`);
        handleLogout();
      } else {
        alert(data.error || 'Failed to transfer admin');
      }
    } catch (error) {
      alert('Error: ' + error.message);
    }
  };

  // Loading state
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  // Login/Register page
  if (!isLoggedIn) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-blue-50 to-gray-100 flex items-center justify-center p-4">
        <div className="bg-white p-8 rounded-xl shadow-lg w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-bold text-gray-800">📝 School Survey</h1>
            <p className="text-gray-600 mt-2">Course Feedback System</p>
          </div>
          
          <h2 className="text-2xl font-bold mb-6 text-center">
            {showRegister ? "Create Account" : "Login"}
          </h2>
          
          <form onSubmit={(e) => {
            e.preventDefault();
            const formData = new FormData(e.target);
            
            if (showRegister) {
              const username = formData.get('username');
              const email = formData.get('email');
              const password = formData.get('password');
              const confirmPassword = formData.get('confirmPassword');
              
              if (password !== confirmPassword) {
                alert('Passwords do not match!');
                return;
              }
              
              handleRegister(username, email, password);
            } else {
              const email = formData.get('email');
              const password = formData.get('password');
              handleLogin(email, password);
            }
          }}>
            {showRegister && (
              <div className="mb-4">
                <label className="block text-gray-700 mb-2">Username</label>
                <input
                  type="text"
                  name="username"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="Enter username"
                  required
                />
              </div>
            )}
            
            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Email</label>
              <input
                type="email"
                name="email"
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="student@school.com"
                required
              />
            </div>
            
            <div className="mb-4">
              <label className="block text-gray-700 mb-2">Password</label>
              <input
                type="password"
                name="password"
                className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                placeholder="••••••••"
                required
              />
            </div>
            
            {showRegister && (
              <div className="mb-6">
                <label className="block text-gray-700 mb-2">Confirm Password</label>
                <input
                  type="password"
                  name="confirmPassword"
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  placeholder="••••••••"
                  required
                />
              </div>
            )}
            
            <button
              type="submit"
              className="w-full bg-blue-600 text-white p-3 rounded-lg hover:bg-blue-700 font-bold mb-4"
            >
              {showRegister ? "Register" : "Login"}
            </button>
            
            <button
              type="button"
              onClick={() => setShowRegister(!showRegister)}
              className="w-full text-blue-600 hover:text-blue-800 font-medium"
            >
              {showRegister ? "Already have an account? Login" : "Need an account? Register"}
            </button>
            
            <div className="mt-6 p-4 bg-gray-50 rounded-lg">
              <p className="text-sm text-gray-600 font-medium mb-2">Note:</p>
              <p className="text-sm text-gray-500">First registered user becomes Admin</p>
              <p className="text-sm text-gray-500">Subsequent users are Students</p>
            </div>
          </form>
        </div>
      </div>
    );
  }

  // Admin Dashboard
  if (isAdmin) {
    return (
      <div className="min-h-screen bg-gray-100 p-4">
        <div className="max-w-6xl mx-auto">
          {/* Header */}
          <div className="bg-white p-6 rounded-xl shadow mb-6">
            <div className="flex justify-between items-center">
              <div>
                <h1 className="text-2xl font-bold text-gray-800">Admin Dashboard 👑</h1>
                <p className="text-gray-600">Welcome, {currentUser.username}</p>
              </div>
              <button
                onClick={handleLogout}
                className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 font-medium"
              >
                Logout
              </button>
            </div>
          </div>

          <div className="grid lg:grid-cols-2 gap-6">
            {/* Add Question Form */}
            <div className="bg-white p-6 rounded-xl shadow">
              <h2 className="text-xl font-bold mb-4">Add New Question</h2>
              
              <div className="space-y-4">
                <div>
                  <label className="block text-gray-700 mb-2">Question Text</label>
                  <textarea
                    value={newQuestion.text}
                    onChange={(e) => setNewQuestion({...newQuestion, text: e.target.value})}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="Enter your question here..."
                    rows="3"
                  />
                </div>
                
                <div>
                  <label className="block text-gray-700 mb-2">Options (one per line)</label>
                  <textarea
                    value={newQuestion.options}
                    onChange={(e) => setNewQuestion({...newQuestion, options: e.target.value})}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    placeholder="Option 1&#10;Option 2&#10;Option 3"
                    rows="4"
                  />
                </div>
                
                <button
                  onClick={addQuestion}
                  className="w-full bg-green-600 text-white p-3 rounded-lg hover:bg-green-700 font-bold"
                >
                  + Add Question
                </button>
              </div>
            </div>

            {/* Current Questions */}
            <div className="bg-white p-6 rounded-xl shadow">
              <h2 className="text-xl font-bold mb-4">Survey Questions</h2>
              
              {survey?.questions?.length > 0 ? (
                <div className="space-y-4 max-h-96 overflow-y-auto">
                  {survey.questions.map((question, index) => (
                    <div key={index} className="border border-gray-200 rounded-lg p-4">
                      <div className="flex justify-between items-start mb-3">
                        <h3 className="font-bold">
                          Q{index + 1}: {question.text}
                          {question.required && <span className="text-red-500 ml-1">*</span>}
                        </h3>
                        <button
                          onClick={() => deleteQuestion(index)}
                          className="text-red-600 hover:text-red-800 font-bold"
                        >
                          ✕ Delete
                        </button>
                      </div>
                      <div className="ml-4">
                        {question.options.map((option, optIndex) => (
                          <div key={optIndex} className="flex items-center mb-1">
                            <input type="checkbox" className="mr-2" disabled />
                            <span>{option}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-600 text-center py-8">No questions yet.</p>
              )}
            </div>
          </div>

          {/* View Data */}
          <div className="mt-6 grid lg:grid-cols-2 gap-6">
            {/* Responses */}
            <div className="bg-white p-6 rounded-xl shadow">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Survey Responses</h2>
                <div className="flex space-x-2">
                  <button
                    onClick={fetchResponses}
                    className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm"
                  >
                    Load Responses
                  </button>
                  <button
                    onClick={resetResponses}
                    className="bg-red-600 text-white px-4 py-2 rounded-lg hover:bg-red-700 text-sm"
                  >
                    Reset Responses
                  </button>
                </div>
              </div>
              
              {responses.length > 0 ? (
                <div className="space-y-4 max-h-96 overflow-y-auto">
                  {responses.map((response, index) => (
                    <div key={index} className="border border-gray-200 rounded-lg p-4">
                      <div className="font-bold text-blue-600 mb-2">
                        {response.userId?.username || 'Unknown'} - 
                        {new Date(response.submittedAt).toLocaleString()}
                      </div>
                      <div className="space-y-2 text-sm">
                        {response.answers.map((answer, ansIndex) => (
                          <div key={ansIndex}>
                            <span className="font-medium">Answer {ansIndex + 1}:</span>{' '}
                            {answer.answer.join(', ')}
                          </div>
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <p className="text-gray-600 text-center py-8">
                  Click "Load Responses" to view submissions
                </p>
              )}
            </div>

            {/* Users */}
            <div className="bg-white p-6 rounded-xl shadow">
              <div className="flex justify-between items-center mb-4">
                <h2 className="text-xl font-bold">Registered Users</h2>
                <button
                  onClick={fetchUsers}
                  className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 text-sm"
                >
                  Load Users
                </button>
              </div>
              
              {users.length > 0 ? (
                <div className="overflow-x-auto">
                  <table className="w-full">
                    <thead className="bg-gray-50">
                      <tr>
                        <th className="p-3 text-left">Username</th>
                        <th className="p-3 text-left">Email</th>
                        <th className="p-3 text-left">Role</th>
                        <th className="p-3 text-left">Joined</th>
                      </tr>
                    </thead>
                    <tbody>
                      {users.map(user => (
                        <tr key={user._id} className="border-b hover:bg-gray-50">
                          <td className="p-3">{user.username}</td>
                          <td className="p-3">{user.email}</td>
                          <td className="p-3">
                            <span className={`px-3 py-1 rounded-full text-sm font-medium ${
                              user.isAdmin ? 'bg-red-100 text-red-800' : 'bg-blue-100 text-blue-800'
                            }`}>
                              {user.isAdmin ? 'Admin' : 'Student'}
                            </span>
                          </td>
                          <td className="p-3 text-sm text-gray-600">
                            {new Date(user.createdAt).toLocaleDateString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="text-gray-600 text-center py-8">
                  Click "Load Users" to view registered users
                </p>
              )}
            </div>
          </div>

          {/* Admin Management Section */}
          <div className="mt-8 bg-white p-6 rounded-xl shadow border border-yellow-200">
            <h2 className="text-xl font-bold mb-4 text-red-600">⚠️ Admin Management</h2>
            
            <div className="grid md:grid-cols-2 gap-6">
              
              {/* Change Admin Password */}
              <div className="p-4 border border-gray-200 rounded-lg">
                <h3 className="font-bold mb-3">Change Admin Password</h3>
                <div className="space-y-3">
                  <input
                    type="password"
                    id="currentPassword"
                    placeholder="Current Password"
                    className="w-full p-2 border rounded"
                  />
                  <input
                    type="password"
                    id="newPassword"
                    placeholder="New Password"
                    className="w-full p-2 border rounded"
                  />
                  <input
                    type="password"
                    id="confirmNewPassword"
                    placeholder="Confirm New Password"
                    className="w-full p-2 border rounded"
                  />
                  <button
                    onClick={changeAdminPassword}
                    className="w-full bg-blue-600 text-white p-2 rounded hover:bg-blue-700"
                  >
                    Change Password
                  </button>
                </div>
              </div>
              
              {/* Transfer Admin */}
              <div className="p-4 border border-gray-200 rounded-lg">
                <h3 className="font-bold mb-3">Transfer Admin to Another User</h3>
                <div className="space-y-3">
                  <input
                    type="email"
                    id="newAdminEmail"
                    placeholder="User's Email"
                    className="w-full p-2 border rounded"
                  />
                  <input
                    type="password"
                    id="transferPassword"
                    placeholder="Your Password (for verification)"
                    className="w-full p-2 border rounded"
                  />
                  <button
                    onClick={transferAdmin}
                    className="w-full bg-purple-600 text-white p-2 rounded hover:bg-purple-700"
                  >
                    Transfer Admin
                  </button>
                </div>
              </div>
              
              {/* Reset Actions */}
              <div className="p-4 border border-gray-200 rounded-lg">
                <h3 className="font-bold mb-3 text-red-600">Reset Survey Data</h3>
                <div className="space-y-2">
                  <button
                    onClick={resetQuestions}
                    className="w-full bg-yellow-600 text-white p-2 rounded hover:bg-yellow-700"
                  >
                    Reset Questions Only
                  </button>
                  <button
                    onClick={resetResponses}
                    className="w-full bg-orange-600 text-white p-2 rounded hover:bg-orange-700"
                  >
                    Reset Responses Only
                  </button>
                  <button
                    onClick={resetAllData}
                    className="w-full bg-red-600 text-white p-2 rounded hover:bg-red-700 font-bold"
                  >
                    ⚠️ RESET EVERYTHING
                  </button>
                  <p className="text-xs text-gray-500 mt-2">
                    Warning: "Reset Everything" will delete all users, questions, and responses.
                    First user to register will become admin.
                  </p>
                </div>
              </div>
              
              {/* Info Panel */}
              <div className="p-4 border border-gray-200 rounded-lg bg-blue-50">
                <h3 className="font-bold mb-3">Admin Information</h3>
                <div className="space-y-2">
                  <p><strong>Current Admin:</strong> {currentUser.username}</p>
                  <p><strong>Email:</strong> {currentUser.email}</p>
                  <p><strong>Registered:</strong> {new Date(currentUser.createdAt).toLocaleDateString()}</p>
                  <div className="mt-4 p-3 bg-yellow-100 rounded">
                    <p className="text-sm font-medium">⚠️ Important Notes:</p>
                    <ul className="text-xs mt-1 space-y-1">
                      <li>• First registered user is always Admin</li>
                      <li>• You can transfer admin to another user</li>
                      <li>• Reset Everything clears ALL data</li>
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Student Survey Page
  return (
    <div className="min-h-screen bg-gray-100 p-4">
      <div className="max-w-3xl mx-auto">
        {/* Header */}
        <div className="bg-white p-6 rounded-xl shadow mb-6">
          <div className="flex justify-between items-center">
            <div>
              <h1 className="text-2xl font-bold text-gray-800">Student Survey</h1>
              <p className="text-gray-600">Welcome, {currentUser.username} 👋</p>
            </div>
            <button
              onClick={handleLogout}
              className="bg-red-600 text-white px-6 py-2 rounded-lg hover:bg-red-700 font-medium"
            >
              Logout
            </button>
          </div>
        </div>

        {/* Survey */}
        <div className="bg-white p-6 rounded-xl shadow">
          <h2 className="text-2xl font-bold mb-2">{survey?.title || 'School Survey'}</h2>
          <p className="text-gray-600 mb-6">{survey?.description || ''}</p>
          
          {survey?.questions?.length > 0 ? (
            <div className="space-y-8">
              {survey.questions.map((question, qIndex) => (
                <div key={qIndex} className="p-6 border border-gray-200 rounded-lg">
                  <h3 className="text-lg font-bold mb-4">
                    Q{qIndex + 1}: {question.text}
                    {question.required && <span className="text-red-500 ml-1">*</span>}
                  </h3>
                  <div className="space-y-3 ml-4">
                    {question.options.map((option, oIndex) => (
                      <label key={oIndex} className="flex items-center p-3 border border-gray-200 rounded-lg hover:bg-blue-50 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={(answers[qIndex] || []).includes(option)}
                          onChange={() => handleCheckboxChange(qIndex, option)}
                          className="w-5 h-5 text-blue-600 rounded border-gray-300 focus:ring-blue-500"
                        />
                        <span className="ml-3 font-medium">{option}</span>
                      </label>
                    ))}
                  </div>
                </div>
              ))}
              
              <div className="mt-8">
                <button
                  onClick={submitSurvey}
                  className="w-full bg-green-600 text-white p-4 rounded-lg hover:bg-green-700 font-bold text-lg"
                >
                  Submit Survey
                </button>
                <p className="text-center text-gray-500 mt-3">
                  You can only submit this survey once
                </p>
              </div>
            </div>
          ) : (
            <div className="text-center py-12">
              <div className="text-5xl mb-4">📝</div>
              <h3 className="text-xl font-bold mb-2">No questions available</h3>
              <p className="text-gray-600">The admin hasn't added any questions yet.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default App;