const jwt = require('jsonwebtoken');
const User = require('../models/User');

const BEARER_RE = /^Bearer\s+(\S+)$/i;

/**
 * JWT Authentication Middleware
 * Extracts the token from the Authorization header (Bearer <token>),
 * verifies it with pinned HS256 algorithm, and attaches the authenticated user to req.user.
 */
const protect = async (req, res, next) => {
    const authHeader = req.headers.authorization;
    const match = typeof authHeader === 'string' ? authHeader.match(BEARER_RE) : null;

    if (!match) {
        return res.status(401).json({ message: 'Not authorized, no token provided' });
    }

    const token = match[1];
    try {
        const decoded = jwt.verify(token, process.env.JWT_SECRET, { algorithms: ['HS256'] });

        if (!decoded || typeof decoded.id !== 'string') {
            return res.status(401).json({ message: 'Not authorized, token is invalid or expired' });
        }

        // Attach user to request (exclude password)
        req.user = await User.findById(decoded.id).select('-password');

        if (!req.user) {
            return res.status(401).json({ message: 'User not found for this token' });
        }

        next();
    } catch (error) {
        console.error('Auth middleware error:', error.message);
        return res.status(401).json({ message: 'Not authorized, token is invalid or expired' });
    }
};

/**
 * Admin-only middleware
 * Must be used AFTER the protect middleware
 */
const adminOnly = (req, res, next) => {
    if (req.user && req.user.role === 'admin') {
        next();
    } else {
        res.status(403).json({ message: 'Not authorized, admin access required' });
    }
};

module.exports = { protect, adminOnly };
