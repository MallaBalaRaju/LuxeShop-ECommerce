const Product = require('../models/Product');
const mongoose = require('mongoose');

const escapeRegex = (str) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Default curated seed products (12 items across 5 categories for pagination)
const seedProductsData = [
    {
        name: "Nebula Active Noise-Canceling Headphones",
        description: "Over-ear acoustic drivers crafted with anodized aluminum yokes, memory-foam lambskin cushions, adaptive noise cancellation, and 40-hour studio playback.",
        price: 299.99,
        category: "Audio",
        brand: "Nebula Acoustics",
        image: "https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80",
        stock: 18,
        rating: 4.9,
        reviewCount: 142,
        featured: true,
        specs: [
            { label: "Battery life", value: "40 hours (ANC on)" },
            { label: "Drivers", value: "45 mm custom neodymium" },
            { label: "Connectivity", value: "Bluetooth 5.3 & USB-C audio" },
            { label: "Weight", value: "268 g" }
        ]
    },
    {
        name: "Apex Mechanical Keyboard",
        description: "CNC-machined aluminum wireless mechanical keyboard with hot-swappable tactile switches, PBT keycaps, and restrained warm-white backlighting.",
        price: 129.99,
        category: "Electronics",
        brand: "Apex Instruments",
        image: "https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=900&q=80",
        stock: 26,
        rating: 4.8,
        reviewCount: 98,
        featured: true,
        specs: [
            { label: "Layout", value: "75% compact (84 keys)" },
            { label: "Switches", value: "Hot-swappable tactile" },
            { label: "Chassis", value: "Bead-blasted aluminum" },
            { label: "Battery", value: "Up to 200 hours" }
        ]
    },
    {
        name: "Titan Ergo Desk Chair",
        description: "Breathable woven-mesh ergonomic seating engineered with dynamic lumbar tension, synchronized recline, and four-axis armrests for extended workdays.",
        price: 349.99,
        category: "Furniture",
        brand: "Titan Form",
        image: "https://images.unsplash.com/photo-1580480055273-228ff5388ef8?auto=format&fit=crop&w=900&q=80",
        stock: 9,
        rating: 4.9,
        reviewCount: 74,
        featured: true,
        specs: [
            { label: "Backrest", value: "High-tension breathable mesh" },
            { label: "Lumbar", value: "Height & depth adjustable" },
            { label: "Armrests", value: "4D cushioned polyurethane" },
            { label: "Warranty", value: "5-year frame coverage" }
        ]
    },
    {
        name: "Eclipse Smart Watch Pro",
        description: "Sapphire-glass AMOLED timepiece with continuous heart-rate telemetry, dual-band GPS, brushed titanium bezel, and seven-day battery endurance.",
        price: 399.99,
        category: "Wearables",
        brand: "Eclipse Horology",
        image: "https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80",
        stock: 14,
        rating: 4.8,
        reviewCount: 116,
        featured: true,
        specs: [
            { label: "Case", value: "42 mm brushed titanium" },
            { label: "Display", value: "LTPO AMOLED, sapphire lens" },
            { label: "Water rating", value: "5 ATM" },
            { label: "Battery", value: "7 days typical use" }
        ]
    },
    {
        name: "Zenith Wireless Mouse",
        description: "Sculpted right-hand wireless mouse featuring a 20,000 DPI optical sensor, silent magnetic scroll wheel, and multi-device USB-C quick charging.",
        price: 79.99,
        category: "Electronics",
        brand: "Apex Instruments",
        image: "https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=900&q=80",
        stock: 34,
        rating: 4.7,
        reviewCount: 83,
        featured: false,
        specs: [
            { label: "Sensor", value: "20,000 DPI optical" },
            { label: "Connectivity", value: "2.4 GHz & Bluetooth" },
            { label: "Battery", value: "70 days per charge" },
            { label: "Weight", value: "88 g" }
        ]
    },
    {
        name: "Prism 4K Webcam",
        description: "Studio-grade 4K glass-lens webcam with phase-detect autofocus, natural low-light exposure, privacy shutter, and dual beamforming microphones.",
        price: 149.99,
        category: "Electronics",
        brand: "Prism Optics",
        image: "https://images.unsplash.com/photo-1587826080692-f439cd0b70da?auto=format&fit=crop&w=900&q=80",
        stock: 21,
        rating: 4.7,
        reviewCount: 64,
        featured: false,
        specs: [
            { label: "Resolution", value: "4K @ 30fps / 1080p @ 60fps" },
            { label: "Optics", value: "5-element coated glass lens" },
            { label: "Microphones", value: "Dual noise-reducing array" },
            { label: "Mount", value: "Weighted anodized clip + 1/4\"" }
        ]
    },
    {
        name: "Nova Portable SSD 2TB",
        description: "Pocket-sized solid-state drive encased in ridged matte alloy delivering 2,000 MB/s USB-C transfers with IP55 dust and splash protection.",
        price: 189.99,
        category: "Electronics",
        brand: "Nova Storage",
        image: "https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=900&q=80",
        stock: 29,
        rating: 4.8,
        reviewCount: 51,
        featured: false,
        specs: [
            { label: "Capacity", value: "2 TB NVMe SSD" },
            { label: "Speed", value: "Up to 2,000 MB/s read" },
            { label: "Interface", value: "USB 3.2 Gen 2x2 (Type-C)" },
            { label: "Durability", value: "IP55 rated aluminum shell" }
        ]
    },
    {
        name: "Aura Ambient LED Light Strip",
        description: "Diffused warm-to-cool architectural light strip for monitor backs and shelving, with rotary dimmer control and subtle daylight scheduling.",
        price: 34.99,
        category: "Home Decor",
        brand: "Aura Lighting",
        image: "https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=900&q=80",
        stock: 42,
        rating: 4.6,
        reviewCount: 95,
        featured: false,
        specs: [
            { label: "Length", value: "2 m (cuttable)" },
            { label: "Color range", value: "2700K – 6500K CRI 95" },
            { label: "Control", value: "App, voice & inline dimmer" },
            { label: "Mounting", value: "Matte silicone channel" }
        ]
    },
    {
        name: "Solstice Architect Desk Lamp",
        description: "Counterbalanced matte-steel task lamp casting even, glare-free 97 CRI illumination with brass pivot joints and stepless warmth adjustment.",
        price: 119.99,
        category: "Home Decor",
        brand: "Aura Lighting",
        image: "https://images.unsplash.com/photo-1507473885765-e6ed057f782c?auto=format&fit=crop&w=900&q=80",
        stock: 16,
        rating: 4.9,
        reviewCount: 62,
        featured: false,
        specs: [
            { label: "Color accuracy", value: "CRI 97+ flicker-free LED" },
            { label: "Materials", value: "Powder-coated steel & brass" },
            { label: "Reach", value: "62 cm articulated arm" },
            { label: "Dimming", value: "Rotary brass dial" }
        ]
    },
    {
        name: "Vespera Studio Reference Speaker",
        description: "Compact bookshelf monitor tuned for balanced near-field clarity, housed in a damped matte enclosure with walnut trim and AirPlay/Bluetooth input.",
        price: 249.99,
        category: "Audio",
        brand: "Nebula Acoustics",
        image: "https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=900&q=80",
        stock: 12,
        rating: 4.8,
        reviewCount: 47,
        featured: false,
        specs: [
            { label: "Output", value: "60 W Class-D bi-amplified" },
            { label: "Inputs", value: "USB-C, AUX, Optical, BT 5.3" },
            { label: "Frequency", value: "48 Hz – 22 kHz" },
            { label: "Finish", value: "Satin matte & oiled walnut" }
        ]
    },
    {
        name: "Meridian Solid Walnut Desk",
        description: "Minimalist solid-walnut worktable with recessed cable trough, chamfered front edge, and matte charcoal steel legs engineered for rock-steady stability.",
        price: 649.99,
        category: "Furniture",
        brand: "Titan Form",
        image: "https://images.unsplash.com/photo-1518455027359-f3f8164ba6bd?auto=format&fit=crop&w=900&q=80",
        stock: 6,
        rating: 4.9,
        reviewCount: 38,
        featured: false,
        specs: [
            { label: "Dimensions", value: "150 × 75 × 74 cm" },
            { label: "Desktop", value: "28 mm solid American walnut" },
            { label: "Cable tray", value: "Integrated powder-coated trough" },
            { label: "Load rating", value: "120 kg" }
        ]
    },
    {
        name: "Cobalt Wireless Earbuds Pro",
        description: "Featherweight in-ear monitors with adaptive transparency, dual-driver acoustic tuning, IPX5 weather resistance, and matte pebble charging case.",
        price: 169.99,
        category: "Wearables",
        brand: "Nebula Acoustics",
        image: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80",
        stock: 31,
        rating: 4.7,
        reviewCount: 104,
        featured: false,
        specs: [
            { label: "Playback", value: "8 h buds / 32 h with case" },
            { label: "Resistance", value: "IPX5 sweat & rain" },
            { label: "Charging", value: "USB-C & Qi wireless" },
            { label: "Weight", value: "4.6 g per earbud" }
        ]
    }
];

