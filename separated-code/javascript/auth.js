import { apiRequest, setSession } from './api-client.js';

const backdropImg = document.getElementById('backdrop-img');
const messageBox = document.getElementById('auth-message');
const loginForm = document.getElementById('login-form');
const signupForm = document.getElementById('signup-form');
const verifyForm = document.getElementById('verify-form');
const forgotForm = document.getElementById('forgot-form');
const roleSelect = document.getElementById('signup-role');
const regGroup = document.getElementById('student-reg-group');

let pendingVerifyEmail = null;

function showMessage(text, isError = false) {
  if (!messageBox) return;
  messageBox.textContent = text;
  messageBox.className = `alert-banner ${isError ? 'alert-error' : 'alert-info'}`;
}

function setMode(mode) {
  [loginForm, signupForm, verifyForm, forgotForm].forEach((f) => f?.classList.add('hidden'));
  document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
    btn.classList.toggle('is-active', btn.getAttribute('data-auth-mode') === mode);
  });

  if (mode === 'login') loginForm?.classList.remove('hidden');
  if (mode === 'signup') signupForm?.classList.remove('hidden');
  if (mode === 'verify') verifyForm?.classList.remove('hidden');
  if (mode === 'forgot') forgotForm?.classList.remove('hidden');
}

const BACKDROP_IMAGES = [
  '/assets/aistudio/images__8__4421fc2c.jpeg',
  '/assets/aistudio/images__6__ae2656d8.jpeg',
  '/assets/aistudio/images__7__db5088b5.jpeg',
  '/assets/aistudio/57029735bcdf3a558f6912d220d72633_XL_6f2196b3.jpg',
];
let currentBackdropIdx = 0;

if (
  backdropImg &&
  BACKDROP_IMAGES.length > 1 &&
  !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
) {
  window.setInterval(() => {
    currentBackdropIdx = (currentBackdropIdx + 1) % BACKDROP_IMAGES.length;
    backdropImg.setAttribute('src', BACKDROP_IMAGES[currentBackdropIdx]);
  }, 5500);
}

document.querySelectorAll('[data-auth-mode]').forEach((btn) => {
  btn.addEventListener('click', () => {
    setMode(btn.getAttribute('data-auth-mode') || 'login');
    messageBox?.classList.add('hidden');
  });
});

roleSelect?.addEventListener('change', () => {
  const isStudent = roleSelect.value === 'student';
  regGroup?.classList.toggle('hidden', !isStudent);
});

loginForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;

  try {
    const res = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password }),
    });
    setSession(res.token, res.user);
    showMessage(`Welcome back, ${res.user.displayName}. Opening dashboard...`);
    window.location.assign('./dashboard.html');
  } catch (err) {
    if (err.status === 403 && err.data?.requiresVerification) {
      pendingVerifyEmail = err.data.email || email;
      setMode('verify');
      showMessage('Please enter the 6-digit verification code sent to your email.', true);
    } else {
      showMessage(err.message, true);
    }
  }
});

signupForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  const role = roleSelect.value;
  const registrationNumber = document.getElementById('signup-reg').value.trim();
  const consentAccepted = document.getElementById('signup-consent').checked;

  if (role === 'student' && !consentAccepted) {
    showMessage('Students must accept PDPA 2022 biometric & presence consent.', true);
    return;
  }

  try {
    const res = await apiRequest('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({
        fullName: document.getElementById('signup-name').value.trim(),
        email: document.getElementById('signup-email').value.trim(),
        password: document.getElementById('signup-password').value,
        role,
        registrationNumber,
        consentAccepted,
      }),
    });
    pendingVerifyEmail = res.email;
    setMode('verify');
    showMessage(`Account created for ${res.email}. Enter the 6-digit verification code to activate.`);
  } catch (err) {
    showMessage(err.message, true);
  }
});

verifyForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!pendingVerifyEmail) return;
  try {
    const code = document.getElementById('verify-code').value.trim();
    const res = await apiRequest('/api/auth/verify-email', {
      method: 'POST',
      body: JSON.stringify({ email: pendingVerifyEmail, code }),
    });
    setSession(res.token, res.user);
    showMessage('Email verified! Redirecting to dashboard...');
    window.location.assign('./dashboard.html');
  } catch (err) {
    showMessage(err.message, true);
  }
});

forgotForm?.addEventListener('submit', async (e) => {
  e.preventDefault();
  try {
    const email = document.getElementById('forgot-email').value.trim();
    const res = await apiRequest('/api/auth/forgot-password', {
      method: 'POST',
      body: JSON.stringify({ email }),
    });
    showMessage(res.message);
  } catch (err) {
    showMessage(err.message, true);
  }
});
