// ============================================
// LuckyPick - History Page (마감 상품 기록)
// Reads from Firestore closed_products and Closed Super Raffles
// ============================================
import { t } from '../i18n.js';
import { getClosedProducts, getAllShippingInfos } from '../services/firestore.js';
import { getSuperRaffles } from '../services/randombox.js';

function renderParticipantsModal(product) {
  return `
    <div class="fixed inset-0 bg-on-surface/40 backdrop-blur-sm z-[100] flex items-center justify-center p-2.5 sm:p-4" id="history-modal" onclick="if(event.target===this)window.__closeHistoryModal()">
      <div class="bg-surface-container-lowest w-full max-w-lg rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85dvh] transform transition-all duration-300 scale-100 opacity-100">
        <div class="px-4 py-3 border-b border-outline-variant/30 flex justify-between items-center bg-surface-bright shrink-0">
          <div class="min-w-0 pr-2">
            <h2 class="font-bold text-base text-gray-900">${t('participantsList')}</h2>
            <p class="text-[11px] text-on-surface-variant truncate">${product.title}</p>
          </div>
          <button class="w-8 h-8 rounded-full hover:bg-surface-variant/30 flex items-center justify-center shrink-0" onclick="window.__closeHistoryModal()">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>
        <div class="overflow-y-auto p-3 space-y-1.5">
          ${(product.participants || []).map((p, i) => {
            const gradients = ['from-primary/20 to-surface-variant text-primary', 'from-secondary/20 to-surface-variant text-secondary', 'from-tertiary/20 to-surface-variant text-tertiary'];
            const gradient = gradients[i % 3];
            return `
              <div class="flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-surface-container-low transition-colors group">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-8 h-8 rounded-full bg-gradient-to-br ${gradient} border border-outline-variant/30 flex items-center justify-center text-xs font-bold shrink-0">${p.initial || 'U'}</div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5">
                      <p class="text-xs font-bold text-gray-900 truncate">${p.name}</p>
                      ${p.groupNumber ? `<span class="text-[9px] font-bold bg-slate-100 text-slate-700 px-1.5 py-0.2 rounded shrink-0">그룹 ${p.groupNumber}</span>` : ''}
                    </div>
                    <p class="text-[10px] text-on-surface-variant font-mono truncate">${p.email}</p>
                  </div>
                </div>
                <div class="text-right shrink-0 ml-2">
                  <span class="font-mono text-[11px] font-bold text-primary">${p.ticketNumber || ''}</span>
                </div>
              </div>`;
          }).join('')}
        </div>
        <div class="px-4 py-2.5 bg-surface-bright border-t border-outline-variant/30 text-center shrink-0">
          <button class="w-full py-2.5 bg-primary text-on-primary rounded-xl font-bold text-xs transition-transform active:scale-95 shadow-sm" onclick="window.__closeHistoryModal()">${t('close')}</button>
        </div>
      </div>
    </div>`;
}

