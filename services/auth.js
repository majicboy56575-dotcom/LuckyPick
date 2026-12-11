// ============================================
// LuckyPick - Auth Service (Firebase Auth)
// Uses real Firebase Auth only - no local mocks
// ============================================
import { createUserProfile, saveUserDocData } from './firestore.js';
import { t, getCurrentLanguage } from '../i18n.js';
import { firebaseConfig, isFirebaseConfigured, isLocalDev } from '../firebase-config.js';
import { initializeApp, getApps, getApp } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-app.js';
import {
  getAuth,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signInWithCustomToken,
  getAdditionalUserInfo,
  GoogleAuthProvider,
  FacebookAuthProvider,
  OAuthProvider,
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  sendPasswordResetEmail,
  updateProfile,
  signOut as firebaseSignOut,
  onAuthStateChanged as firebaseOnAuthStateChanged,
} from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-auth.js';
import { getFunctions, httpsCallable } from 'https://www.gstatic.com/firebasejs/10.8.0/firebase-functions.js';

const ADMIN_EMAIL = 'majicboy56575@gmail.com';
const KAKAO_REST_API_KEY = 'ac12a3c43ed395ed4788c99decef6890';
const LINE_CHANNEL_ID = '2013119581';

// --- Meta Pixel: CompleteRegistration Helper ---
function trackMetaRegistration(method = 'email') {
  if (typeof window !== 'undefined' && typeof window.fbq === 'function') {
    try {
      window.fbq('track', 'CompleteRegistration', {
        content_name: 'LuckyPick Account Signup',
        status: true,
        method,
      });
    } catch (e) {}
  }
}

// --- In-App Browser Detection & External Browser Escape (Instagram/FB/Kakao/Naver/LINE) ---
function isInAppBrowser() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  return /FBAN|FBAV|FB_IAB|FBIOS|FB4A|Instagram|KAKAOTALK|NAVER|Line\/|DaumApps/i.test(ua);
}

function isAndroidDevice() {
  const ua = (typeof navigator !== 'undefined' && navigator.userAgent) || '';
  return /Android/i.test(ua);
}

function openInExternalBrowser() {
  const fullUrl = window.location.href;
  const ua = navigator.userAgent || '';
  if (/KAKAOTALK/i.test(ua)) {
    window.location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(fullUrl);
    return true;
  }
  if (isAndroidDevice()) {
    const stripped = fullUrl.replace(/^https?:\/\//i, '');
    const scheme = window.location.protocol === 'http:' ? 'http' : 'https';
    window.location.href = `intent://${stripped}#Intent;scheme=${scheme};package=com.android.chrome;S.browser_fallback_url=${encodeURIComponent(fullUrl)};end`;
    return true;
  }
  // iOS in-app browser cannot programmatically jump to Safari; copy URL and show guide
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(fullUrl).catch(() => {});
  }
  alert('우측 상단 [⋯] 또는 하단 나침반 버튼을 눌러\n"Safari로 열기"를 선택하시면 구글 로그인이 바로 가능합니다!\n(현재 주소가 복사되었습니다.)');
  return false;
}

let firebaseApp = null;
let firebaseAuth = null;
var currentUser = null;

