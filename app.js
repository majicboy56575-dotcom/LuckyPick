// ============================================
// LuckyPick - Main App (SPA Router)
// ============================================
import { t, setLanguage, getCurrentLanguage, getAvailableLanguages, renderLanguageDropdown } from './i18n.js';
// NOTE: auth.js must be imported WITHOUT a version query everywhere, so every file shares one module instance (one login state)
import { getCurrentAuthUser, waitForAuth, isAdmin, handleKakaoCallback, signInWithKakao, handleLineCallback, signInWithLine, signInWithGoogle } from './services/auth.js';
import { getClosedProducts, getCurrentUser, getCurrentUserDocCache, chargeUserPointsServer, requestVaultShippingServer, dismissWelcomeEventNoticeServer } from './services/firestore.js';
import { handleDanalSuccess } from '/services/payment.js';
import { getTicketRefundNotices, clearTicketRefundNotices, getSuperRaffles, getAppliedGoldenTickets, setUserPoints, setAvailableGoldenTicketsCount, getUserPoints, getAvailableGoldenTicketsCount } from './services/randombox.js';
import { executeUnboxingAnimation, openProductPurchaseModal, btT } from '/services/unboxing-modal.js';
import { isPwaStandalone } from '/services/pwa-install.js'; // PWA: app install prompt (Android one-tap / iPhone guide / in-app browser escape)

import * as homePage from './pages/home.js?v=20261214_V97';
import * as historyPage from './pages/history.js?v=20261130_V72';
import * as profilePage from './pages/profile.js?v=20261216_V103';
import * as adminPage from './pages/admin.js?v=20261216_V99';

// --- Capture UTM / Ad Attribution Params on Landing (survives OAuth redirects) ---
(function captureSignupUtm() {
  try {
    const params = new URLSearchParams(window.location.search);
    const utmSource = (params.get('utm_source') || '').trim();
    const utmMedium = (params.get('utm_medium') || '').trim();
    const utmCampaign = (params.get('utm_campaign') || '').trim();
    const utmContent = (params.get('utm_content') || '').trim();
    const lang = (params.get('lang') || '').trim();
    const hasFbclid = Boolean(params.get('fbclid'));

    if (utmSource || utmMedium || utmCampaign || utmContent || hasFbclid || lang) {
      const existingRaw = localStorage.getItem('lp_signup_utm');
      const existing = existingRaw ? JSON.parse(existingRaw) : {};
      const next = {
        source: utmSource || (hasFbclid ? 'meta' : existing.source || ''),
        medium: utmMedium || existing.medium || '',
        campaign: utmCampaign || existing.campaign || '',
        content: utmContent || existing.content || '',
        lang: lang || existing.lang || '',
        referrer: existing.referrer || (document.referrer && !document.referrer.startsWith(window.location.origin) ? document.referrer.slice(0, 120) : ''),
        capturedAt: Date.now(),
      };
      localStorage.setItem('lp_signup_utm', JSON.stringify(next));
    }
  } catch (e) {}
})();

window.__openBasicPurchaseFromWelcome = () => openProductPurchaseModal('box_basic');
window.__quickKakaoLogin = (redirectTarget = 'home') => signInWithKakao(redirectTarget);
window.__quickLineLogin = (redirectTarget = 'home') => signInWithLine(redirectTarget);
window.__quickGoogleLogin = async (redirectTarget = 'home') => {
  try {
    const user = await signInWithGoogle();
    if (user) {
      window.location.hash = `#${redirectTarget}`;
      navigate();
    }
  } catch (err) {
    alert(`Google Login Error: ${err?.message || err}`);
  }
};

// Expose dev helpers to window
window.setUserPoints = setUserPoints;
window.setAvailableGoldenTicketsCount = setAvailableGoldenTicketsCount;
window.getUserPoints = getUserPoints;
window.getAvailableGoldenTicketsCount = getAvailableGoldenTicketsCount;
window.getCurrentUserDocCache = getCurrentUserDocCache;
window.getCurrentAuthUser = getCurrentAuthUser;

// --- State ---
let currentPage = null;
let currentCleanup = null;

// --- Router ---
const routes = {
  home: homePage,
  history: historyPage,
  profile: profilePage,
  admin: adminPage,
};

function getPageFromHash() {
  const hash = window.location.hash.replace('#', '').split('?')[0];
  return hash || 'home';
}

function renderHeader(pageName) {
  if (pageName === 'admin') return ''; // Admin has its own header

  const showAdminButton = isAdmin();
  const showInstallBtn = !isPwaStandalone();

  return `
    <header class="app-header fixed top-0 left-0 right-0 w-full z-50 bg-white/95 backdrop-blur-md shadow-xs border-b border-slate-200/80">
      <div class="app-header-inner max-w-full">
        <div class="flex items-center gap-2 cursor-pointer shrink-0" onclick="window.location.hash='#home'">
          <span class="w-8 h-8 rounded-xl bg-primary text-white flex items-center justify-center font-black shadow-sm">🎁</span>
          <span class="font-display-lg text-primary font-black text-[20px] sm:text-[22px] whitespace-nowrap">LuckyPick</span>
        </div>
        <div class="flex items-center gap-1.5 sm:gap-2">
          ${showInstallBtn ? `
            <button onclick="window.__lpOpenInstallPrompt && window.__lpOpenInstallPrompt()" class="flex items-center gap-1 px-2.5 py-1.5 rounded-full bg-primary/10 hover:bg-primary/20 text-primary font-bold text-xs transition-all active:scale-95 cursor-pointer" title="${t('installAppBtn')}">
              <span class="material-symbols-outlined text-[16px]">install_mobile</span>
              <span class="whitespace-nowrap">${t('installAppBtn')}</span>
            </button>
          ` : ''}
          ${renderLanguageDropdown('header-lang-dropdown')}
          ${showAdminButton ? `
            <button class="flex items-center justify-center p-2 rounded-full hover:bg-surface-variant/20 transition-all text-slate-700" onclick="window.location.hash='#admin'" title="Admin">
              <span class="material-symbols-outlined">admin_panel_settings</span>
            </button>
          ` : ''}
        </div>
      </div>
    </header>`;
}

function renderBottomNav(pageName) {
  if (pageName === 'admin') return '';

  const tabs = [
    { key: 'home', icon: 'shopping_bag', label: t('navHome') },
    { key: 'history', icon: 'military_tech', label: t('navWinners') },
    { key: 'profile', icon: 'inventory_2', label: t('navVault') },
  ];

  return `
    <nav class="app-bottom-nav fixed bottom-0 left-0 right-0 w-full z-50 bg-white/95 backdrop-blur-md border-t border-slate-200/80 shadow-lg flex justify-around items-center">
      ${tabs.map(tab => {
        const isActive = pageName === tab.key;
        return `
          <a class="flex flex-col items-center justify-center ${isActive ? 'bg-primary text-white rounded-2xl px-5 py-1.5 shadow-sm' : 'text-slate-500 hover:text-primary px-3 py-1'} transition-all scale-95 active:scale-90" href="#${tab.key}">
            <span class="material-symbols-outlined text-[22px]">${tab.icon}</span>
            <span class="text-[11px] font-bold mt-0.5 whitespace-nowrap">${tab.label}</span>
          </a>`;
      }).join('')}
    </nav>`;
}

