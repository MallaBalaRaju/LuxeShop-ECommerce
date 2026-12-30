const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const dotenv = require('dotenv');
const {
    client,
    httpRequestsTotal,
    httpRequestDuration,
    httpActiveConnections,
    ordersCreatedTotal,
    userRegistrationsTotal
} = require('./metrics');
const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const orderRoutes = require('./routes/orderRoutes');
const wishlistRoutes = require('./routes/wishlistRoutes');
const couponRoutes = require('./routes/couponRoutes');
const { apiLimiter } = require('./middleware/rateLimiter');

// Load environment variables
dotenv.config();

const app = express();
app.disable('x-powered-by');
const PORT = process.env.PORT || 5000;

// Basic HTTP security headers on all API responses
app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    res.setHeader('Cross-Origin-Resource-Policy', 'same-site');
    next();
});

// =========================
// Middleware
// =========================

// CORS Configuration — restrict to known origins
const allowedOrigins = process.env.ALLOWED_ORIGINS
    ? process.env.ALLOWED_ORIGINS.split(',').map(o => o.trim()).filter(Boolean)
    : ['http://localhost:3000', 'http://localhost:5000'];

app.use(cors({
    origin: function (origin, callback) {
        // Allow requests with no origin (server-to-server, curl, mobile apps)
        if (!origin) return callback(null, true);
        if (allowedOrigins.includes(origin)) {
            return callback(null, true);
        }
        const err = new Error('CORS policy: Origin not allowed');
        err.status = 403;
        return callback(err, false);
    },
    credentials: true
}));

app.use(express.json({ limit: '100kb' }));

// Apply general rate limiter to all API routes
app.use('/api/', apiLimiter);

// Track metrics middleware
app.use((req, res, next) => {
    httpActiveConnections.inc();
    const startTime = process.hrtime.bigint();

    res.on('finish', () => {
        httpActiveConnections.dec();
        const endTime = process.hrtime.bigint();
        const durationInSeconds = Number(endTime - startTime) / 1e9;

        // Record mounted route pattern if matched; avoid unbounded cardinality on 404s
        const routePath = req.route ? `${req.baseUrl || ''}${req.route.path}` : 'unmatched';
        const labels = {
            method: req.method,
            route: routePath,
            status_code: res.statusCode
        };

        httpRequestsTotal.inc(labels);
        httpRequestDuration.observe(labels, durationInSeconds);
    });
    next();
});

// =========================
// Routes
// =========================

app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/wishlist', wishlistRoutes);
app.use('/api/coupons', couponRoutes);

// Prometheus Metrics scraping endpoint
app.get('/metrics', async (req, res) => {
    res.set('Content-Type', client.register.contentType);
    try {
        const metrics = await client.register.metrics();
        res.status(200).send(metrics);
    } catch (err) {
        console.error('Error collecting metrics:', err);
        res.status(500).send('Failed to collect metrics');
    }
});

// Root endpoint — API discovery & status
app.get('/', (req, res) => {
    res.status(200).json({
        message: 'LuxeShop Backend API is running',
        version: '2.0.0',
        frontend: 'http://localhost:3000',
        endpoints: {
            health: '/health',
            metrics: '/metrics',
            products: '/api/products',
            auth: '/api/auth',
            orders: '/api/orders',
            wishlist: '/api/wishlist',
            coupons: '/api/coupons'
        }
    });
});

// Enhanced Health Check (exposed at both /health and /api/health for proxy/ingress)
app.get(['/health', '/api/health'], async (req, res) => {
    const dbState = mongoose.connection.readyState;
    const dbStatus = {
        0: 'disconnected',
        1: 'connected',
        2: 'connecting',
        3: 'disconnecting'
    };

    res.status(dbState === 1 ? 200 : 503).json({
        status: dbState === 1 ? 'UP' : 'DEGRADED',
        message: 'LuxeShop Backend Service',
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
        database: dbStatus[dbState] || 'unknown',
        environment: process.env.NODE_ENV || 'development'
    });
});

// 404 handler for undefined routes
app.use((req, res) => {
    res.status(404).json({ message: `Route ${req.method} ${req.url} not found` });
});

// Global error handler
app.use((err, req, res, next) => {
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ message: 'Request payload too large' });
    }
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ message: 'Invalid JSON payload' });
    }
    const statusCode = err.status || 500;
    if (statusCode >= 500) {
        console.error('Unhandled error:', err);
    }
    res.status(statusCode).json({
        message: statusCode >= 500 ? 'Internal server error' : err.message,
        error: process.env.NODE_ENV === 'production' ? undefined : err.message
    });
});

// =========================
// MongoDB Connection
// =========================

if (process.env.NODE_ENV !== 'test') {
    const KNOWN_DEV_SECRETS = new Set([
        'luxeshop_dev_jwt_secret_change_in_production',
        'your_super_secret_jwt_key_here',
        'changeme'
    ]);
    if (!process.env.JWT_SECRET) {
        console.error('FATAL: JWT_SECRET environment variable is required');
        process.exit(1);
    }
    if (process.env.NODE_ENV === 'production' && (process.env.JWT_SECRET.length < 32 || KNOWN_DEV_SECRETS.has(process.env.JWT_SECRET))) {
        console.error('FATAL: JWT_SECRET must be a strong, unique secret (>= 32 chars) in production');
        process.exit(1);
    }

    const MONGO_URI = process.env.MONGO_URI || 'mongodb://localhost:27017/luxeshop';

    mongoose.connect(MONGO_URI)
        .then(() => {
            console.log('Successfully connected to MongoDB database');
            // Start server only after DB connection is successful
            app.listen(PORT, () => {
                console.log(`Backend server running on port ${PORT}`);
                console.log(`Environment: ${process.env.NODE_ENV || 'development'}`);
            });
        })
        .catch((error) => {
            console.error('MongoDB database connection error:', error.message);
            process.exit(1);
        });
}

// Graceful shutdown
process.on('SIGTERM', async () => {
    console.log('SIGTERM received. Performing graceful shutdown...');
    await mongoose.connection.close();
    process.exit(0);
});

// Export app and metrics for use in controllers and tests
module.exports = { app, ordersCreatedTotal, userRegistrationsTotal };