if (isFirebaseConfigured()) {
  try {
    firebaseApp = getApps().length ? getApp() : initializeApp(firebaseConfig);
    firebaseAuth = getAuth(firebaseApp);

    // Log active environment
    if (isLocalDev()) {
      console.log('[Firebase Auth] Connected to DEV PROJECT (lucky-pick-dev)');
    } else {
      console.log('[Firebase Auth] Connected to PRODUCTION (luckypick-ec4cf)');
    }

    // Handle pending OAuth redirect (e.g., Facebook login inside Facebook/Instagram in-app browser)
    getRedirectResult(firebaseAuth)
      .then((res) => {
        if (res && res.user) {
          const info = getAdditionalUserInfo(res);
          const provId = res.providerId || res.user.providerData?.[0]?.providerId || 'facebook';
          if (info?.isNewUser) {
            trackMetaRegistration(provId.includes('facebook') ? 'facebook' : provId);
          }
          try {
            const target = sessionStorage.getItem('fb_redirect_after');
            if (target) {
              sessionStorage.removeItem('fb_redirect_after');
              window.location.hash = `#${target}`;
            }
          } catch (e) {}
        }
      })
      .catch((err) => {
        console.warn('[Firebase Auth] Redirect result error:', err);
      });

    // Listen for real-time auth state changes
    firebaseOnAuthStateChanged(firebaseAuth, (fbUser) => {
      if (fbUser) {
        currentUser = {
          uid: fbUser.uid,
          displayName: fbUser.displayName || fbUser.email?.split('@')[0] || '사용자',
          email: fbUser.email || '',
          photoURL: fbUser.photoURL,
          provider: fbUser.providerData?.[0]?.providerId || 'email',
          isAdmin: fbUser.email === ADMIN_EMAIL,
        };
        createUserProfile();
      } else {
        currentUser = null;
      }
      window.dispatchEvent(new CustomEvent('authStateChanged', { detail: { user: currentUser } }));
      window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
    });
  } catch (e) {
    console.error('[Firebase] SDK Initialization error:', e);
  }
}

// --- Email Auth Functions ---
async function signUpWithEmail(email, password, displayName) {
  if (!firebaseAuth) throw new Error('Firebase Auth not initialized');

  const res = await createUserWithEmailAndPassword(firebaseAuth, email, password);
  if (displayName) {
    await updateProfile(res.user, { displayName });
  }

  currentUser = {
    uid: res.user.uid,
    displayName: displayName || email.split('@')[0],
    email: res.user.email,
    photoURL: null,
    provider: 'email',
    isAdmin: res.user.email === ADMIN_EMAIL,
  };
  trackMetaRegistration('email');
  return currentUser;
}

async function signInWithEmail(email, password) {
  if (!firebaseAuth) throw new Error('Firebase Auth not initialized');

  const res = await signInWithEmailAndPassword(firebaseAuth, email, password);
  currentUser = {
    uid: res.user.uid,
    displayName: res.user.displayName || res.user.email.split('@')[0],
    email: res.user.email,
    photoURL: res.user.photoURL,
    provider: 'email',
    isAdmin: res.user.email === ADMIN_EMAIL,
  };
  return currentUser;
}

async function sendPasswordReset(email) {
  if (!firebaseAuth) throw new Error('Firebase Auth not initialized');
  if (!email || !email.includes('@')) {
    throw new Error('올바른 이메일 주소를 입력해주세요.');
  }
  await sendPasswordResetEmail(firebaseAuth, email);
  return true;
}

// --- Social Auth ---
function signInWithKakao(redirectTarget = 'home') {
  try {
    sessionStorage.setItem('kakao_redirect_after', redirectTarget || 'home');
  } catch (e) {}
  const redirectUri = window.location.origin;
  const authUrl =
    `https://kauth.kakao.com/oauth/authorize` +
    `?client_id=${encodeURIComponent(KAKAO_REST_API_KEY)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&response_type=code` +
    `&state=kakao`;
  window.location.href = authUrl;
}

async function handleKakaoCallback(code) {
  if (!firebaseAuth || !firebaseApp) throw new Error('Firebase Auth not initialized');
  const fns = getFunctions(firebaseApp, 'asia-northeast3');
  const kakaoLoginFn = httpsCallable(fns, 'kakaoLogin');
  const redirectUri = window.location.origin;
  const res = await kakaoLoginFn({ code, redirectUri });
  const data = res?.data;
  if (!data || !data.success || !data.customToken) {
    throw new Error('카카오 로그인 토큰 발급에 실패했습니다.');
  }

  const cred = await signInWithCustomToken(firebaseAuth, data.customToken);
  const u = data.user || {};
  currentUser = {
    uid: cred.user.uid,
    displayName: u.displayName || cred.user.displayName || '카카오 회원',
    email: u.email || cred.user.email || '',
    photoURL: u.photoURL || cred.user.photoURL || null,
    provider: 'kakao',
    isAdmin: (u.email || cred.user.email) === ADMIN_EMAIL,
  };

  if (data.isNewUser) {
    trackMetaRegistration('kakao');
  }
  await createUserProfile();

  let redirectTarget = 'home';
  try {
    redirectTarget = sessionStorage.getItem('kakao_redirect_after') || 'home';
    sessionStorage.removeItem('kakao_redirect_after');
  } catch (e) {}

  window.dispatchEvent(new CustomEvent('authStateChanged', { detail: { user: currentUser } }));
  window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
  return { success: true, isNewUser: Boolean(data.isNewUser), redirectTarget };
}

