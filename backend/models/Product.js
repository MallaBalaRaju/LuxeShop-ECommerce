const mongoose = require('mongoose');

const specSchema = new mongoose.Schema({
    label: { type: String, required: true, trim: true },
    value: { type: String, required: true, trim: true }
}, { _id: false });

const productSchema = new mongoose.Schema({
    name: {
        type: String,
        required: [true, 'Product name is required'],
        trim: true
    },
    description: {
        type: String,
        required: [true, 'Product description is required']
    },
    price: {
        type: Number,
        required: [true, 'Product price is required'],
        min: [0, 'Price cannot be negative']
    },
    category: {
        type: String,
        required: [true, 'Category is required'],
        trim: true
    },
    brand: {
        type: String,
        default: 'LuxeShop Studio',
        trim: true
    },
    image: {
        type: String,
        default: ''
    },
    stock: {
        type: Number,
        default: 24,
        min: [0, 'Stock cannot be negative']
    },
    rating: {
        type: Number,
        default: 4.8,
        min: [0, 'Rating cannot be negative'],
        max: [5, 'Rating cannot exceed 5']
    },
    reviewCount: {
        type: Number,
        default: 0,
        min: [0, 'Review count cannot be negative']
    },
    featured: {
        type: Boolean,
        default: false
    },
    specs: {
        type: [specSchema],
        default: []
    }
}, { timestamps: true });

module.exports = mongoose.model('Product', productSchema);