function renderWinnersModal(product, winners, shippingInfos) {
  return `
    <div class="fixed inset-0 bg-on-surface/40 backdrop-blur-sm z-[100] flex items-center justify-center p-2.5 sm:p-4" id="history-modal" onclick="if(event.target===this)window.__closeHistoryModal()">
      <div class="bg-white w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden flex flex-col max-h-[85dvh] transform transition-all duration-300 scale-100 opacity-100">
        <div class="px-4 py-3 border-b border-outline-variant/30 flex justify-between items-center bg-surface-bright shrink-0">
          <div class="flex items-center gap-2.5 min-w-0">
            <div class="w-8 h-8 rounded-full bg-tertiary/10 flex items-center justify-center shrink-0">
              <span class="material-symbols-outlined text-tertiary text-lg">emoji_events</span>
            </div>
            <div class="min-w-0">
              <h2 class="font-bold text-sm sm:text-base text-on-surface truncate">${t('winnersListLabel')} (${winners.length}${t('personUnit')})</h2>
              <p class="text-[11px] text-on-surface-variant truncate">${product.title}</p>
            </div>
          </div>
          <button class="w-8 h-8 rounded-full hover:bg-surface-variant/30 flex items-center justify-center text-on-surface-variant shrink-0" onclick="window.__closeHistoryModal()">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div class="p-3 bg-surface-container-low/40 border-b border-outline-variant/20 shrink-0">
          <input type="text" id="winner-search-input" placeholder="${t('winnerSearchPlaceholder')}" class="w-full bg-white border border-outline-variant/40 rounded-xl px-3 py-2 text-xs outline-none focus:border-primary focus:ring-2 focus:ring-primary/20" oninput="window.__filterWinners()">
        </div>

        <div class="overflow-y-auto p-3 space-y-2 flex-1" id="winner-modal-list">
          ${winners.map(w => {
            const hasShipping = shippingInfos.some(s => s.productId === product.id && s.winnerUid === w.uid);
            return `
              <div class="flex items-center justify-between px-3 py-2 rounded-xl border border-outline-variant/30 bg-surface-bright hover:border-primary/40 transition-colors group winner-item" data-search="${w.groupNumber} ${w.name} ${w.ticketNumber} ${w.email}">
                <div class="flex items-center gap-2.5 min-w-0">
                  <div class="w-8 h-8 rounded-full bg-tertiary-container/30 text-tertiary flex items-center justify-center font-bold text-[11px] shrink-0">
                    G${w.groupNumber}
                  </div>
                  <div class="min-w-0">
                    <div class="flex items-center gap-1.5 flex-wrap">
                      <p class="font-bold text-xs text-on-surface truncate">${w.name}</p>
                      <span class="text-[9px] font-bold px-1.5 py-0.5 rounded-full ${hasShipping ? 'bg-tertiary-container/20 text-tertiary' : 'bg-surface-variant text-on-surface-variant'}">
                        ${hasShipping ? t('shippedComplete') : t('shippingNotSubmitted')}
                      </span>
                    </div>
                    <p class="text-[10px] text-on-surface-variant font-mono truncate">${w.email}</p>
                  </div>
                </div>
                <div class="text-right shrink-0 ml-2">
                  <span class="font-timer-numeric font-bold text-primary text-xs">${w.ticketNumber || ''}</span>
                  <span class="block text-[9px] text-on-surface-variant font-semibold">${t('groupLabel')} ${w.groupNumber} ${t('winnerBadge')}</span>
                </div>
              </div>`;
          }).join('')}
        </div>

        <div class="px-4 py-2.5 bg-surface-bright border-t border-outline-variant/30 text-center shrink-0">
          <button class="w-full py-2.5 bg-primary text-on-primary rounded-xl font-bold text-xs transition-transform active:scale-95 shadow-sm" onclick="window.__closeHistoryModal()">${t('close')}</button>
        </div>
      </div>
    </div>`;
}