function signInWithLine(redirectTarget = 'home') {
  try {
    sessionStorage.setItem('line_redirect_after', redirectTarget || 'home');
  } catch (e) {}
  const redirectUri = window.location.origin;
  const authUrl =
    `https://access.line.me/oauth2/v2.1/authorize` +
    `?response_type=code` +
    `&client_id=${encodeURIComponent(LINE_CHANNEL_ID)}` +
    `&redirect_uri=${encodeURIComponent(redirectUri)}` +
    `&state=line` +
    `&scope=${encodeURIComponent('profile openid')}`;
  window.location.href = authUrl;
}

async function handleLineCallback(code) {
  if (!firebaseAuth || !firebaseApp) throw new Error('Firebase Auth not initialized');
  const fns = getFunctions(firebaseApp, 'asia-northeast3');
  const lineLoginFn = httpsCallable(fns, 'lineLogin');
  const redirectUri = window.location.origin;
  const res = await lineLoginFn({ code, redirectUri });
  const data = res?.data;
  if (!data || !data.success || !data.customToken) {
    throw new Error('LINE 로그인 토큰 발급에 실패했습니다.');
  }

  const cred = await signInWithCustomToken(firebaseAuth, data.customToken);
  const u = data.user || {};
  currentUser = {
    uid: cred.user.uid,
    displayName: u.displayName || cred.user.displayName || 'LINE User',
    email: u.email || cred.user.email || '',
    photoURL: u.photoURL || cred.user.photoURL || null,
    provider: 'line',
    isAdmin: (u.email || cred.user.email) === ADMIN_EMAIL,
  };

  if (data.isNewUser) {
    trackMetaRegistration('line');
  }
  await createUserProfile();

  let redirectTarget = 'home';
  try {
    redirectTarget = sessionStorage.getItem('line_redirect_after') || 'home';
    sessionStorage.removeItem('line_redirect_after');
  } catch (e) {}

  window.dispatchEvent(new CustomEvent('authStateChanged', { detail: { user: currentUser } }));
  window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
  return { success: true, isNewUser: Boolean(data.isNewUser), redirectTarget };
}

async function signInWithFacebook(redirectTarget = 'home') {
  if (!firebaseAuth) throw new Error('Firebase Auth not initialized');
  const provider = new FacebookAuthProvider();
  provider.addScope('public_profile');
  try {
    sessionStorage.setItem('fb_redirect_after', redirectTarget || 'home');
  } catch (e) {}

  // In-app browsers (FacebookApp / InstagramApp) work best with redirect (no popup blocking)
  if (isInAppBrowser()) {
    await signInWithRedirect(firebaseAuth, provider);
    return null;
  }

  try {
    const res = await signInWithPopup(firebaseAuth, provider);
    const info = getAdditionalUserInfo(res);
    if (info?.isNewUser) {
      trackMetaRegistration('facebook');
    }
    currentUser = {
      uid: res.user.uid,
      displayName: res.user.displayName || 'Facebook User',
      email: res.user.email || '',
      photoURL: res.user.photoURL,
      provider: 'facebook',
      isAdmin: res.user.email === ADMIN_EMAIL,
    };
    return currentUser;
  } catch (err) {
    if (err?.code === 'auth/popup-blocked' || err?.code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(firebaseAuth, provider);
      return null;
    }
    throw err;
  }
}

