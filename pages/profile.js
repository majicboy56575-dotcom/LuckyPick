// ============================================
// LuckyPick - Profile & My Vault & Golden Tickets Page
// Clean Individual Item Shipping & Instant Points Conversion
// ============================================
import { t, getCurrentLanguage } from '../i18n.js';
import { getCurrentUser, convertVaultItemToPointsServer, requestVaultShippingServer, chargeUserPointsServer, grantUserBalanceServer } from '../services/firestore.js';
import { signInWithKakao, signInWithLine, signInWithGoogle, signInWithApple, signInWithEmail, signUpWithEmail, sendPasswordReset, signOut, getCurrentAuthUser, isInAppBrowser, isAndroidDevice, openInExternalBrowser } from '../services/auth.js';
import { 
  getUserPoints, 
  setUserPoints, 
  getUserVault, 
  getSuperRaffles,
  getAvailableGoldenTicketsCount, 
  getAppliedGoldenTickets, 
  convertVaultItemToPoints, 
  requestShippingForVaultItem,
  cancelGoldenTicketApplication,
  deleteVaultItem
} from '../services/randombox.js';
import { isBankTransferEnabled, openGenericBankTransferModal, btT } from '../services/unboxing-modal.js';
import { requestDanalCardPayment, requestDanalPhonePayment } from '../services/payment.js';

let activeProfileTab = 'vault'; // 'vault' | 'tickets' | 'charge'
let isSignUpMode = false;

function renderLoginSection() {
  const inApp = isInAppBrowser();
  const isAndroid = isAndroidDevice();
  const wantsSignup = (window.location.hash || '').includes('mode=signup');
  isSignUpMode = wantsSignup;
  window.__openExternalForLogin = () => openInExternalBrowser();

  return `
    <main class="pt-5 px-container-margin max-w-[460px] mx-auto pb-24 page-enter">
      <div class="glass-card rounded-2xl p-5 shadow-lg text-center space-y-4 bg-white border border-slate-200">
        <!-- First-300 Instant Free Ticket Banner -->
        <div class="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-amber-400/40 rounded-xl p-3 text-left text-white shadow-sm">
          <div class="inline-flex items-center gap-1 text-[10px] font-black text-amber-300 bg-amber-400/15 border border-amber-400/30 px-2 py-0.5 rounded-full mb-1">
            <span>🎁</span><span>${t('signupFreeTicketBadge')}</span>
          </div>
          <p class="font-black text-xs text-amber-300 leading-snug">${t('signupFreeTicketTitle')}</p>
        </div>

        <div>
          <h2 class="text-lg text-on-surface font-black mb-0.5">${t('quickAccess')}</h2>
          <p class="text-on-surface-variant text-xs">${t('loginSubtitle')}</p>
        </div>

        <!-- Primary 3-Second Social Login (LINE first for global/Thai, Kakao first for Korean) -->
        <div class="space-y-3">
          ${getCurrentLanguage() !== 'ko' ? `
          <button onclick="window.__doLogin('line')" class="w-full flex items-center justify-center gap-2.5 bg-[#06C755] hover:bg-[#05B34C] text-white px-6 py-3.5 rounded-full transition-all font-black shadow-lg shadow-emerald-500/25 active:scale-95 text-sm sm:text-[15px] cursor-pointer">
            <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
            <span>${t('lineStartBtn')}</span>
          </button>
          <button onclick="window.__doLogin('kakao')" class="w-full flex items-center justify-center gap-2.5 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] px-6 py-3 rounded-full transition-all font-bold shadow-sm active:scale-95 text-sm cursor-pointer">
            <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
            <span>${t('kakaoStartBtn')}</span>
          </button>
          ` : `
          <button onclick="window.__doLogin('kakao')" class="w-full flex items-center justify-center gap-2.5 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] px-6 py-3.5 rounded-full transition-all font-black shadow-lg shadow-amber-400/25 active:scale-95 text-sm sm:text-[15px] cursor-pointer">
            <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
            <span>${t('kakaoStartBtn')}</span>
          </button>
          <button onclick="window.__doLogin('line')" class="w-full flex items-center justify-center gap-2.5 bg-[#06C755] hover:bg-[#05B34C] text-white px-6 py-3 rounded-full transition-all font-bold shadow-sm active:scale-95 text-sm cursor-pointer">
            <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
            <span>${t('lineStartBtn')}</span>
          </button>
          `}

          ${inApp ? `
          <div class="p-3 bg-amber-50 border border-amber-200 rounded-2xl text-left space-y-2">
            <div class="flex items-start gap-2">
              <span class="material-symbols-outlined text-amber-600 text-[16px] mt-0.5 shrink-0">info</span>
              <p class="text-[11px] text-amber-950 font-semibold leading-relaxed">
                ${isAndroid ? t('inAppKakaoNoticeAndroid') : t('inAppKakaoNoticeIos')}
              </p>
            </div>
            <button type="button" onclick="window.__openExternalForLogin()" class="w-full py-2 bg-white hover:bg-amber-100 border border-amber-300 text-amber-900 font-bold rounded-xl text-[11px] transition-all active:scale-95 flex items-center justify-center gap-1 cursor-pointer">
              <span class="material-symbols-outlined text-[14px]">launch</span>
              <span>${isAndroid ? t('openChromeForGoogle') : t('openSafariGuideBtn')}</span>
            </button>
          </div>
          ` : ''}

          ${!inApp ? `
          <button onclick="window.__doLogin('google')" class="w-full flex items-center justify-center gap-3 bg-white border border-outline-variant px-6 py-3 rounded-full hover:bg-surface-bright transition-all font-semibold text-on-surface shadow-sm active:scale-95 text-sm cursor-pointer">
            <svg class="w-5 h-5" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
            ${t('continueGoogle')}
          </button>
          ` : ''}
          <button onclick="window.__doLogin('apple')" class="w-full flex items-center justify-center gap-3 bg-black text-white px-6 py-3 rounded-full hover:opacity-90 transition-all font-semibold shadow-md active:scale-95 text-sm cursor-pointer">
            <svg class="w-5 h-5" fill="white" viewBox="0 0 24 24"><path d="M17.05 20.28c-.98.95-2.05.8-3.08.35-1.09-.46-2.09-.48-3.24 0-1.44.62-2.2.44-3.06-.35C2.79 15.25 3.51 7.59 9.05 7.31c1.35.07 2.29.74 3.08.8 1.18-.24 2.31-.93 3.57-.84 1.51.12 2.65.72 3.4 1.8-3.12 1.87-2.38 5.98.48 7.13-.57 1.5-1.31 2.99-2.54 4.09zM12.03 7.25c-.15-2.23 1.66-4.07 3.74-4.25.29 2.58-2.34 4.5-3.74 4.25z"/></svg>
            ${t('continueApple')}
          </button>
        </div>

        <div class="relative my-4">
          <div class="absolute inset-0 flex items-center"><div class="w-full border-t border-outline-variant/30"></div></div>
          <div class="relative flex justify-center text-xs text-on-surface-variant bg-white px-3"><span class="bg-surface-bright px-2 py-0.5 rounded-full">${t('orContinueWithEmail')}</span></div>
        </div>

        <!-- Email Auth Form -->
        <form id="email-auth-form" onsubmit="event.preventDefault(); window.__submitEmailAuth();" class="space-y-3 text-left">
          <div class="space-y-1">
            <label class="text-xs font-bold text-on-surface-variant">${t('emailAddress')}</label>
            <input type="email" id="auth-email-input" class="w-full bg-surface-bright border border-outline-variant rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary outline-none" placeholder="user@example.com" required>
          </div>
          <div class="space-y-1">
            <div class="flex justify-between items-center">
              <label class="text-xs font-bold text-on-surface-variant">${t('password')}</label>
              <button type="button" onclick="window.__openPasswordResetModal()" id="forgot-pw-btn" class="text-[11px] text-slate-500 hover:text-primary transition-colors cursor-pointer">
                ${t('forgotPassword')}
              </button>
            </div>
            <input type="password" id="auth-pw-input" class="w-full bg-surface-bright border border-outline-variant rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary outline-none" placeholder="${t('pwPlaceholder')}" minlength="6" required>
          </div>
          <button type="submit" id="email-submit-btn" class="w-full py-3 bg-primary text-on-primary font-bold rounded-full hover:bg-primary-container transition-all active:scale-95 text-sm shadow-md mt-2 cursor-pointer">
            ${wantsSignup ? t('emailSignup') : t('emailLogin')}
          </button>
        </form>

        <div class="flex justify-between items-center text-xs pt-1 px-1">
          <button onclick="window.__toggleAuthMode()" id="toggle-auth-btn" class="text-primary font-bold hover:underline cursor-pointer">
            ${wantsSignup ? t('alreadyHaveAccount') : t('noAccountSignup')}
          </button>
          <button type="button" onclick="window.__openPasswordResetModal()" class="text-slate-400 hover:text-slate-600 cursor-pointer">
            ${t('findIdPw')}
          </button>
        </div>

        <div class="p-3 bg-surface-container-low rounded-xl text-left border border-primary/10">
          <p class="text-xs text-on-surface-variant leading-relaxed flex items-start gap-2">
            <span class="material-symbols-outlined text-primary text-[18px]">shield</span>
            <span>${t('loginForServicesNotice')}</span>
          </p>
        </div>
      </div>
    </main>`;
}

