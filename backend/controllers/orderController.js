const crypto = require('crypto');
const Order = require('../models/Order');
const Product = require('../models/Product');
const mongoose = require('mongoose');
const { ordersCreatedTotal } = require('../metrics');
const { evaluateCoupon, calculateShipping, round2 } = require('./couponController');

const ALLOWED_PAYMENT_METHODS = ['pending', 'simulated_card', 'simulated_upi', 'cod'];
const MAX_ORDER_LINES = 50;
const MAX_ITEM_QTY = 99;

function sanitizeShippingAddress(raw) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
        return {};
    }
    const cleanField = (val, maxLen = 120) =>
        typeof val === 'string' ? val.trim().slice(0, maxLen) : '';
    return {
        street: cleanField(raw.street, 200),
        city: cleanField(raw.city, 100),
        state: cleanField(raw.state, 100),
        zipCode: cleanField(raw.zipCode, 20),
        country: cleanField(raw.country, 80) || 'India'
    };
}

/**
 * Create a new order
 * POST /api/orders
 * Protected route — requires authentication
 */
exports.createOrder = async (req, res) => {
    try {
        const { items, shippingAddress, couponCode, paymentMethod, simulatePayment } = req.body || {};

        if (!items || !Array.isArray(items) || items.length === 0) {
            return res.status(400).json({ message: 'No items in order' });
        }
        if (items.length > MAX_ORDER_LINES) {
            return res.status(400).json({ message: `Order cannot exceed ${MAX_ORDER_LINES} line items` });
        }

        // Validate and merge duplicate product lines before querying MongoDB
        const qtyByProduct = new Map();
        for (const item of items) {
            if (!item || typeof item !== 'object' || typeof item.product !== 'string' || !mongoose.Types.ObjectId.isValid(item.product)) {
                return res.status(400).json({ message: `Invalid product ID: ${item?.product}` });
            }

            const qty = item.quantity;
            if (qty === undefined || qty === null || !Number.isInteger(qty) || qty <= 0 || qty > MAX_ITEM_QTY) {
                return res.status(400).json({ message: `Invalid quantity for product ${item.product}: must be an integer between 1 and ${MAX_ITEM_QTY}` });
            }

            const mergedQty = (qtyByProduct.get(item.product) || 0) + qty;
            if (mergedQty > MAX_ITEM_QTY) {
                return res.status(400).json({ message: `Total quantity for product ${item.product} cannot exceed ${MAX_ITEM_QTY}` });
            }
            qtyByProduct.set(item.product, mergedQty);
        }

        const uniqueIds = Array.from(qtyByProduct.keys());
        const products = await Product.find({ _id: { $in: uniqueIds } });
        const productMap = new Map(products.map(p => [p._id.toString(), p]));

        let subtotal = 0;
        const orderItems = [];
        for (const [productId, qty] of qtyByProduct.entries()) {
            const product = productMap.get(productId);
            if (!product) {
                return res.status(404).json({ message: `Product not found: ${productId}` });
            }
            orderItems.push({
                product: product._id,
                name: product.name,
                price: product.price,
                quantity: qty
            });
            subtotal += product.price * qty;
        }

        subtotal = round2(subtotal);

        // Server-side coupon re-validation
        let discountAmount = 0;
        let appliedCouponCode = '';
        if (couponCode !== undefined && couponCode !== null && couponCode !== '') {
            if (typeof couponCode !== 'string' || couponCode.trim().length > 32) {
                return res.status(400).json({ message: 'Invalid coupon code format.' });
            }
            if (couponCode.trim()) {
                const couponResult = await evaluateCoupon(couponCode, subtotal);
                if (!couponResult.valid) {
                    return res.status(couponResult.status).json({ message: couponResult.message });
                }
                discountAmount = couponResult.discountAmount;
                appliedCouponCode = couponResult.coupon.code;
            }
        }

        const subtotalAfterDiscount = Math.max(0, round2(subtotal - discountAmount));
        const shippingCost = calculateShipping(subtotalAfterDiscount);
        const totalPrice = round2(subtotalAfterDiscount + shippingCost);

        // Simulated payment handling (never charges real money)
        const chosenMethod = typeof paymentMethod === 'string' && ALLOWED_PAYMENT_METHODS.includes(paymentMethod)
            ? paymentMethod
            : 'pending';
        let orderStatus = 'pending';
        let paymentStatus = 'pending';
        let paymentReference = '';

        if (simulatePayment === true && (chosenMethod === 'simulated_card' || chosenMethod === 'simulated_upi')) {
            paymentStatus = 'completed';
            orderStatus = 'confirmed';
            paymentReference = `DEMO-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        } else if (chosenMethod === 'cod') {
            paymentStatus = 'pending';
            orderStatus = 'confirmed';
            paymentReference = `COD-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        }

        const order = await Order.create({
            user: req.user._id,
            items: orderItems,
            subtotal,
            discountAmount,
            couponCode: appliedCouponCode,
            shippingCost,
            totalPrice,
            shippingAddress: sanitizeShippingAddress(shippingAddress),
            paymentMethod: chosenMethod,
            paymentReference,
            status: orderStatus,
            paymentStatus
        });
        ordersCreatedTotal.inc();

        res.status(201).json({
            message: 'Order placed successfully',
            order
        });
    } catch (error) {
        console.error('Error creating order:', error);
        res.status(500).json({
            message: 'Server error creating order',
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

/**
 * Get all orders for the authenticated user
 * GET /api/orders
 * Protected route — requires authentication
 */
exports.getMyOrders = async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const limit = Math.min(100, Math.max(1, parseInt(req.query.limit, 10) || 10));
        const skip = (page - 1) * limit;

        const orders = await Order.find({ user: req.user._id })
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit)
            .populate('items.product', 'name image category');

        const total = await Order.countDocuments({ user: req.user._id });

        res.status(200).json({
            orders,
            currentPage: page,
            totalPages: Math.max(1, Math.ceil(total / limit)),
            totalOrders: total
        });
    } catch (error) {
        console.error('Error fetching orders:', error);
        res.status(500).json({
            message: 'Server error fetching orders',
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

/**
 * Get a specific order by ID
 * GET /api/orders/:id
 * Protected route — user can only see their own orders
 */
exports.getOrderById = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Invalid order ID' });
        }

        const order = await Order.findById(req.params.id)
            .populate('items.product', 'name image price category');

        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        if (order.user.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to view this order' });
        }

        res.status(200).json(order);
    } catch (error) {
        console.error('Error fetching order:', error);
        res.status(500).json({
            message: 'Server error fetching order',
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

/**
 * Cancel an order
 * PUT /api/orders/:id/cancel
 * Protected route — user can only cancel their own pending/confirmed orders
 */
exports.cancelOrder = async (req, res) => {
    try {
        if (!mongoose.Types.ObjectId.isValid(req.params.id)) {
            return res.status(400).json({ message: 'Invalid order ID' });
        }

        const order = await Order.findById(req.params.id);

        if (!order) {
            return res.status(404).json({ message: 'Order not found' });
        }

        if (order.user.toString() !== req.user._id.toString()) {
            return res.status(403).json({ message: 'Not authorized to cancel this order' });
        }

        if (['shipped', 'delivered', 'cancelled'].includes(order.status)) {
            return res.status(400).json({ message: `Cannot cancel an order that is already ${order.status}` });
        }

        order.status = 'cancelled';
        if (order.paymentStatus === 'completed') {
            order.paymentStatus = 'refunded';
        }
        await order.save();

        res.status(200).json({ message: 'Order cancelled successfully', order });
    } catch (error) {
        console.error('Error cancelling order:', error);
        res.status(500).json({
            message: 'Server error cancelling order',
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};