function renderFooter(pageName) {
  if (pageName === 'admin') return '';

  return `
    <footer class="bg-surface-variant/20 border-t border-outline-variant/30 text-on-surface-variant text-xs pt-8 pb-28 px-container-margin max-w-full mt-12">
      <div class="max-w-4xl mx-auto space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2 border-b border-outline-variant/20 pb-3">
          <div class="flex items-center gap-1.5 font-bold text-on-surface text-sm">
            <span class="material-symbols-outlined text-primary text-base">verified</span>
            <span>럭키픽 (LuckyPick)</span>
          </div>
          <div class="flex items-center gap-3 text-xs">
            <button onclick="window.__openPolicyModal('terms')" class="hover:text-primary hover:underline transition-colors">${t('termsOfService')}</button>
            <span>|</span>
            <button onclick="window.__openPolicyModal('privacy')" class="hover:text-primary hover:underline font-bold transition-colors">${t('privacyPolicy')}</button>
            <span>|</span>
            <button onclick="window.__openPolicyModal('refund')" class="hover:text-primary hover:underline font-semibold transition-colors">${t('refundPolicy')}</button>
          </div>
        </div>

        <div class="space-y-1.5 leading-relaxed text-[11px] text-on-surface-variant/80">
          <p><span class="font-semibold text-on-surface">상호(법인명):</span> 럭키픽 | <span class="font-semibold text-on-surface">대표자:</span> 이재영 | <span class="font-semibold text-on-surface">사업자등록번호:</span> 803-05-03449</p>
          <p><span class="font-semibold text-on-surface">통신판매업신고:</span> 제 2026-화성새솔-0099 호 | <span class="font-semibold text-on-surface">개인정보관리책임자:</span> 이재영</p>
          <p><span class="font-semibold text-on-surface">사업장 소재지:</span> 경기도 화성시 만세구 수노을1로 148, 101동 902호(새솔동, 송산신도시 대방노블랜드 더퍼스티지 1차) (우: 18237)</p>
          <p><span class="font-semibold text-on-surface">고객센터:</span> 070-8019-3205 (운영시간: 평일 10:00~17:00 / 점심 12:00~13:00 / 주말·공휴일 휴무)</p>
          <p><span class="font-semibold text-on-surface">이메일:</span> leejeayoung0713@gmail.com | <span class="font-semibold text-on-surface">호스팅 제공자:</span> Google Firebase</p>
        </div>

        <div class="bg-surface/60 rounded-xl p-3 border border-outline-variant/30 text-[11px] space-y-1.5">
          <div class="flex items-center justify-between">
            <div class="flex items-center gap-1 font-semibold text-on-surface">
              <span class="material-symbols-outlined text-xs text-primary">security</span>
              <span>소비자피해보상보험 (에스크로 구매안전서비스) 안내</span>
            </div>
            <a href="escrow_certificate.jpg" target="_blank" class="text-primary hover:underline text-[10px] font-bold flex items-center gap-0.5">
              <span>확인증 보기</span>
              <span class="material-symbols-outlined text-[10px]">open_in_new</span>
            </a>
          </div>
          <p class="text-on-surface-variant/70 leading-normal">
            고객님의 안전거래를 위해 현금 등으로 결제 시 쇼핑몰에서 가입한 네이버파이낸셜(주)의 구매안전서비스를 이용하실 수 있습니다. (등록번호: 제 A17-260921-0558 호)
          </p>
        </div>

        <p class="text-[10px] text-on-surface-variant/60 text-center pt-2">
          Copyright © 2026 LuckyPick. All rights reserved.
        </p>
      </div>
    </footer>`;
}

// Persistent per-user dismissed notification keys (0 server cost, survives page reload)
function getDismissedNoticeKeys(uid) {
  if (!uid) return [];
  try {
    return JSON.parse(localStorage.getItem(`lp_raffle_notified_${uid}`) || '[]');
  } catch (e) {
    return [];
  }
}

function markNoticeDismissed(uid, keys) {
  if (!uid) return;
  const list = Array.isArray(keys) ? keys : [keys];
  const current = new Set(getDismissedNoticeKeys(uid));
  list.forEach((k) => { if (k) current.add(String(k)); });
  // Keep latest 200 keys to prevent localStorage bloat
  const trimmed = Array.from(current).slice(-200);
  try {
    localStorage.setItem(`lp_raffle_notified_${uid}`, JSON.stringify(trimmed));
  } catch (e) {}
}

// Global Notification Handlers (Defined unconditionally at module top-level)
window.__dismissWelcomeEventModal = (noticeKey = '') => {
  const modal = document.getElementById('welcome-event-modal');
  if (modal) modal.remove();
  const authUser = getCurrentAuthUser();
  if (authUser?.uid && noticeKey) {
    markNoticeDismissed(authUser.uid, noticeKey);
  }
  const docCache = getCurrentUserDocCache();
  if (docCache && docCache.welcomeEventNotice) {
    docCache.welcomeEventNotice.dismissed = true;
  }
  dismissWelcomeEventNoticeServer().catch(() => {});

  setTimeout(() => {
    const app = document.getElementById('app');
    const nextNotification = renderDrawResultNotification();
    if (nextNotification && app) {
      app.insertAdjacentHTML('beforeend', nextNotification);
    }
  }, 120);
};

window.__shareWelcomeInviteLink = async () => {
  const shareUrl = 'https://luckypick-ec4cf.web.app';
  const shareText = t('welcomeEventInviteFriend');
  if (navigator.share) {
    try {
      await navigator.share({ title: 'LuckyPick', text: shareText, url: shareUrl });
      return;
    } catch (e) { /* user cancelled or unsupported -> fallback to copy */ }
  }
  try {
    await navigator.clipboard.writeText(shareUrl);
    alert(t('welcomeEventShareCopied'));
  } catch (e) {
    prompt(t('welcomeEventShareBtn'), shareUrl);
  }
};

window.__dismissTicketRefundNotice = (noticeKey = '') => {
  const modal = document.getElementById('refund-notice-modal');
  if (modal) modal.remove();
  const authUser = getCurrentAuthUser();
  if (noticeKey && authUser?.uid) {
    markNoticeDismissed(authUser.uid, noticeKey);
  } else {
    clearTicketRefundNotices();
  }

  // Check if there are more notifications to show
  setTimeout(() => {
    const app = document.getElementById('app');
    const nextNotification = renderDrawResultNotification();
    if (nextNotification && app) {
      app.insertAdjacentHTML('beforeend', nextNotification);
    }
  }, 120);
};

window.__closeDrawNotification = (noticeKey, extraKeysCsv = '') => {
  const modal = document.querySelector('[id^="draw-result-modal-"]');
  if (modal) modal.remove();

  const authUser = getCurrentAuthUser();
  if (authUser?.uid) {
    const keysToDismiss = [noticeKey];
    if (extraKeysCsv) {
      extraKeysCsv.split(',').forEach((k) => { if (k) keysToDismiss.push(k); });
    }
    markNoticeDismissed(authUser.uid, keysToDismiss);
  }

  // Check if there are more notifications to show
  setTimeout(() => {
    const app = document.getElementById('app');
    const nextNotification = renderDrawResultNotification();
    if (nextNotification && app) {
      app.insertAdjacentHTML('beforeend', nextNotification);
    }
  }, 120);
};

