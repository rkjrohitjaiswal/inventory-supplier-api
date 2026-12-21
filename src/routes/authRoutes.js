const express = require('express');
const { rateLimit } = require('express-rate-limit');
const authController = require('../controllers/authController');
const authenticate = require('../middleware/authenticate');
const { register, login } = require('../validators/authValidator');

const router = express.Router();
const authLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: 'draft-8', legacyHeaders: false, message: { success: false, message: 'Too many authentication attempts. Please try again later.' } });
router.post('/register', authLimiter, register, authController.register);
router.post('/login', authLimiter, login, authController.login);
router.get('/me', authenticate, authController.me);
module.exports = router;
