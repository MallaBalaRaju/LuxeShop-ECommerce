const express = require('express');
const router = express.Router();
const { listCoupons, validateCoupon } = require('../controllers/couponController');

// GET /api/coupons — Public list of active demo coupons & shipping thresholds
router.get('/', listCoupons);

// POST /api/coupons/validate — Server-side coupon validation
router.post('/validate', validateCoupon);

module.exports = router;