function renderHistoryCard(product, shippingInfos = []) {
  const shipInfo = shippingInfos.find(s => s.productId === product.id);
  let statusBadge = `<span class="px-3 py-1 rounded-full bg-outline text-white font-label-caps text-label-caps">${t('closed')}</span>`;
  
  if (product.isSuperRaffle) {
    statusBadge = `<span class="px-3 py-1 rounded-full bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black text-[10px] uppercase shadow-xs">${t('specialRaffleClosedBadge')}</span>`;
  } else if (shipInfo) {
    if (shipInfo.status === 'shipped') {
      statusBadge = `<span class="px-3 py-1 rounded-full bg-secondary text-on-secondary font-label-caps text-label-caps">${t('shippedComplete')}</span>`;
    } else {
      statusBadge = `<span class="px-3 py-1 rounded-full bg-primary text-on-primary font-label-caps text-label-caps">${t('shippingPending')}</span>`;
    }
  } else {
    statusBadge = `<span class="px-3 py-1 rounded-full bg-outline text-white font-label-caps text-label-caps">${t('shippingNotSubmitted')}</span>`;
  }

  const winners = product.winners && product.winners.length > 0
    ? product.winners
    : (product.winner && product.winner.uid ? [{ ...product.winner, groupNumber: 1, ticketNumber: product.ticketNumber }] : []);
  
  const isMultiWinner = winners.length > 1;
  const refundedCount = product.refundCount || product.refundedParticipants?.length || 0;

  return `
    <div class="bg-surface-container-lowest border border-outline-variant/30 rounded-2xl overflow-hidden shadow-sm flex flex-col group transition-all duration-200 hover:shadow-md hover:border-primary/20 p-3.5 space-y-2.5">
      <!-- Option A Horizontal Header (Thumbnail Left + Info Right) -->
      <div class="flex items-center gap-3">
        <div class="relative w-20 h-20 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 shrink-0">
          <img src="${product.imageUrl}" alt="${product.title}" class="w-full h-full object-contain bg-white p-1">
        </div>
        <div class="min-w-0 flex-1 space-y-1">
          <div class="flex items-center gap-1.5 flex-wrap">
            ${statusBadge}
            <span class="font-mono text-[10px] font-bold text-amber-700 bg-amber-50 border border-amber-200 px-2 py-0.5 rounded-full">
              ${isMultiWinner ? `${t('groupLabel')} 1~${winners.length} (${winners.length}${t('personUnit')})` : (winners[0]?.ticketNumber || product.ticketNumber || '#---')}
            </span>
          </div>
          <h3 class="text-sm sm:text-base font-extrabold text-gray-900 leading-tight line-clamp-2">${product.title}</h3>
          ${product.retailPrice ? `<p class="text-[11px] text-gray-500 font-mono">${t('retailPriceLabel')}: ₩${product.retailPrice.toLocaleString()}${t('wonUnit')}</p>` : ''}
        </div>
      </div>

      <div class="flex-grow flex flex-col justify-between space-y-2.5">
        <div>
          ${isMultiWinner ? `
            <!-- Multi-Winner Group Card -->
            <div class="bg-surface-container-low rounded-xl p-2.5 border border-tertiary/20">
              <div class="flex items-center justify-between mb-2">
                <div class="flex items-center gap-1.5">
                  <span class="material-symbols-outlined text-tertiary text-[15px]">emoji_events</span>
                  <span class="text-xs text-on-surface font-bold">${t('winnersListLabel')} (${winners.length}${t('personUnit')})</span>
                </div>
                <button class="text-[11px] text-primary font-bold hover:underline cursor-pointer flex items-center gap-0.5" onclick="window.__showHistoryWinners('${product.id}')">
                  ${t('viewAllInventory')} (${winners.length})
                  <span class="material-symbols-outlined text-[13px]">open_in_new</span>
                </button>
              </div>

              <!-- Scrollable Group Winners List -->
              <div class="space-y-1.5 max-h-32 overflow-y-auto pr-1 custom-scrollbar">
                ${winners.map(w => `
                  <div class="px-2 py-1.5 rounded-lg bg-white border border-outline-variant/30 flex items-center justify-between text-xs">
                    <div class="flex items-center gap-1.5 min-w-0">
                      <span class="text-[9px] font-bold bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded shrink-0">
                        ${t('groupLabel')} ${w.groupNumber}
                      </span>
                      <div class="min-w-0">
                        <p class="font-bold text-[11px] text-gray-900 truncate">${w.name}</p>
                        <p class="text-[10px] text-gray-400 font-mono truncate">${w.email}</p>
                      </div>
                    </div>
                    <span class="font-mono text-[11px] font-bold text-primary shrink-0 ml-2">${w.ticketNumber || ''}</span>
                  </div>
                `).join('')}
              </div>
            </div>
          ` : winners.length === 1 ? `
            <!-- Single Winner View -->
            <div class="bg-amber-50 border border-amber-200/80 rounded-xl p-2.5 text-xs">
              <div class="flex items-center justify-between mb-0.5">
                <div class="flex items-center gap-1 font-bold text-amber-950">
                  <span class="material-symbols-outlined text-amber-600 text-sm">emoji_events</span>
                  <span>${t('firstPlaceLabel')}: ${winners[0].name}</span>
                </div>
                <span class="font-mono font-bold text-primary text-[11px]">${winners[0].ticketNumber || ''}</span>
              </div>
              <p class="text-[10px] text-amber-800 font-mono">${winners[0].email || ''}</p>
            </div>
          ` : `
            <div class="bg-slate-50 rounded-xl p-2.5 text-xs text-slate-500">
              ${t('checkingWinners')}
            </div>
          `}

          ${refundedCount > 0 ? `
            <!-- Refunded Group Participants Notice -->
            <div class="mt-2 px-2.5 py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-between text-[11px]">
              <span class="text-amber-900 font-semibold flex items-center gap-1">
                <span class="material-symbols-outlined text-sm text-amber-600">undo</span>
                ${t('incompleteGroupLabel', { n: refundedCount })}
              </span>
              <span class="font-bold text-amber-800">${t('autoTicketRefund')}</span>
            </div>
          ` : ''}
        </div>

        <div class="flex items-center justify-between pt-2 border-t border-slate-100">
          <div class="flex items-center gap-1 text-gray-500 text-[11px]">
            <span class="material-symbols-outlined text-sm">groups</span>
            <span class="font-bold">${t('joinedCountLabel', { n: (product.totalParticipants || 0).toLocaleString() })}</span>
          </div>
          <button class="flex items-center gap-0.5 text-primary font-bold text-[11px] hover:underline cursor-pointer" onclick="window.__showHistoryParticipants('${product.id}')">
            <span>${t('participantsOrderBtn')}</span>
            <span class="material-symbols-outlined text-sm">arrow_forward</span>
          </button>
        </div>
      </div>
    </div>`;
}