function renderDrawResultNotification() {
  const authUser = getCurrentAuthUser();
  if (!authUser || !authUser.uid) return '';

  const uid = authUser.uid;
  const dismissed = new Set(getDismissedNoticeKeys(uid));

  // 0-A. First-300 Welcome Event Modal (supports both 4,000P credit & legacy ticket notices)
  const userDoc = getCurrentUserDocCache();
  const welcomeNotice = userDoc?.welcomeEventNotice;
  if (welcomeNotice && !welcomeNotice.dismissed) {
    const max = Number(welcomeNotice.maxRecipients) || 300;
    const rank = Number(welcomeNotice.rank) || 1;
    const grantedPts = Number(welcomeNotice.points) || 0;
    const tickets = Number(welcomeNotice.tickets) || 0;
    const isPointsReward = grantedPts > 0;
    const wKey = `welcome_${welcomeNotice.eventId || 'welcome_300'}_${rank}`;
    if (!dismissed.has(wKey)) {
      const showFriendInvite = rank < max;
      return `
        <div class="fixed inset-0 z-[125] flex items-center justify-center p-4 modal-backdrop bg-black/70 backdrop-blur-sm" id="welcome-event-modal" onclick="if(event.target===this)window.__dismissWelcomeEventModal('${wKey}')">
          <div class="bg-white w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl shadow-2xl text-center p-6 sm:p-7 relative animate-in zoom-in-95 custom-scrollbar">
            <button class="absolute top-4 right-4 w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 transition-colors cursor-pointer" onclick="window.__dismissWelcomeEventModal('${wKey}')" title="${t('close')}">
              <span class="material-symbols-outlined">close</span>
            </button>
            <div class="w-20 h-20 rounded-full bg-gradient-to-tr from-amber-400 to-yellow-300 flex items-center justify-center mx-auto mb-4 shadow-lg">
              <span class="material-symbols-outlined text-slate-950 text-5xl">${isPointsReward ? 'redeem' : 'confirmation_number'}</span>
            </div>
            <span class="inline-block text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-3 py-1 rounded-full mb-2">
              🎉 ${t('welcomeEventBadge', { max })}
            </span>
            <h2 class="font-headline-md text-xl font-black text-slate-900 mb-2">
              ${t('welcomeEventTitle', { max, rank })}
            </h2>
            <p class="text-xs text-slate-600 mb-4 leading-relaxed">
              ${isPointsReward ? t('welcomeEventPointsDesc', { points: grantedPts.toLocaleString() }) : t('welcomeEventDesc', { tickets: tickets || 1 })}
            </p>
            <div class="bg-amber-50 border border-amber-200 rounded-2xl p-4 mb-4 flex items-center justify-between">
              <span class="text-xs font-bold text-amber-900">${isPointsReward ? t('welcomeEventPointsLabel') : 'GOLDEN TICKET'}</span>
              <span class="font-mono text-xl font-black text-amber-600">${isPointsReward ? `+₩${grantedPts.toLocaleString()}` : `+${tickets || 1}`}</span>
            </div>
            ${showFriendInvite ? `
            <div class="bg-blue-50 border border-blue-200 rounded-2xl p-3.5 mb-5 text-left space-y-2.5">
              <p class="text-xs font-bold text-blue-900 leading-relaxed flex items-start gap-2">
                <span class="material-symbols-outlined text-blue-600 text-base mt-0.5 flex-shrink-0">group_add</span>
                <span>${t('welcomeEventInviteFriend')}</span>
              </p>
              <button type="button" onclick="window.__shareWelcomeInviteLink()" class="w-full py-2 bg-white hover:bg-blue-100 text-blue-700 border border-blue-200 font-extrabold rounded-xl text-xs transition-all flex items-center justify-center gap-1.5 cursor-pointer">
                <span class="material-symbols-outlined text-sm">share</span>
                <span>${t('welcomeEventShareBtn')}</span>
              </button>
            </div>
            ` : ''}
            <div class="flex flex-col gap-2">
              <button onclick="window.__dismissWelcomeEventModal('${wKey}'); ${isPointsReward ? `window.location.hash='#home'; setTimeout(() => window.__openBasicPurchaseFromWelcome && window.__openBasicPurchaseFromWelcome(), 180);` : `window.location.hash='#home'; setTimeout(() => window.__scrollToBoxLineup && window.__scrollToBoxLineup(), 180);`}" class="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-2xl text-xs shadow-md hover:opacity-95 active:scale-95 transition-all cursor-pointer">
                ${isPointsReward ? btT('welcomeBuy1000Btn') : t('welcomeEventEnterBtn')}
              </button>
              <button onclick="window.__dismissWelcomeEventModal('${wKey}')" class="w-full py-2 text-slate-500 hover:text-slate-700 font-bold text-xs cursor-pointer">
                ${t('close')}
              </button>
            </div>
          </div>
        </div>`;
    }
  }

  // 0. Legacy server ticketRefundNotices if present
  const legacyRefundNotices = getTicketRefundNotices();
  if (legacyRefundNotices && legacyRefundNotices.length > 0) {
    const notice = legacyRefundNotices[0];
    return `
      <div class="fixed inset-0 z-[120] flex items-center justify-center p-4 modal-backdrop bg-black/60 backdrop-blur-sm" id="refund-notice-modal" onclick="if(event.target===this)window.__dismissTicketRefundNotice()">
        <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl p-6 text-center animate-in zoom-in-95">
          <div class="w-16 h-16 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mx-auto mb-4">
            <span class="material-symbols-outlined text-3xl">undo</span>
          </div>
          <span class="text-[10px] font-black uppercase tracking-wider bg-amber-500 text-slate-950 px-2.5 py-0.5 rounded-full">
            골든 티켓 100% 자동 반환 안내
          </span>
          <h3 class="font-headline-sm text-lg font-bold text-gray-900 mt-2 mb-1">[${notice.raffleTitle}]</h3>
          <p class="text-xs text-gray-600 mb-4 leading-relaxed">
            해당 상품 <strong>그룹 ${notice.groupNumber}</strong>의 목표 인원(${notice.target}명)이 시간 내 미달(${notice.gathered}명)되어 마감되었습니다.
          </p>
          <div class="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-left text-xs mb-5 space-y-1">
            <div class="flex justify-between items-center font-bold text-amber-950">
              <span>반환된 골든 티켓</span>
              <span class="font-mono text-base text-primary">+${notice.refundCount}장</span>
            </div>
            <p class="text-[11px] text-amber-800">회원님의 골든 티켓 지갑으로 전액 자동 환불 반환되었습니다.</p>
          </div>
          <button onclick="window.__dismissTicketRefundNotice()" class="w-full py-3.5 bg-primary text-white font-bold rounded-2xl text-xs shadow-md hover:bg-primary-container transition-all active:scale-95 cursor-pointer">
            확인 및 다른 상품에 응모하기
          </button>
        </div>
      </div>`;
  }

  // Gather closed Special Golden Raffles (newest first)
  const closedRaffles = (getSuperRaffles() || [])
    .filter((r) => r && r.status === 'closed')
    .sort((a, b) => (Number(b.closedAt) || 0) - (Number(a.closedAt) || 0));

  // 1. PRIORITY 1: Special Golden Raffle WIN Notification (checks super_raffles.winners by UID)
  for (const raffle of closedRaffles) {
    const winners = Array.isArray(raffle.winners) ? raffle.winners : [];
    for (const w of winners) {
      const winnerObj = w?.winner || w;
      if (!winnerObj || winnerObj.userId !== uid) continue;
      const ticketId = winnerObj.ticketId || `g${w.groupNumber || 1}`;
      const noticeKey = `win_${raffle.id}_${ticketId}_${raffle.closedAt || 0}`;
      if (dismissed.has(noticeKey)) continue;

      const ticketNumber = winnerObj.ticketNumber || '#WINNER';
      const groupNum = w.groupNumber || 1;
      return `
        <div class="fixed inset-0 z-[120] flex items-center justify-center p-4 modal-backdrop bg-black/70 backdrop-blur-sm" id="draw-result-modal-${raffle.id}" onclick="if(event.target===this)window.__closeDrawNotification('${noticeKey}')">
          <div class="bg-white w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl shadow-2xl text-center p-6 sm:p-7 relative animate-in zoom-in-95 custom-scrollbar">
            <button class="absolute top-4 right-4 w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 transition-colors cursor-pointer" onclick="window.__closeDrawNotification('${noticeKey}')" title="${t('close')}">
              <span class="material-symbols-outlined">close</span>
            </button>
            <div class="w-20 h-20 rounded-full bg-amber-100 flex items-center justify-center mx-auto mb-4 shadow-inner">
              <span class="material-symbols-outlined text-amber-500 text-5xl">emoji_events</span>
            </div>
            <span class="inline-block text-[10px] font-black uppercase tracking-wider bg-amber-400 text-slate-950 px-3 py-1 rounded-full mb-2">
              ${t('raffleWinnerGroupBadge', { group: groupNum })}
            </span>
            <h2 class="font-headline-md text-xl font-black text-slate-900 mb-1">${t('congratsWinner')}</h2>
            <p class="text-sm font-bold text-slate-700 mb-4">${raffle.title}</p>
            ${raffle.imageUrl ? `<img src="${raffle.imageUrl}" alt="${raffle.title}" class="w-28 h-28 object-contain mx-auto mb-4 rounded-2xl bg-slate-50 p-2 border border-slate-100" />` : ''}
            <div class="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 mb-5">
              <p class="text-[11px] font-bold text-emerald-700 mb-1">${t('ticketNumberLabel')}</p>
              <p class="font-timer-numeric text-xl font-black text-primary">${ticketNumber}</p>
              <p class="text-[11px] text-emerald-800 mt-1.5">${t('raffleWinnerVaultDesc')}</p>
            </div>
            <div class="flex flex-col gap-2.5">
              <button onclick="window.__closeDrawNotification('${noticeKey}'); window.location.hash='#profile';" class="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black rounded-2xl hover:opacity-95 active:scale-95 transition-all shadow-md flex items-center justify-center gap-2 cursor-pointer">
                <span class="material-symbols-outlined">local_shipping</span>
                ${t('goEnterShipping')}
              </button>
              <button onclick="window.__closeDrawNotification('${noticeKey}')" class="w-full py-2.5 bg-slate-100 text-slate-600 hover:bg-slate-200 font-bold rounded-2xl text-xs transition-all cursor-pointer">
                ${t('close')}
              </button>
            </div>
          </div>
        </div>`;
    }
  }

  // Gather user's own applied tickets (client-side comparison — 0 extra server writes)
  const myTickets = getAppliedGoldenTickets(uid) || [];

  // 2. PRIORITY 2: Incomplete-Group 100% Auto-Refund Notification (grouped per raffle)
  const refundedByRaffle = new Map();
  myTickets.forEach((tk) => {
    if (tk.resolvedStatus !== 'refunded') return;
    const key = `refund_${tk.raffleId}_${tk.closedAt || 0}`;
    if (dismissed.has(key)) return;
    if (!refundedByRaffle.has(key)) {
      refundedByRaffle.set(key, {
        noticeKey: key,
        raffleTitle: tk.raffleTitle || '스페셜 래플',
        groupNumber: tk.groupNumber || 1,
        refundCount: 0,
        closedAt: Number(tk.closedAt) || 0
      });
    }
    refundedByRaffle.get(key).refundCount += 1;
  });

  if (refundedByRaffle.size > 0) {
    const latestRefund = Array.from(refundedByRaffle.values())
      .sort((a, b) => b.closedAt - a.closedAt)[0];
    return `
      <div class="fixed inset-0 z-[120] flex items-center justify-center p-4 modal-backdrop bg-black/60 backdrop-blur-sm" id="refund-notice-modal" onclick="if(event.target===this)window.__dismissTicketRefundNotice('${latestRefund.noticeKey}')">
        <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl p-6 text-center animate-in zoom-in-95">
          <div class="w-16 h-16 rounded-full bg-emerald-100 text-emerald-600 flex items-center justify-center mx-auto mb-4">
            <span class="material-symbols-outlined text-3xl">verified_user</span>
          </div>
          <span class="text-[10px] font-black uppercase tracking-wider bg-emerald-500 text-white px-2.5 py-0.5 rounded-full">
            ${t('refundBadge')}
          </span>
          <h3 class="font-headline-sm text-lg font-bold text-gray-900 mt-2 mb-1">[${latestRefund.raffleTitle}]</h3>
          <p class="text-xs text-gray-600 mb-4 leading-relaxed">
            ${t('refundDesc', { group: latestRefund.groupNumber })}
          </p>
          <div class="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl text-left text-xs mb-5 space-y-1">
            <div class="flex justify-between items-center font-bold text-emerald-950">
              <span>${t('refundReturnedTickets')}</span>
              <span class="font-mono text-base text-emerald-700">+${latestRefund.refundCount}${t('ticketUnit')}</span>
            </div>
            <p class="text-[11px] text-emerald-800">${t('refundInstantRestoreDesc')}</p>
          </div>
          <button onclick="window.__dismissTicketRefundNotice('${latestRefund.noticeKey}')" class="w-full py-3.5 bg-primary text-white font-bold rounded-2xl text-xs shadow-md hover:bg-primary-container transition-all active:scale-95 cursor-pointer">
            ${t('refundConfirmBtn')}
          </button>
        </div>
      </div>`;
  }

  // 3. PRIORITY 3: Not-Won Result Notification (show only the latest 1 unseen; dismiss older ones together so user is never spammed)
  const lostByRaffle = new Map();
  myTickets.forEach((tk) => {
    if (tk.resolvedStatus !== 'closed_lost') return;
    const key = `lost_${tk.raffleId}_${tk.closedAt || 0}`;
    if (dismissed.has(key)) return;
    if (!lostByRaffle.has(key)) {
      const rObj = closedRaffles.find((r) => r.id === tk.raffleId);
      const firstWinner = rObj?.winners?.[0]?.winner || rObj?.winners?.[0] || null;
      lostByRaffle.set(key, {
        noticeKey: key,
        raffleId: tk.raffleId,
        raffleTitle: tk.raffleTitle || rObj?.title || '스페셜 래플',
        winnerName: firstWinner?.userName || firstWinner?.name || '-',
        winnerTicket: firstWinner?.ticketNumber || '',
        closedAt: Number(tk.closedAt) || Number(rObj?.closedAt) || 0
      });
    }
  });

  if (lostByRaffle.size > 0) {
    const sortedLost = Array.from(lostByRaffle.values()).sort((a, b) => b.closedAt - a.closedAt);
    const latestLost = sortedLost[0];
    const olderKeysCsv = sortedLost.slice(1).map((x) => x.noticeKey).join(',');
    const extraCountNote = sortedLost.length > 1
      ? `<p class="text-[11px] text-slate-400 mt-1">${t('lostExtraNote', { n: sortedLost.length - 1 })}</p>`
      : '';

    return `
      <div class="fixed inset-0 z-[120] flex items-center justify-center p-4 modal-backdrop bg-black/60 backdrop-blur-sm" id="draw-result-modal-${latestLost.raffleId}" onclick="if(event.target===this)window.__closeDrawNotification('${latestLost.noticeKey}','${olderKeysCsv}')">
        <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden text-center p-7 relative animate-in zoom-in-95">
          <button class="absolute top-4 right-4 w-9 h-9 rounded-full hover:bg-slate-100 flex items-center justify-center text-slate-400 transition-colors cursor-pointer" onclick="window.__closeDrawNotification('${latestLost.noticeKey}','${olderKeysCsv}')" title="${t('close')}">
            <span class="material-symbols-outlined">close</span>
          </button>
          <div class="w-16 h-16 rounded-full bg-slate-100 flex items-center justify-center mx-auto mb-4">
            <span class="material-symbols-outlined text-slate-500 text-4xl">campaign</span>
          </div>
          <h2 class="font-headline-md text-lg font-black text-slate-900 mb-1">${t('drawResultTitle')}</h2>
          <p class="text-sm font-bold text-slate-700 mb-2">[${latestLost.raffleTitle}]</p>
          <p class="text-xs text-slate-600 mb-4 leading-relaxed">
            ${t('lostDesc')}<br>
            ${t('lostFirstWinner')} <strong>${latestLost.winnerName}</strong> ${latestLost.winnerTicket ? `<span class="font-mono text-primary">(${latestLost.winnerTicket})</span>` : ''}
          </p>
          ${extraCountNote}
          <div class="mt-5 flex flex-col gap-2">
            <button onclick="window.__closeDrawNotification('${latestLost.noticeKey}','${olderKeysCsv}'); window.location.hash='#home';" class="w-full py-3.5 bg-primary text-white font-bold rounded-2xl text-xs shadow-md hover:opacity-95 active:scale-95 transition-all cursor-pointer">
              ${t('lostTryNextBtn')}
            </button>
            <button onclick="window.__closeDrawNotification('${latestLost.noticeKey}','${olderKeysCsv}'); window.location.hash='#history';" class="w-full py-2.5 bg-slate-100 text-slate-600 font-bold rounded-2xl text-xs hover:bg-slate-200 transition-all cursor-pointer">
              ${t('lostViewAllWinnersBtn')}
            </button>
          </div>
        </div>
      </div>`;
  }

  return '';
}

