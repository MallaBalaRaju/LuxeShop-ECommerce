/**
 * Input Validation Middleware
 * Validates request bodies and query parameters strictly (guards against NoSQL operator
 * objects and HTTP parameter pollution arrays).
 */

const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const isSingleString = (value) => typeof value === 'string';

/**
 * Validate registration input
 */
const validateRegister = (req, res, next) => {
    const { username, email, password } = req.body || {};
    const errors = [];

    if (!isSingleString(username) || username.trim().length < 3) {
        errors.push('Username must be at least 3 characters long');
    } else if (username.trim().length > 30) {
        errors.push('Username must not exceed 30 characters');
    } else if (!/^[a-zA-Z0-9_]+$/.test(username.trim())) {
        errors.push('Username can only contain letters, numbers, and underscores');
    }

    if (!isSingleString(email) || !emailRegex.test(email.trim())) {
        errors.push('Please provide a valid email address');
    } else if (email.trim().length > 254) {
        errors.push('Email address is too long');
    }

    if (!isSingleString(password) || password.length < 6) {
        errors.push('Password must be at least 6 characters long');
    } else if (password.length > 128) {
        errors.push('Password must not exceed 128 characters');
    }

    if (errors.length > 0) {
        return res.status(400).json({ message: 'Validation failed', errors });
    }
    next();
};

/**
 * Validate login input
 */
const validateLogin = (req, res, next) => {
    const { email, password } = req.body || {};
    const errors = [];

    if (!isSingleString(email) || !emailRegex.test(email.trim())) {
        errors.push('Please provide a valid email address');
    }
    if (!isSingleString(password) || password.length === 0 || password.length > 128) {
        errors.push('Password is required');
    }

    if (errors.length > 0) {
        return res.status(400).json({ message: 'Validation failed', errors });
    }
    next();
};

/**
 * Validate product query parameters (rejects arrays/objects from parameter pollution)
 */
const validateProductQuery = (req, res, next) => {
    const { search, category, sort, page, limit, minPrice, maxPrice } = req.query;

    for (const [key, val] of Object.entries({ search, category, sort, page, limit, minPrice, maxPrice })) {
        if (val !== undefined && !isSingleString(val)) {
            return res.status(400).json({ message: `${key} must be a single string value` });
        }
    }

    if (search && search.length > 100) {
        return res.status(400).json({ message: 'Search query must not exceed 100 characters' });
    }
    if (category && category.length > 60) {
        return res.status(400).json({ message: 'Category filter is too long' });
    }
    if (page !== undefined && page !== '' && (!/^\d+$/.test(page) || parseInt(page, 10) < 1)) {
        return res.status(400).json({ message: 'Page must be a positive integer' });
    }
    if (limit !== undefined && limit !== '' && (!/^\d+$/.test(limit) || parseInt(limit, 10) < 1 || parseInt(limit, 10) > 100)) {
        return res.status(400).json({ message: 'Limit must be between 1 and 100' });
    }

    const parsedMin = minPrice !== undefined && minPrice !== '' ? Number(minPrice) : null;
    const parsedMax = maxPrice !== undefined && maxPrice !== '' ? Number(maxPrice) : null;

    if (parsedMin !== null && (!Number.isFinite(parsedMin) || parsedMin < 0)) {
        return res.status(400).json({ message: 'minPrice must be a non-negative number' });
    }
    if (parsedMax !== null && (!Number.isFinite(parsedMax) || parsedMax < 0)) {
        return res.status(400).json({ message: 'maxPrice must be a non-negative number' });
    }
    if (parsedMin !== null && parsedMax !== null && parsedMin > parsedMax) {
        return res.status(400).json({ message: 'minPrice cannot be greater than maxPrice' });
    }

    next();
};

module.exports = { validateRegister, validateLogin, validateProductQuery };
