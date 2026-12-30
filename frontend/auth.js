/**
 * LuxeShop Authentication Pages Logic (login.html & signup.html)
 * Extracted to external script so strict CSP (script-src 'self') applies without unsafe-inline.
 */
document.addEventListener('DOMContentLoaded', () => {
    function showToast(message, type = 'success') {
        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = `toast ${type}`;
        toast.setAttribute('role', type === 'error' ? 'alert' : 'status');
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => toast.remove(), 3000);
    }

    function setError(message) {
        const el = document.getElementById('form-error');
        if (!el) return;
        el.textContent = message || '';
        el.classList.toggle('visible', Boolean(message));
    }

    const passwordInput = document.getElementById('password');
    const toggleBtn = document.getElementById('toggle-password-btn');
    if (passwordInput && toggleBtn) {
        toggleBtn.addEventListener('click', () => {
            const show = passwordInput.type === 'password';
            passwordInput.type = show ? 'text' : 'password';
            toggleBtn.textContent = show ? 'Hide' : 'Show';
        });
    }

    // Login Form
    const loginForm = document.getElementById('login-form');
    if (loginForm) {
        loginForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            setError('');

            const email = document.getElementById('email').value.trim();
            const password = passwordInput.value;
            const submitBtn = document.getElementById('submit-btn');

            if (!email || !password) {
                setError('Please enter both your email address and password.');
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'Signing in...';

            try {
                const response = await fetch('/api/auth/login', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ email, password })
                });
                const data = await response.json();

                if (response.ok) {
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('user', JSON.stringify(data.user));
                    showToast('Signed in successfully');
                    const params = new URLSearchParams(window.location.search);
                    const redirect = params.get('redirect');
                    // Allowlist redirect targets only (no open redirect)
                    const nextUrl = redirect === 'checkout'
                        ? 'index.html#checkout'
                        : redirect === 'orders'
                            ? 'index.html#orders'
                            : 'index.html';
                    setTimeout(() => { window.location.href = nextUrl; }, 500);
                } else {
                    const detail = Array.isArray(data.errors) && data.errors.length ? data.errors[0] : data.message;
                    setError(detail || 'Invalid email or password.');
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Sign in';
                }
            } catch {
                setError('Unable to reach the server. Please try again.');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Sign in';
            }
        });
    }

    // Signup Form
    const signupForm = document.getElementById('signup-form');
    if (signupForm) {
        signupForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            setError('');

            const username = document.getElementById('username').value.trim();
            const email = document.getElementById('email').value.trim();
            const password = passwordInput.value;
            const submitBtn = document.getElementById('submit-btn');

            if (!username || !email || !password) {
                setError('Please fill in username, email, and password.');
                return;
            }
            if (!/^[a-zA-Z0-9_]{3,30}$/.test(username)) {
                setError('Username must be 3–30 characters using letters, numbers, or underscores.');
                return;
            }
            if (password.length < 6) {
                setError('Password must be at least 6 characters long.');
                return;
            }

            submitBtn.disabled = true;
            submitBtn.textContent = 'Creating account...';

            try {
                const response = await fetch('/api/auth/register', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username, email, password })
                });
                const data = await response.json();

                if (response.ok) {
                    localStorage.setItem('token', data.token);
                    localStorage.setItem('user', JSON.stringify(data.user));
                    showToast('Account created');
                    setTimeout(() => { window.location.href = 'index.html'; }, 500);
                } else {
                    const detail = Array.isArray(data.errors) && data.errors.length ? data.errors[0] : data.message;
                    setError(detail || 'Could not create account.');
                    submitBtn.disabled = false;
                    submitBtn.textContent = 'Create account';
                }
            } catch {
                setError('Unable to reach the server. Please try again.');
                submitBtn.disabled = false;
                submitBtn.textContent = 'Create account';
            }
        });
    }
});
