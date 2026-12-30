const Coupon = require('../models/Coupon');
const Product = require('../models/Product');
const mongoose = require('mongoose');

const FREE_SHIPPING_THRESHOLD = 150;
const STANDARD_SHIPPING_COST = 12;

const round2 = (value) => Math.round((Number(value) + Number.EPSILON) * 100) / 100;

const defaultCoupons = [
    {
        code: 'LUXE10',
        type: 'percent',
        value: 10,
        minOrderAmount: 50,
        maxDiscount: 60,
        description: '10% off orders of $50 or more (up to $60).',
        active: true
    },
    {
        code: 'PINE15',
        type: 'percent',
        value: 15,
        minOrderAmount: 200,
        maxDiscount: 75,
        description: '15% off studio orders of $200 or more (up to $75).',
        active: true
    },
    {
        code: 'WELCOME20',
        type: 'fixed',
        value: 20,
        minOrderAmount: 100,
        maxDiscount: null,
        description: '$20 off any order of $100 or more.',
        active: true
    },
    {
        code: 'CLOUD10',
        type: 'percent',
        value: 10,
        minOrderAmount: 0,
        maxDiscount: 50,
        description: '10% off sitewide (up to $50).',
        active: true
    }
];

async function ensureDefaultCoupons() {
    const count = await Coupon.countDocuments();
    if (count === 0) {
        await Coupon.insertMany(defaultCoupons);
    }
}

function calculateShipping(subtotalAfterDiscount) {
    if (subtotalAfterDiscount <= 0) return 0;
    return subtotalAfterDiscount >= FREE_SHIPPING_THRESHOLD ? 0 : STANDARD_SHIPPING_COST;
}

/**
 * Shared server-side coupon evaluation helper used by both
 * POST /api/coupons/validate and POST /api/orders.
 */
async function evaluateCoupon(rawCode, subtotal) {
    const code = String(rawCode || '').trim().toUpperCase();
    if (!code) {
        return { valid: false, status: 400, message: 'Please enter a coupon code.' };
    }

    await ensureDefaultCoupons();

    const coupon = await Coupon.findOne({ code });
    if (!coupon || !coupon.active) {
        return { valid: false, status: 404, message: `Coupon "${code}" is invalid or inactive.` };
    }

    if (coupon.expiresAt && new Date(coupon.expiresAt) < new Date()) {
        return { valid: false, status: 400, message: `Coupon "${code}" has expired.` };
    }

    const safeSubtotal = Math.max(0, round2(subtotal));
    if (safeSubtotal < coupon.minOrderAmount) {
        return {
            valid: false,
            status: 400,
            message: `Coupon "${code}" requires a minimum subtotal of $${coupon.minOrderAmount.toFixed(2)}.`
        };
    }

    let discountAmount = 0;
    if (coupon.type === 'percent') {
        discountAmount = round2((safeSubtotal * coupon.value) / 100);
        if (coupon.maxDiscount !== null && coupon.maxDiscount !== undefined) {
            discountAmount = Math.min(discountAmount, coupon.maxDiscount);
        }
    } else {
        discountAmount = Math.min(safeSubtotal, round2(coupon.value));
    }

    const subtotalAfterDiscount = Math.max(0, round2(safeSubtotal - discountAmount));
    const shippingCost = calculateShipping(subtotalAfterDiscount);
    const totalPrice = round2(subtotalAfterDiscount + shippingCost);

    return {
        valid: true,
        status: 200,
        coupon: {
            code: coupon.code,
            type: coupon.type,
            value: coupon.value,
            minOrderAmount: coupon.minOrderAmount,
            maxDiscount: coupon.maxDiscount,
            description: coupon.description
        },
        subtotal: safeSubtotal,
        discountAmount,
        shippingCost,
        totalPrice,
        message: `${coupon.code} applied — you save $${discountAmount.toFixed(2)}.`
    };
}

/**
 * GET /api/coupons — List active public promo codes
 */
exports.listCoupons = async (req, res) => {
    try {
        await ensureDefaultCoupons();
        const now = new Date();
        const coupons = await Coupon.find({
            active: true,
            $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }]
        })
            .select('code type value minOrderAmount maxDiscount description -_id')
            .sort({ minOrderAmount: 1 });

        res.status(200).json({
            coupons,
            freeShippingThreshold: FREE_SHIPPING_THRESHOLD,
            standardShippingCost: STANDARD_SHIPPING_COST
        });
    } catch (error) {
        console.error('Error listing coupons:', error);
        res.status(500).json({
            message: 'Server error fetching coupons',
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

/**
 * POST /api/coupons/validate — Validate a coupon against DB products (or subtotal)
 */
exports.validateCoupon = async (req, res) => {
    try {
        const { code, items, subtotal: rawSubtotal } = req.body || {};

        let subtotal = 0;
        if (Array.isArray(items) && items.length > 0) {
            for (const item of items) {
                if (!mongoose.Types.ObjectId.isValid(item.product)) {
                    return res.status(400).json({ message: `Invalid product ID: ${item.product}` });
                }
                const qty = item.quantity;
                if (!Number.isInteger(qty) || qty <= 0) {
                    return res.status(400).json({ message: 'Quantity must be a positive integer.' });
                }
                const product = await Product.findById(item.product).select('price');
                if (!product) {
                    return res.status(404).json({ message: `Product not found: ${item.product}` });
                }
                subtotal += product.price * qty;
            }
        } else if (rawSubtotal !== undefined && rawSubtotal !== null) {
            const parsed = Number(rawSubtotal);
            if (!Number.isFinite(parsed) || parsed < 0) {
                return res.status(400).json({ message: 'Subtotal must be a non-negative number.' });
            }
            subtotal = parsed;
        } else {
            return res.status(400).json({ message: 'Add items to your bag before applying a coupon.' });
        }

        const result = await evaluateCoupon(code, subtotal);
        if (!result.valid) {
            return res.status(result.status).json({
                valid: false,
                message: result.message
            });
        }

        return res.status(200).json(result);
    } catch (error) {
        console.error('Error validating coupon:', error);
        res.status(500).json({
            message: 'Server error validating coupon',
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

exports.evaluateCoupon = evaluateCoupon;
exports.calculateShipping = calculateShipping;
exports.round2 = round2;
exports.FREE_SHIPPING_THRESHOLD = FREE_SHIPPING_THRESHOLD;
exports.STANDARD_SHIPPING_COST = STANDARD_SHIPPING_COST;
exports.defaultCoupons = defaultCoupons;