export function render() {
  const firestoreClosedProducts = getClosedProducts() || [];
  const shippingInfos = getAllShippingInfos() || [];

  // Convert closed super raffles into history product items
  const closedRaffles = getSuperRaffles()
    .filter(r => r.status === 'closed')
    .map(r => {
      const entries = r.entries || [];
      const participants = entries.map(e => ({
        name: e.userName,
        email: e.userEmail,
        initial: (e.userName || 'U').charAt(0),
        ticketNumber: e.ticketNumber,
        groupNumber: Math.floor((e.slotIndex - 1) / (r.unitSize || 200)) + 1
      }));

      const winners = (r.winners || []).map(w => ({
        uid: w.winner?.userId || '',
        name: w.winner?.userName || '당첨자',
        email: w.winner?.userEmail || '',
        ticketNumber: w.winner?.ticketNumber || '',
        groupNumber: w.groupNumber
      }));

      return {
        id: r.id,
        title: r.title,
        imageUrl: r.imageUrl,
        retailPrice: r.retailPrice,
        totalParticipants: Math.max(Number(r.currentParticipants) || 0, entries.length),
        closedAt: r.closedAt || Date.now(),
        winners: winners,
        winner: winners[0] || null,
        ticketNumber: winners[0]?.ticketNumber || '',
        participants: participants,
        isSuperRaffle: true,
        refundCount: r.refundCount || 0,
        unitSize: r.unitSize || 200
      };
    });

  // Merge closed raffles with firestore closed products, keep ONLY items with at least 1 real winner (exclude #NONE / #--- / 0 participants)
  const hasRealWinner = (p) => {
    const validList = (Array.isArray(p.winners) ? p.winners : []).filter(w =>
      w && (w.uid || w.userId) && w.ticketNumber && w.ticketNumber !== '#NONE' && w.ticketNumber !== '#---'
    );
    if (validList.length > 0) return true;
    const w = p.winner;
    const tn = w?.ticketNumber || p.ticketNumber || '';
    return Boolean(w && (w.uid || w.userId) && tn && tn !== '#NONE' && tn !== '#---');
  };

  const products = [...closedRaffles, ...firestoreClosedProducts]
    .filter(hasRealWinner)
    .sort((a, b) => (b.closedAt || 0) - (a.closedAt || 0));

  const html = `
    <main class="pt-4 sm:pt-6 pb-24 max-w-[1200px] mx-auto px-container-margin page-enter">
      <div class="mb-4">
        <h1 class="font-black text-xl sm:text-2xl text-on-surface mb-0.5">${t('historyTitle')}</h1>
        <p class="text-xs sm:text-sm text-on-surface-variant">${t('historySubtitle')}</p>
      </div>
      ${products.length === 0 ? `
        <div class="rounded-2xl p-5 sm:p-6 text-center bg-gradient-to-b from-slate-900 to-indigo-950 text-white border border-amber-400/40 shadow-lg space-y-3.5 max-w-xl mx-auto">
          <div class="w-12 h-12 rounded-2xl bg-amber-400/20 border border-amber-400/40 text-amber-300 flex items-center justify-center mx-auto">
            <span class="material-symbols-outlined text-2xl">emoji_events</span>
          </div>
          <div class="space-y-1">
            <span class="inline-block text-[10px] font-black bg-amber-400 text-slate-950 px-2.5 py-0.5 rounded-full uppercase tracking-wider">OPENING FIRST DRAW</span>
            <h3 class="text-base sm:text-lg font-black text-white">첫 번째 공식 당첨자 발표 예정!</h3>
            <p class="text-xs text-slate-300 leading-relaxed">
              현재 진행 중인 오픈 첫 회차 스페셜 경품 추첨이 마감되면,<br class="hidden sm:inline">
              모든 1등 당첨자와 공정 추첨 순번이 이곳에 100% 투명하게 공개됩니다.
            </p>
          </div>
          <div class="grid grid-cols-3 gap-1.5 text-[10px] font-bold text-slate-200 pt-1">
            <div class="bg-white/10 border border-white/10 rounded-xl p-2">① 선착순 순번 공개</div>
            <div class="bg-white/10 border border-white/10 rounded-xl p-2">② 미달 시 100% 반환</div>
            <div class="bg-white/10 border border-white/10 rounded-xl p-2">③ 에스크로 정식 가입</div>
          </div>
          <button onclick="window.location.hash='#home'" class="w-full py-3 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black rounded-xl text-xs sm:text-sm shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer">
            <span class="material-symbols-outlined text-base">confirmation_number</span>
            <span>지금 진행 중인 경품 응모하러 가기</span>
          </button>
        </div>
      ` : `
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
          ${products.map(p => renderHistoryCard(p, shippingInfos)).join('')}
        </div>
      `}
    </main>
    <div id="history-modal-container"></div>`;

  window.__showHistoryParticipants = (productId) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    document.getElementById('history-modal-container').innerHTML = renderParticipantsModal(product);
  };

  window.__showHistoryWinners = (productId) => {
    const product = products.find((p) => p.id === productId);
    if (!product) return;
    const winners = product.winners || [];
    document.getElementById('history-modal-container').innerHTML = renderWinnersModal(product, winners, shippingInfos);
  };

  window.__filterWinners = () => {
    const input = document.getElementById('winner-search-input');
    const term = (input?.value || '').toLowerCase().trim();
    const items = document.querySelectorAll('.winner-item');
    items.forEach(el => {
      const data = el.getAttribute('data-search') || '';
      if (!term || data.toLowerCase().includes(term)) {
        el.style.display = 'flex';
      } else {
        el.style.display = 'none';
      }
    });
  };

  window.__closeHistoryModal = () => {
    document.getElementById('history-modal-container').innerHTML = '';
  };

  return html;
}

export function cleanup() {
  delete window.__showHistoryParticipants;
  delete window.__showHistoryWinners;
  delete window.__filterWinners;
  delete window.__closeHistoryModal;
}

