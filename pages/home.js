// ============================================
// LuckyPick - Home Page (Fixed-Price Product Commerce & Multi-Group Golden Raffle Showcase)
// ============================================
import { t, getCurrentLanguage, translateProductName, translateRaffleTitle } from '../i18n.js';
import { 
  getRandomBoxTiers, 
  getAllStoreProducts,
  getSuperRaffles, 
  LIVE_WINNING_FEED, 
  getUserPoints, 
  getAvailableGoldenTicketsCount, 
  getDailyRaffleStats,
  applyGoldenTicketsToRaffle,
  getRaffleGroupData,
  fetchRaffleEntries,
  cancelGoldenTicketApplication,
  checkAndResolveRaffleExpirations
} from '../services/randombox.js';
import { openProductPurchaseModal } from '../services/unboxing-modal.js';
import { isSuperRafflesLoaded } from '../services/firestore.js';
import { isLoggedIn, requireLogin, getCurrentAuthUser } from '../services/auth.js';

let countdownIntervals = [];

function clearTimers() {
  countdownIntervals.forEach((id) => clearInterval(id));
  countdownIntervals = [];
}

const DAY_UNITS = {
  ko: '일',
  en: 'd',
  ja: '日',
  zh: '天',
  vi: 'ngày',
  th: 'วัน',
  id: 'h',
};

const PROMO_COPY = {
  ko: {
    badge: '선착순 300명 한정 이벤트',
    h1Line1: '가입 즉시 <span class="text-white">4,000원 쇼핑 지원금!</span>',
    h1Line2: '1,000원 구매 시 에어팟 응모권 2장!',
    b1: '<strong>5,000원 정품(거치대·텀블러)</strong> ➔ 지원금 적용 <strong class="text-amber-300">단 1,000원</strong> 구매!',
    b2: '구매 즉시 <strong class="text-amber-300">에어팟·아이폰·명품 응모권 2장</strong> 무료 증정',
    b3: '배송 전 단순변심 시 <strong>스토어 적립금(60%) 전환 가능</strong> <span class="text-amber-300 font-bold">(증정된 응모권 그대로 유지!)</span>',
    ctaHeader: '🎁 3초 간편 가입하고 4,000원 쇼핑 지원금 받기',
    altCta: '이메일 · Google',
    stickyBadge: '🎁 선착순 300명 한정',
    stickyText: '4,000원 쇼핑 지원금 + 에어팟 응모권 2장',
    stickyBtn: '3초 받기',
    loggedIn1000Btn: '🎁 내 4,000원 쓰고 단 1,000원에 구매 (응모권 2장)',
    loggedInStickyBadge: '🎁 4,000원 지원금 보유 중!',
    loggedInStickyText: '단 1,000원에 구매하고 에어팟 응모권 2장 받기',
    loggedInStickyBtn: '1,000원 구매',
  },
  th: {
    badge: 'จำกัด 300 คนแรกเท่านั้น!',
    h1Line1: 'สมัครปุ๊บ <span class="text-white">รับฟรี 4,000 วอน!</span>',
    h1Line2: 'ช้อป 1,000 วอน รับสิทธิ์ลุ้น AirPods 2 ใบ!',
    b1: '<strong>สินค้าของแท้ 5,000 วอน (แท่นวางมือถือ·แก้วเก็บความเย็น)</strong> ➔ ใช้ส่วนลดจ่ายแค่ <strong class="text-amber-300">1,000 วอน!</strong>',
    b2: 'ช้อปปุ๊บ รับฟรี <strong class="text-amber-300">สิทธิ์ลุ้น AirPods · iPhone · แบรนด์เนม 2 ใบ</strong>',
    b3: 'เปลี่ยนใจก่อนจัดส่ง <strong>แลกเป็นพอยต์คืน 60% ได้</strong> <span class="text-amber-300 font-bold">(สิทธิ์ลุ้นยังคงอยู่ครบ!)</span>',
    ctaHeader: '🎁 สมัครง่ายใน 3 วิ รับฟรีทันที 4,000 วอน',
    altCta: 'อีเมล · Google',
    stickyBadge: '🎁 จำกัด 300 คนแรก',
    stickyText: 'รับฟรี 4,000 วอน + สิทธิ์ลุ้น AirPods 2 ใบ',
    stickyBtn: 'รับเลย 3 วิ',
    loggedIn1000Btn: '🎁 ใช้ 4,000 วอน ซื้อแค่ 1,000 วอน (รับตั๋ว 2 ใบ)',
    loggedInStickyBadge: '🎁 คุณมีเครดิต 4,000 วอน!',
    loggedInStickyText: 'จ่ายแค่ 1,000 วอน รับตั๋วลุ้น AirPods 2 ใบ',
    loggedInStickyBtn: 'ซื้อ 1,000 วอน',
  },
  en: {
    badge: 'Limited to First 300 Signups',
    h1Line1: 'Sign Up & <span class="text-white">Get ₩4,000 Free!</span>',
    h1Line2: 'Shop for ₩1,000 & Get 2 AirPods Tickets!',
    b1: '<strong>₩5,000 Genuine Items (Stand · Tumbler)</strong> ➔ Only <strong class="text-amber-300">₩1,000</strong> with credit!',
    b2: 'Instant <strong class="text-amber-300">2 Free Raffle Tickets</strong> for AirPods · iPhone · Luxury Bags',
    b3: 'Convert to <strong>60% Store Credit</strong> before shipping <span class="text-amber-300 font-bold">(Keep all raffle tickets!)</span>',
    ctaHeader: '🎁 3-Sec Signup & Get ₩4,000 Instantly',
    altCta: 'Email · Google',
    stickyBadge: '🎁 First 300 Only',
    stickyText: '₩4,000 Free + 2 AirPods Tickets',
    stickyBtn: 'Claim Now',
    loggedIn1000Btn: '🎁 Use ₩4,000 Credit → Buy for ₩1,000 (2 Tickets)',
    loggedInStickyBadge: '🎁 ₩4,000 Credit Ready!',
    loggedInStickyText: 'Pay only ₩1,000 & get 2 AirPods tickets',
    loggedInStickyBtn: 'Buy ₩1,000',
  },
  vi: {
    badge: 'Giới hạn 300 người đầu tiên',
    h1Line1: 'Đăng ký nhận ngay <span class="text-white">4,000 KRW!</span>',
    h1Line2: 'Mua 1,000 KRW tặng 2 vé trúng AirPods!',
    b1: '<strong>Hàng chính hãng 5,000 KRW</strong> ➔ Giảm còn <strong class="text-amber-300">1,000 KRW</strong>!',
    b2: 'Tặng ngay <strong class="text-amber-300">2 vé bốc thăm AirPods · iPhone · Hàng hiệu</strong>',
    b3: 'Đổi ý trước khi giao? <strong>Hoàn 60% điểm</strong> <span class="text-amber-300 font-bold">(Vẫn giữ nguyên vé!)</span>',
    ctaHeader: '🎁 Đăng ký 3 giây nhận ngay 4,000 KRW',
    altCta: 'Email · Google',
    stickyBadge: '🎁 300 người đầu',
    stickyText: 'Tặng 4,000 KRW + 2 vé AirPods',
    stickyBtn: 'Nhận ngay',
  },
  id: {
    badge: 'Terbatas 300 Pendaftar Pertama',
    h1Line1: 'Daftar & <span class="text-white">Gratis ₩4,000!</span>',
    h1Line2: 'Belanja ₩1,000 Dapat 2 Tiket AirPods!',
    b1: '<strong>Produk Asli ₩5,000</strong> ➔ Bayar hanya <strong class="text-amber-300">₩1,000</strong>!',
    b2: 'Gratis <strong class="text-amber-300">2 Tiket Undian AirPods · iPhone · Barang Mewah</strong>',
    b3: 'Bisa tukar <strong>60% Poin</strong> sebelum kirim <span class="text-amber-300 font-bold">(Tiket tetap aktif!)</span>',
    ctaHeader: '🎁 Daftar 3 Detik & Dapatkan ₩4,000 Langsung',
    altCta: 'Email · Google',
    stickyBadge: '🎁 Khusus 300 Orang',
    stickyText: 'Gratis ₩4,000 + 2 Tiket AirPods',
    stickyBtn: 'Klaim',
  },
  es: {
    badge: 'Solo para los primeros 300',
    h1Line1: 'Regístrate y <span class="text-white">Recibe ₩4,000 Gratis!</span>',
    h1Line2: 'Compra por ₩1,000 + 2 Boletos AirPods!',
    b1: '<strong>Producto ₩5,000</strong> ➔ Paga solo <strong class="text-amber-300">₩1,000</strong>!',
    b2: '<strong class="text-amber-300">2 Boletos Gratis</strong> para AirPods · iPhone · Lujo',
    b3: 'Convierte a <strong>60% Crédito</strong> antes de envío <span class="text-amber-300 font-bold">(¡Conservas tus boletos!)</span>',
    ctaHeader: '🎁 Regístrate en 3 seg y recibe ₩4,000 al instante',
    altCta: 'Email · Google',
    stickyBadge: '🎁 Primeros 300',
    stickyText: '₩4,000 Gratis + 2 Boletos AirPods',
    stickyBtn: 'Reclamar',
  },
  ru: {
    badge: 'Только для первых 300',
    h1Line1: 'Регистрация = <span class="text-white">₩4,000 Бесплатно!</span>',
    h1Line2: 'Покупка за ₩1,000 + 2 билета на AirPods!',
    b1: '<strong>Товар ₩5,000</strong> ➔ Всего <strong class="text-amber-300">₩1,000</strong> с бонусом!',
    b2: '<strong class="text-amber-300">2 бесплатных билета</strong> на AirPods · iPhone · Люкс',
    b3: 'Возврат <strong>60% баллами</strong> до отправки <span class="text-amber-300 font-bold">(Билеты сохраняются!)</span>',
    ctaHeader: '🎁 Регистрация за 3 сек = ₩4,000 сразу',
    altCta: 'Email · Google',
    stickyBadge: '🎁 Первые 300',
    stickyText: '₩4,000 + 2 билета на AirPods',
    stickyBtn: 'Получить',
  },
};

