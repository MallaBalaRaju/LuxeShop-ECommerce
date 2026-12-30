/**
 * LuxeShop Storefront Application Logic
 * Connects catalog, search/filter, wishlist, cart, checkout, and order history to the REST API.
 */

document.addEventListener('DOMContentLoaded', () => {
    const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80';
    const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;

    function readJsonStorage(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch {
            localStorage.removeItem(key);
            return fallback;
        }
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function heartSvg(filled) {
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path></svg>`;
    }

    function trashSvg() {
        return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>`;
    }

    // Application State
    let allProducts = [];
    let displayedProducts = [];
    let featuredProduct = null;
    let cart = readJsonStorage('luxeshop_cart', []);
    let wishlist = readJsonStorage('luxeshop_wishlist', []);
    let orders = [];
    let activeCategory = 'all';
    let searchQuery = '';
    let sortOrder = 'featured';
    let discountRate = 0;

    const fallbackProducts = [
        {
            _id: 'prod-1',
            name: 'Apex Mechanical Keyboard',
            description: 'Custom mechanical switches, solid CNC aluminum frame, and per-key illumination.',
            price: 129.99,
            category: 'Electronics',
            image: 'https://images.unsplash.com/photo-1618384887929-16ec33fab9ef?auto=format&fit=crop&w=600&q=80'
        },
        {
            _id: 'prod-2',
            name: 'Zenith Wireless Mouse',
            description: 'High-precision wireless mouse with 20,000 DPI sensor and multi-week battery.',
            price: 79.99,
            category: 'Electronics',
            image: 'https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7?auto=format&fit=crop&w=600&q=80'
        },
        {
            _id: 'prod-3',
            name: 'Nebula Active Noise-Canceling Headphones',
            description: 'Over-ear acoustic drivers with adaptive noise cancellation and 40-hour playback.',
            price: 299.99,
            category: 'Audio',
            image: 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=600&q=80'
        },
        {
            _id: 'prod-4',
            name: 'Eclipse Smart Watch Pro',
            description: 'AMOLED display, health monitoring, GPS, and 7-day battery life.',
            price: 399.99,
            category: 'Wearables',
            image: 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=600&q=80'
        },
        {
            _id: 'prod-5',
            name: 'Titan Ergo Desk Chair',
            description: 'Ergonomic office chair with adjustable lumbar support, 4D armrests, and mesh back.',
            price: 349.99,
            category: 'Furniture',
            image: 'https://images.unsplash.com/photo-1505797149-43b0069ec26b?auto=format&fit=crop&w=600&q=80'
        },
        {
            _id: 'prod-6',
            name: 'Aura Ambient LED Light Strip',
            description: 'Smart ambient lighting with app control and dynamic studio presets.',
            price: 34.99,
            category: 'Home Decor',
            image: 'https://images.unsplash.com/photo-1563245372-f21724e3856d?auto=format&fit=crop&w=600&q=80'
        }
    ];

    // DOM Elements
    const productsContainer = document.getElementById('products-container');
    const catalogCountLabel = document.getElementById('catalog-count-label');
    const globalSearchInput = document.getElementById('global-search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const categoryPillsContainer = document.getElementById('category-pills');
    const sortSelect = document.getElementById('sort-select');

    const heroFeatureImg = document.getElementById('hero-feature-img');
    const heroFeatureCat = document.getElementById('hero-feature-cat');
    const heroFeatureName = document.getElementById('hero-feature-name');
    const heroFeaturePrice = document.getElementById('hero-feature-price');
    const heroAddBtn = document.getElementById('hero-add-btn');
    const heroFeaturedCatBtn = document.getElementById('hero-featured-cat-btn');
    const navAudioBtn = document.getElementById('nav-audio-btn');

    // Cart Elements
    const cartPanel = document.getElementById('cart-panel');
    const cartBackdrop = document.getElementById('cart-backdrop');
    const cartToggleBtn = document.getElementById('cart-toggle-btn');
    const closeCartBtn = document.getElementById('close-cart-btn');
    const cartItemsContainer = document.getElementById('cart-items-container');
    const cartCount = document.getElementById('cart-count');
    const cartItemsTag = document.getElementById('cart-items-tag');
    const cartSubtotal = document.getElementById('cart-subtotal');
    const cartDiscount = document.getElementById('cart-discount');
    const discountRow = document.getElementById('discount-row');
    const cartTotalPrice = document.getElementById('cart-total-price');
    const promoInput = document.getElementById('promo-input');
    const promoApplyBtn = document.getElementById('promo-apply-btn');
    const checkoutBtn = document.getElementById('checkout-btn');
    const shipStreet = document.getElementById('ship-street');
    const shipCity = document.getElementById('ship-city');
    const shipState = document.getElementById('ship-state');
    const shipZip = document.getElementById('ship-zip');
    const shipCountry = document.getElementById('ship-country');

    // Wishlist Elements
    const wishlistPanel = document.getElementById('wishlist-panel');
    const wishlistBackdrop = document.getElementById('wishlist-backdrop');
    const wishlistToggleBtn = document.getElementById('wishlist-toggle-btn');
    const closeWishlistBtn = document.getElementById('close-wishlist-btn');
    const wishlistItemsContainer = document.getElementById('wishlist-items-container');
    const wishlistCount = document.getElementById('wishlist-count');
    const wishlistItemsTag = document.getElementById('wishlist-items-tag');

    // Orders Elements
    const ordersPanel = document.getElementById('orders-panel');
    const ordersBackdrop = document.getElementById('orders-backdrop');
    const navOrdersBtn = document.getElementById('nav-orders-btn');
    const closeOrdersBtn = document.getElementById('close-orders-btn');
    const ordersItemsContainer = document.getElementById('orders-items-container');
    const ordersCountTag = document.getElementById('orders-count-tag');
    const footerOrdersBtn = document.getElementById('footer-orders-btn');
    const footerWishlistBtn = document.getElementById('footer-wishlist-btn');

    // Auth & Utilities
    const authButtons = document.getElementById('auth-buttons');
    const toastContainer = document.getElementById('toast-container');

    function getToken() {
        return localStorage.getItem('token');
    }

    function clearAuthSession() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        updateNavbarAuth();
    }

    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.textContent = message;
        toastContainer.appendChild(toast);

        setTimeout(() => {
            toast.remove();
        }, 3200);
    }

    // ==========================================
    // Navigation & Auth State
    // ==========================================
    function updateNavbarAuth() {
        const token = getToken();
        const user = readJsonStorage('user', null);

        if (token && user) {
            authButtons.innerHTML = `
                <span class="user-pill">${escapeHtml(user.username || 'Account')}</span>
                <button type="button" class="btn btn-secondary btn-sm" id="logout-btn">Sign out</button>
            `;
        } else {
            authButtons.innerHTML = `
                <a href="login.html" class="btn btn-ghost btn-sm" id="nav-login">Sign in</a>
                <a href="signup.html" class="btn btn-primary btn-sm" id="nav-signup">Create account</a>
            `;
        }
    }

    // ==========================================
    // Drawer Controls
    // ==========================================
    function closeAllDrawers() {
        [cartPanel, wishlistPanel, ordersPanel].forEach(p => p.classList.remove('open'));
        [cartBackdrop, wishlistBackdrop, ordersBackdrop].forEach(b => b.classList.remove('open'));
    }

    function openDrawer(panel, backdrop) {
        closeAllDrawers();
        panel.classList.add('open');
        backdrop.classList.add('open');
    }

    // ==========================================
    // Catalog & Featured Product
    // ==========================================
    async function fetchProducts() {
        try {
            const res = await fetch('/api/products?limit=48');
            if (!res.ok) throw new Error('Failed to load catalog');
            const data = await res.json();
            const items = Array.isArray(data) ? data : (data.products || []);
            allProducts = items.length > 0 ? items : fallbackProducts;
        } catch (err) {
            console.warn('Catalog fallback active:', err);
            allProducts = fallbackProducts;
        }

        // Pick featured item for hero (prefer Nebula Headphones, else first item)
        featuredProduct = allProducts.find(p => p.name && p.name.toLowerCase().includes('nebula')) || allProducts[0];
        if (featuredProduct) {
            heroFeatureImg.src = featuredProduct.image || FALLBACK_IMAGE;
            heroFeatureImg.alt = featuredProduct.name;
            heroFeatureCat.textContent = `${featuredProduct.category || 'Featured'} · In stock`;
            heroFeatureName.textContent = featuredProduct.name;
            heroFeaturePrice.textContent = `$${Number(featuredProduct.price).toFixed(2)}`;
        }

        applyFilters();
    }

    function selectCategory(category) {
        activeCategory = category;
        document.querySelectorAll('.category-pill').forEach(p => {
            p.classList.toggle('active', p.dataset.category === category);
        });
        applyFilters();
    }

    function applyFilters() {
        let filtered = [...allProducts];

        if (searchQuery.trim() !== '') {
            const q = searchQuery.toLowerCase().trim();
            filtered = filtered.filter(p =>
                (p.name && p.name.toLowerCase().includes(q)) ||
                (p.description && p.description.toLowerCase().includes(q)) ||
                (p.category && p.category.toLowerCase().includes(q))
            );
        }

        if (activeCategory !== 'all') {
            filtered = filtered.filter(p =>
                p.category && p.category.toLowerCase() === activeCategory.toLowerCase()
            );
        }

        if (sortOrder === 'price_asc') {
            filtered.sort((a, b) => a.price - b.price);
        } else if (sortOrder === 'price_desc') {
            filtered.sort((a, b) => b.price - a.price);
        } else if (sortOrder === 'name_asc') {
            filtered.sort((a, b) => a.name.localeCompare(b.name));
        }

        displayedProducts = filtered;
        catalogCountLabel.textContent = `${filtered.length} product${filtered.length === 1 ? '' : 's'} available`;
        renderProducts(displayedProducts);
    }

    function renderProducts(items) {
        if (!items || items.length === 0) {
            productsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>No products match that filter</h3>
                    <p>Try clearing your search or selecting another category.</p>
                </div>
            `;
            return;
        }

        productsContainer.innerHTML = items.map(p => {
            const safeId = escapeHtml(p._id);
            const safeName = escapeHtml(p.name);
            const safeDesc = escapeHtml(p.description || '');
            const safeCat = escapeHtml(p.category || 'Hardware');
            const safeImg = escapeHtml(p.image || FALLBACK_IMAGE);
            const isWishlisted = wishlist.some(item => item._id === p._id);

            return `
                <article class="product-card">
                    <div class="product-image-container">
                        <img src="${safeImg}" alt="${safeName}" class="product-image" loading="lazy">
                        <button type="button" class="card-wishlist-btn ${isWishlisted ? 'active' : ''}" data-id="${safeId}" aria-label="${isWishlisted ? 'Remove from saved items' : 'Save item'}">
                            ${heartSvg(isWishlisted)}
                        </button>
                    </div>
                    <div class="product-details">
                        <span class="product-category-tag">${safeCat}</span>
                        <h3 class="product-title">${safeName}</h3>
                        <p class="product-description">${safeDesc}</p>
                        <div class="product-footer">
                            <span class="product-price tabular">$${Number(p.price).toFixed(2)}</span>
                            <button type="button" class="btn btn-primary btn-sm add-to-cart-btn" data-id="${safeId}">Add to bag</button>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    }

    // ==========================================
    // Cart & Checkout
    // ==========================================
    function renderCart() {
        const totalItemsCount = cart.reduce((sum, item) => sum + item.quantity, 0);
        cartCount.textContent = totalItemsCount;
        cartCount.classList.toggle('empty', totalItemsCount === 0);
        cartItemsTag.textContent = `${totalItemsCount} item${totalItemsCount === 1 ? '' : 's'}`;

        const rawSubtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
        const discountAmount = rawSubtotal * discountRate;
        const finalTotal = Math.max(0, rawSubtotal - discountAmount);

        cartSubtotal.textContent = `$${rawSubtotal.toFixed(2)}`;
        cartDiscount.textContent = `-$${discountAmount.toFixed(2)}`;
        discountRow.style.display = discountRate > 0 ? 'flex' : 'none';
        cartTotalPrice.textContent = `$${finalTotal.toFixed(2)}`;

        if (cart.length === 0) {
            cartItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Your bag is empty</h3>
                    <p>Add hardware from the catalog to start an order.</p>
                </div>
            `;
        } else {
            cartItemsContainer.innerHTML = cart.map(item => `
                <div class="drawer-item-card">
                    <img src="${escapeHtml(item.image || FALLBACK_IMAGE)}" alt="${escapeHtml(item.name)}" class="drawer-item-thumb">
                    <div class="drawer-item-info">
                        <div>
                            <div class="drawer-item-name">${escapeHtml(item.name)}</div>
                            <div class="drawer-item-price tabular">$${(item.price * item.quantity).toFixed(2)}</div>
                        </div>
                        <div class="drawer-item-actions">
                            <div class="qty-stepper">
                                <button type="button" class="qty-btn" data-action="dec" data-id="${escapeHtml(item._id)}" aria-label="Decrease quantity">-</button>
                                <span class="qty-value">${item.quantity}</span>
                                <button type="button" class="qty-btn" data-action="inc" data-id="${escapeHtml(item._id)}" aria-label="Increase quantity">+</button>
                            </div>
                            <button type="button" class="item-remove-btn" data-id="${escapeHtml(item._id)}" aria-label="Remove item">
                                ${trashSvg()}
                            </button>
                        </div>
                    </div>
                </div>
            `).join('');
        }

        localStorage.setItem('luxeshop_cart', JSON.stringify(cart));
    }

    function addToCart(product) {
        const existing = cart.find(i => i._id === product._id);
        if (existing) {
            existing.quantity += 1;
        } else {
            cart.push({
                _id: product._id,
                name: product.name,
                price: Number(product.price),
                image: product.image,
                quantity: 1
            });
        }
        renderCart();
        showToast(`Added "${product.name}" to your bag`);
    }

    function updateCartQuantity(id, action) {
        const item = cart.find(i => i._id === id);
        if (!item) return;

        if (action === 'inc') {
            item.quantity += 1;
        } else if (action === 'dec') {
            item.quantity -= 1;
            if (item.quantity <= 0) {
                cart = cart.filter(i => i._id !== id);
            }
        }
        renderCart();
    }

    function removeCartItem(id) {
        const item = cart.find(i => i._id === id);
        cart = cart.filter(i => i._id !== id);
        renderCart();
        if (item) showToast(`Removed "${item.name}" from bag`);
    }

    async function placeOrder() {
        if (cart.length === 0) {
            showToast('Your shopping bag is empty', 'error');
            return;
        }

        const token = getToken();
        if (!token) {
            showToast('Sign in to complete your order', 'error');
            setTimeout(() => {
                window.location.href = 'login.html?redirect=checkout';
            }, 600);
            return;
        }

        const invalidItem = cart.find(item => !OBJECT_ID_RE.test(item._id));
        if (invalidItem) {
            showToast('Store catalog is offline; refresh once backend is reachable', 'error');
            return;
        }

        const street = shipStreet.value.trim();
        const city = shipCity.value.trim();
        if (!street || !city) {
            showToast('Please enter a street address and city', 'error');
            shipStreet.focus();
            return;
        }

        checkoutBtn.disabled = true;
        checkoutBtn.textContent = 'Placing order...';

        try {
            const res = await fetch('/api/orders', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${token}`
                },
                body: JSON.stringify({
                    items: cart.map(item => ({
                        product: item._id,
                        quantity: item.quantity
                    })),
                    shippingAddress: {
                        street,
                        city,
                        state: shipState.value.trim(),
                        zipCode: shipZip.value.trim(),
                        country: shipCountry.value.trim() || 'India'
                    }
                })
            });

            const data = await res.json();

            if (res.status === 401) {
                clearAuthSession();
                showToast('Session expired — please sign in again', 'error');
                setTimeout(() => { window.location.href = 'login.html?redirect=checkout'; }, 700);
                return;
            }

            if (!res.ok) {
                showToast(data.message || 'Unable to place order', 'error');
                return;
            }

            const shortId = data.order?._id ? data.order._id.slice(-6).toUpperCase() : '';
            cart = [];
            discountRate = 0;
            promoInput.value = '';
            renderCart();
            closeAllDrawers();
            showToast(`Order ${shortId ? '#' + shortId + ' ' : ''}placed successfully`);
        } catch (err) {
            showToast('Unable to reach server to place order', 'error');
        } finally {
            checkoutBtn.disabled = false;
            checkoutBtn.textContent = 'Place order';
        }
    }

    // ==========================================
    // Wishlist (API-synced when signed in)
    // ==========================================
    async function syncWishlistFromServer() {
        const token = getToken();
        if (!token) return;

        try {
            const res = await fetch('/api/wishlist', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401) {
                clearAuthSession();
                return;
            }
            if (!res.ok) return;
            const data = await res.json();
            if (Array.isArray(data.products)) {
                wishlist = data.products;
                renderWishlist();
                renderProducts(displayedProducts);
            }
        } catch {
            // Keep cached wishlist if offline
        }
    }

    function renderWishlist() {
        wishlistCount.textContent = wishlist.length;
        wishlistCount.classList.toggle('empty', wishlist.length === 0);
        wishlistItemsTag.textContent = `${wishlist.length} item${wishlist.length === 1 ? '' : 's'}`;

        if (wishlist.length === 0) {
            wishlistItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>No saved items</h3>
                    <p>Tap the heart icon on any product to save it for later.</p>
                </div>
            `;
        } else {
            wishlistItemsContainer.innerHTML = wishlist.map(item => `
                <div class="drawer-item-card">
                    <img src="${escapeHtml(item.image || FALLBACK_IMAGE)}" alt="${escapeHtml(item.name)}" class="drawer-item-thumb">
                    <div class="drawer-item-info">
                        <div>
                            <div class="drawer-item-name">${escapeHtml(item.name)}</div>
                            <div class="drawer-item-price tabular">$${Number(item.price).toFixed(2)}</div>
                        </div>
                        <div class="drawer-item-actions">
                            <button type="button" class="btn btn-primary btn-sm move-to-cart-btn" data-id="${escapeHtml(item._id)}">Move to bag</button>
                            <button type="button" class="item-remove-btn remove-wishlist-btn" data-id="${escapeHtml(item._id)}" aria-label="Remove from saved items">
                                ${trashSvg()}
                            </button>
                        </div>
                    </div>
                </div>
            `).join('');
        }

        localStorage.setItem('luxeshop_wishlist', JSON.stringify(wishlist));
    }

    async function toggleWishlist(product) {
        const token = getToken();
        const exists = wishlist.some(i => i._id === product._id);

        if (token && OBJECT_ID_RE.test(product._id)) {
            try {
                const res = exists
                    ? await fetch(`/api/wishlist/${encodeURIComponent(product._id)}`, {
                        method: 'DELETE',
                        headers: { 'Authorization': `Bearer ${token}` }
                    })
                    : await fetch('/api/wishlist', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({ productId: product._id })
                    });

                if (res.status === 401) {
                    clearAuthSession();
                } else if (res.ok) {
                    const data = await res.json();
                    if (data.wishlist && Array.isArray(data.wishlist.products)) {
                        wishlist = data.wishlist.products;
                        renderWishlist();
                        renderProducts(displayedProducts);
                        showToast(exists ? 'Removed from saved items' : `Saved "${product.name}"`);
                        return;
                    }
                }
            } catch {
                // Fall through to local update
            }
        }

        if (exists) {
            wishlist = wishlist.filter(i => i._id !== product._id);
            showToast('Removed from saved items');
        } else {
            wishlist.push({
                _id: product._id,
                name: product.name,
                price: Number(product.price),
                image: product.image
            });
            showToast(`Saved "${product.name}"`);
        }
        renderWishlist();
        renderProducts(displayedProducts);
    }

    async function removeWishlistById(id) {
        const token = getToken();
        if (token && OBJECT_ID_RE.test(id)) {
            try {
                const res = await fetch(`/api/wishlist/${encodeURIComponent(id)}`, {
                    method: 'DELETE',
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (res.ok) {
                    const data = await res.json();
                    if (data.wishlist && Array.isArray(data.wishlist.products)) {
                        wishlist = data.wishlist.products;
                        renderWishlist();
                        renderProducts(displayedProducts);
                        return;
                    }
                }
            } catch {
                // Fall back to local removal
            }
        }
        wishlist = wishlist.filter(p => p._id !== id);
        renderWishlist();
        renderProducts(displayedProducts);
    }

    // ==========================================
    // Order History
    // ==========================================
    async function loadOrders() {
        const token = getToken();
        if (!token) {
            ordersCountTag.textContent = 'Sign in required';
            ordersItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Sign in to view orders</h3>
                    <p style="margin-bottom: 16px;">Track recent purchases or cancel pending orders from your account.</p>
                    <a href="login.html" class="btn btn-primary btn-sm">Sign in</a>
                </div>
            `;
            return;
        }

        ordersItemsContainer.innerHTML = `
            <div class="loading-state">
                <div class="spinner"></div>
                <p>Loading orders...</p>
            </div>
        `;

        try {
            const res = await fetch('/api/orders', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401) {
                clearAuthSession();
                loadOrders();
                return;
            }
            const data = await res.json();
            orders = Array.isArray(data.orders) ? data.orders : [];
            renderOrders();
        } catch {
            ordersItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Unable to load orders</h3>
                    <p>Please check your connection and try again.</p>
                </div>
            `;
        }
    }

    function renderOrders() {
        ordersCountTag.textContent = `${orders.length} order${orders.length === 1 ? '' : 's'}`;

        if (orders.length === 0) {
            ordersItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>No orders yet</h3>
                    <p>Orders you place will appear here.</p>
                </div>
            `;
            return;
        }

        ordersItemsContainer.innerHTML = orders.map(order => {
            const shortId = escapeHtml(order._id.slice(-6).toUpperCase());
            const status = escapeHtml(order.status || 'pending');
            const dateStr = order.createdAt
                ? new Date(order.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                : '';
            const itemsHtml = (order.items || []).map(item =>
                `<div>${escapeHtml(item.quantity)} × ${escapeHtml(item.name)}</div>`
            ).join('');
            const canCancel = ['pending', 'confirmed'].includes(order.status);

            return `
                <div class="order-card">
                    <div class="order-card-top">
                        <span class="order-id">#${shortId} · ${escapeHtml(dateStr)}</span>
                        <span class="order-status ${status}">${status}</span>
                    </div>
                    <div class="order-items-list">${itemsHtml}</div>
                    <div class="order-card-bottom">
                        <span class="mono tabular">$${Number(order.totalPrice).toFixed(2)}</span>
                        ${canCancel ? `<button type="button" class="btn btn-danger-ghost btn-sm cancel-order-btn" data-id="${escapeHtml(order._id)}">Cancel order</button>` : ''}
                    </div>
                </div>
            `;
        }).join('');
    }

    async function cancelOrderById(orderId) {
        const token = getToken();
        if (!token) return;

        try {
            const res = await fetch(`/api/orders/${encodeURIComponent(orderId)}/cancel`, {
                method: 'PUT',
                headers: { 'Authorization': `Bearer ${token}` }
            });
            const data = await res.json();
            if (!res.ok) {
                showToast(data.message || 'Unable to cancel order', 'error');
                return;
            }
            showToast('Order cancelled');
            loadOrders();
        } catch {
            showToast('Unable to reach server', 'error');
        }
    }

    // ==========================================
    // Event Listeners
    // ==========================================
    function setupEventListeners() {
        let searchTimeout;
        globalSearchInput.addEventListener('input', (e) => {
            clearTimeout(searchTimeout);
            searchQuery = e.target.value;
            searchClearBtn.style.display = searchQuery ? 'inline-flex' : 'none';
            searchTimeout = setTimeout(applyFilters, 220);
        });

        searchClearBtn.addEventListener('click', () => {
            globalSearchInput.value = '';
            searchQuery = '';
            searchClearBtn.style.display = 'none';
            applyFilters();
        });

        categoryPillsContainer.addEventListener('click', (e) => {
            const pill = e.target.closest('.category-pill');
            if (pill) selectCategory(pill.dataset.category);
        });

        document.querySelectorAll('.footer-cat-btn').forEach(btn => {
            btn.addEventListener('click', () => {
                selectCategory(btn.dataset.category);
                document.getElementById('catalog-section').scrollIntoView();
            });
        });

        heroFeaturedCatBtn.addEventListener('click', () => {
            selectCategory('Electronics');
            document.getElementById('catalog-section').scrollIntoView();
        });

        navAudioBtn.addEventListener('click', () => {
            selectCategory('Audio');
            document.getElementById('catalog-section').scrollIntoView();
        });

        heroAddBtn.addEventListener('click', () => {
            if (featuredProduct) addToCart(featuredProduct);
        });

        sortSelect.addEventListener('change', (e) => {
            sortOrder = e.target.value;
            applyFilters();
        });

        // Drawers
        cartToggleBtn.addEventListener('click', () => openDrawer(cartPanel, cartBackdrop));
        closeCartBtn.addEventListener('click', closeAllDrawers);
        cartBackdrop.addEventListener('click', closeAllDrawers);

        wishlistToggleBtn.addEventListener('click', () => openDrawer(wishlistPanel, wishlistBackdrop));
        footerWishlistBtn.addEventListener('click', () => openDrawer(wishlistPanel, wishlistBackdrop));
        closeWishlistBtn.addEventListener('click', closeAllDrawers);
        wishlistBackdrop.addEventListener('click', closeAllDrawers);

        const openOrdersDrawer = () => {
            openDrawer(ordersPanel, ordersBackdrop);
            loadOrders();
        };
        navOrdersBtn.addEventListener('click', openOrdersDrawer);
        footerOrdersBtn.addEventListener('click', openOrdersDrawer);
        closeOrdersBtn.addEventListener('click', closeAllDrawers);
        ordersBackdrop.addEventListener('click', closeAllDrawers);

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeAllDrawers();
        });

        // Product Grid Delegated Events
        productsContainer.addEventListener('click', (e) => {
            const addBtn = e.target.closest('.add-to-cart-btn');
            if (addBtn) {
                const prod = allProducts.find(p => p._id === addBtn.dataset.id);
                if (prod) addToCart(prod);
                return;
            }

            const wishBtn = e.target.closest('.card-wishlist-btn');
            if (wishBtn) {
                const prod = allProducts.find(p => p._id === wishBtn.dataset.id);
                if (prod) toggleWishlist(prod);
            }
        });

        // Cart Events
        cartItemsContainer.addEventListener('click', (e) => {
            const removeBtn = e.target.closest('.item-remove-btn');
            if (removeBtn) {
                removeCartItem(removeBtn.dataset.id);
                return;
            }
            const qtyBtn = e.target.closest('.qty-btn');
            if (qtyBtn) {
                updateCartQuantity(qtyBtn.dataset.id, qtyBtn.dataset.action);
            }
        });

        // Wishlist Events
        wishlistItemsContainer.addEventListener('click', async (e) => {
            const moveBtn = e.target.closest('.move-to-cart-btn');
            if (moveBtn) {
                const id = moveBtn.dataset.id;
                const prod = wishlist.find(p => p._id === id);
                if (prod) {
                    addToCart(prod);
                    await removeWishlistById(id);
                }
                return;
            }

            const removeBtn = e.target.closest('.remove-wishlist-btn');
            if (removeBtn) {
                await removeWishlistById(removeBtn.dataset.id);
            }
        });

        // Orders Events
        ordersItemsContainer.addEventListener('click', (e) => {
            const cancelBtn = e.target.closest('.cancel-order-btn');
            if (cancelBtn) {
                cancelBtn.disabled = true;
                cancelOrderById(cancelBtn.dataset.id);
            }
        });

        // Promo Code
        promoApplyBtn.addEventListener('click', () => {
            const code = promoInput.value.trim().toUpperCase();
            if (code === 'LUXE10' || code === 'CLOUD10') {
                discountRate = 0.10;
                showToast('10% estimate applied in bag');
                renderCart();
            } else if (!code) {
                showToast('Enter a promo code', 'error');
            } else {
                showToast('Invalid promo code. Try LUXE10', 'error');
            }
        });

        // Checkout
        checkoutBtn.addEventListener('click', placeOrder);

        // Logout
        authButtons.addEventListener('click', (e) => {
            if (e.target.id === 'logout-btn') {
                clearAuthSession();
                showToast('Signed out');
            }
        });
    }

    async function init() {
        updateNavbarAuth();
        renderCart();
        renderWishlist();
        setupEventListeners();
        await fetchProducts();
        await syncWishlistFromServer();

        if (window.location.hash === '#checkout') {
            openDrawer(cartPanel, cartBackdrop);
        }
    }

    init();
});
