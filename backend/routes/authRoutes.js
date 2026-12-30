const express = require('express');
const router = express.Router();
const { register, login, getMe } = require('../controllers/authController');
const { protect } = require('../middleware/authMiddleware');
const { authLimiter } = require('../middleware/rateLimiter');
const { validateRegister, validateLogin } = require('../middleware/validator');

// POST /api/auth/register — Rate limited + validated
router.post('/register', authLimiter, validateRegister, register);

// POST /api/auth/login — Rate limited + validated
router.post('/login', authLimiter, validateLogin, login);

// GET /api/auth/me — Verify current session token
router.get('/me', protect, getMe);

module.exports = router;