function navigate() {
  const urlParams = new URLSearchParams(window.location.search);

  // Helper to handle payment success for either LuckyBox unboxing or Points Recharge
  const handlePaymentSuccessAction = async (prodId, amt, payMethod, paymentKey = '') => {
    if (prodId && prodId.startsWith('points_')) {
      const parts = prodId.split('_');
      const chargePts = parseInt(parts[1], 10) || Number(amt);
      try {
        const res = await chargeUserPointsServer(chargePts, payMethod, paymentKey);
        alert(`🎉 [${payMethod} 결제 완료]\n₩${(res?.addedPoints || chargePts).toLocaleString()}P 가 즉시 충전되었습니다!\n현재 잔액: ₩${(res?.newPoints || chargePts).toLocaleString()}P`);
      } catch (e) {
        console.error('Point charge credit error:', e);
        alert(`포인트 반영 오류: ${e.message || e}`);
      }
      window.location.hash = '#profile';
      window.location.reload();
      return;
    }

    if (prodId && prodId.startsWith('shipping_')) {
      const vaultId = prodId.replace('shipping_', '');
      const savedStr = sessionStorage.getItem('danal_pending_shipping_' + vaultId);
      if (savedStr) {
        try {
          const shippingData = JSON.parse(savedStr);
          if (paymentKey) shippingData.paymentKey = paymentKey;
          await requestVaultShippingServer(vaultId, shippingData);
          sessionStorage.removeItem('danal_pending_shipping_' + vaultId);
          alert(`🎉 [${payMethod} 배송비 결제 완료]\n배송 접수가 성공적으로 완료되었습니다!\n\n• 수령인: ${shippingData.name} (${shippingData.phone})\n• 배송지: ${shippingData.address}\n• 결제 배송비: ₩${Number(amt || shippingData.fee).toLocaleString()}원`);
        } catch (e) {
          console.error('Shipping submission error after Danal payment:', e);
          alert(`배송 접수 처리 오류: ${e.message || e}`);
        }
      } else {
        alert(`🎉 [${payMethod} 배송비 ₩${Number(amt).toLocaleString()}원 결제 완료]\n배송 신청이 정상 접수되었습니다.`);
      }
      window.location.hash = '#profile';
      window.location.reload();
      return;
    }
    // Default: Fixed-Price Item Purchase
    const chosenItemId = sessionStorage.getItem('danal_pending_item_id') || '';
    sessionStorage.removeItem('danal_pending_item_id');
    executeUnboxingAnimation(prodId, payMethod === '다날 휴대폰 소액결제' ? 'danal_phone' : 'danal', chosenItemId, paymentKey);
  };

  // --- Danal Payment Cross-Window Message Listener (for popup flow) ---
  if (!window.__danalMsgBound) {
    window.__danalMsgBound = true;
    window.addEventListener('message', async (event) => {
      if (event.origin !== window.location.origin) return;
      if (event.data && event.data.type === 'DANAL_PAYMENT_SUCCESS') {
        const { status, returnParams, amount, productId, itemId, tid } = event.data;
        if (itemId) sessionStorage.setItem('danal_pending_item_id', itemId);
        if (status === 'card_confirmed') {
          document.getElementById('purchase-confirm-modal')?.remove();
          document.getElementById('direct-pay-modal')?.remove();
          await handlePaymentSuccessAction(productId, amount, '다날 신용카드', tid || '');
        } else if (status === 'card_failed') {
          document.getElementById('purchase-confirm-modal')?.remove();
          document.getElementById('direct-pay-modal')?.remove();
          alert(`⚠️ 결제 승인 실패\n\n${event.data.msg || '카드사 승인이 거절되었습니다.'}${event.data.code ? ` (코드: ${event.data.code})` : ''}`);
        } else if (status === 'cancel') {
          document.getElementById('purchase-confirm-modal')?.remove();
          document.getElementById('direct-pay-modal')?.remove();
          alert('다날 결제가 취소되었습니다.');
        } else if (status === 'card_return' && returnParams) {
          try {
            const result = await handleDanalSuccess(returnParams, amount, productId, null, 'card');
            if (result && result.success) {
              await handlePaymentSuccessAction(productId, amount, '다날 신용카드', result.tid || '');
            } else {
              alert(`다날 결제 실패: ${result?.message || '승인 실패'}`);
            }
          } catch (err) {
            console.error('[Danal] Popup confirm error:', err);
            alert(`다날 결제 승인 실패: ${err.message || '오류가 발생했습니다.'}`);
          }
        } else if (status === 'phone_return') {
          await handlePaymentSuccessAction(productId, amount, '다날 휴대폰 소액결제', tid || '');
        }
      }
    });
  }

  // --- Kakao OAuth Callback Handler (?code=...&state=kakao) ---
  const kakaoCode = urlParams.get('code');
  const kakaoState = urlParams.get('state');
  const kakaoErr = urlParams.get('error');
  if (kakaoState === 'kakao' && (kakaoCode || kakaoErr)) {
    window.history.replaceState({}, document.title, window.location.pathname + (window.location.hash || '#home'));
    if (kakaoErr || !kakaoCode) {
      if (kakaoErr !== 'access_denied') {
        alert(`카카오 로그인이 취소되었거나 실패했습니다. (${kakaoErr || 'code_missing'})`);
      }
      window.location.hash = '#profile';
    } else if (!window.__kakaoHandling) {
      window.__kakaoHandling = true;
      const appEl = document.getElementById('app');
      if (appEl) {
        appEl.innerHTML = `
          <div class="flex flex-col items-center justify-center min-h-screen px-6 text-center bg-surface">
            <div class="w-16 h-16 rounded-2xl bg-[#FEE500] text-[#191919] flex items-center justify-center shadow-lg mb-4 animate-bounce">
              <svg class="w-9 h-9" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
            </div>
            <h2 class="font-black text-lg text-gray-900 mb-1">${t('kakaoLoadingTitle')}</h2>
            <p class="text-xs text-gray-500">${t('kakaoLoadingSub')}</p>
          </div>`;
      }
      (async () => {
        try {
          const res = await handleKakaoCallback(kakaoCode);
          window.__kakaoHandling = false;
          const target = res?.redirectTarget || 'home';
          window.location.hash = `#${target}`;
          navigate();
        } catch (err) {
          window.__kakaoHandling = false;
          console.error('[KakaoLogin] Callback error:', err);
          alert(`카카오 로그인 오류: ${err?.message || '다시 시도해주세요.'}`);
          window.location.hash = '#profile';
          navigate();
        }
      })();
      return;
    }
  }

  // --- LINE OAuth Callback Handler (?code=...&state=line) ---
  if (kakaoState === 'line' && (kakaoCode || kakaoErr)) {
    window.history.replaceState({}, document.title, window.location.pathname + (window.location.hash || '#home'));
    if (kakaoErr || !kakaoCode) {
      if (kakaoErr !== 'access_denied') {
        alert(`LINE Login Error (${kakaoErr || 'code_missing'})`);
      }
      window.location.hash = '#profile';
    } else if (!window.__lineHandling) {
      window.__lineHandling = true;
      const appEl = document.getElementById('app');
      if (appEl) {
        appEl.innerHTML = `
          <div class="flex flex-col items-center justify-center min-h-screen px-6 text-center bg-surface">
            <div class="w-16 h-16 rounded-2xl bg-[#06C755] text-white flex items-center justify-center shadow-lg mb-4 animate-bounce">
              <svg class="w-9 h-9" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
            </div>
            <h2 class="font-black text-lg text-gray-900 mb-1">${t('lineLoadingTitle')}</h2>
            <p class="text-xs text-gray-500">${t('kakaoLoadingSub')}</p>
          </div>`;
      }
      (async () => {
        try {
          const res = await handleLineCallback(kakaoCode);
          window.__lineHandling = false;
          const target = res?.redirectTarget || 'home';
          window.location.hash = `#${target}`;
          navigate();
        } catch (err) {
          window.__lineHandling = false;
          console.error('[LineLogin] Callback error:', err);
          alert(`LINE Login Error: ${err?.message || 'Please try again.'}`);
          window.location.hash = '#profile';
          navigate();
        }
      })();
      return;
    }
  }

  // --- Danal Payment Redirect Handlers ---
  const danalStatus = urlParams.get('danal');
  const danalReturnParams = urlParams.get('RETURNPARAMS');
  const danalTid = urlParams.get('tid') || '';
  const danalAmount = urlParams.get('amount');
  const danalProductId = urlParams.get('productId') || sessionStorage.getItem('danal_pending_product') || 'box_basic';
  const danalItemId = urlParams.get('itemId') || sessionStorage.getItem('danal_pending_item_id') || '';
  const danalFailCode = urlParams.get('code') || '';
  const danalFailMsg = urlParams.get('msg') || '';

  if (danalStatus === 'card_confirmed') {
    window.history.replaceState({}, document.title, window.location.pathname);
    sessionStorage.removeItem('danal_pending_product');
    if (danalItemId) sessionStorage.setItem('danal_pending_item_id', danalItemId);

    if (window.opener && !window.opener.closed) {
      try {
        window.opener.postMessage({
          type: 'DANAL_PAYMENT_SUCCESS',
          status: 'card_confirmed',
          tid: danalTid,
          amount: danalAmount,
          productId: danalProductId,
          itemId: danalItemId
        }, window.location.origin);
        window.close();
        return;
      } catch (e) {
        console.warn('[Danal] postMessage to opener failed, continuing in current window:', e);
      }
    }

    (async () => {
      const user = await waitForAuth(6000);
      if (!user) {
        alert('결제는 승인되었으나 로그인 정보를 다시 확인해야 합니다. 로그인 후 보관함을 확인해주세요.');
        window.location.hash = '#profile';
        return;
      }
      await handlePaymentSuccessAction(danalProductId, danalAmount, '다날 신용카드', danalTid);
    })();
    return;
  }

  if (danalStatus === 'card_failed') {
    window.history.replaceState({}, document.title, window.location.pathname);
    sessionStorage.removeItem('danal_pending_product');
    if (window.opener && !window.opener.closed) {
      try {
        window.opener.postMessage({
          type: 'DANAL_PAYMENT_SUCCESS',
          status: 'card_failed',
          code: danalFailCode,
          msg: danalFailMsg
        }, window.location.origin);
        window.close();
        return;
      } catch (e) { /* fallthrough */ }
    }
    alert(`⚠️ 결제 승인 실패\n\n${danalFailMsg || '카드사 승인이 거절되었습니다.'}${danalFailCode ? ` (코드: ${danalFailCode})` : ''}`);
    window.location.hash = '#home';
    return;
  }

  if (danalStatus === 'cancel') {
    window.history.replaceState({}, document.title, window.location.pathname);
    if (window.opener && !window.opener.closed) {
      window.close();
      return;
    }
    alert('다날 결제가 취소되었습니다.');
    window.location.hash = '#home';
    return;
  }

  if (danalStatus === 'card_return' && !danalReturnParams) {
    window.history.replaceState({}, document.title, window.location.pathname);
    if (window.opener && !window.opener.closed) {
      window.close();
      return;
    }
    alert('다날 결제 인증 결과(RETURNPARAMS)를 수신하지 못해 결제가 승인되지 않았습니다. 다시 시도해주세요.');
    window.location.hash = '#home';
    return;
  }

  if (danalStatus === 'card_return' && danalReturnParams) {
    window.history.replaceState({}, document.title, window.location.pathname);
    sessionStorage.removeItem('danal_pending_product');

    // If opened in popup window, notify parent opener and close popup
    if (window.opener && !window.opener.closed) {
      try {
        window.opener.postMessage({
          type: 'DANAL_PAYMENT_SUCCESS',
          status: 'card_return',
          returnParams: danalReturnParams,
          amount: danalAmount,
          productId: danalProductId
        }, window.location.origin);
        window.close();
        return;
      } catch (e) {
        console.warn('[Danal] postMessage to opener failed, continuing in current window:', e);
      }
    }

    (async () => {
      const user = await waitForAuth(5000);
      if (!user) {
        alert('로그인 정보를 확인하지 못했습니다. 다시 로그인 후 시도해주세요.');
        window.location.hash = '#profile';
        return;
      }
      try {
        const result = await handleDanalSuccess(danalReturnParams, danalAmount, danalProductId, null, 'card');
        if (result && result.success) {
          await handlePaymentSuccessAction(danalProductId, danalAmount, '다날 신용카드', result.tid || '');
        } else {
          alert(`다날 결제 실패: ${result.message || '승인 실패'}`);
          window.location.hash = '#home';
        }
      } catch (err) {
        console.error('[Danal] Confirm error:', err);
        alert(`다날 결제 승인 실패: ${err.message || '오류가 발생했습니다.'}`);
        window.location.hash = '#home';
      }
    })();
    return;
  }

  if (danalStatus === 'phone_return') {
    window.history.replaceState({}, document.title, window.location.pathname);
    sessionStorage.removeItem('danal_pending_product');

    if (window.opener && !window.opener.closed) {
      try {
        window.opener.postMessage({
          type: 'DANAL_PAYMENT_SUCCESS',
          status: 'phone_return',
          amount: danalAmount,
          productId: danalProductId
        }, window.location.origin);
        window.close();
        return;
      } catch (e) {
        console.warn('[Danal] postMessage to opener failed:', e);
      }
    }

    (async () => {
      const user = await waitForAuth(5000);
      if (!user) {
        alert('로그인 정보를 확인하지 못했습니다. 다시 로그인 후 시도해주세요.');
        window.location.hash = '#profile';
        return;
      }
      await handlePaymentSuccessAction(danalProductId, danalAmount, '다날 휴대폰 소액결제');
    })();
    return;
  }


  const pageName = getPageFromHash();
  const route = routes[pageName];

  if (!route) {
    window.location.hash = '#home';
    return;
  }

  // --- Protected Route Check ---
  if (pageName === 'admin' && !isAdmin()) {
    alert(t('loginRequiredAlert') || '관리자 권한이 필요합니다.');
    window.location.hash = `#profile?redirect=${pageName}`;
    return;
  }

  // Cleanup previous page
  if (currentCleanup) {
    try { currentCleanup(); } catch (e) { console.warn('Cleanup error:', e); }
    currentCleanup = null;
  }

  const app = document.getElementById('app');
  if (!app) return;

  try {
    // For admin page, render without header/nav
    if (pageName === 'admin') {
      app.innerHTML = route.render();
      if (route.init) route.init();
    } else {
      app.innerHTML = renderHeader(pageName) + `<div class="app-page-shell">${route.render() + renderFooter(pageName)}</div>` + renderBottomNav(pageName);
    }
  } catch (renderError) {
    console.error(`[Router] Error rendering page ${pageName}:`, renderError);
    app.innerHTML = `
      <div class="p-8 max-w-lg mx-auto text-center space-y-4">
        <div class="w-16 h-16 rounded-full bg-red-100 text-red-600 flex items-center justify-center mx-auto">
          <span class="material-symbols-outlined text-3xl">error</span>
        </div>
        <h3 class="font-bold text-lg text-gray-900">페이지 렌더링 중 오류가 발생했습니다</h3>
        <p class="text-xs text-gray-500 font-mono bg-slate-50 p-3 rounded-xl">${renderError.message}</p>
        <button onclick="window.location.hash='#home'; window.location.reload();" class="px-6 py-2.5 bg-primary text-white font-bold rounded-xl text-xs">
          홈으로 이동
        </button>
      </div>`;
    return;
  }

  // Show draw result notifications (winner/loser) when user is logged in
  if (pageName !== 'admin') {
    const drawNotification = renderDrawResultNotification();
    if (drawNotification) {
      app.insertAdjacentHTML('beforeend', drawNotification);
    }
  }

  currentPage = pageName;
  currentCleanup = route.cleanup || null;

  // Scroll to top on page change
  window.scrollTo(0, 0);
}

