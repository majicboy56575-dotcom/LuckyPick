// ============================================
// LuckyPick - Fixed-Price Product Purchase & Checkout Modal
// 100% Zero-Probability Direct Purchase + Free Golden Tickets
// ============================================
import { 
  getRandomBoxTiers, 
  getAllStoreProducts,
  getStoreProductById,
  purchaseFixedPriceProduct,
  convertVaultItemToPoints, 
  getUserPoints, 
  setUserPoints, 
  getAvailableGoldenTicketsCount,
  getUserVault,
  openLuckyBoxServer,
  purchaseProductServer,
  convertVaultItemToPointsServer
} from './randombox.js';
import { saveUserDocData, createBankTransferOrderServer, verifyBankTransferOrderServer } from './firestore.js';
import { requestDanalCardPayment, requestDanalPhonePayment } from './payment.js';
import { getCurrentAuthUser, requireLogin } from './auth.js';
import { isLocalDev } from '../firebase-config.js';
import { t, getCurrentLanguage, translateProductName } from '../i18n.js';

// Keep Bank Transfer hidden on production until Popbill production switch is approved
const ENABLE_BANK_TRANSFER = isLocalDev();

function locTierName(tier) {
  const key = `tier_${tier?.id}_name`;
  const val = t(key);
  return val !== key ? val : (tier?.name || '');
}
function locItemName(item) {
  return translateProductName({ id: item?.id, name: item?.title || item?.name || '', nameI18n: item?.nameI18n });
}

