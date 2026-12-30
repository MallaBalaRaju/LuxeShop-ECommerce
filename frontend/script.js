/**
 * LuxeShop Storefront Application Logic
 * Fully integrated with Express + MongoDB REST APIs:
 *   - GET  /api/auth/me
 *   - GET  /api/products (search, category, minPrice, maxPrice, sort, page, limit)
 *   - GET  /api/products/:id (details + related products)
 *   - GET  /api/coupons & POST /api/coupons/validate
 *   - GET  /api/wishlist, POST /api/wishlist, DELETE /api/wishlist/:productId
 *   - GET  /api/orders, POST /api/orders (simulated checkout), PUT /api/orders/:id/cancel
 */

document.addEventListener('DOMContentLoaded', () => {
    const FALLBACK_IMAGE = 'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80';
    const OBJECT_ID_RE = /^[a-f0-9]{24}$/i;
    const CATALOG_LIMIT = 6;
    const ORDERS_LIMIT = 6;

    // ==========================================
    // Utilities
    // ==========================================
    function readJsonStorage(key, fallback) {
        try {
            const raw = localStorage.getItem(key);
            return raw ? JSON.parse(raw) : fallback;
        } catch {
            localStorage.removeItem(key);
            return fallback;
        }
    }

    function safeImageUrl(value) {
        if (typeof value !== 'string') return FALLBACK_IMAGE;
        const trimmed = value.trim();
        if (!trimmed) return FALLBACK_IMAGE;
        if (trimmed.startsWith('/')) return trimmed;
        try {
            const parsed = new URL(trimmed);
            if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
                return parsed.href;
            }
        } catch {
            // Invalid URL
        }
        return FALLBACK_IMAGE;
    }

    function escapeHtml(value) {
        return String(value ?? '')
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#39;');
    }

    function formatCurrency(value) {
        return `$${Number(value || 0).toFixed(2)}`;
    }

    function heartSvg(filled) {
        return `<svg width="16" height="16" viewBox="0 0 24 24" fill="${filled ? 'currentColor' : 'none'}" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"></path></svg>`;
    }

    function trashSvg() {
        return `<svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"></path><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"></path><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"></path></svg>`;
    }

    function closeSvg() {
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M18 6 6 18M6 6l12 12"></path></svg>`;
    }

    function starSvg() {
        return `<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" stroke="none"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"></polygon></svg>`;
    }

    function checkCircleSvg() {
        return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path><polyline points="22 4 12 14.01 9 11.01"></polyline></svg>`;
    }

    function round2(n) {
        return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
    }

    function getToken() {
        return localStorage.getItem('token');
    }

    function showToast(message, type = 'success') {
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
        toast.textContent = message;
        toastContainer.appendChild(toast);
        setTimeout(() => toast.remove(), 3400);
    }

    // ==========================================
    // Application State
    // ==========================================
    const state = {
        products: [],
        categories: [],
        featuredProduct: null,
        totalProducts: 0,
        currentPage: 1,
        totalPages: 1,
        filters: {
            search: '',
            category: 'all',
            minPrice: '',
            maxPrice: '',
            sort: 'featured'
        },
        cart: readJsonStorage('luxeshop_cart', []).filter(i => i && OBJECT_ID_RE.test(i._id)),
        wishlist: readJsonStorage('luxeshop_wishlist', []),
        coupons: [],
        appliedCoupon: null, // { code, discountAmount, subtotal, shippingCost, totalPrice, message }
        freeShippingThreshold: 150,
        standardShippingCost: 12,
        orders: [],
        ordersPage: 1,
        ordersTotalPages: 1,
        ordersTotal: 0,
        pendingCancelOrderId: null,
        detailQuantity: 1,
        detailProduct: null
    };

    // ==========================================
    // DOM Elements
    // ==========================================
    const productsContainer = document.getElementById('products-container');
    const catalogCountLabel = document.getElementById('catalog-count-label');
    const categoryPillsContainer = document.getElementById('category-pills');
    const sortSelect = document.getElementById('sort-select');
    const priceFilterForm = document.getElementById('price-filter-form');
    const minPriceInput = document.getElementById('min-price-input');
    const maxPriceInput = document.getElementById('max-price-input');
    const activeFiltersBar = document.getElementById('active-filters');
    const activeFilterChips = document.getElementById('active-filter-chips');
    const clearFiltersBtn = document.getElementById('clear-filters-btn');
    const paginationBar = document.getElementById('pagination-bar');
    const paginationSummary = document.getElementById('pagination-summary');
    const paginationControls = document.getElementById('pagination-controls');

    // Header & Search
    const navSearchForm = document.getElementById('nav-search-form');
    const globalSearchInput = document.getElementById('global-search-input');
    const searchClearBtn = document.getElementById('search-clear-btn');
    const authButtons = document.getElementById('auth-buttons');
    const navOrdersBtn = document.getElementById('nav-orders-btn');

    // Mobile Nav
    const mobileMenuBtn = document.getElementById('mobile-menu-btn');
    const mobileNavDrawer = document.getElementById('mobile-nav-drawer');
    const mobileNavBackdrop = document.getElementById('mobile-nav-backdrop');
    const closeMobileNavBtn = document.getElementById('close-mobile-nav-btn');
    const mobileSearchForm = document.getElementById('mobile-search-form');
    const mobileSearchInput = document.getElementById('mobile-search-input');
    const mobileAuthButtons = document.getElementById('mobile-auth-buttons');
    const mobileOrdersBtn = document.getElementById('mobile-orders-btn');
    const mobileWishlistBtn = document.getElementById('mobile-wishlist-btn');

    // Hero
    const heroFeatureImg = document.getElementById('hero-feature-img');
    const heroFeatureCat = document.getElementById('hero-feature-cat');
    const heroFeatureName = document.getElementById('hero-feature-name');
    const heroFeaturePrice = document.getElementById('hero-feature-price');
    const heroAddBtn = document.getElementById('hero-add-btn');
    const heroDetailBtn = document.getElementById('hero-detail-btn');
    const heroAudioBtn = document.getElementById('hero-audio-btn');
    const viewAllCollectionsBtn = document.getElementById('view-all-collections-btn');

    // Bag Drawer
    const cartPanel = document.getElementById('cart-panel');
    const cartBackdrop = document.getElementById('cart-backdrop');
    const cartToggleBtn = document.getElementById('cart-toggle-btn');
    const closeCartBtn = document.getElementById('close-cart-btn');
    const cartItemsContainer = document.getElementById('cart-items-container');
    const cartCount = document.getElementById('cart-count');
    const cartItemsTag = document.getElementById('cart-items-tag');
    const cartSubtotal = document.getElementById('cart-subtotal');
    const discountRow = document.getElementById('discount-row');
    const discountLabel = document.getElementById('discount-label');
    const cartDiscount = document.getElementById('cart-discount');
    const cartShipping = document.getElementById('cart-shipping');
    const cartTotalPrice = document.getElementById('cart-total-price');
    const shippingNudge = document.getElementById('shipping-nudge');
    const promoForm = document.getElementById('promo-form');
    const promoInput = document.getElementById('promo-input');
    const promoApplyBtn = document.getElementById('promo-apply-btn');
    const couponFeedback = document.getElementById('coupon-feedback');
    const availableCouponsList = document.getElementById('available-coupons-list');
    const checkoutBtn = document.getElementById('checkout-btn');

    // Wishlist Drawer
    const wishlistPanel = document.getElementById('wishlist-panel');
    const wishlistBackdrop = document.getElementById('wishlist-backdrop');
    const wishlistToggleBtn = document.getElementById('wishlist-toggle-btn');
    const closeWishlistBtn = document.getElementById('close-wishlist-btn');
    const wishlistItemsContainer = document.getElementById('wishlist-items-container');
    const wishlistCount = document.getElementById('wishlist-count');
    const wishlistItemsTag = document.getElementById('wishlist-items-tag');

    // Orders Drawer
    const ordersPanel = document.getElementById('orders-panel');
    const ordersBackdrop = document.getElementById('orders-backdrop');
    const closeOrdersBtn = document.getElementById('close-orders-btn');
    const ordersItemsContainer = document.getElementById('orders-items-container');
    const ordersCountTag = document.getElementById('orders-count-tag');
    const ordersPaginationFooter = document.getElementById('orders-pagination-footer');
    const ordersPrevBtn = document.getElementById('orders-prev-btn');
    const ordersNextBtn = document.getElementById('orders-next-btn');
    const ordersPageLabel = document.getElementById('orders-page-label');

    // Product Detail Modal
    const productModal = document.getElementById('product-modal');
    const productModalBackdrop = document.getElementById('product-modal-backdrop');
    const closeProductModalBtn = document.getElementById('close-product-modal-btn');
    const productModalContent = document.getElementById('product-modal-content');

    // Checkout Modal
    const checkoutModal = document.getElementById('checkout-modal');
    const checkoutModalBackdrop = document.getElementById('checkout-modal-backdrop');
    const closeCheckoutModalBtn = document.getElementById('close-checkout-modal-btn');
    const checkoutModalBody = document.getElementById('checkout-modal-body');

    // Cancel Confirm Modal
    const confirmModal = document.getElementById('confirm-modal');
    const confirmModalBackdrop = document.getElementById('confirm-modal-backdrop');
    const confirmCancelDismiss = document.getElementById('confirm-cancel-dismiss');
    const confirmCancelAccept = document.getElementById('confirm-cancel-accept');

    // Footer Links
    const footerOrdersBtn = document.getElementById('footer-orders-btn');
    const footerWishlistBtn = document.getElementById('footer-wishlist-btn');
    const footerBagBtn = document.getElementById('footer-bag-btn');
    const toastContainer = document.getElementById('toast-container');

    // ==========================================
    // Drawer & Modal Controls
    // ==========================================
    function closeAllDrawers() {
        [cartPanel, wishlistPanel, ordersPanel, mobileNavDrawer].forEach(el => el.classList.remove('open'));
        [cartBackdrop, wishlistBackdrop, ordersBackdrop, mobileNavBackdrop].forEach(el => el.classList.remove('open'));
        mobileMenuBtn.setAttribute('aria-expanded', 'false');
    }

    function openDrawer(panel, backdrop) {
        closeAllDrawers();
        panel.classList.add('open');
        backdrop.classList.add('open');
    }

    function openModal(modal, backdrop) {
        closeAllDrawers();
        modal.hidden = false;
        backdrop.hidden = false;
        document.body.style.overflow = 'hidden';
    }

    function closeModal(modal, backdrop) {
        modal.hidden = true;
        backdrop.hidden = true;
        if (productModal.hidden && checkoutModal.hidden && confirmModal.hidden) {
            document.body.style.overflow = '';
        }
    }

    function closeAllOverlays() {
        closeAllDrawers();
        closeModal(productModal, productModalBackdrop);
        closeModal(checkoutModal, checkoutModalBackdrop);
        closeModal(confirmModal, confirmModalBackdrop);
    }

    // ==========================================
    // Auth Session Management
    // ==========================================
    function clearAuthSession() {
        localStorage.removeItem('token');
        localStorage.removeItem('user');
        updateAuthUI();
    }

    function updateAuthUI() {
        const token = getToken();
        const user = readJsonStorage('user', null);

        if (token && user) {
            const safeName = escapeHtml(user.username || user.email || 'Account');
            authButtons.innerHTML = `
                <span class="user-pill" title="${safeName}">${safeName}</span>
                <button type="button" class="btn btn-secondary btn-sm" id="logout-btn">Sign out</button>
            `;
            mobileAuthButtons.innerHTML = `
                <div class="user-pill" style="max-width:none;">Signed in as ${safeName}</div>
                <button type="button" class="btn btn-secondary btn-block" id="mobile-logout-btn">Sign out</button>
            `;
        } else {
            authButtons.innerHTML = `
                <a href="login.html" class="btn btn-ghost btn-sm" id="nav-login">Sign in</a>
                <a href="signup.html" class="btn btn-primary btn-sm" id="nav-signup">Register</a>
            `;
            mobileAuthButtons.innerHTML = `
                <a href="login.html" class="btn btn-secondary btn-block">Sign in</a>
                <a href="signup.html" class="btn btn-primary btn-block">Create account</a>
            `;
        }
    }

    async function verifySession() {
        const token = getToken();
        if (!token) return false;
        try {
            const res = await fetch('/api/auth/me', {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401) {
                clearAuthSession();
                return false;
            }
            if (res.ok) {
                const data = await res.json();
                if (data.user) {
                    localStorage.setItem('user', JSON.stringify(data.user));
                    updateAuthUI();
                    return true;
                }
            }
        } catch {
            // Keep existing local session if temporarily offline
        }
        return Boolean(getToken());
    }

    // ==========================================
    // Backend-Driven Catalog (Search, Filter, Sort, Pagination)
    // ==========================================
    function buildProductsQuery() {
        const params = new URLSearchParams();
        params.set('page', String(state.currentPage));
        params.set('limit', String(CATALOG_LIMIT));
        params.set('sort', state.filters.sort);
        if (state.filters.search.trim()) params.set('search', state.filters.search.trim());
        if (state.filters.category && state.filters.category !== 'all') params.set('category', state.filters.category);
        if (state.filters.minPrice !== '') params.set('minPrice', state.filters.minPrice);
        if (state.filters.maxPrice !== '') params.set('maxPrice', state.filters.maxPrice);
        return params.toString();
    }

    function syncFiltersToUrl() {
        const params = new URLSearchParams();
        if (state.filters.search.trim()) params.set('search', state.filters.search.trim());
        if (state.filters.category !== 'all') params.set('category', state.filters.category);
        if (state.filters.minPrice !== '') params.set('minPrice', state.filters.minPrice);
        if (state.filters.maxPrice !== '') params.set('maxPrice', state.filters.maxPrice);
        if (state.filters.sort !== 'featured') params.set('sort', state.filters.sort);
        if (state.currentPage > 1) params.set('page', String(state.currentPage));

        const queryStr = params.toString();
        const nextUrl = `${window.location.pathname}${queryStr ? '?' + queryStr : ''}${window.location.hash}`;
        window.history.replaceState(null, '', nextUrl);
    }

    function readFiltersFromUrl() {
        const params = new URLSearchParams(window.location.search);
        state.filters.search = params.get('search') || '';
        state.filters.category = params.get('category') || 'all';
        state.filters.minPrice = params.get('minPrice') || '';
        state.filters.maxPrice = params.get('maxPrice') || '';
        state.filters.sort = params.get('sort') || 'featured';
        state.currentPage = Math.max(1, parseInt(params.get('page'), 10) || 1);

        globalSearchInput.value = state.filters.search;
        mobileSearchInput.value = state.filters.search;
        searchClearBtn.hidden = !state.filters.search;
        minPriceInput.value = state.filters.minPrice;
        maxPriceInput.value = state.filters.maxPrice;
        sortSelect.value = state.filters.sort;
    }

    async function fetchFeaturedHeroProduct() {
        try {
            const res = await fetch('/api/products?sort=featured&limit=1');
            if (!res.ok) return;
            const data = await res.json();
            const item = data.products && data.products[0];
            if (!item) return;
            state.featuredProduct = item;
            heroFeatureImg.src = safeImageUrl(item.image);
            heroFeatureImg.alt = item.name;
            heroFeatureCat.textContent = `Featured · ${item.category || 'Studio'}`;
            heroFeatureName.textContent = item.name;
            heroFeaturePrice.textContent = formatCurrency(item.price);
        } catch {
            // Leave static hero placeholder image intact if offline
        }
    }

    async function fetchCatalog({ scroll = false } = {}) {
        productsContainer.innerHTML = Array.from({ length: CATALOG_LIMIT })
            .map(() => `<div class="skeleton-card" aria-hidden="true"></div>`)
            .join('');

        try {
            const query = buildProductsQuery();
            const res = await fetch(`/api/products?${query}`);
            const data = await res.json();
            if (!res.ok) {
                throw new Error(data.message || 'Unable to load catalog');
            }

            state.products = Array.isArray(data.products) ? data.products : [];
            state.categories = Array.isArray(data.categories) ? data.categories : [];
            state.totalProducts = Number(data.totalProducts || 0);
            state.currentPage = Number(data.currentPage || 1);
            state.totalPages = Number(data.totalPages || 1);

            renderCategoryPills();
            renderActiveFilters();
            renderProducts();
            renderPagination();
            syncFiltersToUrl();

            if (scroll) {
                document.getElementById('catalog-section').scrollIntoView({ behavior: 'smooth', block: 'start' });
            }
        } catch (err) {
            paginationBar.hidden = true;
            catalogCountLabel.textContent = 'Catalog unavailable';
            productsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Unable to load products</h3>
                    <p>${escapeHtml(err.message || 'Please check that the backend server and MongoDB are running.')}</p>
                    <button type="button" class="btn btn-primary btn-sm" id="retry-catalog-btn">Try again</button>
                </div>
            `;
            const retryBtn = document.getElementById('retry-catalog-btn');
            if (retryBtn) retryBtn.addEventListener('click', () => fetchCatalog());
        }
    }

    function renderCategoryPills() {
        const cats = ['all', ...state.categories];
        categoryPillsContainer.innerHTML = cats.map(cat => {
            const isAll = cat === 'all';
            const isActive = state.filters.category.toLowerCase() === cat.toLowerCase();
            return `<button type="button" class="category-pill ${isActive ? 'active' : ''}" data-category="${escapeHtml(cat)}">${isAll ? 'All' : escapeHtml(cat)}</button>`;
        }).join('');
    }

    function renderActiveFilters() {
        const chips = [];
        if (state.filters.search.trim()) {
            chips.push({ key: 'search', label: `Search: "${state.filters.search.trim()}"` });
        }
        if (state.filters.category !== 'all') {
            chips.push({ key: 'category', label: state.filters.category });
        }
        if (state.filters.minPrice !== '') {
            chips.push({ key: 'minPrice', label: `Min $${state.filters.minPrice}` });
        }
        if (state.filters.maxPrice !== '') {
            chips.push({ key: 'maxPrice', label: `Max $${state.filters.maxPrice}` });
        }

        if (chips.length === 0) {
            activeFiltersBar.hidden = true;
            activeFilterChips.innerHTML = '';
            return;
        }

        activeFiltersBar.hidden = false;
        activeFilterChips.innerHTML = chips.map(chip => `
            <span class="filter-chip">
                <span>${escapeHtml(chip.label)}</span>
                <button type="button" data-clear-key="${chip.key}" aria-label="Remove ${escapeHtml(chip.label)} filter">${closeSvg()}</button>
            </span>
        `).join('');
    }

    function renderProducts() {
        const count = state.totalProducts;
        catalogCountLabel.textContent = count === 0
            ? 'No matching products found'
            : `${count} product${count === 1 ? '' : 's'} available`;

        if (state.products.length === 0) {
            productsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>No products match these filters</h3>
                    <p>Try widening your price range, clearing your search query, or browsing another collection.</p>
                    <button type="button" class="btn btn-secondary btn-sm" id="empty-clear-filters-btn">Clear all filters</button>
                </div>
            `;
            const btn = document.getElementById('empty-clear-filters-btn');
            if (btn) btn.addEventListener('click', resetFilters);
            return;
        }

        productsContainer.innerHTML = state.products.map(p => {
            const safeId = escapeHtml(p._id);
            const safeName = escapeHtml(p.name);
            const safeDesc = escapeHtml(p.description || '');
            const safeCat = escapeHtml(p.category || 'Studio');
            const safeImg = escapeHtml(safeImageUrl(p.image));
            const rating = Number(p.rating || 4.8).toFixed(1);
            const isWishlisted = state.wishlist.some(item => item._id === p._id);

            return `
                <article class="product-card">
                    <div class="product-image-container">
                        <button type="button" class="product-image-btn view-detail-btn" data-id="${safeId}" aria-label="View details for ${safeName}">
                            <img src="${safeImg}" alt="${safeName}" class="product-image" loading="lazy">
                        </button>
                        <button type="button" class="card-wishlist-btn ${isWishlisted ? 'active' : ''}" data-id="${safeId}" aria-label="${isWishlisted ? 'Remove from wishlist' : 'Save to wishlist'}">
                            ${heartSvg(isWishlisted)}
                        </button>
                    </div>
                    <div class="product-details">
                        <div class="product-meta-row">
                            <span class="product-category-tag">${safeCat}</span>
                            <span class="product-rating" title="Customer rating">${starSvg()} ${rating}</span>
                        </div>
                        <button type="button" class="product-title-btn view-detail-btn" data-id="${safeId}">
                            <h3 class="product-title">${safeName}</h3>
                        </button>
                        <p class="product-description">${safeDesc}</p>
                        <div class="product-footer">
                            <span class="product-price tabular">${formatCurrency(p.price)}</span>
                            <div class="product-card-actions">
                                <button type="button" class="btn btn-ghost btn-sm view-detail-btn" data-id="${safeId}">Details</button>
                                <button type="button" class="btn btn-primary btn-sm add-to-cart-btn" data-id="${safeId}">Add to bag</button>
                            </div>
                        </div>
                    </div>
                </article>
            `;
        }).join('');
    }

    function renderPagination() {
        if (state.totalProducts === 0) {
            paginationBar.hidden = true;
            return;
        }
        paginationBar.hidden = false;
        const start = (state.currentPage - 1) * CATALOG_LIMIT + 1;
        const end = Math.min(state.totalProducts, state.currentPage * CATALOG_LIMIT);
        paginationSummary.textContent = `Showing ${start}–${end} of ${state.totalProducts} products`;

        const btns = [];
        btns.push(`<button type="button" class="page-btn" data-page="${state.currentPage - 1}" ${state.currentPage <= 1 ? 'disabled' : ''}>Previous</button>`);
        for (let i = 1; i <= state.totalPages; i++) {
            btns.push(`<button type="button" class="page-btn ${i === state.currentPage ? 'active' : ''}" data-page="${i}" aria-current="${i === state.currentPage ? 'page' : 'false'}">${i}</button>`);
        }
        btns.push(`<button type="button" class="page-btn" data-page="${state.currentPage + 1}" ${state.currentPage >= state.totalPages ? 'disabled' : ''}>Next</button>`);
        paginationControls.innerHTML = btns.join('');
    }

    function resetFilters() {
        state.filters = { search: '', category: 'all', minPrice: '', maxPrice: '', sort: 'featured' };
        state.currentPage = 1;
        globalSearchInput.value = '';
        mobileSearchInput.value = '';
        searchClearBtn.hidden = true;
        minPriceInput.value = '';
        maxPriceInput.value = '';
        sortSelect.value = 'featured';
        fetchCatalog();
    }

    // ==========================================
    // Product Details Modal (GET /api/products/:id)
    // ==========================================
    async function openProductDetail(productId) {
        if (!OBJECT_ID_RE.test(productId)) return;

        openModal(productModal, productModalBackdrop);
        productModalContent.innerHTML = `
            <div class="loading-state" style="border:none; padding: 64px 24px;">
                <div class="spinner"></div>
                <p>Loading product details...</p>
            </div>
        `;

        try {
            const res = await fetch(`/api/products/${encodeURIComponent(productId)}`);
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Product not found');

            const p = data.product;
            const related = Array.isArray(data.relatedProducts) ? data.relatedProducts : [];
            state.detailProduct = p;
            state.detailQuantity = 1;
            const isWishlisted = state.wishlist.some(i => i._id === p._id);
            const specsHtml = Array.isArray(p.specs) && p.specs.length > 0
                ? `<div class="detail-specs">${p.specs.map(s => `
                    <div class="spec-row">
                        <span class="spec-label">${escapeHtml(s.label)}</span>
                        <span class="spec-value">${escapeHtml(s.value)}</span>
                    </div>
                `).join('')}</div>`
                : '';

            const relatedHtml = related.length > 0
                ? `<div class="related-section">
                    <h3>More in ${escapeHtml(p.category)}</h3>
                    <div class="related-grid">
                        ${related.map(r => `
                            <button type="button" class="related-card view-detail-btn" data-id="${escapeHtml(r._id)}">
                                <img src="${escapeHtml(safeImageUrl(r.image))}" alt="${escapeHtml(r.name)}">
                                <div class="related-card-body">
                                    <div class="related-card-title">${escapeHtml(r.name)}</div>
                                    <div class="related-card-price">${formatCurrency(r.price)}</div>
                                </div>
                            </button>
                        `).join('')}
                    </div>
                </div>`
                : '';

            productModalContent.innerHTML = `
                <div class="detail-grid">
                    <div class="detail-media">
                        <img src="${escapeHtml(safeImageUrl(p.image))}" alt="${escapeHtml(p.name)}">
                    </div>
                    <div class="detail-info">
                        <div class="detail-brand">${escapeHtml(p.brand || 'LuxeShop Studio')} · ${escapeHtml(p.category)}</div>
                        <h2 class="detail-title" id="product-modal-title">${escapeHtml(p.name)}</h2>
                        <div class="detail-price-row">
                            <span class="detail-price tabular">${formatCurrency(p.price)}</span>
                            <span class="detail-stock">${Number(p.stock ?? 20) > 0 ? `In stock (${Number(p.stock ?? 20)})` : 'Out of stock'}</span>
                        </div>
                        <p class="detail-description">${escapeHtml(p.description)}</p>
                        ${specsHtml}
                        <div class="detail-actions">
                            <div class="qty-stepper" aria-label="Quantity">
                                <button type="button" class="qty-btn" id="detail-qty-dec" aria-label="Decrease quantity">−</button>
                                <span class="qty-value" id="detail-qty-val">1</span>
                                <button type="button" class="qty-btn" id="detail-qty-inc" aria-label="Increase quantity">+</button>
                            </div>
                            <button type="button" class="btn btn-primary" id="detail-add-btn" style="flex:1;">Add to bag</button>
                            <button type="button" class="btn btn-secondary" id="detail-wish-btn" aria-label="${isWishlisted ? 'Remove from saved items' : 'Save item'}">
                                ${heartSvg(isWishlisted)}
                            </button>
                        </div>
                        <div class="form-hint">Rated ${Number(p.rating || 4.8).toFixed(1)} / 5 (${Number(p.reviewCount || 0)} reviews) · Free shipping on orders over $${state.freeShippingThreshold}</div>
                    </div>
                </div>
                ${relatedHtml}
            `;

            document.getElementById('detail-qty-dec').addEventListener('click', () => {
                state.detailQuantity = Math.max(1, state.detailQuantity - 1);
                document.getElementById('detail-qty-val').textContent = String(state.detailQuantity);
            });
            document.getElementById('detail-qty-inc').addEventListener('click', () => {
                state.detailQuantity = Math.min(20, state.detailQuantity + 1);
                document.getElementById('detail-qty-val').textContent = String(state.detailQuantity);
            });
            document.getElementById('detail-add-btn').addEventListener('click', () => {
                addToCart(p, state.detailQuantity);
                closeModal(productModal, productModalBackdrop);
                openDrawer(cartPanel, cartBackdrop);
            });
            document.getElementById('detail-wish-btn').addEventListener('click', async () => {
                await toggleWishlist(p);
                const nowSaved = state.wishlist.some(i => i._id === p._id);
                document.getElementById('detail-wish-btn').innerHTML = heartSvg(nowSaved);
            });
        } catch (err) {
            productModalContent.innerHTML = `
                <div class="empty-state" style="border:none;">
                    <h3>Product unavailable</h3>
                    <p>${escapeHtml(err.message || 'Could not load product details.')}</p>
                </div>
            `;
        }
    }

    // ==========================================
    // Coupons (GET /api/coupons & POST /api/coupons/validate)
    // ==========================================
    async function fetchAvailableCoupons() {
        try {
            const res = await fetch('/api/coupons');
            if (!res.ok) return;
            const data = await res.json();
            state.coupons = Array.isArray(data.coupons) ? data.coupons : [];
            if (typeof data.freeShippingThreshold === 'number') {
                state.freeShippingThreshold = data.freeShippingThreshold;
            }
            if (typeof data.standardShippingCost === 'number') {
                state.standardShippingCost = data.standardShippingCost;
            }
            renderAvailableCoupons();
            renderCart();
        } catch {
            // Optional helper list; validation still runs against backend on apply
        }
    }

    function renderAvailableCoupons() {
        if (state.coupons.length === 0) {
            availableCouponsList.innerHTML = `<span class="form-hint">No promo codes active right now.</span>`;
            return;
        }
        availableCouponsList.innerHTML = state.coupons.map(c => `
            <button type="button" class="coupon-offer-btn" data-code="${escapeHtml(c.code)}">
                <span><strong class="mono">${escapeHtml(c.code)}</strong> — ${escapeHtml(c.description)}</span>
                <span style="color:var(--pine); font-weight:600;">Apply</span>
            </button>
        `).join('');
    }

    function showCouponMessage(message, type = 'success', removable = false) {
        couponFeedback.hidden = false;
        couponFeedback.className = `coupon-feedback ${type}`;
        couponFeedback.innerHTML = `
            <span>${escapeHtml(message)}</span>
            ${removable ? `<button type="button" class="coupon-remove-btn" id="remove-coupon-btn">Remove</button>` : ''}
        `;
        const removeBtn = document.getElementById('remove-coupon-btn');
        if (removeBtn) {
            removeBtn.addEventListener('click', () => {
                state.appliedCoupon = null;
                promoInput.value = '';
                couponFeedback.hidden = true;
                renderCart();
            });
        }
    }

    async function validateCouponServerSide(rawCode, { silent = false } = {}) {
        const code = String(rawCode || '').trim().toUpperCase();
        if (!code) {
            if (!silent) showCouponMessage('Enter a promo code.', 'error');
            return false;
        }
        if (state.cart.length === 0) {
            state.appliedCoupon = null;
            if (!silent) showCouponMessage('Add items to your bag first.', 'error');
            renderCart();
            return false;
        }

        promoApplyBtn.disabled = true;
        promoApplyBtn.textContent = 'Checking...';
        try {
            const res = await fetch('/api/coupons/validate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    code,
                    items: state.cart.map(i => ({ product: i._id, quantity: i.quantity }))
                })
            });
            const data = await res.json();
            if (!res.ok || !data.valid) {
                state.appliedCoupon = null;
                showCouponMessage(data.message || 'Coupon could not be applied.', 'error');
                renderCart();
                return false;
            }

            state.appliedCoupon = {
                code: data.coupon.code,
                description: data.coupon.description,
                subtotal: data.subtotal,
                discountAmount: data.discountAmount,
                shippingCost: data.shippingCost,
                totalPrice: data.totalPrice
            };
            promoInput.value = data.coupon.code;
            showCouponMessage(data.message, 'success', true);
            renderCart();
            return true;
        } catch {
            if (!silent) showCouponMessage('Unable to reach server to validate coupon.', 'error');
            return false;
        } finally {
            promoApplyBtn.disabled = false;
            promoApplyBtn.textContent = 'Apply';
        }
    }

    // ==========================================
    // Cart State & Rendering
    // ==========================================
    function getCartTotals() {
        const rawSubtotal = round2(state.cart.reduce((sum, item) => sum + item.price * item.quantity, 0));
        const discountAmount = state.appliedCoupon ? round2(state.appliedCoupon.discountAmount) : 0;
        const afterDiscount = Math.max(0, round2(rawSubtotal - discountAmount));
        const shippingCost = afterDiscount === 0
            ? 0
            : (afterDiscount >= state.freeShippingThreshold ? 0 : state.standardShippingCost);
        const total = round2(afterDiscount + shippingCost);
        return { rawSubtotal, discountAmount, afterDiscount, shippingCost, total };
    }

    function renderCart() {
        const totalQty = state.cart.reduce((sum, item) => sum + item.quantity, 0);
        cartCount.textContent = String(totalQty);
        cartCount.classList.toggle('empty', totalQty === 0);
        cartItemsTag.textContent = `${totalQty} item${totalQty === 1 ? '' : 's'}`;

        const { rawSubtotal, discountAmount, afterDiscount, shippingCost, total } = getCartTotals();

        cartSubtotal.textContent = formatCurrency(rawSubtotal);
        if (state.appliedCoupon && discountAmount > 0) {
            discountRow.hidden = false;
            discountLabel.textContent = `Discount (${state.appliedCoupon.code})`;
            cartDiscount.textContent = `−${formatCurrency(discountAmount)}`;
        } else {
            discountRow.hidden = true;
        }

        cartShipping.textContent = afterDiscount === 0 ? '—' : (shippingCost === 0 ? 'Free' : formatCurrency(shippingCost));
        cartTotalPrice.textContent = formatCurrency(total);

        if (afterDiscount > 0 && afterDiscount < state.freeShippingThreshold) {
            shippingNudge.hidden = false;
            const remaining = formatCurrency(state.freeShippingThreshold - afterDiscount);
            shippingNudge.textContent = `Add ${remaining} more for complimentary express shipping.`;
        } else if (afterDiscount >= state.freeShippingThreshold) {
            shippingNudge.hidden = false;
            shippingNudge.textContent = 'Complimentary express shipping unlocked.';
        } else {
            shippingNudge.hidden = true;
        }

        checkoutBtn.disabled = state.cart.length === 0;

        if (state.cart.length === 0) {
            cartItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Your bag is empty</h3>
                    <p>Explore the catalog to add hardware or studio essentials.</p>
                </div>
            `;
        } else {
            cartItemsContainer.innerHTML = state.cart.map(item => `
                <div class="drawer-item-card">
                    <img src="${escapeHtml(safeImageUrl(item.image))}" alt="${escapeHtml(item.name)}" class="drawer-item-thumb">
                    <div class="drawer-item-info">
                        <div>
                            <div class="drawer-item-name">${escapeHtml(item.name)}</div>
                            <div class="drawer-item-price tabular">${formatCurrency(item.price * item.quantity)}</div>
                        </div>
                        <div class="drawer-item-actions">
                            <div class="qty-stepper">
                                <button type="button" class="qty-btn" data-action="dec" data-id="${escapeHtml(item._id)}" aria-label="Decrease quantity">−</button>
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

        localStorage.setItem('luxeshop_cart', JSON.stringify(state.cart));
    }

    function addToCart(product, quantity = 1) {
        if (!product || !OBJECT_ID_RE.test(product._id)) return;
        const existing = state.cart.find(i => i._id === product._id);
        if (existing) {
            existing.quantity += quantity;
        } else {
            state.cart.push({
                _id: product._id,
                name: product.name,
                price: Number(product.price),
                image: product.image,
                quantity
            });
        }
        renderCart();
        if (state.appliedCoupon) {
            validateCouponServerSide(state.appliedCoupon.code, { silent: true });
        }
        showToast(`Added "${product.name}" to your bag`);
    }

    function updateCartQuantity(id, action) {
        const item = state.cart.find(i => i._id === id);
        if (!item) return;

        if (action === 'inc') {
            item.quantity += 1;
        } else if (action === 'dec') {
            item.quantity -= 1;
            if (item.quantity <= 0) {
                state.cart = state.cart.filter(i => i._id !== id);
            }
        }
        renderCart();
        if (state.appliedCoupon) {
            if (state.cart.length === 0) {
                state.appliedCoupon = null;
                couponFeedback.hidden = true;
                renderCart();
            } else {
                validateCouponServerSide(state.appliedCoupon.code, { silent: true });
            }
        }
    }

    function removeCartItem(id) {
        const item = state.cart.find(i => i._id === id);
        state.cart = state.cart.filter(i => i._id !== id);
        renderCart();
        if (state.appliedCoupon) {
            if (state.cart.length === 0) {
                state.appliedCoupon = null;
                couponFeedback.hidden = true;
                renderCart();
            } else {
                validateCouponServerSide(state.appliedCoupon.code, { silent: true });
            }
        }
        if (item) showToast(`Removed "${item.name}" from bag`);
    }

    // ==========================================
    // Wishlist (MongoDB-synced when authenticated)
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
            const serverProducts = Array.isArray(data.products) ? data.products : [];

            // Merge any locally saved items added before sign-in
            const serverIds = new Set(serverProducts.map(p => p._id));
            const localToPush = state.wishlist.filter(p => p && OBJECT_ID_RE.test(p._id) && !serverIds.has(p._id));
            for (const item of localToPush) {
                try {
                    await fetch('/api/wishlist', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                            'Authorization': `Bearer ${token}`
                        },
                        body: JSON.stringify({ productId: item._id })
                    });
                } catch {
                    // Ignore duplicate/network errors
                }
            }

            if (localToPush.length > 0) {
                const refresh = await fetch('/api/wishlist', {
                    headers: { 'Authorization': `Bearer ${token}` }
                });
                if (refresh.ok) {
                    const refreshedData = await refresh.json();
                    state.wishlist = Array.isArray(refreshedData.products) ? refreshedData.products : serverProducts;
                } else {
                    state.wishlist = serverProducts;
                }
            } else {
                state.wishlist = serverProducts;
            }

            renderWishlist();
            renderProducts();
        } catch {
            // Keep cached wishlist if offline
        }
    }

    function renderWishlist() {
        wishlistCount.textContent = String(state.wishlist.length);
        wishlistCount.classList.toggle('empty', state.wishlist.length === 0);
        wishlistItemsTag.textContent = `${state.wishlist.length} item${state.wishlist.length === 1 ? '' : 's'}`;

        if (state.wishlist.length === 0) {
            const guestHint = getToken()
                ? 'Select the heart icon on any product to save it to your account.'
                : 'Sign in to sync saved items across devices.';
            wishlistItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>No saved items</h3>
                    <p>${guestHint}</p>
                    ${getToken() ? '' : `<a href="login.html" class="btn btn-primary btn-sm">Sign in</a>`}
                </div>
            `;
        } else {
            wishlistItemsContainer.innerHTML = state.wishlist.map(item => `
                <div class="drawer-item-card">
                    <img src="${escapeHtml(safeImageUrl(item.image))}" alt="${escapeHtml(item.name)}" class="drawer-item-thumb">
                    <div class="drawer-item-info">
                        <div>
                            <div class="drawer-item-name">${escapeHtml(item.name)}</div>
                            <div class="drawer-item-price tabular">${formatCurrency(item.price)}</div>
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

        localStorage.setItem('luxeshop_wishlist', JSON.stringify(state.wishlist));
    }

    async function toggleWishlist(product) {
        const token = getToken();
        const exists = state.wishlist.some(i => i._id === product._id);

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
                        state.wishlist = data.wishlist.products;
                        renderWishlist();
                        renderProducts();
                        showToast(exists ? 'Removed from saved items' : `Saved "${product.name}"`);
                        return;
                    }
                }
            } catch {
                // Fall through to local update
            }
        }

        if (exists) {
            state.wishlist = state.wishlist.filter(i => i._id !== product._id);
            showToast('Removed from saved items');
        } else {
            state.wishlist.push({
                _id: product._id,
                name: product.name,
                price: Number(product.price),
                image: product.image
            });
            showToast(token ? `Saved "${product.name}"` : `Saved locally — sign in to sync`);
        }
        renderWishlist();
        renderProducts();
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
                        state.wishlist = data.wishlist.products;
                        renderWishlist();
                        renderProducts();
                        return;
                    }
                }
            } catch {
                // Fallback to local removal
            }
        }
        state.wishlist = state.wishlist.filter(p => p._id !== id);
        renderWishlist();
        renderProducts();
    }

    // ==========================================
    // Demo Checkout Modal (Simulated Payment + Real MongoDB Order)
    // ==========================================
    function openCheckoutModal() {
        if (state.cart.length === 0) {
            showToast('Your shopping bag is empty', 'error');
            return;
        }
        if (!getToken()) {
            showToast('Please sign in to complete checkout', 'error');
            setTimeout(() => {
                window.location.href = 'login.html?redirect=checkout';
            }, 500);
            return;
        }

        const user = readJsonStorage('user', null);
        const { rawSubtotal, discountAmount, shippingCost, total } = getCartTotals();

        checkoutModalBody.innerHTML = `
            <form id="demo-checkout-form">
                <div class="checkout-grid">
                    <div>
                        <div class="checkout-section">
                            <h3>Shipping address</h3>
                            <div class="form-grid-2">
                                <div class="form-group full-span">
                                    <label for="co-street">Street address</label>
                                    <input type="text" id="co-street" class="field-input" required placeholder="42 Pine Avenue" autocomplete="street-address">
                                </div>
                                <div class="form-group">
                                    <label for="co-city">City</label>
                                    <input type="text" id="co-city" class="field-input" required placeholder="Bengaluru" autocomplete="address-level2">
                                </div>
                                <div class="form-group">
                                    <label for="co-state">State / Province</label>
                                    <input type="text" id="co-state" class="field-input" required placeholder="Karnataka" autocomplete="address-level1">
                                </div>
                                <div class="form-group">
                                    <label for="co-zip">Postal code</label>
                                    <input type="text" id="co-zip" class="field-input" required placeholder="560001" autocomplete="postal-code">
                                </div>
                                <div class="form-group">
                                    <label for="co-country">Country</label>
                                    <input type="text" id="co-country" class="field-input" required value="India" autocomplete="country-name">
                                </div>
                            </div>
                        </div>

                        <div class="checkout-section">
                            <h3>Simulated payment method</h3>
                            <div class="payment-methods" id="payment-methods">
                                <label class="payment-option selected">
                                    <input type="radio" name="paymentMethod" value="simulated_card" checked>
                                    <div>
                                        <div class="payment-option-title">Demo Credit / Debit Card</div>
                                        <div class="payment-option-sub">Instant simulated authorization — no real charge</div>
                                    </div>
                                </label>
                                <label class="payment-option">
                                    <input type="radio" name="paymentMethod" value="simulated_upi">
                                    <div>
                                        <div class="payment-option-title">Demo UPI</div>
                                        <div class="payment-option-sub">Simulated instant confirmation via UPI ID</div>
                                    </div>
                                </label>
                                <label class="payment-option">
                                    <input type="radio" name="paymentMethod" value="cod">
                                    <div>
                                        <div class="payment-option-title">Cash on Delivery</div>
                                        <div class="payment-option-sub">Order confirmed with payment status pending</div>
                                    </div>
                                </label>
                            </div>

                            <div class="demo-payment-panel" id="demo-card-panel">
                                <div class="demo-badge">Demo sandbox: use test card details. Never enter a real card number.</div>
                                <div class="form-grid-2">
                                    <div class="form-group full-span">
                                        <label for="demo-card-name">Cardholder name</label>
                                        <input type="text" id="demo-card-name" class="field-input" value="${escapeHtml(user?.username || 'Studio Customer')}">
                                    </div>
                                    <div class="form-group full-span">
                                        <label for="demo-card-num">Demo card number</label>
                                        <input type="text" id="demo-card-num" class="field-input mono" value="4242 4242 4242 4242" readonly>
                                    </div>
                                </div>
                            </div>

                            <div class="demo-payment-panel" id="demo-upi-panel" hidden>
                                <div class="demo-badge">Demo sandbox: simulated UPI approval without debiting any account.</div>
                                <div class="form-group">
                                    <label for="demo-upi-id">Demo UPI handle</label>
                                    <input type="text" id="demo-upi-id" class="field-input mono" value="demo@luxeshop">
                                </div>
                            </div>
                        </div>

                        <div class="checkout-error" id="checkout-error" role="alert" hidden></div>
                    </div>

                    <aside class="checkout-summary-card">
                        <h3>Order summary</h3>
                        <div class="checkout-items-mini">
                            ${state.cart.map(i => `
                                <div class="checkout-mini-item">
                                    <span>${i.quantity} × ${escapeHtml(i.name)}</span>
                                    <span class="mono tabular">${formatCurrency(i.price * i.quantity)}</span>
                                </div>
                            `).join('')}
                        </div>
                        <div class="cart-summary">
                            <div class="summary-row">
                                <span>Subtotal</span>
                                <span class="mono tabular">${formatCurrency(rawSubtotal)}</span>
                            </div>
                            ${state.appliedCoupon ? `
                                <div class="summary-row">
                                    <span>Coupon (${escapeHtml(state.appliedCoupon.code)})</span>
                                    <span class="mono tabular text-positive">−${formatCurrency(discountAmount)}</span>
                                </div>
                            ` : ''}
                            <div class="summary-row">
                                <span>Shipping</span>
                                <span class="mono tabular">${shippingCost === 0 ? 'Free' : formatCurrency(shippingCost)}</span>
                            </div>
                            <div class="summary-row total-row">
                                <span>Total</span>
                                <span class="mono tabular">${formatCurrency(total)}</span>
                            </div>
                        </div>
                        <button type="submit" class="btn btn-primary btn-lg btn-block" id="place-order-submit">
                            Complete demo order
                        </button>
                        <p class="form-hint" style="text-align:center;">Pricing and coupon totals are verified server-side before saving to MongoDB.</p>
                    </aside>
                </div>
            </form>
        `;

        openModal(checkoutModal, checkoutModalBackdrop);

        const form = document.getElementById('demo-checkout-form');
        const radios = form.querySelectorAll('input[name="paymentMethod"]');
        const cardPanel = document.getElementById('demo-card-panel');
        const upiPanel = document.getElementById('demo-upi-panel');

        radios.forEach(radio => {
            radio.addEventListener('change', () => {
                form.querySelectorAll('.payment-option').forEach(opt => opt.classList.remove('selected'));
                radio.closest('.payment-option').classList.add('selected');
                cardPanel.hidden = radio.value !== 'simulated_card';
                upiPanel.hidden = radio.value !== 'simulated_upi';
            });
        });

        form.addEventListener('submit', handleCheckoutSubmit);
    }

    async function handleCheckoutSubmit(e) {
        e.preventDefault();
        const errorBox = document.getElementById('checkout-error');
        const submitBtn = document.getElementById('place-order-submit');
        errorBox.hidden = true;

        const street = document.getElementById('co-street').value.trim();
        const city = document.getElementById('co-city').value.trim();
        const stateName = document.getElementById('co-state').value.trim();
        const zipCode = document.getElementById('co-zip').value.trim();
        const country = document.getElementById('co-country').value.trim() || 'India';
        const method = document.querySelector('input[name="paymentMethod"]:checked')?.value || 'simulated_card';

        if (!street || !city || !stateName || !zipCode) {
            errorBox.textContent = 'Please complete all shipping address fields.';
            errorBox.hidden = false;
            return;
        }

        submitBtn.disabled = true;
        submitBtn.textContent = 'Processing demo order...';

        try {
            const payload = {
                items: state.cart.map(i => ({ product: i._id, quantity: i.quantity })),
                shippingAddress: { street, city, state: stateName, zipCode, country },
                couponCode: state.appliedCoupon ? state.appliedCoupon.code : '',
                paymentMethod: method,
                simulatePayment: method === 'simulated_card' || method === 'simulated_upi'
            };

            const res = await fetch('/api/orders', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'Authorization': `Bearer ${getToken()}`
                },
                body: JSON.stringify(payload)
            });
            const data = await res.json();

            if (res.status === 401) {
                clearAuthSession();
                closeModal(checkoutModal, checkoutModalBackdrop);
                showToast('Session expired — please sign in again', 'error');
                setTimeout(() => { window.location.href = 'login.html?redirect=checkout'; }, 500);
                return;
            }
            if (!res.ok) {
                errorBox.textContent = data.message || 'Order could not be placed.';
                errorBox.hidden = false;
                submitBtn.disabled = false;
                submitBtn.textContent = 'Complete demo order';
                return;
            }

            // Clear bag & applied coupon after server confirms persistence
            state.cart = [];
            state.appliedCoupon = null;
            promoInput.value = '';
            couponFeedback.hidden = true;
            renderCart();

            renderOrderReceipt(data.order);
            showToast('Order placed and saved');
        } catch {
            errorBox.textContent = 'Unable to reach server. Please try again.';
            errorBox.hidden = false;
            submitBtn.disabled = false;
            submitBtn.textContent = 'Complete demo order';
        }
    }

    function renderOrderReceipt(order) {
        const shortId = escapeHtml(order._id.slice(-6).toUpperCase());
        const methodLabel = {
            simulated_card: 'Demo Card',
            simulated_upi: 'Demo UPI',
            cod: 'Cash on Delivery',
            pending: 'Pending'
        }[order.paymentMethod] || 'Simulated';

        checkoutModalBody.innerHTML = `
            <div class="receipt-card">
                <div class="receipt-icon">${checkCircleSvg()}</div>
                <h3 class="receipt-title">Order confirmed</h3>
                <p class="receipt-sub">Reference <strong class="mono">#${shortId}</strong> has been persisted in MongoDB.</p>

                <div class="receipt-details">
                    <div class="summary-row"><span>Order status</span><strong style="text-transform:capitalize;">${escapeHtml(order.status)}</strong></div>
                    <div class="summary-row"><span>Payment method</span><span>${escapeHtml(methodLabel)}</span></div>
                    <div class="summary-row"><span>Payment status</span><span style="text-transform:capitalize;">${escapeHtml(order.paymentStatus)}</span></div>
                    ${order.paymentReference ? `<div class="summary-row"><span>Reference code</span><span class="mono">${escapeHtml(order.paymentReference)}</span></div>` : ''}
                    <div class="summary-row"><span>Subtotal</span><span class="mono tabular">${formatCurrency(order.subtotal || order.totalPrice)}</span></div>
                    ${order.discountAmount > 0 ? `<div class="summary-row"><span>Discount (${escapeHtml(order.couponCode)})</span><span class="mono tabular text-positive">−${formatCurrency(order.discountAmount)}</span></div>` : ''}
                    <div class="summary-row"><span>Shipping</span><span class="mono tabular">${Number(order.shippingCost || 0) === 0 ? 'Free' : formatCurrency(order.shippingCost)}</span></div>
                    <div class="summary-row total-row"><span>Total charged (simulated)</span><span class="mono tabular">${formatCurrency(order.totalPrice)}</span></div>
                </div>

                <div class="receipt-actions">
                    <button type="button" class="btn btn-primary" id="receipt-view-orders-btn">View order history</button>
                    <button type="button" class="btn btn-secondary" id="receipt-continue-btn">Continue shopping</button>
                </div>
            </div>
        `;

        document.getElementById('receipt-view-orders-btn').addEventListener('click', () => {
            closeModal(checkoutModal, checkoutModalBackdrop);
            state.ordersPage = 1;
            openDrawer(ordersPanel, ordersBackdrop);
            loadOrders();
        });
        document.getElementById('receipt-continue-btn').addEventListener('click', () => {
            closeModal(checkoutModal, checkoutModalBackdrop);
        });
    }

    // ==========================================
    // Order History & Cancellation
    // ==========================================
    async function loadOrders() {
        const token = getToken();
        if (!token) {
            ordersCountTag.textContent = 'Sign in required';
            ordersPaginationFooter.hidden = true;
            ordersItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Sign in to view orders</h3>
                    <p>Review past orders, payment references, or cancel pending shipments.</p>
                    <a href="login.html?redirect=orders" class="btn btn-primary btn-sm">Sign in</a>
                </div>
            `;
            return;
        }

        ordersItemsContainer.innerHTML = `
            <div class="loading-state">
                <div class="spinner"></div>
                <p>Loading your orders...</p>
            </div>
        `;

        try {
            const res = await fetch(`/api/orders?page=${state.ordersPage}&limit=${ORDERS_LIMIT}`, {
                headers: { 'Authorization': `Bearer ${token}` }
            });
            if (res.status === 401) {
                clearAuthSession();
                loadOrders();
                return;
            }
            const data = await res.json();
            state.orders = Array.isArray(data.orders) ? data.orders : [];
            state.ordersTotal = Number(data.totalOrders || state.orders.length);
            state.ordersPage = Number(data.currentPage || 1);
            state.ordersTotalPages = Number(data.totalPages || 1);
            renderOrders();
        } catch {
            ordersPaginationFooter.hidden = true;
            ordersItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>Unable to load orders</h3>
                    <p>Please check your connection and try again.</p>
                </div>
            `;
        }
    }

    function renderOrders() {
        ordersCountTag.textContent = `${state.ordersTotal} order${state.ordersTotal === 1 ? '' : 's'}`;

        if (state.orders.length === 0) {
            ordersPaginationFooter.hidden = true;
            ordersItemsContainer.innerHTML = `
                <div class="empty-state">
                    <h3>No orders yet</h3>
                    <p>Completed demo orders will appear here with full receipt details.</p>
                </div>
            `;
            return;
        }

        ordersItemsContainer.innerHTML = state.orders.map(order => {
            const shortId = escapeHtml(order._id.slice(-6).toUpperCase());
            const status = escapeHtml(order.status || 'pending');
            const dateStr = order.createdAt
                ? new Date(order.createdAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })
                : '';
            const itemsHtml = (order.items || []).map(item => `
                <div class="order-item-row">
                    <span>${escapeHtml(item.quantity)} × ${escapeHtml(item.name)}</span>
                    <span class="mono tabular">${formatCurrency(item.price * item.quantity)}</span>
                </div>
            `).join('');
            const canCancel = ['pending', 'confirmed'].includes(order.status);
            const addr = order.shippingAddress || {};
            const addrLine = [addr.street, addr.city, addr.state, addr.zipCode].filter(Boolean).join(', ');

            return `
                <article class="order-card">
                    <div class="order-card-top">
                        <div>
                            <div class="order-id">Order #${shortId}</div>
                            <div class="order-date">${escapeHtml(dateStr)}</div>
                        </div>
                        <span class="order-status ${status}">${status}</span>
                    </div>
                    <div class="order-items-list">${itemsHtml}</div>
                    <div class="order-meta-details">
                        <span>Payment: ${escapeHtml(order.paymentStatus || 'pending')}${order.paymentReference ? ` · ${escapeHtml(order.paymentReference)}` : ''}</span>
                        ${order.couponCode ? `<span>Coupon: <strong class="mono">${escapeHtml(order.couponCode)}</strong> (−${formatCurrency(order.discountAmount)})</span>` : ''}
                        ${addrLine ? `<span>Ship to: ${escapeHtml(addrLine)}</span>` : ''}
                    </div>
                    <div class="order-card-bottom">
                        <span class="mono tabular" style="font-weight:600;">${formatCurrency(order.totalPrice)}</span>
                        ${canCancel ? `<button type="button" class="btn btn-danger-ghost btn-sm cancel-order-btn" data-id="${escapeHtml(order._id)}">Cancel order</button>` : ''}
                    </div>
                </article>
            `;
        }).join('');

        if (state.ordersTotalPages > 1) {
            ordersPaginationFooter.hidden = false;
            ordersPageLabel.textContent = `Page ${state.ordersPage} of ${state.ordersTotalPages}`;
            ordersPrevBtn.disabled = state.ordersPage <= 1;
            ordersNextBtn.disabled = state.ordersPage >= state.ordersTotalPages;
        } else {
            ordersPaginationFooter.hidden = true;
        }
    }

    async function cancelOrderById(orderId) {
        const token = getToken();
        if (!token || !orderId) return;
        confirmCancelAccept.disabled = true;
        confirmCancelAccept.textContent = 'Cancelling...';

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
            closeModal(confirmModal, confirmModalBackdrop);
            showToast('Order cancelled');
            loadOrders();
        } catch {
            showToast('Unable to reach server', 'error');
        } finally {
            confirmCancelAccept.disabled = false;
            confirmCancelAccept.textContent = 'Confirm cancellation';
            state.pendingCancelOrderId = null;
        }
    }

    // ==========================================
    // Category Selection Helper
    // ==========================================
    function selectCategory(category, scroll = false) {
        state.filters.category = category;
        state.currentPage = 1;
        fetchCatalog({ scroll });
    }

    // ==========================================
    // Event Listeners
    // ==========================================
    function setupEventListeners() {
        // Search (debounced + submit)
        let searchTimer;
        globalSearchInput.addEventListener('input', (e) => {
            const val = e.target.value;
            searchClearBtn.hidden = !val;
            mobileSearchInput.value = val;
            clearTimeout(searchTimer);
            searchTimer = setTimeout(() => {
                state.filters.search = val;
                state.currentPage = 1;
                fetchCatalog();
            }, 260);
        });

        navSearchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            clearTimeout(searchTimer);
            state.filters.search = globalSearchInput.value;
            mobileSearchInput.value = globalSearchInput.value;
            searchClearBtn.hidden = !state.filters.search;
            state.currentPage = 1;
            fetchCatalog({ scroll: true });
        });

        searchClearBtn.addEventListener('click', () => {
            globalSearchInput.value = '';
            mobileSearchInput.value = '';
            searchClearBtn.hidden = true;
            state.filters.search = '';
            state.currentPage = 1;
            fetchCatalog();
        });

        mobileSearchForm.addEventListener('submit', (e) => {
            e.preventDefault();
            state.filters.search = mobileSearchInput.value;
            globalSearchInput.value = mobileSearchInput.value;
            searchClearBtn.hidden = !state.filters.search;
            state.currentPage = 1;
            closeAllDrawers();
            fetchCatalog({ scroll: true });
        });

        // Mobile Nav
        mobileMenuBtn.addEventListener('click', () => {
            openDrawer(mobileNavDrawer, mobileNavBackdrop);
            mobileMenuBtn.setAttribute('aria-expanded', 'true');
        });
        closeMobileNavBtn.addEventListener('click', closeAllDrawers);
        mobileNavBackdrop.addEventListener('click', closeAllDrawers);
        mobileNavDrawer.querySelectorAll('a.mobile-nav-link').forEach(link => {
            link.addEventListener('click', closeAllDrawers);
        });

        // Category pills, collection cards, footer links
        categoryPillsContainer.addEventListener('click', (e) => {
            const pill = e.target.closest('.category-pill');
            if (pill) selectCategory(pill.dataset.category);
        });

        document.querySelectorAll('.collection-card, .footer-cat-btn').forEach(btn => {
            btn.addEventListener('click', () => selectCategory(btn.dataset.category, true));
        });

        heroAudioBtn.addEventListener('click', () => selectCategory('Audio', true));
        viewAllCollectionsBtn.addEventListener('click', () => selectCategory('all', true));
        document.getElementById('footer-all-link').addEventListener('click', () => selectCategory('all'));

        // Hero featured product actions
        heroAddBtn.addEventListener('click', () => {
            if (state.featuredProduct) addToCart(state.featuredProduct);
        });
        heroDetailBtn.addEventListener('click', () => {
            if (state.featuredProduct) openProductDetail(state.featuredProduct._id);
        });

        // Sort & Price Filter
        sortSelect.addEventListener('change', (e) => {
            state.filters.sort = e.target.value;
            state.currentPage = 1;
            fetchCatalog();
        });

        priceFilterForm.addEventListener('submit', (e) => {
            e.preventDefault();
            const min = minPriceInput.value.trim();
            const max = maxPriceInput.value.trim();
            if (min !== '' && max !== '' && parseFloat(min) > parseFloat(max)) {
                showToast('Minimum price cannot exceed maximum price', 'error');
                return;
            }
            state.filters.minPrice = min;
            state.filters.maxPrice = max;
            state.currentPage = 1;
            fetchCatalog();
        });

        // Active filter chips removal
        activeFilterChips.addEventListener('click', (e) => {
            const btn = e.target.closest('button[data-clear-key]');
            if (!btn) return;
            const key = btn.dataset.clearKey;
            if (key === 'search') {
                state.filters.search = '';
                globalSearchInput.value = '';
                mobileSearchInput.value = '';
                searchClearBtn.hidden = true;
            } else if (key === 'category') {
                state.filters.category = 'all';
            } else if (key === 'minPrice') {
                state.filters.minPrice = '';
                minPriceInput.value = '';
            } else if (key === 'maxPrice') {
                state.filters.maxPrice = '';
                maxPriceInput.value = '';
            }
            state.currentPage = 1;
            fetchCatalog();
        });
        clearFiltersBtn.addEventListener('click', resetFilters);

        // Pagination
        paginationControls.addEventListener('click', (e) => {
            const btn = e.target.closest('.page-btn[data-page]');
            if (!btn || btn.disabled) return;
            const targetPage = parseInt(btn.dataset.page, 10);
            if (!Number.isNaN(targetPage) && targetPage !== state.currentPage) {
                state.currentPage = targetPage;
                fetchCatalog({ scroll: true });
            }
        });

        // Delegated product actions (grid + related in modal)
        document.body.addEventListener('click', (e) => {
            const detailTrigger = e.target.closest('.view-detail-btn');
            if (detailTrigger) {
                openProductDetail(detailTrigger.dataset.id);
                return;
            }
            const addBtn = e.target.closest('.add-to-cart-btn');
            if (addBtn) {
                const prod = state.products.find(p => p._id === addBtn.dataset.id);
                if (prod) addToCart(prod);
                return;
            }
            const wishBtn = e.target.closest('.card-wishlist-btn');
            if (wishBtn) {
                const prod = state.products.find(p => p._id === wishBtn.dataset.id);
                if (prod) toggleWishlist(prod);
            }
        });

        // Drawers
        cartToggleBtn.addEventListener('click', () => openDrawer(cartPanel, cartBackdrop));
        footerBagBtn.addEventListener('click', () => openDrawer(cartPanel, cartBackdrop));
        closeCartBtn.addEventListener('click', closeAllDrawers);
        cartBackdrop.addEventListener('click', closeAllDrawers);

        wishlistToggleBtn.addEventListener('click', () => openDrawer(wishlistPanel, wishlistBackdrop));
        footerWishlistBtn.addEventListener('click', () => openDrawer(wishlistPanel, wishlistBackdrop));
        mobileWishlistBtn.addEventListener('click', () => openDrawer(wishlistPanel, wishlistBackdrop));
        closeWishlistBtn.addEventListener('click', closeAllDrawers);
        wishlistBackdrop.addEventListener('click', closeAllDrawers);

        const openOrders = () => {
            state.ordersPage = 1;
            openDrawer(ordersPanel, ordersBackdrop);
            loadOrders();
        };
        navOrdersBtn.addEventListener('click', openOrders);
        footerOrdersBtn.addEventListener('click', openOrders);
        mobileOrdersBtn.addEventListener('click', openOrders);
        closeOrdersBtn.addEventListener('click', closeAllDrawers);
        ordersBackdrop.addEventListener('click', closeAllDrawers);

        ordersPrevBtn.addEventListener('click', () => {
            if (state.ordersPage > 1) {
                state.ordersPage -= 1;
                loadOrders();
            }
        });
        ordersNextBtn.addEventListener('click', () => {
            if (state.ordersPage < state.ordersTotalPages) {
                state.ordersPage += 1;
                loadOrders();
            }
        });

        // Modals close buttons
        closeProductModalBtn.addEventListener('click', () => closeModal(productModal, productModalBackdrop));
        productModalBackdrop.addEventListener('click', () => closeModal(productModal, productModalBackdrop));
        closeCheckoutModalBtn.addEventListener('click', () => closeModal(checkoutModal, checkoutModalBackdrop));
        checkoutModalBackdrop.addEventListener('click', () => closeModal(checkoutModal, checkoutModalBackdrop));
        confirmCancelDismiss.addEventListener('click', () => {
            state.pendingCancelOrderId = null;
            closeModal(confirmModal, confirmModalBackdrop);
        });
        confirmModalBackdrop.addEventListener('click', () => {
            state.pendingCancelOrderId = null;
            closeModal(confirmModal, confirmModalBackdrop);
        });
        confirmCancelAccept.addEventListener('click', () => cancelOrderById(state.pendingCancelOrderId));

        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape') closeAllOverlays();
        });

        // Cart drawer delegated events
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

        // Coupon events
        promoForm.addEventListener('submit', (e) => {
            e.preventDefault();
            validateCouponServerSide(promoInput.value);
        });
        availableCouponsList.addEventListener('click', (e) => {
            const btn = e.target.closest('.coupon-offer-btn');
            if (btn) {
                promoInput.value = btn.dataset.code;
                validateCouponServerSide(btn.dataset.code);
            }
        });

        // Checkout button
        checkoutBtn.addEventListener('click', openCheckoutModal);

        // Wishlist drawer delegated events
        wishlistItemsContainer.addEventListener('click', async (e) => {
            const moveBtn = e.target.closest('.move-to-cart-btn');
            if (moveBtn) {
                const id = moveBtn.dataset.id;
                const prod = state.wishlist.find(p => p._id === id);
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

        // Order cancellation trigger (opens confirmation modal)
        ordersItemsContainer.addEventListener('click', (e) => {
            const cancelBtn = e.target.closest('.cancel-order-btn');
            if (cancelBtn) {
                state.pendingCancelOrderId = cancelBtn.dataset.id;
                openModal(confirmModal, confirmModalBackdrop);
            }
        });

        // Logout handlers
        document.body.addEventListener('click', (e) => {
            if (e.target.id === 'logout-btn' || e.target.id === 'mobile-logout-btn') {
                clearAuthSession();
                state.orders = [];
                closeAllDrawers();
                showToast('Signed out');
            }
        });
    }

    // ==========================================
    // Initialization
    // ==========================================
    async function init() {
        readFiltersFromUrl();
        updateAuthUI();
        renderCart();
        renderWishlist();
        setupEventListeners();

        await Promise.all([
            verifySession(),
            fetchFeaturedHeroProduct(),
            fetchCatalog(),
            fetchAvailableCoupons()
        ]);

        await syncWishlistFromServer();

        if (window.location.hash === '#checkout') {
            openDrawer(cartPanel, cartBackdrop);
        } else if (window.location.hash === '#orders') {
            openDrawer(ordersPanel, ordersBackdrop);
            loadOrders();
        } else if (window.location.hash.startsWith('#product=')) {
            const id = window.location.hash.replace('#product=', '');
            openProductDetail(id);
        }
    }

    init();
});