// --- Policy Modals (Terms, Privacy, Refund) ---
const POLICY_CONTENT = {
  terms: {
    title: '이용약관 (Terms of Service)',
    content: `
      <div class="space-y-4 text-xs text-on-surface-variant leading-relaxed">
        <h4 class="font-bold text-on-surface text-sm">제1조 (목적)</h4>
        <p>본 약관은 럭키픽(이하 "회사")이 운영하는 온라인 쇼핑몰(이하 "몰")에서 제공하는 전자상거래 및 블라인드 큐레이션 쇼핑 서비스(이하 "서비스")를 이용함에 있어 회사와 이용자의 권리, 의무 및 책임사항을 규정함을 목적으로 합니다.</p>
        
        <h4 class="font-bold text-on-surface text-sm">제2조 (용어의 정의)</h4>
        <p>1. "럭키픽"이란 회사가 정품 실물 재화를 이용자에게 판매 및 공급하기 위하여 운영하는 전자상거래 쇼핑몰 플랫폼을 말합니다.<br>
        2. "블라인드 큐레이션 상품(서프라이즈 커머스)"이란 사전에 투명하게 공시된 제조사 정품 실물 상품 풀(Pool) 중 무작위 알고리즘을 통해 100% 실물 재화가 확정 지급되는 기획 패키지 상품을 의미합니다. (꽝 없음, 최소 보장 가치 100% 보장)<br>
        3. "단순변심 반품 및 스토어 적립금 전환"이란 이용자가 개봉 결과를 확인한 후 해당 실물 상품의 배송을 희망하지 않는 경우, 전자상거래법상 청약철회 절차에 갈음하여 상품 정가의 60%(단, 스페셜 래플 당첨 상품은 80%)에 상당하는 쇼핑몰 포인트(스토어 크레딧)로 즉시 반품 적립을 선택할 수 있는 편의 제도를 의미합니다. (현금 환전 불가, 몰 내 재구매 전용)<br>
        4. "구매 고객 사은행사(골든 래플)"란 블라인드 큐레이션 상품을 구매한 고객에게 감사의 의미로 무상 지급되는 보너스 마일리지(골든 티켓)로 응모하는 소비자 현상경품 프로모션으로, 어떠한 유료 복권이나 사행성 금전 대가를 요구하지 않습니다.</p>

        <h4 class="font-bold text-on-surface text-sm">제3조 (재화의 공급 및 배송)</h4>
        <p>1. 회사는 이용자가 주문한 실물 상품 또는 마이페이지 보관함에서 배송 요청한 상품에 대하여 기본 배송비(3,000원) 결제 확인 후 영업일 기준 1~3일 이내에 지정된 택배사(CJ대한통운/우체국 등)를 통해 신속하게 발송합니다.<br>
        2. 배송 과정 중 발생한 상품의 파손, 분실 등은 전적으로 회사가 책임을 지고 1:1 무상 재배송 또는 전액 환불을 진행합니다.</p>

        <h4 class="font-bold text-on-surface text-sm">제4조 (경품 지급 및 제세공과금)</h4>
        <p>1. 구매 고객 사은행사(골든 래플) 당첨 품목 중 소득세법 제129조에 의거하여 단일 상품 가액이 5만 원을 초과하는 경품의 경우, 제세공과금(22%)은 당첨자 본인 부담으로 부과됩니다.<br>
        2. 회사는 원천징수 의무자로서 당첨자의 본인 확인 및 관련 세무 신고 서류를 수령한 후 실물 경품을 정식 출고합니다.<br>
        3. 정해진 기간 내 본인 확인 서류 미제출 시 경품 지급이 취소될 수 있으며, 응모에 사용된 골든 티켓은 자동 반환됩니다.</p>

        <h4 class="font-bold text-on-surface text-sm">제5조 (청약철회 및 소비자 보호)</h4>
        <p>1. 회원은 전자상거래 등에서의 소비자보호에 관한 법률 제17조에 따라 결제 후 박스를 개봉하지 않거나 미사용 충전 포인트의 경우 결제일로부터 7일 이내에 전액 결제 취소(환불)를 요청할 수 있으며, <u>취소된 주문 및 서비스 구매에 지불된 금액은 구매자의 원래 결제 방법(신용카드 승인 취소, 휴대폰 결제 취소 등)으로 환불됩니다.</u><br>
        2. 상품의 내용이 표시·광고 내용과 다르거나 하자가 있는 경우 상품을 공급받은 날부터 3개월 이내, 그 사실을 안 날부터 30일 이내에 무상 교환 또는 전액 환불이 가능합니다.<br>
        3. 회사는 소비자의 권익 보호를 위하여 네이버파이낸셜(주)의 구매안전서비스(에스크로)에 정식 가입되어 있습니다.</p>
      </div>
    `
  },
  privacy: {
    title: '개인정보처리방침 (Privacy Policy)',
    content: `
      <div class="space-y-4 text-xs text-on-surface-variant leading-relaxed">
        <h4 class="font-bold text-on-surface text-sm">1. 개인정보의 수집 및 이용 목적</h4>
        <p>회사는 다음의 목적을 위하여 최소한의 개인정보를 처리합니다:<br>
        • 회원 가입 의사 확인, 회원제 서비스 제공에 따른 본인 식별·인증<br>
        • 전자상거래 대금 결제 확인, 주문 처리, 취소 및 환불 정산<br>
        • 실물 상품의 주문 처리, 배송지 확인 및 택배 배송 위탁<br>
        • 5만원 초과 경품 당첨 시 소득세법에 따른 제세공과금 원천징수 신고<br>
        • 고객 문의 응대 및 불만 처리, 분쟁 조정을 위한 기록 보존</p>

        <h4 class="font-bold text-on-surface text-sm">2. 수집하는 개인정보 항목</h4>
        <p>• 필수항목: 이름(성명), 이메일 주소, 로그인 식별자, 결제 승인 기록<br>
        • 상품 배송 신청 시: 수령인 성명, 수령인 휴대전화번호, 배송지 주소<br>
        • 고가 경품 당첨 시: 주민등록번호(소득세법상 원천징수용, 별도 암호화 보관 후 즉시 파기)</p>

        <h4 class="font-bold text-on-surface text-sm">3. 개인정보의 보유 및 파기</h4>
        <p>이용자의 개인정보는 수집 및 이용목적이 달성되면 지체 없이 파기합니다. 단, 전자상거래법 등 관계 법령에 따라 다음 기간 동안 보존합니다:<br>
        • 계약 또는 청약철회 등에 관한 기록: 5년<br>
        • 대금결제 및 재화 등의 공급에 관한 기록: 5년<br>
        • 소비자의 불만 또는 분쟁처리에 관한 기록: 3년</p>

        <h4 class="font-bold text-on-surface text-sm">4. 개인정보 보호책임자 및 고객센터</h4>
        <p>• 성명: 이재영 (대표자)<br>
        • 고객센터: 070-8019-3205 (운영시간: 평일 10:00 ~ 17:00)<br>
        • 이메일: leejeayoung0713@gmail.com</p>
      </div>
    `
  },
  refund: {
    title: '취소·교환·반품 및 배송 정책 (Refund & Shipping Policy)',
    content: `
      <div class="space-y-4 text-xs text-on-surface-variant leading-relaxed">
        <h4 class="font-bold text-on-surface text-sm">1. 청약철회 (주문 취소 및 환불) 안내</h4>
        <p>• <strong>개봉 전 결제 취소:</strong> 결제 후 상품을 개봉하지 않은 상태이거나 실물 상품의 배송 접수 전 상태에서는 결제일로부터 7일 이내 언제든지 주문 취소 및 100% 전액 환불이 가능합니다.<br>
        • <strong>환불 수단 원칙 (구매자 결제 방법으로 환불):</strong> <u>주문 취소 시 취소된 서비스 구매에 지불된 금액은 구매자의 원래 결제 방법(신용카드 승인 취소, 휴대폰 결제 취소 등)으로 환불됩니다.</u> (불법 현금 환전 방지를 위해 별도의 현금/계좌 환불은 불가합니다.)<br>
        • <strong>환불 처리 소요 기간:</strong> 결제 취소 요청 접수 즉시 전자지급결제대행사(PG사)로 취소 전송되며, 신용카드는 카드사 영업일 기준 3~5일 내 승인 취소 및 한도가 복구됩니다.</p>

        <h4 class="font-bold text-on-surface text-sm">2. 충전 포인트 환불 및 사용처 규정</h4>
        <p>• <strong>미사용 포인트 환불:</strong> 유료 결제로 충전한 포인트 중 사용하지 않은 잔여 포인트는 결제일로부터 7일 이내 요청 시 <u>구매자의 원래 결제 방법(신용카드 승인 취소, 휴대폰 결제 취소)으로 100% 전액 환불됩니다.</u><br>
        • <strong>포인트 사용처 한정:</strong> 충전된 포인트는 오직 해당 사이트(럭키픽) 내에서만 사용이 가능하며(상품 픽 구매 및 택배 배송비 결제), 타인에게 양도하거나 외부 이전, 현금 환전/인출은 절대 불가합니다.<br>
        • <strong>무상 보너스 포인트:</strong> 프로모션/이벤트로 무상 지급된 보너스 포인트는 현금 환불 대상에서 제외되며 원 결제 취소 시 자동 회수됩니다.</p>

        <h4 class="font-bold text-on-surface text-sm">3. 배송 전 단순변심 반품 (스토어 적립금 전환)</h4>
        <p>• 고객님께서 획득하신 실물 상품의 배송을 원치 않으실 경우, 택배 출고 전 마이페이지 보관함에서 <strong>'단순변심 반품(일반 상품 60%, 스페셜 래플 80% 스토어 적립금 전환)'</strong>을 선택하실 수 있습니다.<br>
        • 전환된 적립금은 쇼핑몰 내 모든 블라인드 큐레이션 상품 재구매에 자유롭게 사용 가능합니다. (현금 환전 불가)</p>

        <h4 class="font-bold text-on-surface text-sm">4. 실물 상품 택배 배송 안내</h4>
        <p>• <strong>배송 택배사:</strong> CJ대한통운 또는 우체국택배<br>
        • <strong>출고 일정:</strong> 마이페이지 보관함에서 배송 요청 시 영업일 기준 1~3일 이내 정품 포장 출고됩니다.<br>
        • <strong>배송비:</strong> 일반 상품 및 사은품 배송 신청 시 기본 배송비 3,000원 (제주 및 도서산간 지역 추가 운임 3,000원)</p>

        <h4 class="font-bold text-on-surface text-sm">5. 교환 및 반품 규정</h4>
        <p>• <strong>상품 불량 및 오배송:</strong> 수령하신 상품이 파손, 불량 또는 표기 스펙과 상이한 경우 수령일로부터 30일 이내 무상 1:1 교환 또는 전액 환불을 보장합니다. (반품 택배비 회사 전액 부담)<br>
        • <strong>수령 후 단순변심 반품:</strong> 실물 상품 수령 후 미개봉 상태에서 7일 이내 반품 가능하며, 왕복 택배비(6,000원)는 고객 부담입니다.<br>
        • <strong>반품/교환 주소지:</strong> 경기도 화성시 만세구 수노을1로 148, 101동 902호 럭키픽 고객지원팀 앞 (우: 18237)</p>
      </div>
    `
  }
};