// Open Fixed-Price Product Purchase Modal
export function openProductPurchaseModal(itemId, tierId) {
  if (!requireLogin(t('loginForPurchaseMsg'))) return;

  const tiers = getRandomBoxTiers();
  let tier = tiers.find(b => b.id === tierId);
  let item = null;

  if (tier) {
    item = (tier.items || []).find(it => it.id === itemId);
  } else {
    for (const t of tiers) {
      const it = (t.items || []).find(i => i.id === itemId);
      if (it) {
        tier = t;
        item = it;
        break;
      }
    }
  }

  if (!item) {
    const all = getAllStoreProducts();
    item = all.find(p => p.id === itemId) || all[0];
    tier = tiers.find(t => t.id === item?.tierId) || tiers[0];
  }

  const currentPts = getUserPoints();
  const price = Number(item.retailPrice || tier.price || 5000);
  const earnedTickets = Number(tier.goldenTickets) || (price >= 20000 ? 11 : price >= 10000 ? 5 : 2);
  const hasEnoughPoints = currentPts >= price;

  const modalHtml = `
    <div class="fixed inset-0 z-[90] flex items-center justify-center p-2.5 sm:p-4 modal-backdrop" id="purchase-confirm-modal" onclick="if(event.target===this)window.__closePurchaseModal()">
      <div class="bg-white w-full max-w-md max-h-[92dvh] rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 flex flex-col">
        <!-- Header (Fixed) -->
        <div class="px-4 py-3 sm:p-5 bg-gradient-to-r ${tier.color || 'from-slate-900 to-indigo-950'} text-white flex justify-between items-center shrink-0">
          <div>
            <span class="text-[10px] font-black bg-white/20 px-2.5 py-0.5 rounded-full uppercase tracking-wider">
              ${t('purchaseHeaderBadge')}
            </span>
            <h3 class="text-base sm:text-lg font-black mt-0.5 sm:mt-1">${t('purchaseHeaderTitle')}</h3>
          </div>
          <button onclick="window.__closePurchaseModal()" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <!-- Scrollable Body (Auto-fits any mobile screen) -->
        <div class="px-4 py-3 sm:p-5 space-y-3 sm:space-y-4 overflow-y-auto flex-1 min-h-0 overscroll-contain custom-scrollbar">
          <!-- 3 Products Selector -->
          <div class="space-y-1.5">
            <div class="flex justify-between items-center text-xs">
              <span class="font-bold text-gray-700">${t('selectProductLabel')}</span>
              <span class="text-[10px] text-primary font-bold">${t('fixedPriceGuarantee')}</span>
            </div>
            <div class="grid grid-cols-3 gap-1.5 sm:gap-2">
              ${(tier.items || []).map(it => {
                const isSelected = it.id === item.id;
                const itName = locItemName(it);
                return `
                  <button type="button" onclick="window.__switchModalProduct('${it.id}', '${tier.id}')" class="p-1.5 sm:p-2 rounded-2xl border text-left flex flex-col items-center gap-1 transition-all cursor-pointer ${isSelected ? 'bg-primary/5 border-primary ring-2 ring-primary/20 text-gray-900 font-extrabold shadow-xs' : 'bg-white border-slate-200 text-gray-500 hover:bg-slate-50'}">
                    <div class="w-10 h-10 sm:w-12 sm:h-12 rounded-xl bg-slate-50 p-1 flex items-center justify-center overflow-hidden border border-slate-100">
                      <img src="${it.image || 'assets/products/phonestand_metal.jpg'}" alt="${itName}" onerror="this.onerror=null; this.src='assets/products/phonestand_metal.jpg';" class="w-full h-full object-contain">
                    </div>
                    <span class="text-[10px] text-center line-clamp-1 w-full leading-tight">${itName}</span>
                    <span class="text-[9px] font-mono font-bold ${isSelected ? 'text-primary' : 'text-gray-400'}">₩${(it.retailPrice || tier.price).toLocaleString()}</span>
                  </button>
                `;
              }).join('')}
            </div>
          </div>

          <!-- Product Preview Card -->
          <div class="flex items-center gap-3 p-3 sm:p-3.5 bg-slate-50 border border-slate-200/80 rounded-2xl">
            <div class="w-14 h-14 sm:w-16 sm:h-16 rounded-xl bg-white border border-slate-200 p-1 flex-shrink-0 flex items-center justify-center overflow-hidden shadow-xs">
              <img src="${item.image || 'assets/products/phonestand_metal.jpg'}" alt="${locItemName(item)}" onerror="this.onerror=null; this.src='assets/products/phonestand_metal.jpg';" class="w-full h-full object-contain">
            </div>
            <div class="flex-grow min-w-0">
              <span class="text-[10px] font-extrabold text-primary bg-primary/10 px-2 py-0.5 rounded">${locTierName(tier)} ${t('selectedTierSuffix')}</span>
              <h4 class="font-extrabold text-xs sm:text-sm text-gray-900 mt-0.5 line-clamp-2 leading-snug">${locItemName(item)}</h4>
              <div class="flex items-baseline gap-1 mt-0.5">
                <span class="text-[11px] text-gray-400 font-bold">${t('retail')}:</span>
                <span class="text-sm sm:text-base font-black text-gray-900 font-mono">₩${price.toLocaleString()}${t('wonUnit')}</span>
              </div>
            </div>
          </div>

          <!-- Bonus Golden Ticket Promotion Box -->
          <div class="p-2.5 sm:p-3 bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-amber-500/10 border border-amber-300 rounded-2xl flex items-center justify-between text-xs">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-7 h-7 sm:w-8 sm:h-8 rounded-xl bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 flex items-center justify-center font-black shadow-xs shrink-0">
                🎫
              </span>
              <div class="min-w-0">
                <p class="font-bold text-amber-950 text-[11px] sm:text-xs leading-tight">${t('bonusTicketTitle')}</p>
                <p class="text-[10px] sm:text-[11px] text-amber-800 leading-tight mt-0.5">${t('bonusTicketDesc', { n: earnedTickets })}</p>
              </div>
            </div>
            <span class="text-xs sm:text-sm font-black text-amber-600 font-mono shrink-0 ml-2">+${earnedTickets}${t('ticketUnit')}</span>
          </div>

          <!-- Payment Summary -->
          <div class="bg-slate-50 border border-slate-200 rounded-2xl p-3 sm:p-3.5 text-[11px] sm:text-xs space-y-1.5">
            <div class="flex justify-between items-center">
              <span class="text-gray-500">${t('orderAmountLabel')}</span>
              <span class="font-black text-gray-900 text-xs sm:text-sm font-mono">₩${price.toLocaleString()}${t('wonUnit')}</span>
            </div>
            <div class="flex justify-between items-center gap-2">
              <span class="text-gray-500 shrink-0">${t('deliveryStorageLabel')}</span>
              <span class="font-bold text-emerald-700 text-right">${t('deliveryStorageValue')}</span>
            </div>
            <div class="flex justify-between items-center gap-2">
              <span class="text-gray-500 shrink-0">${t('preShipReturnLabel')}</span>
              <span class="font-semibold text-slate-600 text-right">${t('preShipReturnValue')}</span>
            </div>
            <div class="flex justify-between items-center border-t border-slate-200 pt-1.5">
              <span class="text-gray-500">${t('myPointsLabel')}</span>
              <span class="font-bold ${hasEnoughPoints ? 'text-gray-900' : 'text-red-500'} font-mono">
                ₩${currentPts.toLocaleString()} P ${!hasEnoughPoints ? t('insufficientTag') : ''}
              </span>
            </div>
          </div>
        </div>

        <!-- Sticky Bottom Payment Actions (Always visible on every mobile screen) -->
        <div class="px-4 py-3 sm:px-5 sm:py-3.5 bg-white border-t border-slate-100 shrink-0 space-y-2">
          <div class="space-y-2">
            ${hasEnoughPoints ? `
              <button onclick="window.__executePurchaseWithPoints('${item.id}', '${tier.id}')" class="w-full py-3 sm:py-3.5 bg-gradient-to-r from-primary to-indigo-700 text-white font-black rounded-2xl shadow-lg hover:opacity-95 active:scale-95 transition-all flex items-center justify-center gap-2 cursor-pointer text-xs sm:text-sm">
                <span class="material-symbols-outlined text-lg sm:text-xl">shopping_cart_checkout</span>
                <span>${t('payWithPointsBtn', { price: price.toLocaleString() })}</span>
              </button>
            ` : currentPts > 0 ? (() => {
              const ptsToUse = Math.min(currentPts, Math.max(0, price - 100));
              const cardRemainder = Math.max(100, price - ptsToUse);
              const lang = getCurrentLanguage();
              const bankHybridLabel =
                lang === 'th'
                  ? `โอนเงินธนาคาร ₩${cardRemainder.toLocaleString()} (ใช้พอยต์ ${ptsToUse.toLocaleString()}P)`
                  : lang !== 'ko'
                  ? `Bank Transfer ₩${cardRemainder.toLocaleString()} (Use ${ptsToUse.toLocaleString()}P)`
                  : `${ptsToUse.toLocaleString()}P 적용 · ${cardRemainder.toLocaleString()}원 계좌이체 (무통장입금)`;
              return `
                <button onclick="window.__processDirectPayment('${tier.id}', ${cardRemainder}, 'danal_card', '${item.id}', ${ptsToUse})" class="w-full py-3 sm:py-3.5 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-slate-950 font-black rounded-2xl shadow-lg shadow-amber-500/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm">
                  <span class="material-symbols-outlined text-lg sm:text-xl">credit_card</span>
                  <span>${t('payHybridCardBtn', { pts: ptsToUse.toLocaleString(), card: cardRemainder.toLocaleString() })}</span>
                </button>
                ${ENABLE_BANK_TRANSFER ? `
                <button onclick="window.__openBankTransferCheckout('${tier.id}', '${item.id}', ${ptsToUse})" class="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm">
                  <span class="material-symbols-outlined text-base sm:text-lg">account_balance</span>
                  <span>${bankHybridLabel}</span>
                </button>
                ` : ''}
              `;
            })() : `
              <div class="p-2.5 bg-red-50 border border-red-200 rounded-xl text-[11px] text-red-700 text-left">
                ${t('insufficientPointsNotice')}
              </div>
              ${ENABLE_BANK_TRANSFER ? `
              <button onclick="window.__openBankTransferCheckout('${tier.id}', '${item.id}', 0)" class="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-2xl shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm">
                <span class="material-symbols-outlined text-base sm:text-lg">account_balance</span>
                <span>${getCurrentLanguage() === 'th' ? `โอนเงินธนาคาร ₩${price.toLocaleString()}` : getCurrentLanguage() !== 'ko' ? `Bank Transfer ₩${price.toLocaleString()}` : `₩${price.toLocaleString()} 계좌이체 (무통장입금)`}</span>
              </button>
              ` : ''}
            `}

            <button onclick="window.__processDirectPayment('${tier.id}', ${price}, 'danal_card', '${item.id}', 0)" class="w-full py-3 bg-slate-900 hover:bg-slate-800 text-white font-extrabold rounded-2xl shadow-md active:scale-95 transition-all flex items-center justify-center gap-2 text-xs cursor-pointer">
              <span class="material-symbols-outlined text-sm">credit_card</span>
              <span>${t('payWithCardDirectBtn')}</span>
            </button>
          </div>
          <div class="text-center pt-0.5">
            <button onclick="window.__closePurchaseModal()" class="text-xs font-bold text-gray-400 hover:text-gray-600 cursor-pointer py-1 px-4">
              ${t('cancelAndClose')}
            </button>
          </div>
        </div>
      </div>
    </div>`;

  const existing = document.getElementById('purchase-confirm-modal');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

// Direct PG Payment Modal (Credit Card)
export function openDirectPaymentModal(tierId, amount, itemId = null) {
  if (!requireLogin()) return;
  const confirmModal = document.getElementById('purchase-confirm-modal') || document.getElementById('unboxing-confirm-modal');
  if (confirmModal) confirmModal.remove();

  const modalHtml = `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-4 modal-backdrop" id="direct-pay-modal" onclick="if(event.target===this)window.__closeDirectPayModal()">
      <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95">
        <div class="p-6 bg-slate-900 text-white flex justify-between items-center">
          <div>
            <h3 class="font-bold text-lg">${t('selectPayMethodTitle')}</h3>
            <p class="text-xs text-slate-400">${t('selectPayMethodSub')}</p>
          </div>
          <button onclick="window.__closeDirectPayModal()" class="text-slate-400 hover:text-white">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <div class="p-6 space-y-4">
          <div class="p-4 bg-slate-50 border border-slate-200 rounded-2xl flex justify-between items-center">
            <span class="text-xs font-bold text-gray-500">${t('payTargetAmount')}</span>
            <span class="font-black text-2xl text-primary font-mono">₩${Number(amount).toLocaleString()}${t('wonUnit')}</span>
          </div>

          <div class="space-y-2.5">
            <!-- 1. Credit Card (Danal) -->
            <button onclick="window.__processDirectPayment('${tierId}', ${amount}, 'danal_card', '${itemId || ''}')" class="w-full p-4 bg-gradient-to-r from-blue-50/80 to-indigo-50/80 hover:from-blue-100 hover:to-indigo-100 border border-blue-200/90 rounded-2xl flex items-center justify-between transition-all text-left group shadow-xs">
              <div class="flex items-center gap-3">
                <span class="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center font-bold shadow-sm">
                  <span class="material-symbols-outlined text-xl">credit_card</span>
                </span>
                <div>
                  <div class="flex items-center gap-1.5">
                    <h4 class="font-bold text-sm text-gray-900 group-hover:text-primary transition-colors">${t('creditCardPayTitle')}</h4>
                    <span class="text-[10px] font-bold bg-primary/10 text-primary px-1.5 py-0.2 rounded font-mono">${t('allDomesticCardsBadge')}</span>
                  </div>
                  <p class="text-[11px] text-gray-500">${t('creditCardPaySub')}</p>
                </div>
              </div>
              <span class="material-symbols-outlined text-gray-400 group-hover:text-primary transition-colors">chevron_right</span>
            </button>
          </div>
        </div>

        <div class="p-4 bg-gray-50 border-t border-gray-100 text-center">
          <button onclick="window.__closeDirectPayModal()" class="text-xs font-bold text-gray-500 hover:text-gray-800">
            ${t('cancelPaymentBtn')}
          </button>
        </div>
      </div>
    </div>`;

  const existing = document.getElementById('direct-pay-modal');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

// Show Purchase Success Modal
export function showPurchaseSuccessModal(purchasedItem, earnedTickets, totalTickets, newPoints) {
  const modalHtml = `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/80 backdrop-blur-md animate-in fade-in" id="purchase-success-modal">
      <div class="relative z-10 text-center text-white max-w-md w-full animate-in zoom-in-95">
        <div class="bg-white text-gray-900 rounded-3xl p-6 shadow-2xl border-2 border-amber-400 max-h-[90vh] overflow-y-auto custom-scrollbar">
          <!-- Header -->
          <div class="text-center mb-4">
            <span class="text-[10px] font-black uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500 text-white shadow-sm">
              ${t('purchaseDoneBadge')}
            </span>
            <h2 class="text-xl font-black text-gray-900 mt-2">${t('purchaseDoneTitle')}</h2>
          </div>

          <!-- Purchased Item Card -->
          <div class="bg-gradient-to-b from-slate-50 to-slate-100 border border-slate-200 rounded-2xl p-4 text-center mb-4 shadow-sm relative overflow-hidden">
            <div class="w-24 h-24 mx-auto mb-3 relative flex items-center justify-center bg-white rounded-xl p-2 border border-slate-200 shadow-xs">
              <img src="${purchasedItem.imageUrl || purchasedItem.image || 'assets/products/phonestand_metal.jpg'}" class="w-full h-full object-contain" alt="${locItemName(purchasedItem)}">
            </div>
            <h3 class="font-extrabold text-base text-gray-900 mb-1 leading-snug">${locItemName(purchasedItem)}</h3>
            <div class="flex items-center justify-center gap-2 text-xs">
              <span class="text-gray-500">${t('paidAmountLabel')}: <strong class="text-gray-900">₩${(purchasedItem.retailPrice || 0).toLocaleString()}${t('wonUnit')}</strong></span>
              <span class="text-emerald-700 font-bold bg-emerald-100 px-2 py-0.5 rounded-md">${t('storedInVaultBadge')}</span>
            </div>
          </div>

          <!-- Bonus Golden Raffle Tickets Earned -->
          <div class="bg-gradient-to-r from-amber-500 via-yellow-500 to-amber-600 text-amber-950 rounded-2xl p-4 mb-5 shadow-lg border border-amber-300 text-left">
            <div class="flex items-center justify-between mb-1.5">
              <div class="flex items-center gap-1.5 font-black text-sm">
                <span class="material-symbols-outlined text-lg">confirmation_number</span>
                <span>${t('bonusTicketsGranted', { n: earnedTickets })}</span>
              </div>
              <span class="text-xs font-black bg-amber-950 text-amber-300 px-2.5 py-0.5 rounded-full">
                ${t('totalOwnedTickets', { n: totalTickets })}
              </span>
            </div>
            <p class="text-[11px] text-amber-950/80 leading-relaxed">
              ${t('bonusTicketsUseDesc')}
            </p>
          </div>

          <!-- Action Buttons -->
          <div class="space-y-2">
            <button onclick="window.__closeSuccessModal(); window.location.hash='#'; window.scrollTo({top: 400, behavior: 'smooth'});" class="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-slate-950 font-black rounded-2xl shadow-md transition-all flex items-center justify-center gap-2 text-sm">
              <span class="material-symbols-outlined text-lg">military_tech</span>
              <span>${t('goToRaffleBtn')}</span>
            </button>
            
            <button onclick="window.__closeSuccessModal(); window.location.hash='#profile';" class="w-full py-3 bg-slate-900 text-white font-extrabold rounded-2xl hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 text-xs">
              <span class="material-symbols-outlined text-base">local_shipping</span>
              <span>${t('goToVaultBtn')}</span>
            </button>

            <button onclick="window.__closeSuccessModal()" class="w-full py-2.5 bg-gray-100 text-gray-600 font-semibold rounded-xl text-xs hover:bg-gray-200 transition-colors">
              ${t('continueShoppingBtn')}
            </button>
          </div>
        </div>
      </div>
    </div>`;

  const existing = document.getElementById('purchase-success-modal');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', modalHtml);
}

// Global Handlers
window.__openProductPurchase = (itemId, tierId) => openProductPurchaseModal(itemId, tierId);

window.__startUnboxing = (boxId) => {
  const tiers = getRandomBoxTiers();
  const tier = tiers.find(t => t.id === boxId) || tiers[0];
  const firstItem = (tier.items && tier.items[0]) || null;
  openProductPurchaseModal(firstItem?.id, tier.id);
};

window.__closePurchaseModal = () => {
  const modal = document.getElementById('purchase-confirm-modal');
  if (modal) modal.remove();
};

window.__closeConfirmModal = () => window.__closePurchaseModal();

window.__openDirectPaymentModal = (tierId, amount, itemId) => openDirectPaymentModal(tierId, amount, itemId);
window.__closeDirectPayModal = () => {
  const modal = document.getElementById('direct-pay-modal');
  if (modal) modal.remove();
};

window.__closeSuccessModal = () => {
  const modal = document.getElementById('purchase-success-modal');
  if (modal) modal.remove();
  window.dispatchEvent(new CustomEvent('vaultUpdated'));
  window.dispatchEvent(new CustomEvent('userDataChanged'));
  window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
};

window.__executePurchaseWithPoints = async (itemId, tierId) => {
  if (!requireLogin()) return;
  const confirmModal = document.getElementById('purchase-confirm-modal');
  if (confirmModal) confirmModal.remove();

  try {
    const result = await purchaseFixedPriceProduct(itemId, tierId, 'points');
    const item = result.purchasedItem || result.wonItem;
    const earnedTickets = result.earnedTickets || (item.retailPrice >= 20000 ? 11 : item.retailPrice >= 10000 ? 5 : 2);
    const totalTickets = result.newTickets || getAvailableGoldenTicketsCount();

    showPurchaseSuccessModal(item, earnedTickets, totalTickets, result.newPoints);
  } catch (err) {
    alert(`${t('purchaseFailed')}: ${err.message || ''}`);
  }
};

window.__processDirectPayment = async (tierId, amount, method, itemId, pointsToUse = 0) => {
  if (!requireLogin()) return;
  const tiers = getRandomBoxTiers();
  const tier = tiers.find(b => b.id === tierId);
  const tierName = tier ? tier.name : '상품 구매';

  const modalContainer = document.querySelector('#direct-pay-modal .space-y-2\\.5') || document.querySelector('#purchase-confirm-modal .space-y-2');
  const originalHtml = modalContainer ? modalContainer.innerHTML : '';

  const showLoading = (label) => {
    if (modalContainer) {
      modalContainer.innerHTML = `
        <div class="p-6 text-center space-y-3">
          <div class="w-10 h-10 rounded-full border-4 border-primary border-t-transparent animate-spin mx-auto"></div>
          <div>
            <h4 class="font-extrabold text-sm text-gray-900">${label}</h4>
            <p class="text-xs text-gray-500 mt-1">${t('processing')}</p>
          </div>
        </div>
      `;
    }
  };

  const restoreModal = () => {
    if (modalContainer && originalHtml) {
      modalContainer.innerHTML = originalHtml;
    }
  };

  if (method === 'danal_card') {
    showLoading(t('connectingCardPay'));
    try {
      await requestDanalCardPayment({
        amount: Number(amount),
        pointsToUse: Math.max(0, Math.floor(Number(pointsToUse) || 0)),
        itemName: tierName,
        productId: tierId,
        metadata: { itemId }
      });
    } catch (err) {
      console.error('[CardPayment] Error:', err);
      restoreModal();
      alert(`${t('cardPayFailed')}: ${err.message || err}`);
    }
    return;
  }

  if (method === 'danal_phone') {
    showLoading('휴대폰 소액결제 연결 중');
    try {
      await requestDanalPhonePayment({
        amount: Number(amount),
        itemName: tierName,
        productId: tierId,
        metadata: { itemId }
      });
    } catch (err) {
      console.error('[PhonePayment] Error:', err);
      restoreModal();
      alert(`휴대폰 결제 준비 실패: ${err.message || err}`);
    }
    return;
  }
};

// Legacy alias handlers for profile/vault
window.__quickConvertPoints = async (vaultId) => {
  if (!requireLogin()) return;
  try {
    const res = await convertVaultItemToPointsServer(vaultId);
    alert(`🎉 [${res.item?.title || res.item?.name || '상품'}] 상품이 ₩${res.addedPoints.toLocaleString()}P 로 즉시 전환되었습니다!\n현재 보유 포인트: ₩${res.newPoints.toLocaleString()}P`);

    window.__closeSuccessModal();
    window.location.hash = '#profile';
    if (typeof window.__switchProfileTab === 'function') {
      window.__switchProfileTab('vault');
    }
  } catch (err) {
    alert(err.message || '포인트 전환 실패');
  }
};

window.__openVaultItemShipping = (vaultId) => {
  window.__closeSuccessModal();
  window.location.hash = `#profile`;
  if (typeof window.__switchProfileTab === 'function') {
    window.__switchProfileTab('vault');
  }
};

window.__switchModalProduct = (itemId, tierId) => {
  openProductPurchaseModal(itemId, tierId);
};

// ============================================
// Popbill Automatic Bank Transfer Modal
// ============================================
let bankTransferAutoTimer = null;

function stopBankTransferTimer() {
  if (bankTransferAutoTimer) {
    clearInterval(bankTransferAutoTimer);
    bankTransferAutoTimer = null;
  }
}

window.__closeBankTransferModal = () => {
  stopBankTransferTimer();
  const modal = document.getElementById('bank-transfer-modal');
  if (modal) modal.remove();
};

window.__copyBankText = (text, label = '') => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(String(text)).then(() => {
      const toast = document.getElementById('bank-copy-toast');
      if (toast) {
        toast.textContent = `✅ ${label || text} 복사 완료!`;
        toast.classList.remove('hidden');
        setTimeout(() => toast.classList.add('hidden'), 1800);
      }
    }).catch(() => {});
  }
};

