const User = require('../models/User');
const jwt = require('jsonwebtoken');
const { userRegistrationsTotal } = require('../metrics');

// Generate JWT Helper
const generateToken = (id) => {
    if (!process.env.JWT_SECRET) {
        throw new Error('JWT_SECRET environment variable is required');
    }
    return jwt.sign({ id }, process.env.JWT_SECRET, {
        expiresIn: '30d'
    });
};

// Register User
exports.register = async (req, res) => {
    try {
        const { username, email, password } = req.body;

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
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ message: "Please provide email and password" });
        }

        // Find user by email
        const user = await User.findOne({ email });
        if (!user) {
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