window.__openPolicyModal = (type) => {
  const policy = POLICY_CONTENT[type];
  if (!policy) return;

  const existing = document.getElementById('policy-modal');
  if (existing) existing.remove();

  const modalHtml = `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-4 modal-backdrop bg-black/60 backdrop-blur-sm" id="policy-modal" onclick="if(event.target===this)window.__closePolicyModal()">
      <div class="bg-surface w-full max-w-lg rounded-3xl shadow-2xl overflow-hidden flex flex-col max-h-[85vh] border border-outline-variant/30 animate-in fade-in zoom-in-95 duration-200">
        <div class="flex items-center justify-between px-6 py-4 border-b border-outline-variant/20 bg-surface-variant/10">
          <h3 class="font-headline-sm text-sm font-bold text-on-surface flex items-center gap-2">
            <span class="material-symbols-outlined text-primary text-lg">gavel</span>
            ${policy.title}
          </h3>
          <button class="w-8 h-8 rounded-full hover:bg-surface-variant/40 flex items-center justify-center text-on-surface-variant transition-colors" onclick="window.__closePolicyModal()">
            <span class="material-symbols-outlined text-sm">close</span>
          </button>
        </div>
        <div class="p-6 overflow-y-auto space-y-4 flex-1">
          ${policy.content}
        </div>
        <div class="px-6 py-3 border-t border-outline-variant/20 bg-surface-variant/10 flex justify-end">
          <button onclick="window.__closePolicyModal()" class="px-5 py-2 bg-primary text-on-primary text-xs font-bold rounded-full hover:opacity-90 active:scale-95 transition-all">
            확인
          </button>
        </div>
      </div>
    </div>
  `;
  document.body.insertAdjacentHTML('beforeend', modalHtml);
};