function renderPasswordResetModal(initialEmail = '') {
  return `
    <div class="fixed inset-0 z-[120] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-200" id="password-reset-modal" onclick="if(event.target===this)window.__closePasswordResetModal()">
      <div class="bg-white w-full max-w-sm rounded-3xl shadow-2xl p-6 text-center animate-in zoom-in-95 duration-200 border border-slate-100">
        <div class="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mx-auto mb-3">
          <span class="material-symbols-outlined text-3xl">lock_reset</span>
        </div>
        
        <h3 class="font-headline-sm text-lg font-bold text-gray-900 mb-1">${t('pwResetTitle')}</h3>
        <p class="text-xs text-gray-500 mb-4 leading-relaxed">
          ${t('pwResetDesc')}
        </p>

        <form onsubmit="event.preventDefault(); window.__submitPasswordReset();" class="space-y-3 text-left">
          <div>
            <label class="text-xs font-bold text-gray-700 block mb-1">${t('pwResetEmailLabel')}</label>
            <input type="email" id="reset-email-input" value="${initialEmail}" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-4 py-2.5 text-sm focus:ring-2 focus:ring-primary outline-none" placeholder="user@example.com" required>
          </div>

          <div id="reset-error-msg" class="hidden text-[11px] text-red-600 font-medium"></div>

          <div class="space-y-2 pt-2">
            <button type="submit" id="reset-submit-btn" class="w-full py-3 bg-primary text-white font-bold rounded-2xl text-xs hover:bg-primary-container shadow-md transition-all active:scale-95 flex items-center justify-center gap-1.5 cursor-pointer">
              <span class="material-symbols-outlined text-base">mail</span>
              <span>${t('pwResetSendBtn')}</span>
            </button>
            <button type="button" onclick="window.__closePasswordResetModal()" class="w-full py-2.5 bg-slate-100 text-slate-600 font-semibold rounded-xl text-xs hover:bg-slate-200 transition-colors cursor-pointer">
              ${t('cancel')}
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

function renderSingleShippingModal(vaultItemId, itemTitle, itemImage, itemPrice, isDigitalFlag = false) {
  const currentPts = getUserPoints();
  const isDigitalGift = Boolean(isDigitalFlag);
  const baseShippingFee = isDigitalGift ? 0 : 3000;
  const canPayWithPoints = currentPts >= baseShippingFee;
  const isSpecialGift = (Number(itemPrice) > 50000);
  const taxAmount = isSpecialGift ? Math.round(Number(itemPrice) * 0.22) : 0;

  return `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 modal-backdrop bg-black/60 backdrop-blur-sm" id="single-ship-modal" onclick="if(event.target===this)window.__closeSingleShipModal()">
      <div class="bg-white w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 flex flex-col max-h-[90dvh]">
        <!-- Header -->
        <div class="px-4 py-3 ${isDigitalGift ? 'bg-gradient-to-r from-emerald-600 to-teal-700' : isSpecialGift ? 'bg-gradient-to-r from-amber-600 via-yellow-600 to-amber-700' : 'bg-gradient-to-r from-slate-900 to-indigo-950'} text-white flex justify-between items-center shrink-0">
          <div class="flex items-center gap-2 min-w-0">
            <span class="w-7 h-7 rounded-lg ${isDigitalGift ? 'bg-white/20 text-white' : isSpecialGift ? 'bg-slate-950 text-amber-300' : 'bg-primary text-white'} flex items-center justify-center font-bold shrink-0">
              <span class="material-symbols-outlined text-sm">${isDigitalGift ? 'redeem' : isSpecialGift ? 'card_giftcard' : 'local_shipping'}</span>
            </span>
            <div class="min-w-0">
              <h3 class="font-bold text-sm sm:text-base truncate">${isDigitalGift ? '🎁 모바일 상품권 무료 수령 신청 (배송비 0원)' : isSpecialGift ? '🎉 [스페셜 사은품 당첨] 정식 수령 절차' : '실물 상품 배송 신청 & 배송비 결제'}</h3>
              <p class="text-[11px] text-white/90 truncate">${isDigitalGift ? '입력하신 휴대폰 번호로 문자·카카오톡 무료 발송' : isSpecialGift ? '소득세법 제129조에 따른 고가 사은품 정식 수령 절차 안내' : itemTitle}</p>
            </div>
          </div>
          <button onclick="window.__closeSingleShipModal()" class="text-white/80 hover:text-white shrink-0 ml-2">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <div class="p-3.5 sm:p-4 space-y-3 text-xs overflow-y-auto custom-scrollbar flex-1">
          <!-- Item Card Header -->
          <div class="flex items-center gap-2.5 p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
            <img src="${itemImage}" class="w-12 h-12 rounded-lg object-contain bg-white border border-slate-200 p-0.5 shrink-0" alt="">
            <div class="min-w-0 flex-1">
              <span class="text-[9px] font-black px-1.5 py-0.5 rounded ${isDigitalGift ? 'bg-emerald-100 text-emerald-800 border-emerald-200' : isSpecialGift ? 'bg-amber-400 text-slate-950 border-amber-200' : 'bg-amber-100 text-amber-900 border-amber-200'} border">${isDigitalGift ? '모바일 상품권 · 배송비 0원' : isSpecialGift ? '스페셜 사은품' : '100% 정품 보장'}</span>
              <h4 class="font-extrabold text-xs sm:text-sm text-gray-900 truncate mt-0.5">${itemTitle}</h4>
              <p class="text-[10px] text-gray-500 font-mono">정가: <strong>₩${itemPrice.toLocaleString()}원</strong> · ${isDigitalGift ? '<strong class="text-emerald-700">배송비 ₩0원 (무료 문자 발송)</strong>' : '배송비 ₩3,000원'}</p>
            </div>
          </div>

          ${isSpecialGift ? `
          <!-- Special Gift Tax Instruction Card -->
          <div class="p-4 bg-gradient-to-b from-amber-50 to-orange-50 border-2 border-amber-300 rounded-2xl text-xs space-y-2.5">
            <div class="flex items-center justify-between text-amber-950 font-black text-sm pb-1.5 border-b border-amber-200">
              <div class="flex items-center gap-1.5">
                <span class="material-symbols-outlined text-amber-600 text-lg">payments</span>
                <span>스페셜 사은품 제세공과금(22%) 입금 안내</span>
              </div>
              <span class="text-[10px] bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full font-bold">소득세법 준수</span>
            </div>
            <div class="grid grid-cols-2 gap-2 text-[11px]">
              <div>
                <span class="text-gray-500 block">사은품 소비자가</span>
                <span class="font-bold text-gray-900 font-mono">₩${itemPrice.toLocaleString()}원 상당</span>
              </div>
              <div>
                <span class="text-amber-800 font-bold block">납부 세액 (22%)</span>
                <span class="font-black text-amber-900 font-mono text-sm">₩${taxAmount.toLocaleString()}원</span>
              </div>
            </div>
            ${isBankTransferEnabled() ? `
            <button type="button" onclick="window.__openTaxBankTransfer('${vaultItemId}')" class="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-xl text-xs shadow-md flex items-center justify-center gap-1.5 active:scale-95 transition-all cursor-pointer">
              <span class="material-symbols-outlined text-base">account_balance</span>
              <span>${btT('taxBtn', { amt: taxAmount.toLocaleString() })}</span>
            </button>
            <p class="text-[10px] text-amber-800 text-center">
              ${btT('taxHelper')}
            </p>
            ` : `
            <div class="p-3 bg-white rounded-xl border border-amber-200 text-xs space-y-1">
              <div class="flex justify-between items-center font-bold">
                <span class="text-gray-700">입금 은행</span>
                <span class="text-amber-900 font-extrabold">KB국민은행 466802-04-089465</span>
              </div>
              <div class="flex justify-between items-center text-[11px] text-gray-600">
                <span>예금주</span>
                <span class="font-bold text-gray-900">이재영 (럭키픽)</span>
              </div>
            </div>
            <div>
              <label class="font-bold text-gray-800 block mb-1">실제 입금자 성명 <span class="text-red-500 font-black">*</span></label>
              <input type="text" id="s-ship-deposit-name" class="w-full bg-white border border-amber-300 rounded-xl px-3 py-2 outline-none focus:border-amber-600 text-xs font-bold" placeholder="송금하신 분의 성명을 입력하세요 (예: 홍길동)">
              <p id="s-ship-deposit-err" class="text-[10px] text-red-500 font-bold mt-1 hidden">입금자명을 입력해주세요.</p>
            </div>
            `}
          </div>

          <!-- Tax Authority ID Card Attachment -->
          <div class="p-4 bg-slate-50 border border-slate-200 rounded-2xl text-xs space-y-2">
            <div class="flex items-center gap-1.5 font-bold text-gray-900">
              <span class="material-symbols-outlined text-sm text-primary">badge</span>
              <span>국세청 세무 신고용 신분증 사본 첨부 <span class="text-red-500 font-black">*</span></span>
            </div>
            <p class="text-[11px] text-gray-500 leading-snug">
              5만 원 초과 고가 사은품은 국세청 원천징수 신고를 위해 신분증(주민등록증 또는 운전면허증) 사본이 필수 제출되어야 합니다.
            </p>
            <div class="flex items-center gap-2">
              <label class="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-xs cursor-pointer flex items-center gap-1.5 shadow-xs transition-colors shrink-0">
                <span class="material-symbols-outlined text-sm">upload_file</span>
                <span>신분증 사진 첨부</span>
                <input type="file" id="s-ship-id-card-input" accept="image/*" class="hidden" onchange="window.__handleIdCardUpload(event)">
              </label>
              <span id="s-ship-id-card-filename" class="text-[11px] text-gray-500 truncate flex-1 font-mono">첨부된 파일 없음</span>
            </div>
            <div id="s-ship-id-card-preview-box" class="hidden pt-1">
              <img id="s-ship-id-card-preview" src="" class="h-28 rounded-xl object-contain border border-slate-300 bg-white shadow-xs" alt="신분증 미리보기">
            </div>
            <input type="hidden" id="s-ship-id-card-data" value="">
            <p class="text-[10px] text-gray-400 leading-tight">
              ※ 소득세법 제164조에 의거 국세청 세무 신고용으로만 안전하게 사용되며, 신고 접수 완료 후 즉시 영구 파기됩니다. (주민번호 뒷자리는 가려서 올려주셔도 무방합니다.)
            </p>
            <p id="s-ship-id-card-err" class="text-[10px] text-red-500 font-bold hidden">세무 신고용 신분증 사진을 첨부해주세요.</p>
          </div>
          ` : ''}

          <!-- Error Alert Banner -->
          <div id="s-ship-error-banner" class="hidden p-3.5 bg-red-50 border border-red-200 rounded-2xl text-red-700 flex items-start gap-2.5 animate-in fade-in zoom-in-95">
            <span class="material-symbols-outlined text-red-500 text-lg shrink-0 mt-0.5">error</span>
            <div class="flex-1">
              <div class="font-extrabold text-xs text-red-800">필수 입력사항을 확인해주세요</div>
              <div id="s-ship-error-msg" class="text-[11px] text-red-600 mt-0.5 font-medium"></div>
            </div>
          </div>

          <!-- Recipient Form -->
          <div class="space-y-3">
            <div class="flex items-center gap-1.5 font-bold text-gray-900 text-xs border-b pb-1.5">
              <span class="material-symbols-outlined text-sm text-primary">pin_drop</span>
              <span>${t('shipRecipientSection')}</span>
            </div>

            <div class="grid grid-cols-2 gap-2">
              <div>
                <label class="font-bold text-gray-700 block mb-1">${t('shipNameLabel')} <span class="text-red-500 font-black">*</span></label>
                <input type="text" id="s-ship-name" oninput="window.__clearShipFieldError('name')" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-primary text-xs font-bold transition-all" placeholder="홍길동">
                <p id="s-ship-name-err" class="text-[10px] text-red-500 font-bold mt-1 hidden">${t('shipNameLabel')}</p>
              </div>
              <div>
                <label class="font-bold text-gray-700 block mb-1">${t('shipPhoneLabel')} <span class="text-red-500 font-black">*</span></label>
                <input type="tel" id="s-ship-phone" oninput="window.__clearShipFieldError('phone')" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-primary text-xs font-bold transition-all" placeholder="010-1234-5678">
                <p id="s-ship-phone-err" class="text-[10px] text-red-500 font-bold mt-1 hidden">${t('shipPhoneLabel')}</p>
              </div>
            </div>

            ${isDigitalGift ? `
            <div class="p-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-[11px] text-emerald-900 font-semibold leading-snug">
              📱 입력하신 휴대폰 번호(문자/카카오톡)로 모바일 상품권을 <strong>배송비 없이 무료 발송</strong>해 드립니다. (주소 입력 불필요)
            </div>
            ` : `
            <div>
              <label class="font-bold text-gray-700 block mb-1">${t('shipAddrLabel')} <span class="text-red-500 font-black">*</span></label>
              <input type="text" id="s-ship-addr" oninput="window.__clearShipFieldError('addr')" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-primary text-xs transition-all" placeholder="예: 서울시 강남구 테헤란로 123">
              <p id="s-ship-addr-err" class="text-[10px] text-red-500 font-bold mt-1 hidden">${t('shipAddrLabel')}</p>
            </div>

            <div>
              <label class="font-bold text-gray-700 block mb-1">${t('shipDetailLabel')}</label>
              <input type="text" id="s-ship-detail" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-primary text-xs" placeholder="101-202 (06234)">
            </div>

            <div>
              <label class="font-bold text-gray-700 block mb-1">${t('shipMemoLabel')}</label>
              <select id="s-ship-memo" class="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 outline-none focus:border-primary text-xs font-medium">
                <option value="부재 시 문 앞에 놓아주세요.">부재 시 문 앞에 놓아주세요.</option>
                <option value="배송 전 미리 연락 바랍니다.">배송 전 미리 연락 바랍니다.</option>
                <option value="경비실에 맡겨주세요.">경비실에 맡겨주세요.</option>
                <option value="택배함에 넣어주세요.">택배함에 넣어주세요.</option>
                <option value="직접 수령하겠습니다.">직접 수령하겠습니다.</option>
              </select>
            </div>

            <!-- Remote area checkbox -->
            <label class="flex items-center gap-2 p-2.5 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
              <input type="checkbox" id="s-ship-remote" onchange="window.__toggleRemoteAreaShipping()" class="rounded text-primary focus:ring-primary w-4 h-4">
              <span class="font-bold text-gray-700 text-xs">${t('shipRemoteLabel')}</span>
            </label>
            `}
          </div>

          ${!isDigitalGift ? `
          <!-- Shipping Fee Payment Section (Applies to physical items only) -->
          <div class="space-y-3 pt-2">
            <div class="flex items-center justify-between border-b pb-1.5">
              <div class="flex items-center gap-1.5 font-bold text-gray-900 text-xs">
                <span class="material-symbols-outlined text-sm text-amber-600">payments</span>
                <span>${t('shipFeeMethodTitle')}</span>
              </div>
              <span class="text-[11px] text-gray-500">${t('shipBaseFee')} <strong>₩3,000${t('wonUnit')}</strong></span>
            </div>

            <div class="space-y-2">
              <!-- Option 1: Points -->
              <label class="flex items-center justify-between p-3 border-2 ${canPayWithPoints ? 'border-primary/50 bg-blue-50/40 hover:bg-blue-50' : 'border-slate-200 bg-slate-50 opacity-70'} rounded-2xl cursor-pointer transition-all">
                <div class="flex items-center gap-3">
                  <input type="radio" name="ship-pay-method" value="points" ${canPayWithPoints ? 'checked' : ''} class="w-4 h-4 text-primary focus:ring-primary">
                  <div>
                    <div class="flex items-center gap-1.5">
                      <span class="font-bold text-gray-900">${t('shipPayWithPoints')}</span>
                    </div>
                    <p class="text-[11px] text-gray-500">${t('shipMyBalance')}: <strong class="font-mono ${canPayWithPoints ? 'text-primary' : 'text-red-500'}">₩${currentPts.toLocaleString()} P</strong></p>
                  </div>
                </div>
                <span class="font-mono font-bold text-xs ${canPayWithPoints ? 'text-primary' : 'text-gray-400'}">
                  ${canPayWithPoints ? t('shipInstantDeduct') : t('shipLowBalance')}
                </span>
              </label>

              ${isBankTransferEnabled() ? `
              <!-- Option 1.5: Bank Transfer (Popbill Auto-Confirm) -->
              <label class="flex items-center justify-between p-3 border-2 border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 rounded-2xl cursor-pointer transition-all">
                <div class="flex items-center gap-3">
                  <input type="radio" name="ship-pay-method" value="bank_transfer" ${!canPayWithPoints ? 'checked' : ''} class="w-4 h-4 text-emerald-600 focus:ring-emerald-600">
                  <div>
                    <div class="flex items-center gap-1.5">
                      <span class="font-black text-emerald-950">${btT('shipOptTitle')}</span>
                      <span class="text-[9px] font-black bg-emerald-600 text-white px-1.5 py-0.5 rounded-full">${btT('shipOptBadge')}</span>
                    </div>
                    <p class="text-[11px] text-emerald-700">${btT('shipOptSub')}</p>
                  </div>
                </div>
                <span class="material-symbols-outlined text-emerald-600 text-base">account_balance</span>
              </label>
              ` : ''}

              <!-- Option 2: Danal Card -->
              <label class="flex items-center justify-between p-3 border-2 border-slate-200 hover:border-slate-300 rounded-2xl cursor-pointer transition-all bg-white">
                <div class="flex items-center gap-3">
                  <input type="radio" name="ship-pay-method" value="danal_card" ${(!canPayWithPoints && !isBankTransferEnabled()) ? 'checked' : ''} class="w-4 h-4 text-primary focus:ring-primary">
                  <div>
                    <span class="font-bold text-gray-900">${t('creditCardPayTitle')}</span>
                    <p class="text-[11px] text-gray-500">${t('creditCardPaySub')}</p>
                  </div>
                </div>
                <span class="material-symbols-outlined text-gray-400 text-sm">credit_card</span>
              </label>
            </div>
          </div>
          ` : ''}

          <!-- Cost Summary Box -->
          <div class="p-3.5 bg-slate-900 text-white rounded-xl space-y-1.5">
            <div class="flex justify-between items-center text-xs text-slate-300">
              <span>상품 수령액</span>
              <span class="font-mono font-bold text-emerald-400">₩0원 (${isSpecialGift ? '스페셜 사은품 획득' : '당첨 상품 수령'})</span>
            </div>
            <div class="flex justify-between items-center text-xs text-slate-300">
              <span>${isDigitalGift ? '모바일 상품권 발송비' : '택배 배송비 (CJ대한통운/우체국)'}</span>
              <span class="font-mono ${isDigitalGift ? 'text-emerald-400' : 'text-white'} font-bold">${isDigitalGift ? '₩0원 (무료)' : '₩3,000원'}</span>
            </div>
            <div id="s-ship-remote-row" class="justify-between items-center text-xs text-amber-300 hidden">
              <span>도서산간/제주 추가 운임</span>
              <span class="font-mono font-bold">+₩3,000원</span>
            </div>
            ${isSpecialGift ? `
            <div class="flex justify-between items-center text-xs text-amber-400 pt-1 border-t border-slate-800">
              <span>사은품 제세공과금 (22%, 계좌 송금)</span>
              <span class="font-mono font-bold text-amber-300">₩${taxAmount.toLocaleString()}원</span>
            </div>
            ` : ''}
            <div class="pt-1.5 border-t border-slate-700 flex justify-between items-center">
              <span class="font-extrabold text-sm text-white">${isDigitalGift ? '최종 결제 금액' : '최종 결제 배송비'}</span>
              <span id="s-ship-total-fee" class="font-black text-lg ${isDigitalGift ? 'text-emerald-400' : 'text-amber-300'} font-mono">${isDigitalGift ? '₩0원' : '₩3,000원'}</span>
            </div>
          </div>
        </div>

        <input type="hidden" id="s-ship-vault-id" value="${vaultItemId}">
        <input type="hidden" id="s-ship-item-title" value="${itemTitle.replace(/"/g, '&quot;')}">
        <input type="hidden" id="s-ship-is-special" value="${isSpecialGift ? 'true' : 'false'}">
        <input type="hidden" id="s-ship-is-digital" value="${isDigitalGift ? 'true' : 'false'}">
        <input type="hidden" id="s-ship-tax-amount" value="${taxAmount}">

        <!-- Action Buttons -->
        <div class="px-4 py-3 bg-gray-50 border-t border-gray-100 flex gap-2 shrink-0">
          <button type="button" onclick="window.__closeSingleShipModal()" class="px-4 py-2.5 bg-gray-200 hover:bg-gray-300 text-gray-700 font-bold rounded-xl text-xs transition-colors cursor-pointer">
            취소
          </button>
          <button type="button" id="s-ship-submit-btn" onclick="window.__submitSingleShipping('${vaultItemId}')" class="flex-1 py-2.5 ${isDigitalGift ? 'bg-emerald-600 hover:bg-emerald-500 text-white font-black' : isSpecialGift ? 'bg-amber-600 hover:bg-amber-500 text-slate-950 font-black' : 'bg-primary hover:bg-primary-container text-white font-black'} rounded-xl text-xs shadow-md transition-all flex items-center justify-center gap-1.5 active:scale-95 cursor-pointer">
            <span class="material-symbols-outlined text-sm">check_circle</span>
            <span id="s-ship-btn-text">${isDigitalGift ? '무료로 상품권 수령 신청 (₩0원)' : isSpecialGift ? '배송비 ₩3,000원 결제 및 서류 접수' : '₩3,000원 결제 및 배송 접수'}</span>
          </button>
        </div>
      </div>
    </div>`;
}

function renderPointsPaymentModal(points, amount) {
  return `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 modal-backdrop" id="charge-pay-modal" onclick="if(event.target===this)window.__closeChargePayModal()">
      <div class="bg-white w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl shadow-2xl animate-in zoom-in-95 custom-scrollbar">
        <div class="px-4 py-3 bg-slate-900 text-white flex justify-between items-center">
          <div>
            <h3 class="font-bold text-base">${t('chargeModalTitle')}</h3>
            <p class="text-[11px] text-slate-400">${t('chargeModalSub')}</p>
          </div>
          <button onclick="window.__closeChargePayModal()" class="text-slate-400 hover:text-white">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <div class="p-4 space-y-3">
          <div class="px-3.5 py-2.5 bg-amber-50/70 border border-amber-200 rounded-xl flex justify-between items-center">
            <div>
              <span class="text-[9px] text-amber-800 font-bold uppercase block">CHARGE AMOUNT</span>
              <span class="font-black text-xl text-amber-600 font-mono">+₩${points.toLocaleString()} P</span>
            </div>
            <div class="text-right">
              <span class="text-[10px] text-gray-500 font-bold block">${t('paidAmountLabel')}</span>
              <span class="font-bold text-sm text-gray-900 font-mono">₩${amount.toLocaleString()}${t('wonUnit')}</span>
            </div>
          </div>

          <div class="space-y-2">
            ${isBankTransferEnabled() ? `
            <!-- 0. Popbill Auto Bank Transfer -->
            <button onclick="window.__executeChargePayment(${points}, ${amount}, 'bank_transfer')" class="w-full p-3 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 border-2 border-emerald-300 rounded-xl flex items-center justify-between transition-colors text-left group cursor-pointer">
              <div class="flex items-center gap-2.5">
                <span class="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                  <span class="material-symbols-outlined text-lg">account_balance</span>
                </span>
                <div>
                  <div class="flex items-center gap-1.5">
                    <h4 class="font-black text-xs sm:text-sm text-emerald-950">${btT('chargeOptTitle')}</h4>
                    <span class="text-[9px] font-black bg-emerald-600 text-white px-1.5 py-0.5 rounded-full">${btT('chargeOptBadge')}</span>
                  </div>
                  <p class="text-[11px] text-emerald-700">${btT('chargeOptSub')}</p>
                </div>
              </div>
              <span class="material-symbols-outlined text-emerald-600">chevron_right</span>
            </button>
            ` : ''}

            <!-- 1. Danal Card -->
            <button onclick="window.__executeChargePayment(${points}, ${amount}, 'danal_card')" class="w-full p-3 bg-gradient-to-r from-blue-50/80 to-indigo-50/80 hover:from-blue-100 hover:to-indigo-100 border border-blue-200/90 rounded-xl flex items-center justify-between transition-colors text-left group">
              <div class="flex items-center gap-2.5">
                <span class="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center font-bold text-sm shadow-xs shrink-0">
                  <span class="material-symbols-outlined text-lg">credit_card</span>
                </span>
                <div>
                  <h4 class="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-primary">${t('creditCardPayTitle')}</h4>
                  <p class="text-[11px] text-gray-500">${t('creditCardPaySub')}</p>
                </div>
              </div>
              <span class="material-symbols-outlined text-gray-400 group-hover:text-primary">chevron_right</span>
            </button>
          </div>
        </div>

        <div class="py-2.5 px-4 bg-gray-50 border-t border-gray-100 text-center">
          <button onclick="window.__closeChargePayModal()" class="text-xs font-bold text-gray-500 hover:text-gray-800">
            ${t('close')}
          </button>
        </div>
      </div>
    </div>`;
}

function renderVaultTab(vault) {
  if (vault.length === 0) {
    return `
      <div class="bg-white rounded-2xl p-8 text-center border border-slate-200 shadow-sm">
        <div class="w-14 h-14 rounded-full bg-slate-100 text-slate-400 flex items-center justify-center mx-auto mb-3">
          <span class="material-symbols-outlined text-3xl">inventory_2</span>
        </div>
        <h3 class="font-bold text-base text-gray-900 mb-1">${t('vaultEmptyTitle')}</h3>
        <p class="text-xs text-gray-500 mb-4">${t('vaultEmptyDesc')}</p>
        <button onclick="window.location.hash='#home'" class="px-5 py-2.5 bg-primary text-white font-bold rounded-xl text-xs shadow-sm hover:opacity-95">
          ${t('browsePopularBtn')}
        </button>
      </div>`;
  }

  return `
    <div class="grid grid-cols-1 md:grid-cols-2 gap-3">
      ${vault.map(item => {
        const isStored = item.status === 'in_vault';
        const isPendingShip = item.status === 'shipping_requested';
        const isShipped = item.status === 'shipped' || Boolean(item.trackingNumber);
        const isConverted = item.status === 'converted_to_points';
        const isTaxPending = item.taxStatus === 'pending';
        const isTaxVerified = item.taxStatus === 'verified';

        const statusBadges = {
          in_vault: `<span class="text-[10px] font-black bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full">${t('statusInVault')}</span>`,
          shipping_requested: `<span class="text-[10px] font-black bg-blue-100 text-blue-800 px-2.5 py-0.5 rounded-full">${t('statusShipReq')}</span>`,
          shipped: `<span class="text-[10px] font-black bg-indigo-100 text-indigo-800 px-2.5 py-0.5 rounded-full">${t('statusShipped')}</span>`,
          converted_to_points: `<span class="text-[10px] font-black bg-gray-100 text-gray-600 px-2.5 py-0.5 rounded-full">${t('statusConverted')}</span>`,
        };

        let currentBadge = isShipped ? statusBadges.shipped : (statusBadges[item.status] || statusBadges.in_vault);
        if (isPendingShip && isTaxPending) {
          currentBadge = `<span class="text-[10px] font-black bg-amber-100 text-amber-900 border border-amber-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs"><span class="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse"></span>${t('statusTaxPending')}</span>`;
        } else if (isPendingShip && isTaxVerified) {
          currentBadge = `<span class="text-[10px] font-black bg-emerald-100 text-emerald-900 border border-emerald-300 px-2.5 py-0.5 rounded-full flex items-center gap-1 shadow-2xs">${t('statusTaxVerified')}</span>`;
        }

        const isSpecialRaffle = item.tierId === 'super_raffle' || (item.tierId && String(item.tierId).includes('raffle')) || item.grade === 'LEGENDARY';
        const matchedRaffle = (getSuperRaffles() || []).find(r => (item.itemId && r.id === item.itemId) || (item.title && r.title === item.title));
        const isItemDigital = Boolean(item.isDigital || matchedRaffle?.isDigital);
        const defaultRate = isSpecialRaffle ? 0.8 : 0.6;
        const refundAmount = item.refundPoints || Math.round(item.retailPrice * defaultRate);
        const displayTierName = item.tierName ? item.tierName.replace(/럭키박스/g, '픽') : 'Pick';

        return `
          <div class="bg-white rounded-2xl border border-slate-200/80 p-3.5 shadow-sm flex flex-col justify-between hover:shadow-md transition-all">
            <div>
              <div class="flex justify-between items-center mb-2">
                <span class="text-[10px] font-bold text-gray-400">${t('acquiredFrom', { tier: displayTierName })}</span>
                <div class="flex items-center gap-1">
                  ${currentBadge}
                  <button type="button" onclick="window.__deleteVaultItem('${item.id}', '${item.title.replace(/'/g, "\\'")}')" class="p-0.5 text-slate-300 hover:text-red-500 rounded-lg transition-colors cursor-pointer">
                    <span class="material-symbols-outlined text-sm">delete</span>
                  </button>
                </div>
              </div>

              <div class="flex gap-3 items-center mb-2.5">
                <img src="${item.imageUrl}" class="w-16 h-16 object-contain bg-slate-50 p-1 rounded-xl border border-slate-200 shadow-xs shrink-0" alt="${item.title}">
                <div class="min-w-0">
                  <span class="text-[9px] font-extrabold px-1.5 py-0.5 rounded bg-amber-100 text-amber-900 border border-amber-200">${item.grade || 'NORMAL'}</span>
                  <h4 class="font-extrabold text-sm text-gray-900 mt-0.5 leading-snug line-clamp-2">${item.title}</h4>
                  <p class="text-[11px] text-gray-500 mt-0.5">${t('retail')}: <strong class="text-gray-900">₩${item.retailPrice.toLocaleString()}${t('wonUnit')}</strong></p>
                </div>
              </div>
            </div>

            ${isStored ? `
              <div class="flex gap-2 pt-2 border-t border-slate-100">
                <button onclick="window.__openSingleShippingModal('${item.id}', '${item.title.replace(/'/g, "\\'")}', '${item.imageUrl}', ${item.retailPrice}, ${isItemDigital})" class="flex-1 py-2.5 bg-primary text-white font-bold rounded-xl text-xs hover:bg-primary-container transition-colors flex items-center justify-center gap-1 shadow-xs active:scale-95">
                  <span class="material-symbols-outlined text-[15px]">local_shipping</span>
                  ${t('requestShippingBtn')}
                </button>
                <button onclick="window.__convertItemToPoints('${item.id}')" class="flex-1 py-2.5 bg-emerald-50 text-emerald-800 border border-emerald-300 font-bold rounded-xl text-xs hover:bg-emerald-100 transition-colors flex items-center justify-center gap-1 active:scale-95">
                  <span class="material-symbols-outlined text-[15px]">published_with_changes</span>
                  ${t('convertToPointsBtn', { pts: refundAmount.toLocaleString() })}
                </button>
              </div>
            ` : isShipped ? `
              <div class="p-3 bg-indigo-50/70 rounded-xl text-xs text-indigo-950 border border-indigo-200 space-y-2">
                <div class="flex justify-between items-center">
                  <div class="flex items-center gap-1.5 font-bold">
                    <span class="material-symbols-outlined text-indigo-600 text-base">local_shipping</span>
                    <span>${item.carrier || 'CJ대한통운'}</span>
                  </div>
                  <span class="font-mono font-bold text-indigo-800 bg-white px-2 py-0.5 rounded border border-indigo-100">${item.trackingNumber || '---'}</span>
                </div>
                <button onclick="window.__trackDelivery('${item.carrier || 'CJ대한통운'}', '${item.trackingNumber || ''}')" class="w-full py-2 bg-indigo-600 hover:bg-indigo-700 text-white font-bold rounded-lg text-[11px] shadow-xs transition-colors flex items-center justify-center gap-1">
                  <span class="material-symbols-outlined text-sm">open_in_new</span>
                  ${t('trackDeliveryBtn')}
                </button>
              </div>
            ` : isPendingShip ? `
              ${isTaxPending ? `
                <div class="p-3 bg-amber-50/90 rounded-xl text-xs text-amber-950 border border-amber-300 space-y-1.5 shadow-2xs">
                  <div class="flex items-center gap-1.5 font-bold text-amber-900">
                    <span class="material-symbols-outlined text-amber-600 text-base animate-pulse">hourglass_top</span>
                    <span>${t('statusTaxPending')}</span>
                  </div>
                  <p class="text-[11px] text-amber-800 leading-snug">
                    ${item.taxDepositName || item.shippingData?.name || ''} (22% ₩${(item.taxAmount || Math.round(item.retailPrice * 0.22)).toLocaleString()})
                  </p>
                  ${isBankTransferEnabled() ? `
                  <button type="button" onclick="window.__openTaxBankTransfer('${item.id}')" class="w-full mt-1 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-lg text-[11px] flex items-center justify-center gap-1 cursor-pointer transition-colors">
                    <span class="material-symbols-outlined text-sm">account_balance</span>
                    <span>${btT('taxBtnShort')}</span>
                  </button>` : ''}
                </div>
              ` : isTaxVerified ? `
                <div class="p-3 bg-emerald-50 rounded-xl text-xs text-emerald-950 border border-emerald-300 space-y-1.5 shadow-2xs">
                  <div class="flex items-center gap-1.5 font-bold text-emerald-900">
                    <span class="material-symbols-outlined text-emerald-600 text-base">verified</span>
                    <span>${t('statusTaxVerified')}</span>
                  </div>
                  <p class="text-[11px] text-emerald-800 leading-snug">${t('preparingShipment')}</p>
                </div>
              ` : `
                <div class="p-2.5 bg-blue-50/60 rounded-xl text-[11px] text-blue-900 border border-blue-100 flex items-center gap-2">
                  <span class="material-symbols-outlined text-blue-600 text-base">schedule</span>
                  <span>${t('preparingShipment')}</span>
                </div>
              `}
            ` : `
              <div class="p-2.5 bg-gray-50 rounded-xl text-[11px] text-gray-500 border border-gray-200 text-center font-bold">
                ${t('convertedNotice', { pts: refundAmount.toLocaleString() })}
              </div>
            `}
          </div>`;
      }).join('')}
    </div>`;
}

function renderTicketsTab(unassignedCount, appliedTickets) {
  return `
    <div class="space-y-4">
      <!-- Unassigned Golden Tickets Wallet Balance -->
      <div class="bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-slate-950 rounded-2xl p-4 shadow-md border border-amber-300 flex flex-wrap items-center justify-between gap-3">
        <div>
          <span class="text-[9px] font-black uppercase tracking-widest bg-slate-950 text-amber-300 px-2 py-0.5 rounded-full">
            MY GOLDEN WALLET
          </span>
          <h3 class="text-lg sm:text-xl font-black mt-1">${t('myUnassignedTickets', { n: unassignedCount })}</h3>
          <p class="text-[11px] text-slate-900/80">${t('myUnassignedDesc')}</p>
        </div>
        <button onclick="window.location.hash='#home'" class="px-4 py-2.5 bg-slate-950 hover:bg-slate-900 text-white font-extrabold rounded-xl text-xs shadow-md transition-all active:scale-95 flex items-center gap-1">
          <span class="material-symbols-outlined text-base">add_circle</span>
          ${t('goApplySpecialBtn')}
        </button>
      </div>

      <!-- Applied Tickets History -->
      <div>
        <h4 class="font-black text-base text-gray-900 mb-2.5">${t('appliedTicketsListTitle', { n: appliedTickets.length })}</h4>
        ${appliedTickets.length === 0 ? `
          <div class="bg-white rounded-2xl p-6 text-center border border-slate-200 text-xs text-gray-500">
            ${t('noAppliedTickets')}
          </div>
        ` : `
          <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5">
            ${appliedTickets.map(tk => {
              const status = tk.resolvedStatus || 'active';
              
              let badgeHtml = '';
              let borderClass = 'border-amber-300';
              let actionHtml = '';

              if (status === 'won') {
                badgeHtml = `
                  <span class="text-[10px] text-amber-950 font-black bg-amber-400 px-2 py-0.5 rounded-full flex items-center gap-1 shadow-xs">
                    <span class="material-symbols-outlined text-xs">military_tech</span>
                    ${t('ticketWonBadge')}
                  </span>`;
                borderClass = 'border-amber-500 shadow-md bg-amber-50/30';
                actionHtml = `<span class="text-amber-700 font-extrabold text-[10px]">${t('tabVault')}</span>`;
              } else if (status === 'refunded') {
                badgeHtml = `
                  <span class="text-[10px] text-slate-600 font-bold bg-slate-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <span class="material-symbols-outlined text-xs">undo</span>
                    ${t('ticketRefundedBadge')}
                  </span>`;
                borderClass = 'border-slate-200 opacity-75';
                actionHtml = `<span class="text-slate-400 font-bold text-[10px]">${t('fullRefundDone')}</span>`;
              } else if (status === 'closed_lost') {
                badgeHtml = `
                  <span class="text-[10px] text-slate-500 font-bold bg-slate-100 px-2 py-0.5 rounded-full">
                    ${t('ticketLostBadge')}
                  </span>`;
                borderClass = 'border-slate-200 opacity-75';
                actionHtml = `<span class="text-slate-400 font-bold text-[10px]">${t('closed')}</span>`;
              } else if (status === 'group_locked') {
                badgeHtml = `
                  <span class="text-[10px] text-blue-700 font-extrabold bg-blue-100 px-2 py-0.5 rounded-full flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-blue-600"></span>
                    ${t('ticketGroupLocked', { n: tk.groupNumber })}
                  </span>`;
                borderClass = 'border-blue-300';
                actionHtml = `<span class="text-blue-600 font-bold text-[10px]">${t('goalAchievedLocked')}</span>`;
              } else {
                badgeHtml = `
                  <span class="text-[10px] text-emerald-600 font-extrabold flex items-center gap-1">
                    <span class="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse"></span>
                    ${t('ticketGroupLive', { n: tk.groupNumber })}
                  </span>`;
                borderClass = 'border-amber-300';
                actionHtml = `
                  <button onclick="window.__cancelTicketFromProfile('${tk.raffleId}', '${tk.ticketId}')" class="text-red-600 hover:text-red-800 font-bold underline cursor-pointer">
                    ${t('cancelEntryBtn')}
                  </button>`;
              }

              return `
                <div class="bg-white rounded-xl border ${borderClass} p-3 shadow-xs flex flex-col justify-between relative overflow-hidden transition-all">
                  <div>
                    <div class="flex justify-between items-center mb-1.5">
                      ${badgeHtml}
                      <span class="text-[9px] text-gray-400">${new Date(tk.appliedAt).toLocaleDateString()}</span>
                    </div>
                    <p class="text-xs font-bold text-gray-800 line-clamp-1 mb-1.5">${tk.raffleTitle}</p>
                    <div class="py-1.5 px-2 bg-slate-900 text-amber-300 rounded-lg text-center font-mono font-black text-xs tracking-wider mb-1.5">
                      ${tk.ticketNumber}
                    </div>
                    <div class="flex justify-between items-center text-[10px] pt-1 border-t border-slate-100">
                      <span class="text-gray-500 font-mono">#${tk.slotIndex}</span>
                      ${actionHtml}
                    </div>
                  </div>
                </div>`;
            }).join('')}
          </div>
        `}
      </div>
    </div>`;
}

function renderChargeTab() {
  const pointsPackages = [
    { pts: 10000, price: 10000, bonus: 0, tag: 'Starter' },
    { pts: 30000, price: 30000, bonus: 2000, tag: 'Popular +2,000P' },
    { pts: 50000, price: 50000, bonus: 5000, tag: 'Best +5,000P' },
    { pts: 100000, price: 100000, bonus: 15000, tag: 'VIP +15,000P' },
  ];

  return `
    <div class="bg-white rounded-2xl p-4 sm:p-5 border border-slate-200 shadow-sm space-y-4">
      <div>
        <h3 class="font-black text-base sm:text-lg text-gray-900">${t('chargeTitle')}</h3>
        <p class="text-[11px] text-gray-500 mt-0.5">${t('chargeSub')}</p>
      </div>

      <div class="grid grid-cols-2 md:grid-cols-4 gap-2.5 sm:gap-3">
        ${pointsPackages.map(pkg => `
          <div class="border ${pkg.bonus > 0 ? 'border-emerald-300 hover:border-emerald-500' : 'border-slate-200 hover:border-primary'} rounded-xl p-3 sm:p-4 cursor-pointer transition-all hover:shadow-md flex flex-col justify-between group" onclick="window.__openChargePayModal(${pkg.pts + pkg.bonus}, ${pkg.price})">
            <div>
              <span class="text-[10px] font-extrabold ${pkg.bonus > 0 ? 'bg-amber-100 text-amber-800 border border-amber-300' : 'bg-primary/10 text-primary'} px-2 py-0.5 rounded-full inline-block">${pkg.tag}</span>
              <div class="mt-2">
                <span class="text-[10px] font-bold text-gray-500 block">${t('paidAmountLabel')}</span>
                <h4 class="font-black text-lg sm:text-xl text-slate-900 font-mono leading-tight">₩${pkg.price.toLocaleString()}${t('wonUnit')}</h4>
              </div>
              <div class="mt-2 px-2 py-1.5 rounded-lg ${pkg.bonus > 0 ? 'bg-emerald-50 border border-emerald-200 text-emerald-800' : 'bg-slate-50 border border-slate-200 text-slate-700'} flex items-center justify-between gap-1">
                <span class="text-[10px] font-bold truncate">${btT('creditPtsLabel')}</span>
                <span class="font-black text-xs font-mono shrink-0">+${(pkg.pts + pkg.bonus).toLocaleString()}P</span>
              </div>
            </div>
            <button class="w-full mt-2.5 py-2 bg-slate-900 group-hover:bg-primary text-white font-black rounded-lg text-[11px] transition-colors shadow-xs">
              ₩${pkg.price.toLocaleString()}${t('wonUnit')} ${t('chargeBtn')}
            </button>
          </div>
        `).join('')}
      </div>
    </div>`;
}

export function render() {
  window.__toggleAuthMode = () => {
    isSignUpMode = !isSignUpMode;
    const submitBtn = document.getElementById('email-submit-btn');
    const toggleBtn = document.getElementById('toggle-auth-btn');

    if (isSignUpMode) {
      if (submitBtn) submitBtn.textContent = t('emailSignup');
      if (toggleBtn) toggleBtn.textContent = t('alreadyHaveAccount');
    } else {
      if (submitBtn) submitBtn.textContent = t('emailLogin');
      if (toggleBtn) toggleBtn.textContent = t('noAccountSignup');
    }
  };

  window.__submitEmailAuth = async () => {
    const email = document.getElementById('auth-email-input')?.value.trim();
    const password = document.getElementById('auth-pw-input')?.value.trim();

    if (!email || !password) return;

    const submitBtn = document.getElementById('email-submit-btn');
    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="material-symbols-outlined animate-spin text-sm">refresh</span> 처리 중...';
    }

    try {
      if (isSignUpMode) {
        await signUpWithEmail(email, password);
        alert(`🎉 회원가입이 완료되었습니다!\n(${email})`);
      } else {
        await signInWithEmail(email, password);
      }

      const hash = window.location.hash;
      if (hash.includes('redirect=')) {
        const target = hash.split('redirect=')[1].split('&')[0];
        window.location.hash = `#${target}`;
      } else {
        window.location.hash = '#profile';
        window.location.reload();
      }
    } catch (err) {
      console.error('Auth error:', err);
      if (!isSignUpMode) {
        alert(`⚠️ 로그인 실패: ${err.message || '아이디 또는 비밀번호를 확인해주세요.'}`);
      } else {
        alert(`회원가입 실패: ${err.message || '회원가입 정보를 확인해주세요.'}`);
      }
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = isSignUpMode ? t('emailSignup') : t('emailLogin');
      }
    }
  };

  window.__doLogin = async (provider) => {
    try {
      const hash = window.location.hash;
      const redirectTarget = hash.includes('redirect=') ? hash.split('redirect=')[1].split('&')[0] : 'home';

      if (provider === 'kakao') {
        signInWithKakao(redirectTarget);
        return;
      }
      if (provider === 'line') {
        signInWithLine(redirectTarget);
        return;
      }
      if (provider === 'google') await signInWithGoogle();
      else if (provider === 'apple') await signInWithApple();

      if (hash.includes('redirect=')) {
        window.location.hash = `#${redirectTarget}`;
      } else {
        window.location.hash = '#profile';
        window.location.reload();
      }
    } catch (err) {
      alert(`로그인 오류: ${err.message}`);
    }
  };

  window.__doLogout = async () => {
    await signOut();
    alert('로그아웃 되었습니다.');
    window.location.reload();
  };

  window.__openPasswordResetModal = () => {
    const currentEmail = document.getElementById('auth-email-input')?.value?.trim() || '';
    const existing = document.getElementById('password-reset-modal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', renderPasswordResetModal(currentEmail));
  };

  window.__closePasswordResetModal = () => {
    const modal = document.getElementById('password-reset-modal');
    if (modal) modal.remove();
  };

  window.__submitPasswordReset = async () => {
    const emailInput = document.getElementById('reset-email-input');
    const submitBtn = document.getElementById('reset-submit-btn');
    const errorMsg = document.getElementById('reset-error-msg');
    const email = emailInput?.value?.trim();

    if (!email) return;

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.innerHTML = '<span class="material-symbols-outlined animate-spin text-sm">refresh</span> 전송 중...';
    }
    if (errorMsg) errorMsg.classList.add('hidden');

    try {
      await sendPasswordReset(email);
      alert(`📧 [비밀번호 재설정 이메일 발송 완료]\n\n${email} 주소로 비밀번호 재설정 링크를 전송했습니다.\n이메일 편지함(또는 스팸함)을 확인하여 비밀번호를 재설정해주세요.`);
      window.__closePasswordResetModal();
    } catch (err) {
      console.error('Password reset error:', err);
      let msg = '비밀번호 재설정 이메일 전송에 실패했습니다.';
      if (err.code === 'auth/user-not-found') {
        msg = '해당 이메일로 가입된 계정을 찾을 수 없습니다.';
      } else if (err.code === 'auth/invalid-email') {
        msg = '올바르지 않은 이메일 형식입니다.';
      } else if (err.message) {
        msg = err.message;
      }
      if (errorMsg) {
        errorMsg.textContent = msg;
        errorMsg.classList.remove('hidden');
      } else {
        alert(`⚠️ ${msg}`);
      }
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.innerHTML = '<span class="material-symbols-outlined text-base">mail</span><span>비밀번호 재설정 이메일 전송</span>';
      }
    }
  };

  const authUser = getCurrentAuthUser();
  if (!authUser) {
    return renderLoginSection();
  }

  const user = getCurrentUser() || { name: authUser.displayName || '이용자', email: authUser.email };
  const userPts = getUserPoints();
  const unassignedTickets = getAvailableGoldenTicketsCount();
  const appliedTickets = getAppliedGoldenTickets();
  const vault = getUserVault();

  const html = `
    <main class="pt-4 sm:pt-6 pb-24 px-container-margin max-w-[1100px] mx-auto page-enter">
      <!-- Compact Profile Header Summary Card -->
      <div class="bg-gradient-to-r from-slate-900 to-indigo-950 text-white rounded-2xl p-4 sm:p-5 shadow-lg mb-4 space-y-3 border border-slate-800">
        <div class="flex items-center justify-between gap-3">
          <div class="flex items-center gap-3 min-w-0">
            <div class="w-11 h-11 sm:w-12 sm:h-12 rounded-xl bg-gradient-to-tr from-amber-400 to-yellow-500 text-slate-950 flex items-center justify-center font-black text-lg shadow-sm shrink-0">
              ${user.name ? user.name[0].toUpperCase() : 'U'}
            </div>
            <div class="min-w-0">
              <div class="flex items-center gap-1.5">
                <h2 class="font-black text-base sm:text-lg text-white truncate">${user.name}</h2>
                <span class="text-[9px] font-bold bg-amber-400/20 text-amber-300 border border-amber-400/40 px-1.5 py-0.5 rounded-full shrink-0">VIP</span>
              </div>
              <p class="text-[11px] text-slate-400 font-mono truncate">${user.email}</p>
            </div>
          </div>
          <button onclick="window.__doLogout()" class="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-white transition-colors cursor-pointer shrink-0" title="${t('secureLogout')}">
            <span class="material-symbols-outlined text-base">logout</span>
          </button>
        </div>

        <div class="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <!-- Golden Tickets Summary Card -->
          <div class="bg-gradient-to-r from-amber-500/20 to-yellow-500/10 px-3 py-2 rounded-xl border border-amber-400/30 cursor-pointer hover:border-amber-400 transition-all" onclick="window.location.hash='#home'">
            <div class="flex items-center justify-between gap-1">
              <span class="text-[10px] text-amber-300 font-extrabold flex items-center gap-0.5 truncate">
                <span class="material-symbols-outlined text-xs">confirmation_number</span>
                ${t('tabTickets')}
              </span>
              <span class="text-[9px] text-amber-200 font-bold shrink-0">&gt;</span>
            </div>
            <span class="font-black text-lg text-amber-400 font-mono block leading-tight mt-0.5">${unassignedTickets.toLocaleString()}${t('ticketUnit')}</span>
          </div>

          <!-- Points Display Card -->
          <div class="bg-white/10 px-3 py-2 rounded-xl border border-white/15">
            <span class="text-[10px] text-gray-300 font-bold block truncate">${t('myPointsLabel')}</span>
            <span id="profile-points-display" class="font-black text-lg text-amber-300 font-mono block leading-tight mt-0.5">₩${userPts.toLocaleString()} P</span>
          </div>

          <button onclick="window.__switchProfileTab('charge')" class="col-span-2 sm:col-span-1 py-2.5 px-3 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black rounded-xl text-xs shadow-sm hover:from-amber-400 transition-all active:scale-95 flex items-center justify-center gap-1 cursor-pointer">
            <span class="material-symbols-outlined text-base">add_circle</span>
            + ${t('tabCharge')}
          </button>
        </div>
      </div>

      <!-- Navigation Tabs (3 Tabs: Vault, Golden Tickets, Points Charge) -->
      <div class="grid grid-cols-3 sm:flex sm:flex-wrap gap-1.5 sm:gap-2 border-b border-slate-200 pb-3 mb-4">
        <button onclick="window.__switchProfileTab('vault')" id="tab-btn-vault" class="px-2.5 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 cursor-pointer ${activeProfileTab === 'vault' ? 'bg-primary text-white shadow-sm' : 'bg-white text-gray-600 hover:bg-slate-100 border border-slate-200'}">
          <span class="material-symbols-outlined text-sm sm:text-base">inventory_2</span>
          <span class="truncate">${t('tabVault')} (${vault.length})</span>
        </button>

        <button onclick="window.__switchProfileTab('tickets')" id="tab-btn-tickets" class="px-2.5 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 cursor-pointer ${activeProfileTab === 'tickets' ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-sm font-extrabold' : 'bg-white text-gray-600 hover:bg-slate-100 border border-slate-200'}">
          <span class="material-symbols-outlined text-sm sm:text-base">confirmation_number</span>
          <span class="truncate">${t('tabTickets')} (${unassignedTickets})</span>
        </button>

        <button onclick="window.__switchProfileTab('charge')" id="tab-btn-charge" class="px-2.5 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 cursor-pointer ${activeProfileTab === 'charge' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-gray-600 hover:bg-slate-100 border border-slate-200'}">
          <span class="material-symbols-outlined text-sm sm:text-base">payments</span>
          <span class="truncate">${t('tabCharge')}</span>
        </button>
      </div>

      <!-- Tab Content Area -->
      <div id="profile-tab-content">
        ${activeProfileTab === 'vault' ? renderVaultTab(vault) : activeProfileTab === 'tickets' ? renderTicketsTab(unassignedTickets, appliedTickets) : renderChargeTab()}
      </div>

      <div id="vault-modal-container"></div>
    </main>`;

  // Handlers
  window.__switchProfileTab = (tab) => {
    activeProfileTab = tab;
    const content = document.getElementById('profile-tab-content');
    const btnVault = document.getElementById('tab-btn-vault');
    const btnTickets = document.getElementById('tab-btn-tickets');
    const btnCharge = document.getElementById('tab-btn-charge');

    if (btnVault && btnTickets && btnCharge) {
      btnVault.className = 'px-2.5 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 cursor-pointer ' + (tab === 'vault' ? 'bg-primary text-white shadow-sm' : 'bg-white text-gray-600 hover:bg-slate-100 border border-slate-200');
      btnTickets.className = 'px-2.5 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 cursor-pointer ' + (tab === 'tickets' ? 'bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 shadow-sm font-extrabold' : 'bg-white text-gray-600 hover:bg-slate-100 border border-slate-200');
      btnCharge.className = 'px-2.5 sm:px-4 py-2 rounded-xl font-black text-[11px] sm:text-xs transition-all flex items-center justify-center gap-1 cursor-pointer ' + (tab === 'charge' ? 'bg-slate-900 text-white shadow-sm' : 'bg-white text-gray-600 hover:bg-slate-100 border border-slate-200');
    }

    if (content) {
      if (tab === 'vault') content.innerHTML = renderVaultTab(getUserVault());
      else if (tab === 'tickets') content.innerHTML = renderTicketsTab(getAvailableGoldenTicketsCount(), getAppliedGoldenTickets());
      else content.innerHTML = renderChargeTab();
    }
  };

  window.__openSingleShippingModal = (vaultId, title, image, price, isDigital = false) => {
    const container = document.getElementById('vault-modal-container') || document.body;
    const existing = document.getElementById('single-ship-modal');
    if (existing) existing.remove();
    container.insertAdjacentHTML('beforeend', renderSingleShippingModal(vaultId, title, image, price, Boolean(isDigital)));
  };

  window.__closeSingleShipModal = () => {
    const modal = document.getElementById('single-ship-modal');
    if (modal) modal.remove();
  };

  window.__toggleRemoteAreaShipping = () => {
    const isRemote = Boolean(document.getElementById('s-ship-remote')?.checked);
    const baseFee = 3000;
    const totalFee = isRemote ? baseFee + 3000 : baseFee;

    const feeDisplay = document.getElementById('s-ship-total-fee');
    const remoteRow = document.getElementById('s-ship-remote-row');
    const btnText = document.getElementById('s-ship-btn-text');

    if (feeDisplay) feeDisplay.textContent = `₩${totalFee.toLocaleString()}원`;
    if (remoteRow) {
      if (isRemote) {
        remoteRow.classList.remove('hidden');
        remoteRow.classList.add('flex');
      } else {
        remoteRow.classList.add('hidden');
        remoteRow.classList.remove('flex');
      }
    }
    if (btnText) btnText.textContent = `₩${totalFee.toLocaleString()}원 결제 및 배송 접수`;
  };

  window.__clearShipFieldError = (fieldKey) => {
    const inputMap = {
      name: document.getElementById('s-ship-name'),
      phone: document.getElementById('s-ship-phone'),
      addr: document.getElementById('s-ship-addr')
    };
    const errMap = {
      name: document.getElementById('s-ship-name-err'),
      phone: document.getElementById('s-ship-phone-err'),
      addr: document.getElementById('s-ship-addr-err')
    };

    const targetInput = inputMap[fieldKey];
    const targetErr = errMap[fieldKey];
    if (targetInput) {
      targetInput.classList.remove('border-red-500', 'bg-red-50/60', 'ring-2', 'ring-red-300');
      targetInput.classList.add('border-slate-200', 'bg-slate-50');
    }
    if (targetErr) {
      targetErr.classList.add('hidden');
    }

    // Hide top banner if all required fields are now filled
    const nameVal = document.getElementById('s-ship-name')?.value?.trim();
    const phoneVal = document.getElementById('s-ship-phone')?.value?.trim();
    const addrVal = document.getElementById('s-ship-addr')?.value?.trim();
    if (nameVal && phoneVal && addrVal) {
      const banner = document.getElementById('s-ship-error-banner');
      if (banner) banner.classList.add('hidden');
    }
  };

  window.__handleIdCardUpload = (e) => {
    const file = e.target.files && e.target.files[0];
    if (!file) return;

    if (file.size > 15 * 1024 * 1024) {
      alert('이미지 파일 크기는 15MB 이하만 업로드 가능합니다.');
      e.target.value = '';
      return;
    }

    const reader = new FileReader();
    reader.onload = (ev) => {
      const img = new Image();
      img.onload = () => {
        const MAX_SIZE = 1200;
        let width = img.width;
        let height = img.height;

        if (width > height) {
          if (width > MAX_SIZE) {
            height = Math.round((height * MAX_SIZE) / width);
            width = MAX_SIZE;
          }
        } else {
          if (height > MAX_SIZE) {
            width = Math.round((width * MAX_SIZE) / height);
            height = MAX_SIZE;
          }
        }

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, width, height);

        const compressedDataUrl = canvas.toDataURL('image/jpeg', 0.82);

        const dataInput = document.getElementById('s-ship-id-card-data');
        const filenameLabel = document.getElementById('s-ship-id-card-filename');
        const previewBox = document.getElementById('s-ship-id-card-preview-box');
        const previewImg = document.getElementById('s-ship-id-card-preview');
        const errEl = document.getElementById('s-ship-id-card-err');

        if (dataInput) dataInput.value = compressedDataUrl;
        if (filenameLabel) filenameLabel.textContent = `✓ ${file.name} (첨부 완료)`;
        if (previewImg) previewImg.src = compressedDataUrl;
        if (previewBox) previewBox.classList.remove('hidden');
        if (errEl) errEl.classList.add('hidden');
      };
      img.src = ev.target.result;
    };
    reader.readAsDataURL(file);
  };

  window.__submitSingleShipping = async (passedVaultId) => {
    const vaultId = passedVaultId || document.getElementById('s-ship-vault-id')?.value;
    const itemTitle = document.getElementById('s-ship-item-title')?.value || '';
    
    const nameInput = document.getElementById('s-ship-name');
    const phoneInput = document.getElementById('s-ship-phone');
    const addrInput = document.getElementById('s-ship-addr');
    const nameErr = document.getElementById('s-ship-name-err');
    const phoneErr = document.getElementById('s-ship-phone-err');
    const addrErr = document.getElementById('s-ship-addr-err');
    const errorBanner = document.getElementById('s-ship-error-banner');
    const errorMsg = document.getElementById('s-ship-error-msg');

    const isSpecialGift = document.getElementById('s-ship-is-special')?.value === 'true';
    const isDigitalGift = document.getElementById('s-ship-is-digital')?.value === 'true';
    const depositNameInput = document.getElementById('s-ship-deposit-name');
    const depositName = depositNameInput?.value?.trim() || '';
    const idCardData = document.getElementById('s-ship-id-card-data')?.value || '';
    const depositErr = document.getElementById('s-ship-deposit-err');
    const idCardErr = document.getElementById('s-ship-id-card-err');
    const taxAmount = Number(document.getElementById('s-ship-tax-amount')?.value) || 0;

    const name = nameInput?.value?.trim();
    const phone = phoneInput?.value?.trim();
    const addr = addrInput?.value?.trim();
    const detail = document.getElementById('s-ship-detail')?.value?.trim() || '';
    const memo = document.getElementById('s-ship-memo')?.value || '부재 시 문 앞에 놓아주세요.';
    const isRemote = Boolean(document.getElementById('s-ship-remote')?.checked);
    const payMethod = document.querySelector('input[name="ship-pay-method"]:checked')?.value || 'points';

    // Reset styles
    [
      { input: nameInput, err: nameErr },
      { input: phoneInput, err: phoneErr },
      { input: addrInput, err: addrErr }
    ].forEach(({ input, err }) => {
      if (input) {
        input.classList.remove('border-red-500', 'bg-red-50/60', 'ring-2', 'ring-red-300');
        input.classList.add('border-slate-200', 'bg-slate-50');
      }
      if (err) err.classList.add('hidden');
    });

    const missingFields = [];
    let firstMissingElem = null;

    if (isSpecialGift) {
      if (!isBankTransferEnabled() && payMethod !== 'bank_transfer' && !depositName) {
        missingFields.push('실제 입금자 성명');
        if (depositNameInput) {
          depositNameInput.classList.add('border-red-500', 'bg-red-50/60', 'ring-2', 'ring-red-300');
        }
        if (depositErr) depositErr.classList.remove('hidden');
        if (!firstMissingElem) firstMissingElem = depositNameInput;
      } else {
        if (depositNameInput) depositNameInput.classList.remove('border-red-500', 'bg-red-50/60', 'ring-2', 'ring-red-300');
        if (depositErr) depositErr.classList.add('hidden');
      }

      if (!idCardData) {
        missingFields.push('국세청 신고용 신분증 사본 첨부');
        if (idCardErr) idCardErr.classList.remove('hidden');
      } else {
        if (idCardErr) idCardErr.classList.add('hidden');
      }
    }

    if (!name) {
      missingFields.push('수령인 성명');
      if (nameInput) {
        nameInput.classList.add('border-red-500', 'bg-red-50/60', 'ring-2', 'ring-red-300');
        nameInput.classList.remove('border-slate-200', 'bg-slate-50');
      }
      if (nameErr) nameErr.classList.remove('hidden');
      if (!firstMissingElem) firstMissingElem = nameInput;
    }

    if (!phone) {
      missingFields.push('연락처(전화번호)');
      if (phoneInput) {
        phoneInput.classList.add('border-red-500', 'bg-red-50/60', 'ring-2', 'ring-red-300');
        phoneInput.classList.remove('border-slate-200', 'bg-slate-50');
      }
      if (phoneErr) phoneErr.classList.remove('hidden');
      if (!firstMissingElem) firstMissingElem = phoneInput;
    }

    if (!isDigitalGift && !addr) {
      missingFields.push('배송지 주소');
      if (addrInput) {
        addrInput.classList.add('border-red-500', 'bg-red-50/60', 'ring-2', 'ring-red-300');
        addrInput.classList.remove('border-slate-200', 'bg-slate-50');
      }
      if (addrErr) addrErr.classList.remove('hidden');
      if (!firstMissingElem) firstMissingElem = addrInput;
    }

    if (missingFields.length > 0) {
      if (errorBanner && errorMsg) {
        errorMsg.innerHTML = `아래 필수 입력사항이 작성되지 않았습니다:<br><strong>• ${missingFields.join('<br>• ')}</strong>`;
        errorBanner.classList.remove('hidden');
        errorBanner.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }

      if (firstMissingElem) {
        firstMissingElem.focus();
      }

      alert(`⚠️ [필수 입력사항 누락]\n\n배송 신청을 위해 필수 항목을 모두 입력해주세요:\n• ${missingFields.join('\n• ')}`);
      return;
    }

    const fee = isDigitalGift ? 0 : (isRemote ? 6000 : 3000);
    const effectivePayMethod = isDigitalGift ? 'free_digital' : payMethod;
    const methodNames = {
      free_digital: '모바일 상품권 무료 발송 (₩0)',
      points: '보유 포인트 차감',
      bank_transfer: '계좌이체 (자동입금확인)',
      danal_card: '신용·체크카드 결제',
      danal_phone: '휴대폰 소액결제'
    };

    const shippingPayload = {
      itemTitle,
      name,
      phone,
      address: isDigitalGift ? '모바일 상품권 문자/카톡 발송' : `${addr} ${detail}`.trim(),
      memo: isDigitalGift ? '모바일 상품권 발송 요청' : memo,
      isRemote: isDigitalGift ? false : isRemote,
      isDigital: isDigitalGift,
      fee,
      payMethod: effectivePayMethod,
      payMethodName: methodNames[effectivePayMethod] || '포인트',
      isSpecialGift,
      depositName,
      idCardImage: idCardData,
      taxAmount
    };

    // 0. Popbill Auto Bank Transfer (Shipping Fee Only — 22% Tax has its own dedicated button above)
    if (effectivePayMethod === 'bank_transfer') {
      await openGenericBankTransferModal({
        orderType: 'shipping',
        vaultId,
        includeTax: false,
        shippingData: shippingPayload,
      });
      return;
    }

    // 1. Danal Card or Phone Payment Integration
    if (effectivePayMethod === 'danal_card' || effectivePayMethod === 'danal_phone') {
      const submitBtn = document.getElementById('s-ship-submit-btn');
      const originalBtnHtml = submitBtn ? submitBtn.innerHTML : '';
      if (submitBtn) {
        submitBtn.disabled = true;
        submitBtn.innerHTML = `
          <span class="material-symbols-outlined text-sm animate-spin">sync</span>
          <span>다날 결제창 호출 중...</span>
        `;
      }

      // Save shipping form data for callback processing
      sessionStorage.setItem('danal_pending_shipping_' + vaultId, JSON.stringify(shippingPayload));

      const itemName = isSpecialGift ? '스페셜 사은품 택배 배송비' : `[${itemTitle}] 택배 배송비`;
      const productId = `shipping_${vaultId}`;

      try {
        if (payMethod === 'danal_card') {
          await requestDanalCardPayment({
            amount: fee,
            itemName,
            productId
          });
        } else {
          await requestDanalPhonePayment({
            amount: fee,
            itemName,
            productId
          });
        }
      } catch (danalErr) {
        console.error('[Danal Shipping] Payment error:', danalErr);
        if (submitBtn) {
          submitBtn.disabled = false;
          submitBtn.innerHTML = originalBtnHtml;
        }
        sessionStorage.removeItem('danal_pending_shipping_' + vaultId);
        alert(`배송비 결제창 호출 실패: ${danalErr.message || danalErr}`);
      }
      return;
    }

    // 2. Points Deduction Flow
    const currentPts = getUserPoints();
    if (currentPts < fee) {
      alert(`⚠️ [포인트 부족]\n\n배송비 결제를 위한 보유 포인트가 부족합니다.\n• 결제 배송비: ₩${fee.toLocaleString()}P\n• 현재 잔액: ₩${currentPts.toLocaleString()}P\n\n하단의 '신용·체크카드'를 선택하여 결제해주세요.`);
      return;
    }

    try {
      await requestVaultShippingServer(vaultId, shippingPayload);

      if (isSpecialGift) {
        alert(`🎉 [스페셜 사은품 배송비 ₩${fee.toLocaleString()}원 결제 & 서류 접수 완료]\n\n배송비 결제가 정상 처리되었습니다.\n제세공과금(₩${taxAmount.toLocaleString()}원) 입금 확인 및 신분증 서류 검토 후 즉시 안전하게 발송됩니다!\n\n• 배송비 결제: ₩${fee.toLocaleString()}원 (${methodNames[payMethod] || '포인트'})\n• 세무 입금자: ${depositName}\n• 제세공과금 입금계좌: KB국민은행 466802-04-089465 (이재영)\n• 수령인: ${name} (${phone})\n• 배송지: ${addr} ${detail}`);
      } else {
        alert(`🎉 [배송비 ₩${fee.toLocaleString()}원 ${methodNames[payMethod]} 결제 완료]\n실물 상품 배송 요청이 성공적으로 접수되었습니다!\n\n• 수령인: ${name} (${phone})\n• 배송지: ${addr} ${detail}`);
      }
      window.__closeSingleShipModal();
      window.__switchProfileTab('vault');

      // Refresh top points display
      const newPts = getUserPoints();
      const ptsHeader = document.querySelector('#profile-points-display, .font-black.text-2xl.text-amber-300');
      if (ptsHeader) ptsHeader.textContent = `₩${newPts.toLocaleString()} P`;
    } catch (err) {
      console.error('Submit shipping error:', err);
      alert(err.message || '배송 요청 처리 중 오류가 발생했습니다.');
    }
  };

  window.__openChargePayModal = (points, amount) => {
    const container = document.getElementById('vault-modal-container') || document.body;
    const existing = document.getElementById('charge-pay-modal');
    if (existing) existing.remove();
    container.insertAdjacentHTML('beforeend', renderPointsPaymentModal(points, amount));
  };

  window.__closeChargePayModal = () => {
    const modal = document.getElementById('charge-pay-modal');
    if (modal) modal.remove();
  };

  window.__openTaxBankTransfer = async (vaultId) => {
    await openGenericBankTransferModal({
      orderType: 'tax',
      vaultId,
    });
  };

  window.__executeChargePayment = async (points, amount, method) => {
    try {
      window.__closeChargePayModal();
      if (method === 'bank_transfer') {
        await openGenericBankTransferModal({
          orderType: 'charge',
          amount: Number(amount),
        });
        return;
      }
      const itemName = `포인트 ${points.toLocaleString()}P 충전`;
      const productId = `points_${points}_${amount}`;

      console.log(`[Charge Payment] Requesting Danal: method=${method}, amount=${amount}, points=${points}, productId=${productId}`);

      if (method === 'danal_card') {
        await requestDanalCardPayment({
          amount: Number(amount),
          itemName,
          productId
        });
      } else if (method === 'danal_phone') {
        await requestDanalPhonePayment({
          amount: Number(amount),
          itemName,
          productId
        });
      }
    } catch (err) {
      console.error('[Charge Payment] Error:', err);
      alert(`결제창 호출 실패: ${err.message || err}`);
    }
  };

  window.__convertItemToPoints = async (vaultId) => {
    try {
      const res = await convertVaultItemToPointsServer(vaultId);
      const title = res.item?.title || res.item?.name || '상품';
      alert(`🎉 [스토어 적립금 반품 완료]\n[${title}]\n배송 전 단순변심 반품 처리가 완료되어\n+₩${res.addedPoints.toLocaleString()}P 가 즉시 적립되었습니다!\n현재 보유 포인트: ₩${res.newPoints.toLocaleString()}P`);
      window.__switchProfileTab('vault');

      // Refresh top points display
      const newPts = res.newPoints;
      const ptsDisplay = document.querySelector('#profile-points-display, .font-black.text-2xl.text-amber-300');
      if (ptsDisplay) ptsDisplay.textContent = `₩${newPts.toLocaleString()} P`;
    } catch (err) {
      console.error('Convert to points error:', err);
      alert(err.message || '포인트 전환 중 오류가 발생했습니다.');
    }
  };

  window.__deleteVaultItem = async (vaultId, itemTitle) => {
    if (!confirm(`[${itemTitle || '해당 아이템'}]을(를) 보관함에서 삭제하시겠습니까?`)) return;
    try {
      await deleteVaultItem(vaultId);
      alert(`✓ [${itemTitle || '아이템'}]이(가) 보관함에서 삭제되었습니다.`);
      window.__switchProfileTab('vault');
    } catch (err) {
      console.error('Delete vault item error:', err);
      alert('보관함 삭제 오류: ' + (err.message || err));
    }
  };

  window.__trackDelivery = (carrier, trackingNumber) => {
    if (!trackingNumber) {
      alert('운송장 번호가 아직 등록되지 않았습니다.');
      return;
    }
    const query = encodeURIComponent(`${carrier} 배송조회 ${trackingNumber}`);
    window.open(`https://m.search.naver.com/search.naver?query=${query}`, '_blank');
  };

  window.__cancelTicketFromProfile = async (raffleId, ticketId) => {
    if (!confirm('이 골든 티켓 응모를 취소하시겠습니까?\n취소 시 티켓은 내 지갑으로 즉시 반환되며, 뒤 순서 참여자의 순번이 1칸씩 자동으로 앞당겨집니다.')) return;
    try {
      const res = await cancelGoldenTicketApplication(raffleId, ticketId);
      alert(`✓ 골든 티켓 응모가 취소되어 내 지갑으로 환불 반환되었습니다.\n잔여 보유 티켓: ${res.newAvailableBalance}장`);
      window.location.reload();
    } catch (err) {
      alert(err.message || '취소 처리에 실패했습니다.');
    }
  };

  return html;
}

export function cleanup() {
  delete window.__toggleAuthMode;
  delete window.__submitEmailAuth;
  delete window.__doLogin;
  delete window.__doLogout;
  delete window.__openPasswordResetModal;
  delete window.__closePasswordResetModal;
  delete window.__submitPasswordReset;
  delete window.__switchProfileTab;
  delete window.__openSingleShippingModal;
  delete window.__closeSingleShipModal;
  delete window.__toggleRemoteAreaShipping;
  delete window.__submitSingleShipping;
  delete window.__openChargePayModal;
  delete window.__closeChargePayModal;
  delete window.__executeChargePayment;
  delete window.__convertItemToPoints;
  delete window.__trackDelivery;
  delete window.__cancelTicketFromProfile;
}