function getPromoCopy() {
  return PROMO_COPY[getCurrentLanguage()] || PROMO_COPY.en;
}

function formatTime(ms) {
  if (ms <= 0) return '00:00:00';
  const totalSec = Math.floor(ms / 1000);
  const d = Math.floor(totalSec / 86400);
  const h = Math.floor((totalSec % 86400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const hms = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  if (d > 0) {
    const lang = getCurrentLanguage();
    const unit = DAY_UNITS[lang] || 'd';
    const spacer = lang === 'vi' ? ' ' : '';
    return `${d}${spacer}${unit} ${hms}`;
  }
  return hms;
}

const LOCALIZED_TICKER_FEED = {
  ko: [
    { icon: 'verified', title: '100% 정품 실물 재화 보장', desc: '모든 상품은 엄선된 제조사 정품 실물로만 구성되어 있습니다' },
    { icon: 'local_shipping', title: '전국 안심 택배 배송', desc: '획득한 모든 실물 상품은 마이페이지에서 간편하게 택배 배송 신청 가능합니다' },
    { icon: 'published_with_changes', title: '단순변심 반품 적립 지원', desc: '배송 전 단순변심 시 60% 스토어 적립금으로 즉시 반품 전환 가능합니다' },
    { icon: 'security', title: '구매안전서비스(에스크로) 가입', desc: '네이버파이낸셜 구매안전서비스 정식 가입 안전 쇼핑몰' },
  ],
  th: [
    { icon: 'verified', title: 'รับประกันสินค้าของแท้ 100%', desc: 'สินค้าทุกชิ้นเป็นของแท้คัดสรรคุณภาพจากผู้ผลิตโดยตรง' },
    { icon: 'local_shipping', title: 'จัดส่งพัสดุทั่วประเทศเกาหลี', desc: 'ขอรับการจัดส่งสินค้าได้ง่ายๆ ในหน้ากล่องเก็บของของฉัน' },
    { icon: 'published_with_changes', title: 'คืนสินค้าเป็นเครดิตร้านค้า 60%', desc: 'เปลี่ยนใจก่อนจัดส่ง สามารถเปลี่ยนเป็นเครดิตร้านค้า 60% ได้ทันที (คงสิทธิ์ลุ้นรางวัลเดิม)' },
    { icon: 'security', title: 'ระบบคุ้มครองผู้ซื้อ (Escrow)', desc: 'ร้านค้าออนไลน์ปลอดภัย จดทะเบียนระบบคุ้มครองผู้ซื้ออย่างเป็นทางการ' },
  ],
  en: [
    { icon: 'verified', title: '100% Authentic Physical Goods', desc: 'All products are carefully curated genuine brand-new items' },
    { icon: 'local_shipping', title: 'Nationwide Safe Delivery', desc: 'Request doorstep shipping anytime from My Vault' },
    { icon: 'published_with_changes', title: '60% Store Credit Return', desc: 'Change your mind before shipping? Convert to 60% store credit (keep bonus tickets!)' },
    { icon: 'security', title: 'Escrow Buyer Protection', desc: 'Officially registered Naver Financial Escrow safe shopping mall' },
  ],
  vi: [
    { icon: 'verified', title: 'Cam kết 100% hàng chính hãng', desc: 'Tất cả sản phẩm đều là hàng thật chính hãng được tuyển chọn kỹ' },
    { icon: 'local_shipping', title: 'Giao hàng toàn quốc an toàn', desc: 'Yêu cầu giao hàng tận nơi dễ dàng trong Kho của tôi' },
    { icon: 'published_with_changes', title: 'Đổi điểm cửa hàng 60%', desc: 'Đổi ý trước khi giao? Chuyển ngay thành 60% điểm mua sắm (vẫn giữ nguyên vé)' },
    { icon: 'security', title: 'Bảo vệ người mua (Escrow)', desc: 'Cửa hàng đăng ký chính thức dịch vụ bảo vệ thanh toán Naver Financial' },
  ],
  id: [
    { icon: 'verified', title: '100% Produk Fisik Asli', desc: 'Semua produk adalah barang baru asli pilihan berkualitas tinggi' },
    { icon: 'local_shipping', title: 'Pengiriman Aman Nasional', desc: 'Ajukan pengiriman kurir dengan mudah di Brankas Saya' },
    { icon: 'published_with_changes', title: 'Retur Kredit Toko 60%', desc: 'Berubah pikiran sebelum dikirim? Tukar ke 60% kredit toko (tiket tetap aman!)' },
    { icon: 'security', title: 'Perlindungan Pembeli Escrow', desc: 'Terdaftar resmi di layanan perlindungan pembeli Naver Financial' },
  ],
  es: [
    { icon: 'verified', title: '100% Productos Originales', desc: 'Todos los artículos son productos físicos nuevos y auténticos' },
    { icon: 'local_shipping', title: 'Envío Seguro Nacional', desc: 'Solicita el envío a domicilio fácilmente desde Mi Bóveda' },
    { icon: 'published_with_changes', title: 'Devolución 60% Crédito', desc: '¿Cambiaste de opinión antes del envío? Convierte al 60% en crédito de tienda' },
    { icon: 'security', title: 'Protección al Comprador Escrow', desc: 'Tienda registrada oficialmente con protección de compra Naver Financial' },
  ],
  ru: [
    { icon: 'verified', title: '100% Оригинальные товары', desc: 'Все товары — новые оригинальные изделия от проверенных брендов' },
    { icon: 'local_shipping', title: 'Надёжная доставка по стране', desc: 'Оформите доставку в любое время в разделе Моё хранилище' },
    { icon: 'published_with_changes', title: 'Возврат 60% бонусами', desc: 'Передумали до отправки? Обменяйте на 60% кредита магазина (билеты сохраняются)' },
    { icon: 'security', title: 'Защита покупателей Escrow', desc: 'Официально зарегистрированный сервис безопасной покупки Naver Financial' },
  ],
};

function renderLiveTicker() {
  const lang = getCurrentLanguage();
  const feed = LOCALIZED_TICKER_FEED[lang] || LOCALIZED_TICKER_FEED.en || LIVE_WINNING_FEED;
  const itemsHtml = feed.concat(feed).map((f) => `
    <div class="inline-flex items-center gap-2 px-4 py-1.5 bg-white/10 backdrop-blur-md rounded-full border border-white/20 text-xs text-white whitespace-nowrap mr-3 shadow-2xs">
      <span class="material-symbols-outlined text-amber-300 text-sm">${f.icon}</span>
      <span class="font-bold text-amber-300">${f.title}</span>
      <span class="text-white/80 text-[11px]">${f.desc}</span>
    </div>
  `).join('');

  return `
    <div class="w-full bg-slate-900 border-b border-white/10 overflow-hidden py-2 select-none">
      <div class="ticker-track">
        ${itemsHtml}
      </div>
    </div>`;
}

function locTierName(box) {
  const k = `tier_${box?.id}_name`;
  const v = t(k);
  return v !== k ? v : (box?.name || '');
}
function locTierTagline(box) {
  const k = `tier_${box?.id}_tagline`;
  const v = t(k);
  return v !== k ? v : (box?.tagline || '');
}
function locItemName(it) {
  return translateProductName(it);
}

function renderProductTierCard(box) {
  const loggedIn = isLoggedIn();
  const tierName = locTierName(box);
  const tierTagline = locTierTagline(box);
  return `
    <div class="relative bg-white rounded-3xl border border-slate-200/80 shadow-md hover:shadow-2xl transition-all duration-300 hover:-translate-y-1.5 flex flex-col overflow-hidden group">
      <!-- Top Badges -->
      <div class="absolute top-4 left-4 z-10 flex gap-2">
        <span class="bg-gradient-to-r from-amber-500 to-amber-600 text-white font-extrabold text-[11px] px-3 py-1 rounded-full shadow-sm">
          ${box.badge}
        </span>
      </div>

      <div class="absolute top-3.5 right-3.5 z-10">
        <span class="bg-slate-900/95 backdrop-blur-md text-amber-300 font-black text-sm sm:text-[15px] tracking-tight px-3.5 py-1.5 rounded-full border-2 border-amber-400/80 flex items-center gap-1.5 shadow-lg shadow-amber-500/20">
          <span class="material-symbols-outlined text-[18px] text-amber-400">confirmation_number</span>
          <span>${t('goldenTicketBonus', { n: box.goldenTickets })}</span>
        </span>
      </div>

      <!-- Box Image & Glow Header -->
      <div class="relative h-56 w-full overflow-hidden bg-gradient-to-b from-slate-100 to-slate-200/60 flex items-center justify-center">
        <div class="absolute inset-0 bg-gradient-to-r ${box.color} opacity-10 group-hover:opacity-20 transition-opacity"></div>
        <img src="${box.boxImage || 'https://images.unsplash.com/photo-1513885535751-8b9238bd345a?w=600&auto=format&fit=crop&q=80'}" alt="${tierName}" loading="lazy" decoding="async" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1513885535751-8b9238bd345a?w=600&auto=format&fit=crop&q=80';" class="w-36 h-36 object-cover rounded-2xl shadow-xl border-2 border-white group-hover:scale-105 transition-transform duration-300 float-anim">
      </div>

      <!-- Content Details -->
      <div class="p-6 flex-grow flex flex-col justify-between">
        <div>
          <div class="flex justify-between items-start mb-2">
            <div>
              <h3 class="font-black text-xl text-gray-900">${tierName}</h3>
              <p class="text-xs text-gray-500 mt-0.5">${tierTagline}</p>
            </div>
            <div class="text-right">
              <span class="text-[10px] text-gray-400 font-bold uppercase block tracking-wider">FIXED PRICE</span>
              <span class="font-black text-2xl text-primary font-mono">₩${box.price.toLocaleString()}</span>
            </div>
          </div>

          <!-- 100% Genuine Direct Delivery Guarantee Badge -->
          <div class="my-4 p-3 bg-emerald-50 border border-emerald-200/80 rounded-2xl flex items-center justify-between text-xs">
            <div class="flex items-center gap-2">
              <span class="material-symbols-outlined text-emerald-600 text-xl">verified</span>
              <div>
                <p class="font-bold text-emerald-950">${t('guaranteeTitle')}</p>
                <p class="text-[10px] text-emerald-700">${t('guaranteeDesc')}</p>
              </div>
            </div>
            <span class="text-[10px] font-bold text-emerald-800 bg-emerald-100/80 px-2 py-0.5 rounded-full shrink-0">${t('guaranteeBadge')}</span>
          </div>

          <!-- 3 Selectable Fixed-Price Items in this Tier -->
          <div class="space-y-2 mb-5">
            <div class="flex justify-between items-center text-xs">
              <span class="text-[10px] font-bold text-gray-400 uppercase tracking-widest">${t('selectableItemsLabel')}</span>
              <span class="text-[10px] text-primary font-bold">${t('clickToBuy')}</span>
            </div>
            <div class="space-y-1.5">
              ${(box.items || []).map(it => {
                const itName = locItemName(it);
                return `
                <div onclick="window.__openProductPurchase('${it.id}', '${box.id}')" class="p-2 rounded-xl bg-slate-50 hover:bg-slate-100 border border-slate-200/70 flex items-center justify-between cursor-pointer transition-colors group/item">
                  <div class="flex items-center gap-2.5 overflow-hidden">
                    <img src="${it.image || 'assets/products/phonestand_metal.jpg'}" alt="${itName}" onerror="this.onerror=null; this.src='assets/products/phonestand_metal.jpg';" class="w-8 h-8 rounded-lg object-contain bg-white border border-slate-200 p-0.5 flex-shrink-0">
                    <span class="text-xs font-bold text-gray-800 group-hover/item:text-primary transition-colors truncate">${itName}</span>
                  </div>
                  <div class="text-right flex-shrink-0 ml-2">
                    <span class="text-[11px] font-black text-gray-900 font-mono">₩${(it.retailPrice || box.price).toLocaleString()}</span>
                  </div>
                </div>`;
              }).join('')}
            </div>
          </div>
        </div>

        <!-- Action Button -->
        <button onclick="window.__openTierProductSelect('${box.id}')" class="w-full py-4 bg-gradient-to-r ${box.color} text-white font-extrabold rounded-2xl shadow-lg hover:opacity-95 active:scale-95 transition-all flex items-center justify-center gap-2 group-hover:shadow-primary/20">
          <span class="material-symbols-outlined text-xl">${loggedIn ? 'shopping_bag' : 'lock'}</span>
          <span>${loggedIn ? t('buySelectedProduct') : t('loginToBuyProduct')}</span>
        </button>
      </div>
    </div>`;
}

function renderSuperRaffleCard(raffle, index) {
  const isClosed = raffle.status === 'closed';
  const remaining = Math.max(0, raffle.endTime - Date.now());
  const loggedIn = isLoggedIn();
  const authUser = getCurrentAuthUser();
  const groupData = getRaffleGroupData(raffle, authUser?.uid || 'my_user_id');
  if (!loggedIn) groupData.groups.forEach(g => { g.hasMyTicket = false; g.myTicketCount = 0; });

  return `
    <div class="relative bg-gradient-to-b from-slate-900 to-slate-950 text-white rounded-3xl p-6 border-2 ${isClosed ? 'border-slate-700 bg-slate-950/90 opacity-95' : 'border-amber-400/40'} shadow-2xl overflow-hidden flex flex-col justify-between">
      <div class="absolute -right-12 -top-12 w-48 h-48 bg-amber-500/10 rounded-full blur-3xl pointer-events-none"></div>

      <div>
        <!-- Showcase Product Hero: Full Visibility (No Clipping) with Ambient Backdrop -->
        <div class="relative w-full h-72 sm:h-80 rounded-2xl overflow-hidden bg-slate-950 border-2 ${isClosed ? 'border-slate-700' : 'border-amber-400/50'} shadow-xl mb-4 group flex items-center justify-center p-3">
          <div class="absolute inset-0 bg-cover bg-center filter blur-2xl opacity-25 scale-110 pointer-events-none transition-transform duration-700 group-hover:scale-120" style="background-image: url('${raffle.imageUrl || ''}');"></div>
          <div class="absolute top-0 inset-x-0 h-16 bg-gradient-to-b from-black/50 via-black/10 to-transparent pointer-events-none z-2"></div>

          <img src="${raffle.imageUrl || 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=600&auto=format&fit=crop&q=80'}" alt="${raffle.title}" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=600&auto=format&fit=crop&q=80';" class="w-full h-full object-contain relative z-1 transition-transform duration-300 group-hover:scale-[1.03] drop-shadow-md">

          <!-- Top Floating Badges -->
          <div class="absolute top-3 left-3 z-10">
            ${isClosed ? `
              <span class="bg-slate-900/90 backdrop-blur-md text-amber-300 border border-amber-400/40 font-black text-[10px] px-3 py-1 rounded-full uppercase tracking-wider shadow-md flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-amber-400"></span>
                ${t('raffleClosedBadge')}
              </span>
            ` : `
              <span class="bg-amber-500 text-slate-950 font-black text-[10px] px-3 py-1 rounded-full uppercase tracking-wider shadow-md flex items-center gap-1.5">
                <span class="w-1.5 h-1.5 rounded-full bg-slate-950 animate-pulse"></span>
                ${t('raffleLiveBadge')}
              </span>
            `}
          </div>

          <div class="absolute top-3 right-3 z-10">
            <span class="bg-slate-900/90 backdrop-blur-md text-white font-mono text-[11px] px-3 py-1 rounded-full border border-white/20 flex items-center gap-1 shadow-md">
              <span class="material-symbols-outlined text-amber-300 text-[14px]">timer</span>
              <span id="super-timer-${index}">${formatTime(remaining)}</span>
            </span>
          </div>

          ${isClosed ? `
            <div class="absolute inset-0 bg-black/60 backdrop-blur-2xs flex items-center justify-center z-20">
              <span class="px-5 py-2 bg-slate-900/90 text-amber-300 border-2 border-amber-400 font-black text-sm tracking-widest rounded-2xl shadow-2xl">
                ${t('raffleClosedStamp')}
              </span>
            </div>
          ` : ''}
        </div>

        <!-- Product Title & Retail Price -->
        <div class="mb-4">
          <h4 class="font-black text-xl sm:text-2xl text-white tracking-tight leading-snug">${translateRaffleTitle(raffle)}</h4>
          <div class="flex flex-wrap items-baseline gap-x-2 gap-y-1 mt-1">
            <span class="text-[11px] text-slate-400 font-bold uppercase tracking-wider">RETAIL VALUE</span>
            <span class="text-base sm:text-lg font-black text-amber-300 font-mono">${t('retailValueApprox', { price: Number(raffle.retailPrice || 0).toLocaleString() })}</span>
            <span class="text-[10px] text-slate-400 font-normal">${t('taxNoticeShort')}</span>
          </div>
        </div>

        <!-- Multi-Group Progress Bar -->
        <div class="space-y-3 mb-6 bg-white/5 p-4 rounded-2xl border border-white/10">
          <div class="flex justify-between items-center text-xs">
            <div class="flex items-center gap-1.5 font-bold text-amber-300">
              <span class="material-symbols-outlined text-base">format_list_numbered</span>
              <span>${t('queueStatusTitle')}</span>
            </div>
            <span class="text-slate-300 font-mono">${t('totalEntriesLabel')}: <strong>${Number(groupData.totalActiveEntries ?? groupData.totalParticipants ?? raffle.entries?.length ?? 0).toLocaleString()}${t('ticketUnit')}</strong></span>
          </div>

          <!-- Group Status Tags -->
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-2 text-xs">
            ${groupData.groups.slice(0, 3).map(g => `
              <div class="p-2.5 rounded-xl border ${g.isComplete ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300' : 'bg-white/5 border-white/10 text-slate-300'}">
                <div class="flex justify-between text-[11px] mb-1">
                  <span class="font-bold">${t('groupLabel')} ${g.groupNumber}</span>
                  <span class="font-mono">${g.count}/${g.unitSize}</span>
                </div>
                <div class="w-full bg-black/40 h-1.5 rounded-full overflow-hidden">
                  <div class="h-full ${g.isComplete ? 'bg-emerald-400' : 'bg-amber-400'}" style="width: ${Math.min(100, (g.count / g.unitSize) * 100)}%"></div>
                </div>
              </div>
            `).join('')}
          </div>

          <!-- 100% Auto Refund Guarantee Banner -->
          <div class="flex items-center gap-1.5 pt-2.5 border-t border-white/10 text-[11px] text-emerald-300 font-semibold">
            <span class="material-symbols-outlined text-[15px] shrink-0">verified_user</span>
            <span>${t('raffleRefundGuarantee')}</span>
          </div>
        </div>
      </div>

      <!-- Action Button -->
      <div class="space-y-2 pt-2 border-t border-white/10">
        <button onclick="window.__openTransparencyModal('${raffle.id}')" class="w-full py-2.5 bg-white/10 hover:bg-white/15 text-slate-300 font-bold rounded-xl text-xs transition-colors flex items-center justify-center gap-1.5 border border-white/10">
          <span class="material-symbols-outlined text-sm">visibility</span>
          <span>${t('viewTransparencyBtn')}</span>
        </button>

        ${isClosed ? `
          <button disabled class="w-full py-4 bg-slate-800 text-slate-400 font-black rounded-2xl cursor-not-allowed text-xs">
            ${t('raffleClosedBtn')}
          </button>
        ` : loggedIn ? `
          <button onclick="window.__openApplyTicketModal('${raffle.id}', '${translateRaffleTitle(raffle).replace(/'/g, "\\'")}', ${getAvailableGoldenTicketsCount()})" class="w-full py-4 bg-gradient-to-r from-amber-400 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-slate-950 font-black rounded-2xl shadow-xl transition-all active:scale-95 flex items-center justify-center gap-2">
            <span class="material-symbols-outlined text-xl">confirmation_number</span>
            <span>${t('enterWithGoldenTicketBtn')}</span>
          </button>
        ` : `
          <button onclick="window.__requireLoginForRaffle()" class="w-full py-4 bg-slate-800 hover:bg-slate-700 text-amber-300 font-black rounded-2xl border border-amber-400/30 transition-all flex items-center justify-center gap-2">
            <span class="material-symbols-outlined text-xl">lock</span>
            <span>${t('loginToEnterRaffleBtn')}</span>
          </button>
        `}
      </div>
    </div>`;
}

function renderTransparencyModal(raffleId) {
  const allRaffles = getSuperRaffles();
  const raffle = allRaffles.find(r => r.id === raffleId);
  if (!raffle) return '';

  const authUser = getCurrentAuthUser();
  const groupData = getRaffleGroupData(raffle, authUser?.uid || 'my_user_id');
  const isClosed = raffle.status === 'closed';
  const loggedIn = isLoggedIn();

  return `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-4 modal-backdrop" id="transparency-modal" onclick="if(event.target===this)window.__closeTransparencyModal()">
      <div class="bg-white w-full max-w-2xl rounded-3xl shadow-2xl overflow-hidden animate-in zoom-in-95 max-h-[90vh] flex flex-col">
        <div class="p-6 bg-slate-900 text-white flex justify-between items-center">
          <div>
            <div class="flex items-center gap-2">
              <span class="text-[10px] font-black bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full uppercase">${t('fairDrawBadge')}</span>
              <span class="text-xs text-slate-400 font-mono">${t('unitPerWinner', { n: raffle.unitSize || 200 })}</span>
            </div>
            <h3 class="text-xl font-bold mt-1 text-white">${translateRaffleTitle(raffle)}</h3>
            <p class="text-xs text-slate-300">${t('retailPriceLabel')}: ${t('retailValueApprox', { price: Number(raffle.retailPrice || 0).toLocaleString() })}</p>
          </div>
          <button onclick="window.__closeTransparencyModal()" class="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div class="p-6 overflow-y-auto space-y-4 custom-scrollbar">
          ${groupData.groups.map(g => {
            const groupWinner = (raffle.winners || []).find(w => w.groupNumber === g.groupNumber);
            return `
            <div class="border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
              <div class="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
                <div class="flex items-center gap-2">
                  <span class="font-black text-sm text-gray-900">${t('groupLabel')} #${g.groupNumber}</span>
                  ${g.isComplete ? `
                    <span class="text-[10px] font-bold bg-emerald-100 text-emerald-800 px-2 py-0.5 rounded-full flex items-center gap-1">
                      <span class="material-symbols-outlined text-[12px]">emoji_events</span>
                      ${isClosed ? t('winnerSelectedDone') : t('goalAchievedLocked')}
                    </span>
                  ` : `
                    <span class="text-[10px] font-bold bg-amber-100 text-amber-900 px-2 py-0.5 rounded-full">
                      ${isClosed ? t('incompleteRefunded') : t('recruitingProgress', { count: g.count, unit: g.unitSize })}
                    </span>
                  `}
                </div>
                ${g.hasMyTicket ? `<span class="text-xs font-black text-primary">${t('myTicketsIncluded', { n: g.myTicketCount })}</span>` : ''}
              </div>

              <div class="divide-y divide-slate-100 max-h-48 overflow-y-auto custom-scrollbar">
                ${g.entries.length === 0 ? `
                  <div class="p-6 text-center text-xs text-gray-400">${t('noGroupEntries')}</div>
                ` : g.entries.map(e => {
                  const isMine = loggedIn && ((authUser?.uid && e.userId === authUser.uid) || (authUser?.email && e.userEmail === authUser.email) || (e.userId === 'my_user_id'));
                  const isWinner = groupWinner && (groupWinner.ticketId === e.ticketId || groupWinner.ticketNumber === e.ticketNumber);
                  
                  return `
                    <div class="p-3 flex items-center justify-between text-xs ${isWinner ? 'bg-amber-100/80 border-l-4 border-amber-500 font-bold' : isMine ? 'bg-blue-50/70 border-l-4 border-primary font-bold' : 'hover:bg-slate-50'}">
                      <div class="flex items-center gap-3">
                        <span class="font-mono text-gray-400 w-8">#${e.slotIndex}</span>
                        <div class="flex items-center gap-2">
                          <span class="font-bold text-gray-900">${e.userName}</span>
                          <span class="text-[11px] text-gray-500 font-mono">${e.userEmail}</span>
                          ${isWinner ? `<span class="text-[9px] font-black bg-amber-500 text-slate-950 px-2 py-0.2 rounded-full shadow-xs">${t('firstPlaceWinner')}</span>` : ''}
                          ${isMine && !isWinner ? `<span class="text-[9px] font-black bg-primary text-white px-2 py-0.2 rounded-full">${t('myTicketTag')}</span>` : ''}
                        </div>
                      </div>

                      <div class="flex items-center gap-3">
                        <span class="font-mono text-xs font-bold text-slate-700 bg-white px-2 py-0.5 rounded border border-slate-200">${e.ticketNumber}</span>
                        ${!isClosed && isMine && !g.isComplete ? `
                          <button onclick="window.__cancelTicket('${raffle.id}', '${e.ticketId}')" class="text-[10px] text-red-600 hover:text-red-800 font-bold underline">
                            ${t('cancelEntryBtn')}
                          </button>
                        ` : isClosed && !g.isComplete ? `
                          <span class="text-[10px] text-amber-700 font-bold">${t('fullRefundDone')}</span>
                        ` : ''}
                      </div>
                    </div>`;
                }).join('')}
              </div>
            </div>`;
          }).join('')}

          <div class="p-3.5 bg-blue-50 border border-blue-200 rounded-2xl text-[11px] text-blue-900 leading-relaxed space-y-1">
            <p><strong>${t('fifoTitle')}</strong></p>
            <p>${t('fifoDesc')}</p>
          </div>
        </div>

        <div class="p-4 bg-gray-50 border-t border-gray-100 flex justify-end">
          <button onclick="window.__closeTransparencyModal()" class="px-6 py-2.5 bg-slate-900 text-white font-bold rounded-xl text-xs hover:bg-slate-800">
            ${t('close')}
          </button>
        </div>
      </div>
    </div>`;
}

function renderApplyTicketModal(raffleId, raffleTitle, userTickets) {
  const dailyStats = getDailyRaffleStats(raffleId);
  const maxAllowed = Math.min(userTickets, dailyStats.remaining);
  const isDailyLimitReached = dailyStats.remaining <= 0;

  return `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-4 modal-backdrop" id="apply-ticket-modal" onclick="if(event.target===this)window.__closeApplyTicketModal()">
      <div class="bg-white w-full max-w-md max-h-[90dvh] overflow-y-auto rounded-3xl shadow-2xl p-5 sm:p-6 animate-in zoom-in-95 custom-scrollbar">
        <div class="flex justify-between items-center mb-4">
          <h3 class="text-lg font-bold text-gray-900">${t('applyTicketTitle')}</h3>
          <button onclick="window.__closeApplyTicketModal()" class="text-gray-400 hover:text-gray-600">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <div class="p-4 bg-slate-50 border border-slate-200 rounded-2xl mb-3">
          <span class="text-xs text-gray-500 font-medium">${t('targetRaffleLabel')}</span>
          <p class="font-bold text-gray-900 mt-0.5">${raffleTitle}</p>
        </div>

        <!-- Daily Cap Status Badge (Per Product) -->
        <div class="flex items-center justify-between px-3.5 py-2.5 ${isDailyLimitReached ? 'bg-amber-50 border-amber-200' : 'bg-indigo-50/80 border-indigo-100'} border rounded-2xl mb-4 text-xs">
          <span class="font-bold flex items-center gap-1.5 ${isDailyLimitReached ? 'text-amber-900' : 'text-indigo-900'}">
            <span class="material-symbols-outlined text-sm ${isDailyLimitReached ? 'text-amber-600' : 'text-indigo-600'}">verified_user</span>
            ${t('dailyCapLabel')}
          </span>
          <span class="font-mono font-bold ${isDailyLimitReached ? 'text-amber-700' : 'text-indigo-700'}">
            ${t('dailyCapRemaining', { rem: dailyStats.remaining, limit: dailyStats.limit })}
          </span>
        </div>

        ${isDailyLimitReached ? `
          <div class="p-4 bg-amber-50 border border-amber-200 rounded-2xl mb-5 text-xs text-amber-900">
            <p class="font-black text-sm text-amber-950 flex items-center gap-1.5 mb-1">
              <span>⏳</span> ${t('dailyCapReachedTitle')}
            </p>
            <p class="text-amber-800 leading-relaxed">
              ${t('dailyCapReachedDesc')}
            </p>
          </div>
          <button onclick="window.__closeApplyTicketModal()" class="w-full py-3.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-2xl text-xs">
            ${t('confirmCloseBtn')}
          </button>
        ` : userTickets > 0 ? `
          <div class="mb-5">
            <div class="flex justify-between text-xs text-gray-500 mb-2">
              <span>${t('myOwnedTickets')}</span>
              <span class="font-bold text-amber-600 font-mono">${userTickets}${t('ticketUnit')}</span>
            </div>

            <label class="block text-xs font-semibold text-gray-700 mb-1">${t('enterTicketQtyLabel', { rem: dailyStats.remaining })}</label>
            <div class="flex items-center gap-2">
              <input type="number" id="apply-ticket-input" min="1" max="${maxAllowed}" value="1" class="flex-grow p-3 bg-slate-100 border border-slate-300 rounded-xl font-bold font-mono text-center text-lg focus:outline-primary">
              <button onclick="document.getElementById('apply-ticket-input').value = '${maxAllowed}'" class="px-3.5 py-3 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold whitespace-nowrap">
                ${t('maxBtn', { n: maxAllowed })}
              </button>
            </div>

            <div class="flex gap-1.5 mt-2">
              <button onclick="document.getElementById('apply-ticket-input').value = '1'" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700">+1</button>
              ${maxAllowed >= 3 ? `<button onclick="document.getElementById('apply-ticket-input').value = '3'" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700">+3</button>` : ''}
              ${maxAllowed >= 5 ? `<button onclick="document.getElementById('apply-ticket-input').value = '5'" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700">+5</button>` : ''}
              ${maxAllowed >= 10 ? `<button onclick="document.getElementById('apply-ticket-input').value = '10'" class="px-3 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700">+10</button>` : ''}
            </div>
          </div>

          <div class="flex gap-2">
            <button onclick="window.__closeApplyTicketModal()" class="flex-1 py-3 bg-gray-100 text-gray-600 font-bold rounded-xl text-xs hover:bg-gray-200">
              ${t('cancel')}
            </button>
            <button onclick="window.__confirmApplyTickets('${raffleId}')" class="flex-1 py-3 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black rounded-xl text-xs shadow-md hover:from-amber-400 hover:to-amber-500">
              ${t('confirmEntryBtn')}
            </button>
          </div>
        ` : `
          <div class="p-4 bg-slate-100 rounded-2xl text-xs text-gray-500 mb-5">
            ${t('noTicketsNotice')}
          </div>
          <button type="button" onclick="window.__closeApplyTicketModal(); window.__scrollToBoxLineup && window.__scrollToBoxLineup()" class="w-full py-3.5 bg-primary text-white font-bold rounded-2xl text-xs shadow-md cursor-pointer">
            ${t('browseForTicketsBtn')}
          </button>
        `}
      </div>
    </div>`;
}

function getLoggedInBuyCopy(userPts) {
  const lang = getCurrentLanguage();
  const basePrice = 5000;
  const pts = Math.max(0, Math.floor(Number(userPts) || 0));

  if (pts >= basePrice) {
    if (lang === 'th') {
      return {
        heroBtn: '🎁 ใช้พอยต์ซื้อเลยทันที (รับตั๋ว 2 ใบ)',
        stickyBadge: `🎁 พอยต์คงเหลือ ₩${pts.toLocaleString()} P`,
        stickyText: 'ซื้อสินค้าของแท้ 5,000 วอน รับตั๋วลุ้น AirPods 2 ใบ',
        stickyBtn: 'ซื้อเลย',
      };
    }
    if (lang !== 'ko') {
      return {
        heroBtn: '🎁 Buy Instantly with Points (2 Tickets)',
        stickyBadge: `🎁 Balance ₩${pts.toLocaleString()} P`,
        stickyText: 'Buy ₩5,000 item & get 2 AirPods tickets',
        stickyBtn: 'Buy Now',
      };
    }
    return {
      heroBtn: '🎁 보유 포인트로 바로 구매 (응모권 2장)',
      stickyBadge: `🎁 보유 포인트 ₩${pts.toLocaleString()} P`,
      stickyText: '5,000원 정품 바로 구매하고 에어팟 응모권 2장 받기',
      stickyBtn: '바로 구매',
    };
  }

  if (pts > 0) {
    const ptsUsed = Math.min(pts, basePrice - 100);
    const remain = basePrice - ptsUsed;
    if (lang === 'th') {
      return {
        heroBtn: `🎁 ใช้ ${ptsUsed.toLocaleString()}P จ่ายแค่ ${remain.toLocaleString()} วอน (รับตั๋ว 2 ใบ)`,
        stickyBadge: `🎁 เครดิตคงเหลือ ${ptsUsed.toLocaleString()} วอน!`,
        stickyText: `จ่ายแค่ ${remain.toLocaleString()} วอน รับตั๋วลุ้น AirPods 2 ใบ`,
        stickyBtn: `ซื้อ ${remain.toLocaleString()} วอน`,
      };
    }
    if (lang !== 'ko') {
      return {
        heroBtn: `🎁 Use ₩${ptsUsed.toLocaleString()}P → Pay ₩${remain.toLocaleString()} (2 Tickets)`,
        stickyBadge: `🎁 ₩${ptsUsed.toLocaleString()} Credit Ready!`,
        stickyText: `Pay only ₩${remain.toLocaleString()} & get 2 AirPods tickets`,
        stickyBtn: `Buy ₩${remain.toLocaleString()}`,
      };
    }
    return {
      heroBtn: `🎁 ${ptsUsed.toLocaleString()}P 적용 · 단 ${remain.toLocaleString()}원에 구매 (응모권 2장)`,
      stickyBadge: `🎁 ${ptsUsed.toLocaleString()}원 지원금 보유 중!`,
      stickyText: `단 ${remain.toLocaleString()}원에 구매하고 에어팟 응모권 2장 받기`,
      stickyBtn: `${remain.toLocaleString()}원 구매`,
    };
  }

  // 0 P
  if (lang === 'th') {
    return {
      heroBtn: '🎁 ซื้อสินค้าของแท้ 5,000 วอน (รับตั๋ว 2 ใบ)',
      stickyBadge: '🎁 สินค้าของแท้ + ลุ้น AirPods',
      stickyText: 'ซื้อ 5,000 วอน รับตั๋วทองลุ้น AirPods 2 ใบฟรี',
      stickyBtn: 'ซื้อเลย',
    };
  }
  if (lang !== 'ko') {
    return {
      heroBtn: '🎁 Buy ₩5,000 Item Now (2 Tickets)',
      stickyBadge: '🎁 Genuine Item + AirPods Raffle',
      stickyText: 'Buy ₩5,000 item & get 2 free AirPods tickets',
      stickyBtn: 'Buy Now',
    };
  }
  return {
    heroBtn: '🎁 5,000원 정품 바로 구매 (응모권 2장)',
    stickyBadge: '🎁 정품 구매 + 에어팟 래플',
    stickyText: '5,000원 정품 구매 시 에어팟 응모권 2장 무료 증정',
    stickyBtn: '바로 구매',
  };
}

export function render() {
  clearTimers();
  checkAndResolveRaffleExpirations();

  const loggedIn = isLoggedIn();
  const userPts = loggedIn ? getUserPoints() : 0;
  const userTickets = loggedIn ? getAvailableGoldenTicketsCount() : 0;
  const boxes = getRandomBoxTiers();
  const allRaffles = getSuperRaffles();
  const raffles = allRaffles.filter(r => r.status === 'active');

  const html = `
    <!-- Top Live Marquee -->
    ${renderLiveTicker()}

    <main class="pt-8 pb-32 px-container-margin max-w-[1240px] mx-auto page-enter">
      
      <!-- Hero Banner -->
      <section class="mb-10 sm:mb-12">
        <div class="relative rounded-3xl overflow-hidden bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 p-6 sm:p-8 md:p-12 text-white shadow-2xl border border-slate-800">
          <div class="absolute -right-16 -bottom-16 w-80 h-80 bg-primary/30 rounded-full blur-3xl pointer-events-none"></div>
          <div class="absolute -left-16 -top-16 w-80 h-80 bg-amber-500/20 rounded-full blur-3xl pointer-events-none"></div>

          <div class="relative z-10 max-w-2xl">
            ${loggedIn ? `
            <div class="inline-flex items-center gap-2 px-3.5 py-1.5 bg-amber-500/20 border border-amber-400/40 rounded-full text-amber-300 font-extrabold text-xs mb-4 shadow-sm">
              <span class="material-symbols-outlined text-sm">verified_user</span>
              ${t('heroBadge')}
            </div>

            <h1 class="font-black text-3xl md:text-5xl leading-tight mb-4 tracking-tight">
              ${t('heroHeading1')}<br>
              <span class="gold-gradient-text">${t('heroHeading2')}</span> + <span class="text-amber-300">${t('heroHeading3')}</span>
            </h1>
            <p class="text-sm md:text-base text-slate-300 mb-8 leading-relaxed">
              ${t('heroDesc')}
            </p>
            ` : `
            <div class="inline-flex items-center gap-1.5 px-3.5 py-1.5 bg-amber-500/20 border border-amber-400/50 rounded-full text-amber-300 font-black text-xs mb-3.5 shadow-sm">
              <span>🎁</span>
              <span>${getPromoCopy().badge}</span>
            </div>

            <h1 class="font-black text-[26px] sm:text-4xl md:text-5xl leading-[1.2] mb-3.5 tracking-tight">
              ${getPromoCopy().h1Line1}<br>
              <span class="gold-gradient-text">${getPromoCopy().h1Line2}</span>
            </h1>

            <div class="bg-white/5 border border-white/15 rounded-2xl p-3.5 mb-5 space-y-1.5 text-xs sm:text-sm text-slate-200">
              <p class="flex items-start gap-2"><span class="text-amber-300 font-black">✓</span><span>${getPromoCopy().b1}</span></p>
              <p class="flex items-start gap-2"><span class="text-amber-300 font-black">✓</span><span>${getPromoCopy().b2}</span></p>
              <p class="flex items-start gap-2"><span class="text-emerald-300 font-black">✓</span><span>${getPromoCopy().b3}</span></p>
            </div>
            `}

            <div class="flex flex-wrap items-center gap-2.5 sm:gap-4">
              ${loggedIn ? (() => {
                const buyCopy = getLoggedInBuyCopy(userPts);
                return `
              <button type="button" onclick="window.__quickBuyStarterTier && window.__quickBuyStarterTier()" class="w-full sm:w-auto px-6 py-4 bg-gradient-to-r from-amber-400 via-amber-500 to-amber-600 hover:from-amber-300 hover:to-amber-500 text-slate-950 font-black rounded-2xl shadow-xl shadow-amber-500/30 transition-all active:scale-95 flex items-center justify-center gap-2 text-sm sm:text-base cursor-pointer">
                <span>${buyCopy.heroBtn}</span>
              </button>
              <button type="button" onclick="window.__scrollToBoxLineup && window.__scrollToBoxLineup()" class="px-5 py-3.5 bg-white/10 hover:bg-white/20 backdrop-blur-md text-white font-bold rounded-2xl border border-white/20 transition-all active:scale-95 flex items-center gap-2 text-xs sm:text-sm cursor-pointer">
                <span class="material-symbols-outlined text-base text-amber-300">package_2</span>
                ${t('heroBrowseBtn')}
              </button>
              <button type="button" onclick="window.__quickBuyStarterTier && window.__quickBuyStarterTier()" class="flex items-center gap-3 px-4 py-3 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-2xl border border-white/20 text-xs transition-all active:scale-95 cursor-pointer text-left">
                <div>
                  <span class="text-gray-300 text-[10px] block">${t('myPointsLabel')}</span>
                  <span class="font-black text-amber-300 text-sm font-mono">₩${userPts.toLocaleString()} P</span>
                </div>
                <div class="h-6 w-px bg-white/20"></div>
                <div>
                  <span class="text-gray-300 text-[10px] block">${t('myGoldenTicketsLabel')}</span>
                  <span class="font-black text-amber-300 text-sm font-mono">${userTickets}${t('ticketUnit')}</span>
                </div>
              </button>
                `;
              })() : `
              <div class="w-full space-y-2.5">
                <p class="text-xs sm:text-sm font-black text-amber-300 tracking-tight">${getPromoCopy().ctaHeader}</p>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  ${getCurrentLanguage() !== 'ko' ? `
                  <button type="button" onclick="window.__quickLineLogin && window.__quickLineLogin('home')" id="hero-line-cta" class="w-full px-5 py-3.5 bg-[#06C755] hover:bg-[#05B34C] text-white font-black rounded-2xl shadow-xl shadow-emerald-500/30 transition-all active:scale-95 flex items-center justify-center gap-2 text-sm cursor-pointer">
                    <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
                    <span>${t('lineStartBtn')}</span>
                  </button>
                  <button type="button" onclick="window.__quickKakaoLogin && window.__quickKakaoLogin('home')" id="hero-kakao-cta" class="w-full px-5 py-3.5 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] font-black rounded-2xl shadow-lg shadow-amber-400/20 transition-all active:scale-95 flex items-center justify-center gap-2 text-sm cursor-pointer">
                    <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
                    <span>${t('kakaoStartBtn')}</span>
                  </button>
                  ` : `
                  <button type="button" onclick="window.__quickKakaoLogin && window.__quickKakaoLogin('home')" id="hero-kakao-cta" class="w-full px-5 py-3.5 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] font-black rounded-2xl shadow-xl shadow-amber-400/25 transition-all active:scale-95 flex items-center justify-center gap-2 text-sm cursor-pointer">
                    <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
                    <span>${t('kakaoStartBtn')}</span>
                  </button>
                  <button type="button" onclick="window.__quickLineLogin && window.__quickLineLogin('home')" id="hero-line-cta" class="w-full px-5 py-3.5 bg-[#06C755] hover:bg-[#05B34C] text-white font-black rounded-2xl shadow-lg shadow-emerald-500/25 transition-all active:scale-95 flex items-center justify-center gap-2 text-sm cursor-pointer">
                    <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
                    <span>${t('lineStartBtn')}</span>
                  </button>
                  `}
                  <button type="button" onclick="window.__quickGoogleLogin && window.__quickGoogleLogin('home')" id="hero-google-cta" class="w-full px-5 py-3.5 bg-white hover:bg-slate-100 text-slate-900 font-black rounded-2xl shadow-md transition-all active:scale-95 flex items-center justify-center gap-2 text-sm cursor-pointer">
                    <svg class="w-5 h-5 shrink-0" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                    <span>${t('continueGoogle')}</span>
                  </button>
                  <a href="#profile?redirect=home&mode=signup" id="hero-free-ticket-cta" class="w-full flex items-center justify-center gap-2 px-5 py-3.5 bg-white/10 hover:bg-white/20 backdrop-blur-md rounded-2xl border border-white/20 text-sm font-bold text-white transition-all active:scale-95">
                    <span class="material-symbols-outlined text-amber-300 text-lg">mail</span>
                    <span>${t('emailSignup')}</span>
                  </a>
                </div>
              </div>
              `}
            </div>
          </div>
        </div>
      </section>

      <!-- Super Golden Raffle Showcase (Multi-Group Queue) -->
      <section class="mb-16">
        <div class="flex justify-between items-end mb-6">
          <div>
            <span class="text-xs font-black text-amber-600 uppercase tracking-widest">CUSTOMER APPRECIATION PROMOTION</span>
            <h2 class="text-2xl md:text-3xl font-black text-gray-900 mt-1">${t('raffleSectionTitle')}</h2>
          </div>
          <span class="text-xs text-gray-500 hidden sm:block">${t('raffleSectionSub')}</span>
        </div>

        ${raffles.length === 0 ? (!isSuperRafflesLoaded() ? `
          <div class="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 rounded-3xl p-8 text-center text-white shadow-xl">
            <div class="w-10 h-10 border-4 border-amber-400 border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
            <h4 class="font-bold text-base text-slate-200">${getCurrentLanguage() === 'th' ? 'กำลังโหลดรายการของรางวัลพิเศษ...' : getCurrentLanguage() !== 'ko' ? 'Loading Special Raffles...' : '스페셜 래플 정보를 불러오는 중...'}</h4>
          </div>
        ` : `
          <div class="bg-gradient-to-r from-slate-900 via-indigo-950 to-slate-900 border border-slate-800 rounded-3xl p-8 text-center text-white shadow-xl">
            <span class="material-symbols-outlined text-4xl text-amber-400 mb-2">military_tech</span>
            <h4 class="font-bold text-lg">${t('raffleAllClosedTitle')}</h4>
            <p class="text-xs text-slate-400 mt-1 mb-4">${t('raffleAllClosedDesc')}</p>
            <a href="#history" class="inline-flex items-center gap-1.5 px-5 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 hover:from-amber-400 text-slate-950 font-black rounded-xl text-xs transition-all shadow-md">
              ${t('viewWinnersHistoryBtn')}
            </a>
          </div>
        `) : `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
            ${raffles.map((raffle, idx) => renderSuperRaffleCard(raffle, idx)).join('')}
          </div>
        `}
      </section>

      <!-- How It Works: Compact High-Impact 4-Step Strip (Matches Raffle Card Dark Aesthetic) -->
      <section class="mb-12">
        <div class="bg-[#0B1120] border border-slate-800 rounded-3xl p-5 md:p-6 shadow-xl text-white">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-4">
            <div class="flex items-center gap-2">
              <span class="text-[10px] font-black tracking-widest uppercase bg-amber-400/15 text-amber-300 border border-amber-400/30 px-2.5 py-0.5 rounded-full">${t('howToUseEyebrow')}</span>
              <h2 class="text-base md:text-lg font-black text-white">${t('howToUseTitle')}</h2>
            </div>
            <span class="text-[11px] text-slate-400">${t('howToUseSub')}</span>
          </div>

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-2.5 md:gap-3">
            <div onclick="window.__scrollToBoxLineup && window.__scrollToBoxLineup()" class="bg-slate-900/90 hover:bg-slate-800/90 border border-slate-800 hover:border-amber-400/60 rounded-2xl p-3.5 flex flex-col justify-between gap-2 cursor-pointer transition-all active:scale-95">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-mono font-black text-slate-400">STEP 01</span>
                <span class="material-symbols-outlined text-blue-400 text-[18px]">shopping_bag</span>
              </div>
              <h3 class="font-extrabold text-xs sm:text-sm text-white leading-tight">${t('howStep1Title')}</h3>
              <div class="text-[11px] font-extrabold text-amber-300 bg-amber-400/10 border border-amber-400/20 rounded-xl px-2.5 py-1.5 leading-snug">
                ${t('howStep1Desc')}
              </div>
            </div>

            <div onclick="window.__scrollToBoxLineup && window.__scrollToBoxLineup()" class="bg-slate-900/90 hover:bg-slate-800/90 border border-emerald-500/30 hover:border-emerald-400 rounded-2xl p-3.5 flex flex-col justify-between gap-2 cursor-pointer transition-all active:scale-95">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-mono font-black text-emerald-400">STEP 02</span>
                <span class="material-symbols-outlined text-emerald-400 text-[18px]">inventory_2</span>
              </div>
              <h3 class="font-extrabold text-xs sm:text-sm text-white leading-tight">${t('howStep2Title')}</h3>
              <div class="text-[11px] font-extrabold text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-xl px-2.5 py-1.5 leading-snug">
                ${t('howStep2Desc')}
              </div>
            </div>

            <div onclick="window.__scrollToBoxLineup && window.__scrollToBoxLineup()" class="bg-slate-900/90 hover:bg-slate-800/90 border border-emerald-500/30 hover:border-amber-400 rounded-2xl p-3.5 flex flex-col justify-between gap-2 cursor-pointer transition-all active:scale-95">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-mono font-black text-emerald-400">STEP 03</span>
                <span class="material-symbols-outlined text-amber-400 text-[18px]">confirmation_number</span>
              </div>
              <h3 class="font-extrabold text-xs sm:text-sm text-white leading-tight">${t('howStep3Title')}</h3>
              <div class="text-[11px] font-extrabold text-emerald-300 bg-emerald-500/10 border border-emerald-400/25 rounded-xl px-2.5 py-1.5 leading-snug">
                ${t('howStep3Desc')}
              </div>
            </div>

            <div onclick="window.__scrollToBoxLineup && window.__scrollToBoxLineup()" class="bg-slate-900/90 hover:bg-slate-800/90 border border-amber-400/30 hover:border-amber-300 rounded-2xl p-3.5 flex flex-col justify-between gap-2 cursor-pointer transition-all active:scale-95">
              <div class="flex items-center justify-between">
                <span class="text-[10px] font-mono font-black text-amber-300">STEP 04</span>
                <span class="material-symbols-outlined text-amber-300 text-[18px]">emoji_events</span>
              </div>
              <h3 class="font-extrabold text-xs sm:text-sm text-white leading-tight">${t('howStep4Title')}</h3>
              <div class="text-[11px] font-extrabold text-amber-300 bg-amber-400/10 border border-amber-400/25 rounded-xl px-2.5 py-1.5 leading-snug">
                ${t('howStep4Desc')}
              </div>
            </div>
          </div>

          <!-- Instant Visual Breakdown: 60% Store Credit Conversion & Bonus Tickets per Tier (Clickable!) -->
          <div class="mt-3.5 pt-3.5 border-t border-slate-800/90">
            <div class="flex items-center gap-1.5 text-[11px] font-bold text-emerald-300 mb-2.5">
              <span class="material-symbols-outlined text-[15px]">verified_user</span>
              <span>${t('howCreditExampleTitle')}</span>
            </div>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <button type="button" onclick="window.__quickBuyTierByIndex && window.__quickBuyTierByIndex(0)" class="bg-slate-900/70 hover:bg-slate-800 border border-slate-800 hover:border-amber-400/60 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition-all active:scale-95 text-left">
                <span class="font-mono font-bold text-slate-200">${t('howCreditEx1')}</span>
                <span class="font-black text-amber-300 bg-amber-400/15 px-2 py-0.5 rounded-full text-[11px] whitespace-nowrap">${t('howCreditEx1Sub')}</span>
              </button>
              <button type="button" onclick="window.__quickBuyTierByIndex && window.__quickBuyTierByIndex(1)" class="bg-slate-900/70 hover:bg-slate-800 border border-slate-800 hover:border-amber-400/60 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition-all active:scale-95 text-left">
                <span class="font-mono font-bold text-slate-200">${t('howCreditEx2')}</span>
                <span class="font-black text-amber-300 bg-amber-400/15 px-2 py-0.5 rounded-full text-[11px] whitespace-nowrap">${t('howCreditEx2Sub')}</span>
              </button>
              <button type="button" onclick="window.__quickBuyTierByIndex && window.__quickBuyTierByIndex(2)" class="bg-slate-900/70 hover:bg-slate-800 border border-slate-800 hover:border-amber-400/60 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs cursor-pointer transition-all active:scale-95 text-left">
                <span class="font-mono font-bold text-slate-200">${t('howCreditEx3')}</span>
                <span class="font-black text-amber-300 bg-amber-400/15 px-2 py-0.5 rounded-full text-[11px] whitespace-nowrap">${t('howCreditEx3Sub')}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <!-- Main Showcase: 3 Fixed-Price Tiers (Selectable 3 Items each) -->
      <section id="box_lineup" class="mb-16">
        <div class="flex justify-between items-end mb-6">
          <div>
            <span class="text-xs font-black text-primary uppercase tracking-widest">100% AUTHENTIC FIXED-PRICE COMMERCE</span>
            <h2 class="text-2xl md:text-3xl font-black text-gray-900 mt-1">${t('lineupSectionTitle')}</h2>
          </div>
          <span class="text-xs text-gray-500 hidden sm:block">${t('lineupSectionSub')}</span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-3 gap-6">
          ${boxes.map(box => renderProductTierCard(box)).join('')}
        </div>
      </section>

    </main>
    ${!loggedIn ? `
    <!-- Sticky Floating 4,000W 3-Second Signup Bar (Kakao + LINE for all languages) -->
    <div id="sticky-welcome-cta" class="fixed left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-lg z-40 bottom-[calc(70px+var(--safe-bottom,env(safe-area-inset-bottom,0px)))] pointer-events-auto">
      <div class="bg-slate-950/95 backdrop-blur-md border border-amber-400/50 rounded-2xl px-3 py-2.5 shadow-2xl shadow-black/40 flex items-center justify-between gap-2">
        <div class="min-w-0 flex-1">
          <p class="text-[10px] font-extrabold text-amber-300 leading-none mb-0.5 truncate">${getPromoCopy().stickyBadge}</p>
          <p class="text-[11px] sm:text-xs font-black text-white truncate">${getPromoCopy().stickyText}</p>
        </div>
        <div class="shrink-0 flex items-center gap-1.5">
          ${getCurrentLanguage() !== 'ko' ? `
          <button type="button" onclick="window.__quickLineLogin && window.__quickLineLogin('home')" class="px-2.5 py-2 bg-[#06C755] hover:bg-[#05B34C] text-white font-black text-[11px] rounded-xl shadow-md active:scale-95 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap">
            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
            <span>LINE</span>
          </button>
          <button type="button" onclick="window.__quickKakaoLogin && window.__quickKakaoLogin('home')" class="px-2.5 py-2 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] font-black text-[11px] rounded-xl shadow-md active:scale-95 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap">
            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
            <span>Kakao</span>
          </button>
          ` : `
          <button type="button" onclick="window.__quickKakaoLogin && window.__quickKakaoLogin('home')" class="px-2.5 py-2 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] font-black text-[11px] rounded-xl shadow-md active:scale-95 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap">
            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
            <span>카카오</span>
          </button>
          <button type="button" onclick="window.__quickLineLogin && window.__quickLineLogin('home')" class="px-2.5 py-2 bg-[#06C755] hover:bg-[#05B34C] text-white font-black text-[11px] rounded-xl shadow-md active:scale-95 transition-all flex items-center gap-1 cursor-pointer whitespace-nowrap">
            <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
            <span>LINE</span>
          </button>
          `}
        </div>
      </div>
    </div>
    ` : (() => {
      const buyCopy = getLoggedInBuyCopy(userPts);
      return `
    <!-- Unified Sticky Floating Quick-Buy Bar for All Logged-In Users -->
    <div id="sticky-first-buy-cta" class="fixed left-3 right-3 sm:left-1/2 sm:-translate-x-1/2 sm:max-w-lg z-40 bottom-[calc(70px+var(--safe-bottom,env(safe-area-inset-bottom,0px)))] pointer-events-auto">
      <div class="bg-slate-950/95 backdrop-blur-md border border-amber-400/60 rounded-2xl px-3.5 py-2.5 shadow-2xl shadow-black/40 flex items-center justify-between gap-2.5">
        <div class="min-w-0 flex-1">
          <p class="text-[10px] font-extrabold text-amber-300 leading-none mb-0.5 truncate">${buyCopy.stickyBadge}</p>
          <p class="text-[11px] sm:text-xs font-black text-white truncate">${buyCopy.stickyText}</p>
        </div>
        <button type="button" onclick="window.__quickBuyStarterTier && window.__quickBuyStarterTier()" class="shrink-0 px-3.5 py-2 bg-gradient-to-r from-amber-400 to-amber-500 hover:from-amber-300 hover:to-amber-400 text-slate-950 font-black text-xs rounded-xl shadow-md active:scale-95 transition-all cursor-pointer whitespace-nowrap">
          ${buyCopy.stickyBtn}
        </button>
      </div>
    </div>
      `;
    })()}
    <div id="home-modal-container"></div>`;

  // Setup Timers
  setTimeout(() => {
    raffles.forEach((raffle, idx) => {
      if (raffle.status === 'closed') return;
      const el = document.getElementById(`super-timer-${idx}`);
      if (!el) return;
      const interval = setInterval(() => {
        const remaining = raffle.endTime - Date.now();
        if (remaining <= 0) {
          el.textContent = '00:00:00';
          clearInterval(interval);
          checkAndResolveRaffleExpirations();
          return;
        }
        el.textContent = formatTime(remaining);
      }, 1000);
      countdownIntervals.push(interval);
    });
  }, 100);

  // Fixed-Price Product Direct Purchase Modal Trigger
  window.__openProductPurchase = (itemId, tierId) => {
    openProductPurchaseModal(itemId, tierId);
  };

  // Open Tier Product Selector (defaults to first item of the tier, allows 3-way toggle inside modal)
  window.__openTierProductSelect = (tierId) => {
    const tiers = getRandomBoxTiers();
    const tier = tiers.find(t => t.id === tierId) || tiers[0];
    const firstItem = tier?.items?.[0];
    openProductPurchaseModal(firstItem?.id, tier.id);
  };

  // Handlers
  window.__requireLoginForRaffle = () => {
    requireLogin(t('loginForRaffleMsg'));
  };

  window.__openApplyTicketModal = (raffleId, title, tickets) => {
    if (!requireLogin()) return;
    const dailyStats = getDailyRaffleStats(raffleId);
    if (dailyStats.remaining <= 0) {
      alert(t('dailyCapAlert'));
      return;
    }
    const container = document.getElementById('home-modal-container') || document.body;
    const existing = document.getElementById('apply-ticket-modal');
    if (existing) existing.remove();
    container.insertAdjacentHTML('beforeend', renderApplyTicketModal(raffleId, title, tickets));
  };

  window.__closeApplyTicketModal = () => {
    const modal = document.getElementById('apply-ticket-modal');
    if (modal) modal.remove();
  };

  window.__confirmApplyTickets = async (raffleId) => {
    if (!requireLogin()) return;
    const input = document.getElementById('apply-ticket-input');
    const count = parseInt(input?.value || '1', 10);

    const dailyStats = getDailyRaffleStats(raffleId);
    if (dailyStats.remaining <= 0) {
      alert(t('dailyCapAlert'));
      return;
    }
    if (count > dailyStats.remaining) {
      alert(t('dailyCapExceedAlert', { rem: dailyStats.remaining }));
      return;
    }

    try {
      const res = await applyGoldenTicketsToRaffle(raffleId, count);
      const title = res.raffle?.title || 'Special Raffle';
      alert(t('entrySuccessAlert', { title, count, rem: res.remainingTickets, daily: Math.max(0, dailyStats.remaining - count) }));
      window.__closeApplyTicketModal();
      window.location.reload();
    } catch (err) {
      alert(err.message || t('entryFailedAlert'));
    }
  };

  window.__openTransparencyModal = (raffleId) => {
    const renderModal = () => {
      const container = document.getElementById('home-modal-container') || document.body;
      const existing = document.getElementById('transparency-modal');
      if (existing) existing.remove();
      container.insertAdjacentHTML('beforeend', renderTransparencyModal(raffleId));
    };
    renderModal();
    // On-demand fetch of scalable subcollection entries (never blocks home page load)
    fetchRaffleEntries(raffleId).then(() => {
      if (document.getElementById('transparency-modal')) renderModal();
    }).catch(() => {});
  };

  window.__closeTransparencyModal = () => {
    const modal = document.getElementById('transparency-modal');
    if (modal) modal.remove();
  };

  window.__scrollToBoxLineup = () => {
    const el = document.getElementById('box_lineup');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  window.__quickBuyTierByIndex = (tierIdx = 0) => {
    const allBoxes = getRandomBoxTiers();
    const targetBox = allBoxes[tierIdx] || allBoxes[0];
    if (!targetBox) {
      window.__scrollToBoxLineup();
      return;
    }
    const firstItem = (targetBox.items || [])[0];
    if (firstItem) {
      openProductPurchaseModal(firstItem.id, targetBox.id);
    } else {
      window.__scrollToBoxLineup();
    }
  };

  window.__quickBuyStarterTier = () => {
    window.__quickBuyTierByIndex(0);
  };

  window.__cancelTicket = async (raffleId, ticketId) => {
    if (!requireLogin()) return;
    if (!confirm(t('cancelEntryConfirm'))) return;
    try {
      const res = await cancelGoldenTicketApplication(raffleId, ticketId);
      alert(t('cancelEntrySuccess', { rem: res.newAvailableBalance }));
      window.__closeTransparencyModal();
      window.location.reload();
    } catch (err) {
      alert(err.message || t('cancelFailedAlert'));
    }
  };

  return html;
}

export function cleanup() {
  clearTimers();
  delete window.__requireLoginForRaffle;
  delete window.__openApplyTicketModal;
  delete window.__closeApplyTicketModal;
  delete window.__confirmApplyTickets;
  delete window.__openTransparencyModal;
  delete window.__closeTransparencyModal;
  delete window.__cancelTicket;
  delete window.__openProductPurchase;
  delete window.__openTierProductSelect;
  delete window.__scrollToBoxLineup;
  delete window.__quickBuyTierByIndex;
  delete window.__quickBuyStarterTier;
}