window.__closePolicyModal = () => {
  const modal = document.getElementById('policy-modal');
  if (modal) modal.remove();
};

// --- Language Switch & Dropdown ---
window.__switchLang = (lang) => {
  setLanguage(lang);
  navigate(); // Re-render with new language
};

window.__toggleLangDropdown = (e, wrapperId = 'lang-dropdown-wrapper') => {
  if (e) e.stopPropagation();
  const menu = document.getElementById(`${wrapperId}-menu`);
  const btn = document.getElementById(`${wrapperId}-btn`);
  if (menu && btn) {
    const isHidden = menu.classList.contains('hidden');
    
    // Close any other open dropdowns
    document.querySelectorAll('[id$="-menu"]').forEach(m => m.classList.add('hidden'));
    document.querySelectorAll('.lang-chevron-icon').forEach(c => c.style.transform = 'rotate(0deg)');

    if (isHidden) {
      menu.classList.remove('hidden');
      const chevron = btn.querySelector('.lang-chevron-icon');
      if (chevron) chevron.style.transform = 'rotate(180deg)';
    }
  }
};

// Close dropdowns on outside click
document.addEventListener('click', (e) => {
  const openMenus = document.querySelectorAll('[id$="-menu"]:not(.hidden)');
  openMenus.forEach(menu => {
    const wrapper = menu.parentElement;
    if (wrapper && !wrapper.contains(e.target)) {
      menu.classList.add('hidden');
      const chevron = wrapper.querySelector('.lang-chevron-icon');
      if (chevron) chevron.style.transform = 'rotate(0deg)';
    }
  });
});