/**
 * Get products with search, filter, sort, and pagination
 *
 * Query parameters:
 *   ?search=keyboard       — text search on name, description, category, brand
 *   ?category=Electronics  — filter by category
 *   ?minPrice=50           — minimum price filter
 *   ?maxPrice=200          — maximum price filter
 *   ?sort=price_asc        — featured, price_asc, price_desc, name_asc, name_desc, newest
 *   ?page=1                — page number
 *   ?limit=12              — items per page
 */
exports.getProducts = async (req, res) => {
    try {
        // Check if DB is empty and seed if needed
        const count = await Product.countDocuments();
        if (count === 0) {
            console.log("Database is empty. Seeding default premium products...");
            await Product.insertMany(seedProductsData);
        }

        // Build query filter
        const filter = {};

        // Text search
        if (typeof req.query.search === 'string' && req.query.search.trim()) {
            const safeSearch = req.query.search.trim().slice(0, 100);
            const searchRegex = new RegExp(escapeRegex(safeSearch), 'i');
            filter.$or = [
                { name: searchRegex },
                { description: searchRegex },
                { category: searchRegex },
                { brand: searchRegex }
            ];
        }

        // Category filter
        if (typeof req.query.category === 'string' && req.query.category.trim() && req.query.category.toLowerCase() !== 'all') {
            filter.category = new RegExp(`^${escapeRegex(req.query.category.trim().slice(0, 60))}$`, 'i');
        }

        // Price range filter
        if (req.query.minPrice !== undefined && req.query.minPrice !== '' || req.query.maxPrice !== undefined && req.query.maxPrice !== '') {
            filter.price = {};
            if (req.query.minPrice !== undefined && req.query.minPrice !== '') {
                filter.price.$gte = parseFloat(req.query.minPrice);
            }
            if (req.query.maxPrice !== undefined && req.query.maxPrice !== '') {
                filter.price.$lte = parseFloat(req.query.maxPrice);
            }
        }

        // Sort configuration
        let sortOption = { featured: -1, createdAt: -1 };
        if (req.query.sort) {
            switch (req.query.sort) {
                case 'featured': sortOption = { featured: -1, createdAt: -1 }; break;
                case 'price_asc': sortOption = { price: 1, name: 1 }; break;
                case 'price_desc': sortOption = { price: -1, name: 1 }; break;
                case 'name_asc': sortOption = { name: 1 }; break;
                case 'name_desc': sortOption = { name: -1 }; break;
                case 'newest': sortOption = { createdAt: -1 }; break;
                default: sortOption = { featured: -1, createdAt: -1 };
            }
        }

        // Pagination
        const page = parseInt(req.query.page, 10) || 1;
        const limit = parseInt(req.query.limit, 10) || 12;
        const skip = (page - 1) * limit;

        // Execute query
        const products = await Product.find(filter)
            .sort(sortOption)
            .skip(skip)
            .limit(limit);

        const total = await Product.countDocuments(filter);

        // Get available categories and price bounds for filter UI
        const categories = await Product.distinct('category');
        categories.sort((a, b) => a.localeCompare(b));

        const priceStats = await Product.aggregate([
            {
                $group: {
                    _id: null,
                    minPrice: { $min: '$price' },
                    maxPrice: { $max: '$price' }
                }
            }
        ]);

        const priceRange = priceStats.length > 0
            ? { min: Math.floor(priceStats[0].minPrice), max: Math.ceil(priceStats[0].maxPrice) }
            : { min: 0, max: 1000 };

        res.status(200).json({
            products,
            currentPage: page,
            totalPages: Math.max(1, Math.ceil(total / limit)),
            totalProducts: total,
            limit,
            categories,
            priceRange
        });
    } catch (error) {
        console.error("Error in getProducts:", error);
        res.status(500).json({
            message: "Server error fetching products",
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

/**
 * GET /api/products/:id — Single product details + related products
 */
exports.getProductById = async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ message: 'Invalid product ID' });
        }

        const product = await Product.findById(id);
        if (!product) {
            return res.status(404).json({ message: 'Product not found' });
        }

        const relatedProducts = await Product.find({
            _id: { $ne: product._id },
            category: product.category
        })
            .sort({ featured: -1, rating: -1 })
            .limit(3)
            .select('name price category brand image rating stock');

        res.status(200).json({ product, relatedProducts });
    } catch (error) {
        console.error("Error in getProductById:", error);
        res.status(500).json({
            message: "Server error fetching product details",
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

// Seed products explicitly if needed
exports.seedProducts = async (req, res) => {
    try {
        await Product.deleteMany({});
        const seeded = await Product.insertMany(seedProductsData);
        res.status(201).json({ message: "Seeded database successfully", count: seeded.length });
    } catch (error) {
        console.error("Error seeding products:", error);
        res.status(500).json({
            message: "Error seeding products",
            error: process.env.NODE_ENV === 'production' ? undefined : error.message
        });
    }
};

exports.seedProductsData = seedProductsData;
