const bcrypt = require('bcryptjs');
const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { userRegistrationsTotal } = require('../metrics');

// Valid bcrypt hash used when login email is not found to equalize timing
const DUMMY_PASSWORD_HASH = '$2a$10$CwTycUXWue0Thq9StjUM0uJ8u1q7o6S6G4fZ9fZ9fZ9fZ9fZ9fZ9u';

// Generate JWT Helper (pinned HS256)
const generateToken = (id) => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET environment variable is required');
    }
    return jwt.sign({ id: String(id) }, process.env.JWT_SECRET, {
        algorithm: 'HS256',
        expiresIn: '30d'
    });
};

// Register User
exports.register = async (req, res) => {
    try {
        const rawUsername = req.body?.username;
        const rawEmail = req.body?.email;
        const password = req.body?.password;

        if (typeof rawUsername !== 'string' || typeof rawEmail !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ message: "Please provide valid username, email and password" });
        }

        const username = rawUsername.trim();
        const email = rawEmail.trim().toLowerCase();

        if (!username || !email || !password) {
            return res.status(400).json({ message: "Please provide username, email and password" });
        }

        // Check if user exists
        const userExists = await User.findOne({ $or: [{ email }, { username }] });
        if (userExists) {
            return res.status(400).json({ message: "User with this username or email already exists" });
        }

        // Create User
        const user = await User.create({ username, email, password });
        userRegistrationsTotal.inc();

        res.status(201).json({
            message: "User registered successfully",
            token: generateToken(user._id),
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        if (error && error.code === 11000) {
            return res.status(409).json({ message: "User with this username or email already exists" });
        }
        console.error("Error in registration:", error);
        res.status(500).json({
            message: "Server error during registration",
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

// Login User
exports.login = async (req, res) => {
    try {
        const rawEmail = req.body?.email;
        const password = req.body?.password;

        if (typeof rawEmail !== 'string' || typeof password !== 'string') {
            return res.status(400).json({ message: "Please provide valid email and password" });
        }

        const email = rawEmail.trim().toLowerCase();
        if (!email || !password) {
            return res.status(400).json({ message: "Please provide email and password" });
        }

        // Find user by canonical lowercase email
        const user = await User.findOne({ email });
        if (!user) {
            await bcrypt.compare(password, DUMMY_PASSWORD_HASH);
            return res.status(401).json({ message: "Invalid email or password" });
        }

        // Check password match
        const isMatch = await user.comparePassword(password);
        if (!isMatch) {
            return res.status(401).json({ message: "Invalid email or password" });
        }

        res.status(200).json({
            message: "Logged in successfully",
            token: generateToken(user._id),
            user: {
                id: user._id,
                username: user.username,
                email: user.email,
                role: user.role
            }
        });
    } catch (error) {
        console.error("Error in login:", error);
        res.status(500).json({
            message: "Server error during login",
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

// Get Authenticated User Profile
exports.getMe = async (req, res) => {
    res.status(200).json({
        user: {
            id: req.user._id,
            username: req.user.username,
            email: req.user.email,
            role: req.user.role
        }
    });
};