window.__verifyBankTransfer = async (orderId, isAuto = false) => {
  const btn = document.getElementById('bank-verify-btn');
  const statusEl = document.getElementById('bank-verify-status');
  if (!isAuto && btn) {
    btn.disabled = true;
    btn.innerHTML = `<span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>입금 내역 확인 중... (최대 10초)</span>`;
  }
  try {
    const res = await verifyBankTransferOrderServer(orderId);
    if (res && res.matched) {
      window.__closeBankTransferModal();
      const item = res.item || { title: '구매 상품', name: '구매 상품', retailPrice: 5000, imageUrl: 'assets/products/phonestand_metal.jpg' };
      const earned = res.earnedTickets || 2;
      const totalTickets = res.newTickets ?? getAvailableGoldenTicketsCount();
      showPurchaseSuccessModal(item, earned, totalTickets, res.newPoints);
      return;
    }
    if (!isAuto && statusEl) {
      statusEl.textContent = res?.message || '아직 입금이 확인되지 않았습니다. 입금 후 10~30초 뒤 다시 눌러주세요.';
      statusEl.className = 'text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-center';
    }
  } catch (err) {
    if (!isAuto && statusEl) {
      statusEl.textContent = err?.message || '입금 확인 중 오류가 발생했습니다.';
      statusEl.className = 'text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5 text-center';
    }
  } finally {
    if (!isAuto && btn) {
      btn.disabled = false;
      btn.innerHTML = `<span class="material-symbols-outlined text-lg">check_circle</span><span>입금 완료 확인하기</span>`;
    }
  }
};