async function signInWithGoogle() {
  if (!firebaseAuth) throw new Error('Firebase Auth not initialized');

  // Google blocks OAuth inside Instagram/Facebook/Kakao in-app browsers (403 disallowed_useragent)
  if (isInAppBrowser()) {
    openInExternalBrowser();
    throw new Error(
      isAndroidDevice()
        ? '인앱 브라우저에서는 구글 로그인이 차단됩니다. Chrome 브라우저로 이동하거나 아래 이메일 간편가입을 이용해 주세요.'
        : '인앱 브라우저에서는 구글 로그인이 제한됩니다. Safari로 열거나 아래 이메일 간편가입을 이용해 주세요.'
    );
  }

  const provider = new GoogleAuthProvider();
  const res = await signInWithPopup(firebaseAuth, provider);
  const info = getAdditionalUserInfo(res);
  if (info?.isNewUser) {
    trackMetaRegistration('google');
  }
  currentUser = {
    uid: res.user.uid,
    displayName: res.user.displayName || 'Google 사용자',
    email: res.user.email,
    photoURL: res.user.photoURL,
    provider: 'google',
    isAdmin: res.user.email === ADMIN_EMAIL,
  };
  return currentUser;
}

async function signInWithApple() {
  if (!firebaseAuth) throw new Error('Firebase Auth not initialized');

  const provider = new OAuthProvider('apple.com');
  const res = await signInWithPopup(firebaseAuth, provider);
  const info = getAdditionalUserInfo(res);
  if (info?.isNewUser) {
    trackMetaRegistration('apple');
  }
  currentUser = {
    uid: res.user.uid,
    displayName: res.user.displayName || 'Apple 사용자',
    email: res.user.email,
    photoURL: res.user.photoURL,
    provider: 'apple',
    isAdmin: res.user.email === ADMIN_EMAIL,
  };
  return currentUser;
}

async function continueAsGuest() {
  // Guest mode: create anonymous-style local object (no Firebase anonymous auth to avoid cluttering)
  // Note: Guests cannot participate in draws (requires real auth for Cloud Functions calls)
  currentUser = {
    uid: 'guest_' + Date.now(),
    displayName: '게스트 사용자',
    email: 'guest@luckypick.com',
    photoURL: null,
    provider: 'guest',
    isAdmin: false,
  };
  window.dispatchEvent(new CustomEvent('authStateChanged', { detail: { user: currentUser } }));
  window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
  return currentUser;
}

async function signOut() {
  if (firebaseAuth) {
    try {
      await firebaseSignOut(firebaseAuth);
    } catch (e) {
      console.error('Firebase Sign-out error:', e);
    }
  }
  currentUser = null;
  window.dispatchEvent(new CustomEvent('authStateChanged', { detail: { user: null } }));
  window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
}

function getCurrentAuthUser() {
  return currentUser;
}

function isLoggedIn() {
  // Guest sessions are not treated as logged-in for purchases / point usage
  return currentUser !== null && currentUser.provider !== 'guest';
}