// --- Debounced Router for Background Data Syncs ---
let backgroundSyncTimer = null;
let pendingBackgroundRefresh = false;
let modalCloseWatcher = null;

function isAnyModalOpen() {
  return Boolean(
    document.querySelector('.modal-backdrop') ||
    document.getElementById('unboxing-stage-modal') ||
    document.getElementById('transparency-modal') ||
    document.getElementById('apply-ticket-modal') ||
    document.getElementById('raffle-participants-modal') ||
    document.getElementById('direct-pay-modal') ||
    document.getElementById('welcome-event-modal') ||
    document.getElementById('refund-notice-modal') ||
    document.getElementById('bank-transfer-modal') ||
    document.querySelector('[id^="draw-result-modal-"]')
  );
}

function debouncedNavigate() {
  // If any modal or active animation is open, defer re-rendering and replay automatically once closed
  if (isAnyModalOpen()) {
    pendingBackgroundRefresh = true;
    if (!modalCloseWatcher) {
      modalCloseWatcher = setInterval(() => {
        if (!isAnyModalOpen()) {
          clearInterval(modalCloseWatcher);
          modalCloseWatcher = null;
          if (pendingBackgroundRefresh) {
            pendingBackgroundRefresh = false;
            navigate();
          }
        }
      }, 300);
    }
    return;
  }
  pendingBackgroundRefresh = false;
  if (backgroundSyncTimer) clearTimeout(backgroundSyncTimer);
  backgroundSyncTimer = setTimeout(() => {
    navigate();
  }, 50);
}

// --- Event Listeners ---
// Direct User Interactions: 0ms Immediate Rendering
window.addEventListener('hashchange', () => navigate());
window.addEventListener('languageChanged', () => navigate());

// Background Server Data Sync: 50ms Batch Throttled (Flicker-Free)
window.addEventListener('firestoreDataChanged', debouncedNavigate);
window.addEventListener('authStateChanged', debouncedNavigate);
window.addEventListener('userDataChanged', debouncedNavigate);
window.addEventListener('superRafflesChanged', debouncedNavigate);
window.addEventListener('boxCatalogChanged', debouncedNavigate);
window.addEventListener('vaultUpdated', debouncedNavigate);

// Immediately initialize router
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => navigate());
} else {
  navigate();
}