window.__openBankTransferCheckout = async (tierId, itemId, pointsToUse = 0) => {
  if (!requireLogin()) return;
  const confirmModal = document.getElementById('purchase-confirm-modal');
  if (confirmModal) confirmModal.remove();

  // Show loading shell immediately
  const existing = document.getElementById('bank-transfer-modal');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', `
    <div class="fixed inset-0 z-[110] flex items-center justify-center p-4 modal-backdrop" id="bank-transfer-modal">
      <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 text-center">
        <div class="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p class="font-bold text-sm text-gray-800">입금 전용 계좌 정보를 준비하고 있습니다...</p>
      </div>
    </div>
  `);

  try {
    const order = await createBankTransferOrderServer({
      orderType: 'product',
      tierId,
      itemId,
      pointsToUse: Number(pointsToUse) || 0,
    });

    const lang = getCurrentLanguage();
    const isTh = lang === 'th';
    const isEn = lang !== 'ko' && lang !== 'th';
    const titleTxt = isTh ? 'โอนเงินธนาคาร (ตรวจสอบอัตโนมัติ)' : isEn ? 'Bank Transfer (Auto-Confirm)' : '계좌이체 (자동 입금확인)';
    const subTxt = isTh ? 'โอนเงินตามข้อมูลด้านล่างแล้วกดยืนยัน' : isEn ? 'Transfer the exact amount with the code below' : '아래 계좌로 입금하시면 자동으로 상품+응모권이 지급됩니다';
    const codeWarnTxt = isTh
      ? '⚠️ กรุณาระบุรหัสนี้ในช่องชื่อผู้โอน (Memo/Sender) เพื่อยืนยันอัตโนมัติ!'
      : isEn
      ? '⚠️ Please enter this exact code as the Sender Name / Memo!'
      : '⚠️ 보내는 분(입금자명)에 아래 코드를 꼭 적어주셔야 자동 확인됩니다!';

    const modalEl = document.getElementById('bank-transfer-modal');
    if (!modalEl) return;
    modalEl.innerHTML = `
      <div class="bg-white w-full max-w-md max-h-[92dvh] rounded-3xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95">
        <div class="px-5 py-4 bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex justify-between items-center shrink-0">
          <div>
            <div class="flex items-center gap-1.5">
              <span class="text-[10px] font-black bg-white/20 px-2 py-0.5 rounded-full">POPBILL AUTO</span>
              ${order.isTest ? '<span class="text-[10px] font-black bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full">TEST MODE</span>' : ''}
            </div>
            <h3 class="text-base font-black mt-1">${titleTxt}</h3>
            <p class="text-[11px] text-emerald-100">${subTxt}</p>
          </div>
          <button onclick="window.__closeBankTransferModal()" class="w-8 h-8 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div class="p-5 space-y-3.5 overflow-y-auto flex-1">
          <div id="bank-copy-toast" class="hidden text-center text-xs font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl py-1.5"></div>

          <!-- Bank Account Card -->
          <div class="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5 text-xs">
            <div class="flex justify-between items-center">
              <span class="text-gray-500 font-semibold">은행 / 예금주</span>
              <span class="font-black text-gray-900">${order.bank.bankName} · ${order.bank.accountHolder}</span>
            </div>
            <div class="flex justify-between items-center gap-2 pt-2 border-t border-slate-200">
              <div>
                <span class="text-[10px] text-gray-400 block">입금 계좌번호</span>
                <span class="font-mono font-black text-base text-gray-900">${order.bank.accountNumber}</span>
              </div>
              <button type="button" onclick="window.__copyBankText('${order.bank.accountNumberRaw}', '계좌번호')" class="px-3 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-xl text-[11px] cursor-pointer active:scale-95">
                복사
              </button>
            </div>
            <div class="flex justify-between items-center gap-2 pt-2 border-t border-slate-200">
              <div>
                <span class="text-[10px] text-gray-400 block">정확한 입금액 ${order.pointsToUse > 0 ? `(${order.pointsToUse.toLocaleString()}P 할인 적용)` : ''}</span>
                <span class="font-mono font-black text-lg text-emerald-700">₩${Number(order.amount).toLocaleString()}원</span>
              </div>
              <button type="button" onclick="window.__copyBankText('${order.amount}', '입금액')" class="px-3 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-900 font-bold rounded-xl text-[11px] cursor-pointer active:scale-95">
                복사
              </button>
            </div>
          </div>

          <!-- Depositor Name Code (CRITICAL FOR AUTO MATCH) -->
          <div class="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 space-y-2">
            <p class="text-[11px] font-extrabold text-amber-950 leading-snug">${codeWarnTxt}</p>
            <div class="flex items-center justify-between bg-white border border-amber-300 rounded-xl px-3.5 py-2.5">
              <div>
                <span class="text-[10px] text-amber-700 font-bold block">입금자명 코드</span>
                <span class="font-mono font-black text-xl text-slate-900 tracking-wider">${order.depositorCode}</span>
              </div>
              <button type="button" onclick="window.__copyBankText('${order.depositorCode}', '입금자명 코드')" class="px-3.5 py-2 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-xl text-xs cursor-pointer active:scale-95">
                코드 복사
              </button>
            </div>
          </div>

          <div id="bank-verify-status" class="text-[11px] text-gray-500 text-center">
            입금 완료 후 아래 버튼을 누르시면 즉시 확인됩니다 (15초마다 자동 확인 중)
          </div>
        </div>

        <div class="px-5 py-3.5 bg-white border-t border-slate-100 shrink-0 space-y-2">
          <button id="bank-verify-btn" type="button" onclick="window.__verifyBankTransfer('${order.orderId}', false)" class="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-2xl shadow-lg active:scale-95 transition-all flex items-center justify-center gap-2 text-sm cursor-pointer">
            <span class="material-symbols-outlined text-lg">check_circle</span>
            <span>입금 완료 확인하기</span>
          </button>
          <button type="button" onclick="window.__closeBankTransferModal()" class="w-full py-2 text-xs font-bold text-gray-400 hover:text-gray-600 cursor-pointer">
            닫기 (입금 후 나중에 자동 지급됩니다)
          </button>
        </div>
      </div>
    `;

    // Start gentle 15-second auto-polling while modal is open
    stopBankTransferTimer();
    bankTransferAutoTimer = setInterval(() => {
      if (!document.getElementById('bank-transfer-modal')) {
        stopBankTransferTimer();
        return;
      }
      window.__verifyBankTransfer(order.orderId, true);
    }, 15000);
  } catch (err) {
    window.__closeBankTransferModal();
    alert(`계좌이체 주문 생성 오류: ${err?.message || err}`);
  }
};

// Legacy compatibility export for app.js and router
export async function executeUnboxingAnimation(tierOrItemId, paymentMethod = 'points', explicitItemId = '', paymentKey = '') {
  const all = getAllStoreProducts();
  const product =
    (explicitItemId && all.find(p => p.id === explicitItemId)) ||
    all.find(p => p.id === tierOrItemId) ||
    all.find(p => p.tierId === tierOrItemId) ||
    all[0];
  if (!product) return;

  if (paymentMethod === 'danal' || paymentMethod === 'danal_phone') {
    try {
      const res = await purchaseProductServer({
        tierId: product.tierId || 'box_basic',
        itemId: product.id,
        item: product,
        payMethod: paymentMethod,
        paymentKey
      });
      const item = res.purchasedItem || res.item || product;
      const earnedTickets = res.earnedTickets || (item.retailPrice >= 20000 ? 11 : item.retailPrice >= 10000 ? 5 : 2);
      const totalTickets = res.newTickets ?? res.newGoldenTickets ?? getAvailableGoldenTicketsCount();
      showPurchaseSuccessModal(item, earnedTickets, totalTickets, res.newPoints);
    } catch (err) {
      alert(`구매 처리 오류: ${err.message || err}`);
    }
  } else {
    openProductPurchaseModal(product.id, product.tierId);
  }
}