// In-App Login Required Modal (100% reliable, never suppressed by browser)
function showLoginRequiredModal(message = '') {
  const displayMsg = message || t('loginRequiredDefault');
  const existing = document.getElementById('login-required-modal');
  if (existing) existing.remove();

  const current = (window.location.hash.replace('#', '').split('?')[0]) || 'home';

  const modalHtml = `
    <div class="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" id="login-required-modal" onclick="if(event.target===this)window.__closeLoginRequiredModal()">
      <div class="bg-white w-full max-w-sm rounded-3xl shadow-2xl p-6 text-center animate-in zoom-in-95 duration-200 border border-slate-100">
        <div class="w-16 h-16 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-4">
          <span class="material-symbols-outlined text-3xl">lock</span>
        </div>
        
        <h3 class="font-headline-sm text-lg font-bold text-gray-900 mb-2">${t('loginRequiredTitle')}</h3>
        <p class="text-xs text-gray-500 mb-6 leading-relaxed whitespace-pre-line">${displayMsg}</p>

        <div class="space-y-2">
          ${getCurrentLanguage() !== 'ko' ? `
          <button onclick="window.__lineLoginFromModal('${current}')" class="w-full py-3.5 bg-[#06C755] hover:bg-[#05B34C] text-white font-black rounded-2xl text-sm shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
            <span>${t('lineStartBtn')}</span>
          </button>
          <button onclick="window.__kakaoLoginFromModal('${current}')" class="w-full py-3.5 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] font-black rounded-2xl text-sm shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
            <span>${t('kakaoStartBtn')}</span>
          </button>
          ` : `
          <button onclick="window.__kakaoLoginFromModal('${current}')" class="w-full py-3.5 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] font-black rounded-2xl text-sm shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
            <span>${t('kakaoStartBtn')}</span>
          </button>
          <button onclick="window.__lineLoginFromModal('${current}')" class="w-full py-3.5 bg-[#06C755] hover:bg-[#05B34C] text-white font-black rounded-2xl text-sm shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 cursor-pointer">
            <svg class="w-5 h-5" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
            <span>${t('lineStartBtn')}</span>
          </button>
          `}
          <button onclick="window.__goToLoginFromModal('${current}')" class="w-full py-3 bg-primary text-white font-bold rounded-2xl text-xs hover:bg-primary-container shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer">
            <span class="material-symbols-outlined text-base">login</span>
            <span>${t('goToLoginBtn')}</span>
          </button>
          <button onclick="window.__closeLoginRequiredModal()" class="w-full py-2.5 bg-slate-100 text-slate-600 font-semibold rounded-xl text-xs hover:bg-slate-200 transition-colors cursor-pointer">
            ${t('close')}
          </button>
        </div>
      </div>
    </div>
  `;

  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

window.__closeLoginRequiredModal = () => {
  const modal = document.getElementById('login-required-modal');
  if (modal) modal.remove();
};

window.__facebookLoginFromModal = async (redirectTarget = 'home') => {
  window.__closeLoginRequiredModal();
  try {
    const user = await signInWithFacebook(redirectTarget);
    if (user) {
      window.location.hash = `#${redirectTarget}`;
    }
  } catch (err) {
    alert(`Facebook Login Error: ${err?.message || err}`);
  }
};

window.__lineLoginFromModal = (redirectTarget = 'home') => {
  window.__closeLoginRequiredModal();
  signInWithLine(redirectTarget);
};

window.__kakaoLoginFromModal = (redirectTarget = 'home') => {
  window.__closeLoginRequiredModal();
  signInWithKakao(redirectTarget);
};

window.__goToLoginFromModal = (redirectTarget = 'home') => {
  window.__closeLoginRequiredModal();
  window.location.hash = `#profile?redirect=${redirectTarget}`;
};

// Returns true if logged in; otherwise displays the in-app login modal
function requireLogin(message = '') {
  if (isLoggedIn()) return true;
  showLoginRequiredModal(message);
  return false;
}

function isAdmin() {
  return currentUser?.isAdmin === true || (currentUser?.email && currentUser.email === ADMIN_EMAIL);
}

function onAuthStateChanged(callback) {
  window.addEventListener('authStateChanged', (e) => {
    callback(e.detail.user);
  });
  callback(currentUser);
}

function waitForAuth(timeoutMs = 4000) {
  return new Promise((resolve) => {
    if (currentUser) {
      resolve(currentUser);
      return;
    }
    const handler = (e) => {
      window.removeEventListener('authStateChanged', handler);
      resolve(e.detail.user);
    };
    window.addEventListener('authStateChanged', handler);
    setTimeout(() => {
      window.removeEventListener('authStateChanged', handler);
      resolve(currentUser);
    }, timeoutMs);
  });
}

export {
  signUpWithEmail,
  signInWithEmail,
  sendPasswordReset,
  signInWithKakao,
  handleKakaoCallback,
  signInWithLine,
  handleLineCallback,
  signInWithFacebook,
  signInWithGoogle,
  signInWithApple,
  continueAsGuest,
  signOut,
  getCurrentAuthUser,
  isLoggedIn,
  requireLogin,
  showLoginRequiredModal,
  isAdmin,
  onAuthStateChanged,
  waitForAuth,
  isInAppBrowser,
  isAndroidDevice,
  openInExternalBrowser,
};
