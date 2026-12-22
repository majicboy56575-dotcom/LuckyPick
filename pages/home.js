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
import { isLoggedIn, requireLogin, getCurrentAuthUser, isInAppBrowser, openInExternalBrowser } from '../services/auth.js';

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
    h1Line2: '1,000원 구매 시 순금 골드바 응모권 2장!',
    b1: '<strong>5,000원 정품(보조배터리 5000mAh)</strong> ➔ 지원금 적용 <strong class="text-amber-300">단 1,000원</strong> 구매!',
    b2: '구매 즉시 <strong class="text-amber-300">순금 골드바 1g · 배민 5만 원권 · 에어팟 응모권 2장</strong> 무료 증정',
    b3: '배송 전 단순변심 시 <strong>스토어 적립금(60%) 전환 가능</strong> <span class="text-amber-300 font-bold">(증정된 응모권 그대로 유지!)</span>',
    ctaHeader: '🎁 3초 간편 가입하고 4,000원 쇼핑 지원금 받기',
    altCta: '이메일 · Google',
    stickyBadge: '🎁 선착순 300명 한정',
    stickyText: '4,000원 쇼핑 지원금 + 순금 골드바 응모권 2장',
    stickyBtn: '3초 받기',
    loggedIn1000Btn: '🎁 내 4,000원 쓰고 단 1,000원에 구매 (응모권 2장)',
    loggedInStickyBadge: '🎁 4,000원 지원금 보유 중!',
    loggedInStickyText: '단 1,000원에 구매하고 순금 골드바 응모권 2장 받기',
    loggedInStickyBtn: '1,000원 구매',
  },
  th: {
    badge: 'จำกัด 300 คนแรกเท่านั้น!',
    h1Line1: 'สมัครปุ๊บ <span class="text-white">รับฟรี 4,000 วอน!</span>',
    h1Line2: 'ช้อป 1,000 วอน รับสิทธิ์ลุ้นทองคำแท่ง 2 ใบ!',
    b1: '<strong>พาวเวอร์แบงก์มินิ 5000mAh ของแท้ 5,000 วอน</strong> ➔ ใช้ส่วนลดจ่ายแค่ <strong class="text-amber-300">1,000 วอน!</strong>',
    b2: 'ช้อปปุ๊บ รับฟรี <strong class="text-amber-300">สิทธิ์ลุ้นทองคำแท่ง 1g · AirPods · แบรนด์เนม 2 ใบ</strong>',
    b3: 'เปลี่ยนใจก่อนจัดส่ง <strong>แลกเป็นพอยต์คืน 60% ได้</strong> <span class="text-amber-300 font-bold">(สิทธิ์ลุ้นยังคงอยู่ครบ!)</span>',
    ctaHeader: '🎁 สมัครง่ายใน 3 วิ รับฟรีทันที 4,000 วอน',
    altCta: 'อีเมล · Google',
    stickyBadge: '🎁 จำกัด 300 คนแรก',
    stickyText: 'รับฟรี 4,000 วอน + สิทธิ์ลุ้นทองคำแท่ง 2 ใบ',
    stickyBtn: 'รับเลย 3 วิ',
    loggedIn1000Btn: '🎁 ใช้ 4,000 วอน ซื้อแค่ 1,000 วอน (รับตั๋ว 2 ใบ)',
    loggedInStickyBadge: '🎁 คุณมีเครดิต 4,000 วอน!',
    loggedInStickyText: 'จ่ายแค่ 1,000 วอน รับตั๋วลุ้นทองคำแท่ง 2 ใบ',
    loggedInStickyBtn: 'ซื้อ 1,000 วอน',
  },
  en: {
    badge: 'Limited to First 300 Signups',
    h1Line1: 'Sign Up & <span class="text-white">Get ₩4,000 Free!</span>',
    h1Line2: 'Shop for ₩1,000 & Get 2 Gold Bar Tickets!',
    b1: '<strong>₩5,000 Genuine Mini Power Bank 5000mAh</strong> ➔ Only <strong class="text-amber-300">₩1,000</strong> with credit!',
    b2: 'Instant <strong class="text-amber-300">2 Free Raffle Tickets</strong> for 24K Gold Bar 1g · AirPods · Luxury Prizes',
    b3: 'Convert to <strong>60% Store Credit</strong> before shipping <span class="text-amber-300 font-bold">(Keep all raffle tickets!)</span>',
    ctaHeader: '🎁 3-Sec Signup & Get ₩4,000 Instantly',
    altCta: 'Email · Google',
    stickyBadge: '🎁 First 300 Only',
    stickyText: '₩4,000 Free + 2 Gold Bar Tickets',
    stickyBtn: 'Claim Now',
    loggedIn1000Btn: '🎁 Use ₩4,000 Credit → Buy for ₩1,000 (2 Tickets)',
    loggedInStickyBadge: '🎁 ₩4,000 Credit Ready!',
    loggedInStickyText: 'Pay only ₩1,000 & get 2 Gold Bar tickets',
    loggedInStickyBtn: 'Buy ₩1,000',
  },
  vi: {
    badge: 'Giới hạn 300 người đầu tiên',
    h1Line1: 'Đăng ký nhận ngay <span class="text-white">4,000 KRW!</span>',
    h1Line2: 'Mua 1,000 KRW tặng 2 vé bốc thăm Vàng 24K!',
    b1: '<strong>Sạc dự phòng mini 5000mAh 5,000 KRW</strong> ➔ Giảm còn <strong class="text-amber-300">1,000 KRW</strong>!',
    b2: 'Tặng ngay <strong class="text-amber-300">2 vé bốc thăm Vàng 24K 1g · AirPods · Hàng hiệu</strong>',
    b3: 'Đổi ý trước khi giao? <strong>Hoàn 60% điểm</strong> <span class="text-amber-300 font-bold">(Vẫn giữ nguyên vé!)</span>',
    ctaHeader: '🎁 Đăng ký 3 giây nhận ngay 4,000 KRW',
    altCta: 'Email · Google',
    stickyBadge: '🎁 300 người đầu',
    stickyText: 'Tặng 4,000 KRW + 2 vé Vàng 24K',
    stickyBtn: 'Nhận ngay',
  },
  id: {
    badge: 'Terbatas 300 Pendaftar Pertama',
    h1Line1: 'Daftar & <span class="text-white">Gratis ₩4,000!</span>',
    h1Line2: 'Belanja ₩1,000 Dapat 2 Tiket Emas 24K!',
    b1: '<strong>Power Bank Mini 5000mAh ₩5,000</strong> ➔ Bayar hanya <strong class="text-amber-300">₩1,000</strong>!',
    b2: 'Gratis <strong class="text-amber-300">2 Tiket Undian Emas Batangan 1g · AirPods · Hadiah Mewah</strong>',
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
  const userPts = loggedIn ? getUserPoints() : 0;
  const lang = getCurrentLanguage();
  const items = box.items || [];
  const primaryItem = items[0] || { id: box.id, name: locTierName(box), image: 'assets/products/powerbank_mini_usbc.jpg', retailPrice: box.price };
  const primaryName = locItemName(primaryItem);
  const isStarter5k = Number(box.price) === 5000;
  const effectivePts = loggedIn && userPts > 0 ? Math.min(userPts, box.price) : 0;
  const discountedPrice = Math.max(0, box.price - effectivePts);
  const canPayFullWithPts = loggedIn && userPts >= box.price;

  const buyClick = items.length === 1
    ? `window.__openProductPurchase('${primaryItem.id}', '${box.id}')`
    : `window.__openTierProductSelect('${box.id}')`;

  const promoPriceTag = !loggedIn && isStarter5k
    ? (lang === 'ko' ? '신규 가입 시 ₩1,000' : lang === 'th' ? 'สมาชิกใหม่ ₩1,000' : lang === 'vi' ? 'Thành viên mới ₩1,000' : '₩1,000 w/ Welcome Credit')
    : '';

  return `
    <div class="relative bg-white rounded-2xl border border-slate-200/90 shadow-xs hover:shadow-md hover:border-primary/40 transition-all duration-200 flex flex-col overflow-hidden group">
      <!-- Large Real E-Commerce Product Photo -->
      <div onclick="${buyClick}" class="relative w-full h-48 sm:h-52 bg-slate-50/80 border-b border-slate-100 flex items-center justify-center p-4 cursor-pointer overflow-hidden">
        <img src="${primaryItem.image || 'assets/products/powerbank_mini_usbc.jpg'}" alt="${primaryName}" onerror="this.onerror=null; this.src='assets/products/powerbank_mini_usbc.jpg';" class="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105">
        <span class="absolute top-2.5 left-2.5 bg-slate-900/90 text-amber-300 font-black text-[11px] px-2.5 py-1 rounded-full inline-flex items-center gap-1 shadow-xs">
          <span class="material-symbols-outlined text-[13px] text-amber-400">confirmation_number</span>
          <span>${t('goldenTicketBonus', { n: box.goldenTickets })}</span>
        </span>
        ${isStarter5k ? `
          <span class="absolute top-2.5 right-2.5 bg-primary text-white font-extrabold text-[10px] px-2 py-0.5 rounded-full shadow-xs">BEST</span>
        ` : ''}
      </div>

      <!-- Clean Product Details -->
      <div class="p-3.5 sm:p-4 flex-grow flex flex-col justify-between gap-3">
        <div class="space-y-1.5">
          <h3 onclick="${buyClick}" class="font-black text-base sm:text-lg text-slate-900 leading-snug line-clamp-2 cursor-pointer hover:text-primary transition-colors">${primaryName}</h3>

          <!-- Price Row -->
          <div class="flex items-baseline gap-2 flex-wrap">
            ${canPayFullWithPts ? `
              <span class="text-xs text-slate-400 line-through font-mono">₩${box.price.toLocaleString()}</span>
              <span class="font-black text-xl text-primary font-mono leading-none">₩0</span>
              <span class="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">${lang === 'ko' ? '포인트 전액 결제' : lang === 'th' ? 'จ่ายด้วยพอยต์ทั้งหมด' : 'Pay Full w/ Points'}</span>
            ` : effectivePts > 0 ? `
              <span class="text-xs text-slate-400 line-through font-mono">₩${box.price.toLocaleString()}</span>
              <span class="font-black text-xl text-primary font-mono leading-none">₩${discountedPrice.toLocaleString()}</span>
              <span class="text-[10px] font-extrabold text-emerald-700 bg-emerald-50 border border-emerald-200 px-1.5 py-0.5 rounded-md">${lang === 'ko' ? '포인트 적용가' : lang === 'th' ? 'ใช้พอยต์แล้ว' : 'With Points'}</span>
            ` : `
              <span class="font-black text-xl text-slate-900 font-mono leading-none">₩${box.price.toLocaleString()}</span>
              ${promoPriceTag ? `<span class="text-[11px] font-extrabold text-primary bg-blue-50 border border-blue-100 px-2 py-0.5 rounded-md">${promoPriceTag}</span>` : ''}
            `}
          </div>

          ${items.length > 1 ? `
          <!-- Multi-item selector chips (only shown if tier has 2+ items) -->
          <div class="pt-1.5 space-y-1">
            <span class="text-[10px] font-bold text-slate-400 block">${t('selectableItemsLabel')}</span>
            <div class="flex flex-wrap gap-1.5">
              ${items.map(it => {
                const itName = locItemName(it);
                return `
                <button type="button" onclick="window.__openProductPurchase('${it.id}', '${box.id}')" class="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 hover:bg-blue-50 border border-slate-200 hover:border-primary/40 text-[11px] font-bold text-slate-700 cursor-pointer transition-colors">
                  <img src="${it.image || 'assets/products/powerbank_mini_usbc.jpg'}" alt="${itName}" onerror="this.onerror=null; this.src='assets/products/powerbank_mini_usbc.jpg';" class="w-5 h-5 rounded object-contain bg-white">
                  <span class="truncate max-w-[140px]">${itName}</span>
                </button>`;
              }).join('')}
            </div>
          </div>
          ` : ''}
        </div>

        <!-- Single Primary Buy Button -->
        <button onclick="${buyClick}" class="w-full py-2.5 sm:py-3 bg-primary hover:bg-blue-700 text-white font-black rounded-xl shadow-xs active:scale-95 transition-all flex items-center justify-center gap-1.5 text-xs sm:text-sm cursor-pointer">
          <span class="material-symbols-outlined text-base sm:text-lg">shopping_bag</span>
          <span>${loggedIn ? (canPayFullWithPts ? (lang === 'ko' ? '포인트로 바로 구매하기' : lang === 'th' ? 'ซื้อด้วยพอยต์ทันที' : 'Buy Instantly w/ Points') : effectivePts > 0 ? (lang === 'ko' ? `₩${discountedPrice.toLocaleString()}에 구매하기` : `Buy for ₩${discountedPrice.toLocaleString()}`) : t('buySelectedProduct')) : t('loginToBuyProduct')}</span>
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

  const totalEntriesCount = Number(groupData.totalActiveEntries ?? groupData.totalParticipants ?? raffle.entries?.length ?? 0).toLocaleString();

  return `
    <div class="relative bg-white text-slate-900 rounded-2xl p-3.5 sm:p-4 border ${isClosed ? 'border-slate-200 bg-slate-50/90 opacity-90' : 'border-slate-200/90 hover:border-primary/40'} shadow-sm hover:shadow-md transition-all overflow-hidden flex flex-col justify-between">
      <div>
        <!-- Compact Horizontal Header (Thumbnail Left + Info Right) -->
        <div class="flex items-center gap-3 mb-2.5">
          <!-- Clean Square Thumbnail -->
          <div class="relative w-24 h-24 sm:w-28 sm:h-28 rounded-xl overflow-hidden bg-slate-50 border border-slate-200/80 shrink-0 flex items-center justify-center p-1.5 group">
            <img src="${raffle.imageUrl || 'https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=600&auto=format&fit=crop&q=80'}" alt="${raffle.title}" onerror="this.onerror=null; this.src='https://images.unsplash.com/photo-1695048133142-1a20484d2569?w=600&auto=format&fit=crop&q=80';" class="w-full h-full object-contain transition-transform duration-300 group-hover:scale-105">
            ${isClosed ? `
              <div class="absolute inset-0 bg-slate-900/60 flex items-center justify-center z-10">
                <span class="px-2 py-0.5 bg-white text-slate-900 font-black text-[10px] tracking-wider rounded-md shadow-xs">
                  ${t('raffleClosedStamp')}
                </span>
              </div>
            ` : ''}
          </div>

          <!-- Right Info Column -->
          <div class="min-w-0 flex-1 space-y-1">
            <!-- Status & Timer Pills -->
            <div class="flex items-center gap-1.5 flex-wrap">
              ${isClosed ? `
                <span class="bg-slate-100 text-slate-600 border border-slate-200 font-extrabold text-[10px] px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                  <span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span>
                  ${t('raffleClosedBadge')}
                </span>
              ` : `
                <span class="bg-blue-50 text-primary border border-blue-200 font-extrabold text-[10px] px-2 py-0.5 rounded-full inline-flex items-center gap-1">
                  <span class="w-1.5 h-1.5 rounded-full bg-primary animate-pulse"></span>
                  ${t('raffleLiveBadge')}
                </span>
              `}
              <span class="bg-slate-100 text-slate-700 font-mono text-[10px] font-semibold px-2 py-0.5 rounded-full border border-slate-200 inline-flex items-center gap-1">
                <span class="material-symbols-outlined text-slate-500 text-[12px]">timer</span>
                <span id="super-timer-${index}">${formatTime(remaining)}</span>
              </span>
            </div>

            <!-- Title -->
            <h4 class="font-black text-base sm:text-lg text-slate-900 tracking-tight leading-tight line-clamp-2">${translateRaffleTitle(raffle)}</h4>

            <!-- Retail Value -->
            <div class="flex items-baseline gap-1.5 flex-wrap">
              <span class="text-sm sm:text-base font-black text-primary font-mono leading-none">${t('retailValueApprox', { price: Number(raffle.retailPrice || 0).toLocaleString() })}</span>
            </div>

            <!-- Tax Notice (22% only for prizes strictly over ₩50,000; ₩50,000 & below are tax-free) -->
            ${Number(raffle.retailPrice || 0) > 50000
              ? `<p class="text-[10px] text-slate-500 leading-tight">${t('taxNoticeShort')}</p>`
              : `<p class="text-[10px] text-emerald-700 font-bold leading-tight">${t('taxFreeShort')}</p>`}
          </div>
        </div>

        <!-- Slim Queue Section -->
        <div class="pt-2.5 mb-2.5 border-t border-slate-100 space-y-2">
          <div class="flex justify-between items-center gap-2 text-[11px]">
            <span class="text-slate-600 font-mono">
              ${t('totalEntriesLabel')}: <strong class="text-slate-900">${totalEntriesCount}${t('ticketUnit')}</strong>
            </span>
            <button onclick="window.__openTransparencyModal('${raffle.id}')" class="inline-flex items-center gap-1 text-slate-600 hover:text-primary font-bold text-[11px] transition-colors cursor-pointer">
              <span class="material-symbols-outlined text-[13px] text-primary">visibility</span>
              <span class="underline underline-offset-2">${t('viewTransparencyBtnShort')}</span>
            </button>
          </div>

          <!-- Compact Group Bars -->
          <div class="grid grid-cols-2 sm:grid-cols-3 gap-1.5 text-xs">
            ${groupData.groups.slice(0, 3).map(g => `
              <div class="px-2.5 py-1.5 rounded-xl border ${g.isComplete ? 'bg-emerald-50 border-emerald-200 text-emerald-800' : 'bg-slate-50 border-slate-200 text-slate-700'}">
                <div class="flex justify-between text-[10px] mb-1">
                  <span class="font-bold">${t('groupLabel')} ${g.groupNumber}</span>
                  <span class="font-mono font-bold">${g.count}/${g.unitSize}</span>
                </div>
                <div class="w-full bg-slate-200/80 h-1.5 rounded-full overflow-hidden">
                  <div class="h-full ${g.isComplete ? 'bg-emerald-500' : 'bg-primary'}" style="width: ${Math.min(100, (g.count / g.unitSize) * 100)}%"></div>
                </div>
              </div>
            `).join('')}
          </div>

          <!-- 1-Line Auto Refund Guarantee -->
          <div class="flex items-center gap-1 text-[10px] text-emerald-700 font-semibold">
            <span class="material-symbols-outlined text-[13px] shrink-0">verified_user</span>
            <span class="truncate">${t('raffleRefundGuarantee')}</span>
          </div>
        </div>
      </div>

      <!-- Single Primary Action Button -->
      <div>
        ${isClosed ? `
          <button disabled class="w-full py-2.5 bg-slate-100 text-slate-400 font-black rounded-xl cursor-not-allowed text-xs">
            ${t('raffleClosedBtn')}
          </button>
        ` : groupData.isFull ? `
          <button disabled class="w-full py-2.5 bg-slate-100 text-slate-600 border border-slate-200 font-black rounded-xl cursor-not-allowed text-xs">
            ✓ 모집 정원 마감 (${groupData.maxGroups}그룹 완료 · 추첨 대기)
          </button>
        ` : loggedIn ? `
          <button onclick="${getAvailableGoldenTicketsCount() > 0 ? `window.__openApplyTicketModal('${raffle.id}', '${translateRaffleTitle(raffle).replace(/'/g, "\\'")}', ${getAvailableGoldenTicketsCount()})` : `window.__quickBuyStarterTier && window.__quickBuyStarterTier()`}" class="w-full py-2.5 sm:py-3 bg-primary hover:bg-blue-700 text-white font-black rounded-xl shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1.5 text-sm cursor-pointer">
            <span class="material-symbols-outlined text-lg">confirmation_number</span>
            <span>${getAvailableGoldenTicketsCount() > 0 ? t('enterWithGoldenTicketBtn') : (getCurrentLanguage() === 'ko' ? '상품 구매하고 응모권 2장 받기' : getCurrentLanguage() === 'th' ? 'ช้อปสินค้าเพื่อรับตั๋ว 2 ใบ' : 'Buy Item & Get 2 Tickets')}</span>
          </button>
        ` : `
          <button onclick="window.__requireLoginForRaffle()" class="w-full py-2.5 sm:py-3 bg-slate-900 hover:bg-slate-800 text-white font-black rounded-xl shadow-sm transition-all active:scale-95 flex items-center justify-center gap-1.5 text-sm cursor-pointer">
            <span class="material-symbols-outlined text-lg">confirmation_number</span>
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
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 modal-backdrop" id="transparency-modal" onclick="if(event.target===this)window.__closeTransparencyModal()">
      <div class="bg-white w-full max-w-xl rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 max-h-[88dvh] flex flex-col">
        <div class="px-4 py-3 bg-slate-900 text-white flex justify-between items-center shrink-0">
          <div class="min-w-0 pr-2">
            <div class="flex items-center gap-1.5 flex-wrap">
              <span class="text-[10px] font-black bg-amber-400 text-slate-950 px-2 py-0.5 rounded-full uppercase">${t('fairDrawBadge')}</span>
              <span class="text-[11px] text-slate-400 font-mono">${t('unitPerWinner', { n: raffle.unitSize || 200 })}</span>
            </div>
            <h3 class="text-base sm:text-lg font-bold mt-0.5 text-white truncate">${translateRaffleTitle(raffle)}</h3>
            <p class="text-[11px] text-slate-300">${t('retailPriceLabel')}: ${t('retailValueApprox', { price: Number(raffle.retailPrice || 0).toLocaleString() })}</p>
          </div>
          <button onclick="window.__closeTransparencyModal()" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white shrink-0">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <div class="p-3.5 sm:p-4 overflow-y-auto space-y-3 custom-scrollbar">
          ${groupData.groups.map(g => {
            const groupWinner = (raffle.winners || []).find(w => w.groupNumber === g.groupNumber);
            return `
            <div class="border border-slate-200 rounded-xl overflow-hidden shadow-xs">
              <div class="px-3 py-2 bg-slate-50 border-b border-slate-200 flex justify-between items-center gap-2">
                <div class="flex items-center gap-1.5 flex-wrap">
                  <span class="font-black text-xs text-gray-900">${t('groupLabel')} #${g.groupNumber}</span>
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
                ${g.hasMyTicket ? `<span class="text-[11px] font-black text-primary shrink-0">${t('myTicketsIncluded', { n: g.myTicketCount })}</span>` : ''}
              </div>

              <div class="divide-y divide-slate-100 max-h-44 overflow-y-auto custom-scrollbar">
                ${g.entries.length === 0 ? `
                  <div class="p-4 text-center text-xs text-gray-400">${t('noGroupEntries')}</div>
                ` : g.entries.map(e => {
                  const isMine = loggedIn && ((authUser?.uid && e.userId === authUser.uid) || (authUser?.email && e.userEmail === authUser.email) || (e.userId === 'my_user_id'));
                  const isWinner = groupWinner && (groupWinner.ticketId === e.ticketId || groupWinner.ticketNumber === e.ticketNumber);
                  
                  return `
                    <div class="px-3 py-2 flex items-center justify-between gap-2 text-xs ${isWinner ? 'bg-amber-100/80 border-l-4 border-amber-500 font-bold' : isMine ? 'bg-blue-50/70 border-l-4 border-primary font-bold' : 'hover:bg-slate-50'}">
                      <div class="flex items-center gap-2 min-w-0">
                        <span class="font-mono text-[11px] text-gray-400 w-7 shrink-0">#${e.slotIndex}</span>
                        <div class="min-w-0">
                          <div class="flex items-center gap-1.5 flex-wrap">
                            <span class="font-bold text-gray-900 truncate">${e.userName}</span>
                            ${isWinner ? `<span class="text-[9px] font-black bg-amber-500 text-slate-950 px-1.5 py-0.2 rounded-full shadow-xs">${t('firstPlaceWinner')}</span>` : ''}
                            ${isMine && !isWinner ? `<span class="text-[9px] font-black bg-primary text-white px-1.5 py-0.2 rounded-full">${t('myTicketTag')}</span>` : ''}
                          </div>
                          <span class="text-[10px] text-gray-400 font-mono block truncate">${e.userEmail}</span>
                        </div>
                      </div>

                      <div class="flex items-center gap-2 shrink-0">
                        <span class="font-mono text-[11px] font-bold text-slate-700 bg-white px-1.5 py-0.5 rounded border border-slate-200">${e.ticketNumber}</span>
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

          <div class="p-3 bg-blue-50 border border-blue-200 rounded-xl text-[11px] text-blue-900 leading-snug space-y-0.5">
            <p><strong>${t('fifoTitle')}</strong></p>
            <p>${t('fifoDesc')}</p>
          </div>
        </div>

        <div class="px-4 py-2.5 bg-gray-50 border-t border-gray-100 flex justify-end shrink-0">
          <button onclick="window.__closeTransparencyModal()" class="px-5 py-2 bg-slate-900 text-white font-bold rounded-xl text-xs hover:bg-slate-800">
            ${t('close')}
          </button>
        </div>
      </div>
    </div>`;
}

function renderApplyTicketModal(raffleId, raffleTitle, userTickets) {
  const dailyStats = getDailyRaffleStats(raffleId);
  const raffleObj = getSuperRaffles().find(r => r.id === raffleId);
  const groupData = raffleObj ? getRaffleGroupData(raffleObj) : { remainingSlots: Infinity, maxGroups: 0, isFull: false };
  const maxAllowed = Math.max(0, Math.min(userTickets, dailyStats.remaining, groupData.remainingSlots));
  const isDailyLimitReached = dailyStats.remaining <= 0 || groupData.isFull;

  return `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 modal-backdrop" id="apply-ticket-modal" onclick="if(event.target===this)window.__closeApplyTicketModal()">
      <div class="bg-white w-full max-w-md max-h-[88dvh] overflow-y-auto rounded-2xl shadow-2xl p-4 sm:p-5 animate-in zoom-in-95 custom-scrollbar">
        <div class="flex justify-between items-center mb-3">
          <h3 class="text-base font-bold text-gray-900">${t('applyTicketTitle')}</h3>
          <button onclick="window.__closeApplyTicketModal()" class="text-gray-400 hover:text-gray-600">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <div class="p-3 bg-slate-50 border border-slate-200 rounded-xl mb-2.5">
          <span class="text-[11px] text-gray-500 font-medium">${t('targetRaffleLabel')}</span>
          <p class="font-bold text-sm text-gray-900 mt-0.5">${raffleTitle}</p>
        </div>

        <!-- Daily Cap Status Badge (Per Product) -->
        <div class="flex items-center justify-between px-3 py-2 ${isDailyLimitReached ? 'bg-amber-50 border-amber-200' : 'bg-indigo-50/80 border-indigo-100'} border rounded-xl mb-3 text-xs">
          <span class="font-bold flex items-center gap-1.5 ${isDailyLimitReached ? 'text-amber-900' : 'text-indigo-900'}">
            <span class="material-symbols-outlined text-sm ${isDailyLimitReached ? 'text-amber-600' : 'text-indigo-600'}">verified_user</span>
            ${t('dailyCapLabel')}
          </span>
          <span class="font-mono font-bold ${isDailyLimitReached ? 'text-amber-700' : 'text-indigo-700'}">
            ${t('dailyCapRemaining', { rem: dailyStats.remaining, limit: dailyStats.limit })}
          </span>
        </div>

        ${isDailyLimitReached ? `
          <div class="p-3 bg-amber-50 border border-amber-200 rounded-xl mb-4 text-xs text-amber-900">
            <p class="font-black text-xs text-amber-950 flex items-center gap-1.5 mb-1">
              <span>⏳</span> ${t('dailyCapReachedTitle')}
            </p>
            <p class="text-amber-800 leading-relaxed">
              ${t('dailyCapReachedDesc')}
            </p>
          </div>
          <button onclick="window.__closeApplyTicketModal()" class="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-xs">
            ${t('confirmCloseBtn')}
          </button>
        ` : userTickets > 0 ? `
          <div class="mb-4">
            <div class="flex justify-between text-xs text-gray-500 mb-1.5">
              <span>${t('myOwnedTickets')}</span>
              <span class="font-bold text-amber-600 font-mono">${userTickets}${t('ticketUnit')}</span>
            </div>

            <label class="block text-xs font-semibold text-gray-700 mb-1">${t('enterTicketQtyLabel', { rem: dailyStats.remaining })}</label>
            <div class="flex items-center gap-2">
              <input type="number" id="apply-ticket-input" min="1" max="${maxAllowed}" value="1" class="flex-grow p-2.5 bg-slate-100 border border-slate-300 rounded-xl font-bold font-mono text-center text-base focus:outline-primary">
              <button onclick="document.getElementById('apply-ticket-input').value = '${maxAllowed}'" class="px-3 py-2.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-xl text-xs font-bold whitespace-nowrap">
                ${t('maxBtn', { n: maxAllowed })}
              </button>
            </div>

            <div class="flex gap-1.5 mt-2">
              <button onclick="document.getElementById('apply-ticket-input').value = '1'" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700">+1</button>
              ${maxAllowed >= 3 ? `<button onclick="document.getElementById('apply-ticket-input').value = '3'" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700">+3</button>` : ''}
              ${maxAllowed >= 5 ? `<button onclick="document.getElementById('apply-ticket-input').value = '5'" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700">+5</button>` : ''}
              ${maxAllowed >= 10 ? `<button onclick="document.getElementById('apply-ticket-input').value = '10'" class="px-2.5 py-1 bg-slate-100 hover:bg-slate-200 rounded-lg text-xs font-semibold text-slate-700">+10</button>` : ''}
            </div>
          </div>

          <div class="flex gap-2">
            <button onclick="window.__closeApplyTicketModal()" class="flex-1 py-2.5 bg-gray-100 text-gray-600 font-bold rounded-xl text-xs hover:bg-gray-200">
              ${t('cancel')}
            </button>
            <button onclick="window.__confirmApplyTickets('${raffleId}')" class="flex-1 py-2.5 bg-gradient-to-r from-amber-500 to-amber-600 text-slate-950 font-black rounded-xl text-xs shadow-md hover:from-amber-400 hover:to-amber-500">
              ${t('confirmEntryBtn')}
            </button>
          </div>
        ` : `
          <div class="p-3 bg-slate-100 rounded-xl text-xs text-gray-500 mb-4">
            ${t('noTicketsNotice')}
          </div>
          <button type="button" onclick="window.__closeApplyTicketModal(); window.__scrollToBoxLineup && window.__scrollToBoxLineup()" class="w-full py-2.5 bg-primary text-white font-bold rounded-xl text-xs shadow-md cursor-pointer">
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

  const starterItem = boxes?.[0]?.items?.[0] || {
    id: 'prod_powerbank_mini',
    name: getCurrentLanguage() === 'ko' ? '미니 보조배터리 5000mAh' : getCurrentLanguage() === 'th' ? 'พาวเวอร์แบงก์มินิ 5000mAh' : 'Mini Power Bank 5000mAh',
    image: 'assets/products/powerbank_mini_usbc.jpg',
    retailPrice: 5000,
  };
  const topRaffle = raffles.find(r => r.featuredOnLanding) || raffles?.[0] || null;
  const lang = getCurrentLanguage();
  const escrowShort = lang === 'ko'
    ? '네이버파이낸셜 에스크로 가입 정식 쇼핑몰'
    : lang === 'th'
      ? 'ร้านค้าของแท้ 100% ระบบคุ้มครองผู้ซื้อ Escrow'
      : lang === 'vi'
        ? 'Cửa hàng chính hãng · Bảo vệ người mua Escrow'
        : 'Official Escrow-Protected Authentic Store';

  const html = `
    <main class="pt-3 sm:pt-5 pb-24 px-3 sm:px-5 max-w-[1280px] mx-auto page-enter">
      
      <!-- Clean White Korean Commerce Hero (Toss / KREAM / Coupang Trust Style) -->
      <section class="mb-6 sm:mb-8">
        <div class="relative rounded-2xl sm:rounded-3xl bg-white p-4 sm:p-6 md:p-7 text-slate-900 shadow-sm border border-slate-200/90">
          <div class="max-w-3xl">
            <!-- Subtle Trust Eyebrow -->
            <div class="flex flex-wrap items-center gap-1.5 mb-2.5">
              <span class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-50 border border-blue-100 rounded-full text-blue-700 font-bold text-[11px]">
                <span class="material-symbols-outlined text-[13px]">verified_user</span>
                <span>${escrowShort}</span>
              </span>
              ${!loggedIn ? `
              <button type="button" onclick="window.__focusHeroLogin && window.__focusHeroLogin()" class="inline-flex items-center gap-1 px-2.5 py-0.5 bg-amber-50 hover:bg-amber-100 border border-amber-200 rounded-full text-amber-800 font-extrabold text-[11px] cursor-pointer transition-colors">
                <span>🎁 ${getPromoCopy().badge}</span>
              </button>
              ` : ''}
            </div>

            ${loggedIn ? `
            <h1 class="font-black text-xl sm:text-3xl leading-snug mb-1.5 tracking-tight text-slate-900">
              ${t('heroHeading1')} <span class="text-primary">${t('heroHeading2')}</span>
            </h1>
            <p class="text-xs sm:text-sm text-slate-500 mb-4 leading-relaxed">
              ${t('heroDesc')}
            </p>
            ` : `
            <h1 onclick="window.__focusHeroLogin && window.__focusHeroLogin()" class="font-black text-[20px] sm:text-3xl leading-tight mb-3 tracking-tight text-slate-900 cursor-pointer">
              ${lang === 'ko'
                ? '가입 즉시 <span class="text-primary">4,000원 지원금</span><br><span class="text-slate-700 text-base sm:text-2xl">보조배터리 1,000원 + 골드바 응모권 2장</span>'
                : `${getPromoCopy().h1Line1.replace('text-white', 'text-primary')}<br><span class="text-slate-700 text-base sm:text-2xl">${getPromoCopy().h1Line2}</span>`}
            </h1>

            <!-- Real Product Visuals Above the Fold with Clear Cause -> Effect Arrow -->
            <div class="relative grid grid-cols-2 gap-2.5 mb-3.5">
              <button type="button" onclick="window.__focusHeroLogin && window.__focusHeroLogin()" class="flex items-center gap-2 p-2.5 bg-slate-50 hover:bg-blue-50/60 border border-slate-200/90 hover:border-blue-200 rounded-2xl text-left transition-all cursor-pointer active:scale-98">
                <img src="${starterItem.image || 'assets/products/powerbank_mini_usbc.jpg'}" alt="${locItemName(starterItem)}" onerror="this.onerror=null; this.src='assets/products/powerbank_mini_usbc.jpg';" class="w-11 h-11 sm:w-14 sm:h-14 rounded-xl object-contain bg-white border border-slate-200 p-1 shrink-0">
                <div class="min-w-0">
                  <span class="text-[10px] font-extrabold text-blue-600 block">${lang === 'ko' ? '① 이거 사면' : lang === 'th' ? '① ช้อปชิ้นนี้' : '① Buy This'}</span>
                  <p class="text-xs font-extrabold text-slate-900 truncate">${locItemName(starterItem)}</p>
                  <div class="flex items-baseline gap-1 mt-0.5">
                    <span class="text-[10px] text-slate-400 line-through font-mono">₩5,000</span>
                    <span class="text-sm font-black text-primary font-mono">₩1,000</span>
                  </div>
                </div>
              </button>
              <div class="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 z-10 w-6 h-6 rounded-full bg-primary text-white shadow-sm flex items-center justify-center text-xs font-black border-2 border-white">➔</div>
              <button type="button" onclick="const sec=document.getElementById('super-raffle-section'); if(sec) sec.scrollIntoView({behavior:'smooth'});" class="flex items-center gap-2 p-2.5 bg-amber-50/50 hover:bg-amber-50 border border-amber-200/80 rounded-2xl text-left transition-all cursor-pointer active:scale-98 pl-3.5">
                <img src="${topRaffle?.imageUrl || 'assets/products/samsung_goldbar_1g.jpg'}" alt="${topRaffle ? translateRaffleTitle(topRaffle) : 'Gold Bar 1g'}" onerror="this.onerror=null; this.src='assets/products/samsung_goldbar_1g.jpg';" class="w-11 h-11 sm:w-14 sm:h-14 rounded-xl object-contain bg-white border border-amber-200 p-1 shrink-0">
                <div class="min-w-0">
                  <span class="text-[10px] font-extrabold text-amber-700 block">${lang === 'ko' ? '② 추첨권 공짜!' : lang === 'th' ? '② รับตั๋วฟรี!' : '② Free Tickets!'}</span>
                  <p class="text-xs font-extrabold text-slate-900 truncate">${topRaffle ? translateRaffleTitle(topRaffle) : (lang === 'ko' ? '순금 골드바 1g' : 'Pure Gold Bar 1g')}</p>
                  <span class="inline-block text-[10px] font-black text-amber-700 mt-0.5">${lang === 'ko' ? '추첨권 2장 무료' : lang === 'th' ? 'รับตั๋วฟรี 2 ใบ' : '2 Free Tickets'}</span>
                </div>
              </button>
            </div>
            `}

            <div class="flex flex-wrap items-center gap-2 sm:gap-3">
              ${loggedIn ? (() => {
                const buyCopy = getLoggedInBuyCopy(userPts);
                const usePtsLabel = lang === 'ko' ? '사용하기 →' : lang === 'th' ? 'ใช้เลย →' : lang === 'vi' ? 'Dùng ngay →' : 'Use →';
                const enterTktLabel = lang === 'ko' ? '응모하기 →' : lang === 'th' ? 'ลุ้นรางวัล →' : lang === 'vi' ? 'Tham gia →' : 'Enter →';
                window.__scrollToSuperRaffles = () => {
                  const sec = document.getElementById('super-raffle-section');
                  if (sec) sec.scrollIntoView({ behavior: 'smooth', block: 'start' });
                };
                return `
              <div class="w-full sm:w-auto grid grid-cols-2 gap-2.5">
                <button type="button" onclick="window.__quickBuyStarterTier && window.__quickBuyStarterTier()" class="flex flex-col justify-between px-3.5 py-2.5 bg-blue-50/80 hover:bg-blue-50 rounded-2xl border-2 border-primary/40 hover:border-primary shadow-2xs transition-all active:scale-95 cursor-pointer text-left">
                  <div class="flex items-center justify-between gap-1.5 w-full">
                    <span class="text-slate-600 text-[10px] sm:text-[11px] font-bold">${t('myPointsLabel')}</span>
                    <span class="text-[10px] font-black text-white bg-primary px-1.5 py-0.5 rounded-md whitespace-nowrap">${usePtsLabel}</span>
                  </div>
                  <span class="font-black text-primary text-base sm:text-lg font-mono tracking-tight mt-0.5">₩${userPts.toLocaleString()} P</span>
                </button>
                <button type="button" onclick="window.__scrollToSuperRaffles && window.__scrollToSuperRaffles()" class="flex flex-col justify-between px-3.5 py-2.5 bg-amber-50/80 hover:bg-amber-50 rounded-2xl border-2 border-amber-300/80 hover:border-amber-400 shadow-2xs transition-all active:scale-95 cursor-pointer text-left">
                  <div class="flex items-center justify-between gap-1.5 w-full">
                    <span class="text-slate-600 text-[10px] sm:text-[11px] font-bold">${t('myGoldenTicketsLabel')}</span>
                    <span class="text-[10px] font-black text-amber-950 bg-amber-300 px-1.5 py-0.5 rounded-md whitespace-nowrap">${enterTktLabel}</span>
                  </div>
                  <span class="font-black text-amber-700 text-base sm:text-lg font-mono tracking-tight mt-0.5">${userTickets}${t('ticketUnit')}</span>
                </button>
              </div>
              <button type="button" onclick="window.__quickBuyStarterTier && window.__quickBuyStarterTier()" class="w-full sm:w-auto px-5 py-3 bg-primary hover:bg-blue-700 text-white font-black rounded-xl shadow-md shadow-primary/20 transition-all active:scale-95 flex items-center justify-center gap-1.5 text-xs sm:text-sm cursor-pointer">
                <span>${buyCopy.heroBtn}</span>
              </button>
                `;
              })() : (() => {
                const inApp = isInAppBrowser();
                window.__openExternalFromHero = () => openInExternalBrowser();
                window.__focusHeroLogin = () => {
                  const box = document.getElementById('hero-login-actions');
                  if (box) {
                    box.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    box.classList.add('ring-2', 'ring-primary', 'ring-offset-2', 'rounded-xl');
                    setTimeout(() => box.classList.remove('ring-2', 'ring-primary', 'ring-offset-2', 'rounded-xl'), 1200);
                  }
                };
                return `
              <div id="hero-login-actions" class="w-full space-y-2 transition-all">
                <div class="grid ${inApp ? 'grid-cols-2' : 'grid-cols-3'} gap-2">
                  ${getCurrentLanguage() !== 'ko' ? `
                  <button type="button" onclick="window.__quickLineLogin && window.__quickLineLogin('home')" id="hero-line-cta" class="w-full px-2 py-2.5 bg-[#06C755] hover:bg-[#05B34C] text-white font-black rounded-xl shadow-xs transition-all active:scale-95 flex items-center justify-center gap-1.5 text-xs cursor-pointer">
                    <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
                    <span>LINE</span>
                  </button>
                  <button type="button" onclick="window.__quickKakaoLogin && window.__quickKakaoLogin('home')" id="hero-kakao-cta" class="w-full px-2 py-2.5 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] font-black rounded-xl shadow-xs transition-all active:scale-95 flex items-center justify-center gap-1.5 text-xs cursor-pointer">
                    <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
                    <span>Kakao</span>
                  </button>
                  ` : `
                  <button type="button" onclick="window.__quickKakaoLogin && window.__quickKakaoLogin('home')" id="hero-kakao-cta" class="w-full px-2 py-2.5 bg-[#FEE500] hover:bg-[#FADA0A] text-[#191919] font-black rounded-xl shadow-xs transition-all active:scale-95 flex items-center justify-center gap-1.5 text-xs cursor-pointer">
                    <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="#191919"><path d="M12 3C6.48 3 2 6.58 2 11c0 2.84 1.87 5.33 4.68 6.75l-1.19 4.38c-.1.36.31.65.62.44l5.19-3.46c.23.02.46.04.7.04 5.52 0 10-3.58 10-8.15C22 6.58 17.52 3 12 3z"/></svg>
                    <span>카카오로 시작</span>
                  </button>
                  <button type="button" onclick="window.__quickLineLogin && window.__quickLineLogin('home')" id="hero-line-cta" class="w-full px-2 py-2.5 bg-[#06C755] hover:bg-[#05B34C] text-white font-black rounded-xl shadow-xs transition-all active:scale-95 flex items-center justify-center gap-1.5 text-xs cursor-pointer">
                    <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24" fill="white"><path d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63h2.386c.346 0 .627.285.627.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.63-.63.346 0 .628.285.628.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.282.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"/></svg>
                    <span>LINE</span>
                  </button>
                  `}
                  ${!inApp ? `
                  <button type="button" onclick="window.__quickGoogleLogin && window.__quickGoogleLogin('home')" id="hero-google-cta" class="w-full px-2 py-2.5 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-800 font-black rounded-xl shadow-2xs transition-all active:scale-95 flex items-center justify-center gap-1.5 text-xs cursor-pointer">
                    <svg class="w-4 h-4 shrink-0" viewBox="0 0 24 24"><path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 01-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z" fill="#4285F4"/><path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853"/><path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05"/><path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335"/></svg>
                    <span>Google</span>
                  </button>
                  ` : ''}
                </div>
                <div class="flex items-center ${inApp ? 'justify-between' : 'justify-end'} gap-2">
                  ${inApp ? `
                  <button type="button" onclick="window.__openExternalFromHero && window.__openExternalFromHero()" class="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 underline underline-offset-2 cursor-pointer">
                    <span class="material-symbols-outlined text-[13px]">open_in_new</span>
                    <span>Google (Chrome/Safari)</span>
                  </button>
                  ` : ''}
                  <a href="#profile?redirect=home&mode=signup" id="hero-free-ticket-cta" class="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-800 underline underline-offset-2">
                    <span>${t('emailSignup')}</span>
                  </a>
                </div>
              </div>
                `;
              })()}
            </div>
          </div>
        </div>
      </section>

      <!-- Super Simple 2-Step Guide (No Information Overload) -->
      <section class="mb-6">
        <div class="bg-white border border-slate-200/90 rounded-2xl p-3.5 sm:p-4 shadow-2xs">
          <div class="grid grid-cols-2 gap-2.5">
            <button type="button" onclick="window.__scrollToBoxLineup && window.__scrollToBoxLineup()" class="flex items-center gap-2.5 p-2.5 bg-blue-50/70 hover:bg-blue-50 border border-blue-100 rounded-xl text-left cursor-pointer transition-colors">
              <span class="w-6 h-6 rounded-full bg-primary text-white font-black text-xs flex items-center justify-center shrink-0">1</span>
              <div class="min-w-0">
                <p class="text-xs font-black text-slate-900 truncate">${lang === 'ko' ? '정품 상품 구매' : lang === 'th' ? 'ช้อปสินค้าแท้' : lang === 'vi' ? 'Mua hàng chính hãng' : 'Buy Authentic Item'}</p>
                <p class="text-[10px] font-bold text-primary truncate">${lang === 'ko' ? '4,000P 적용 단 1,000원' : lang === 'th' ? 'ใช้ส่วนลดเหลือ ₩1,000' : '₩1,000 w/ 4,000P'}</p>
              </div>
            </button>
            <button type="button" onclick="const sec=document.getElementById('super-raffle-section'); if(sec) sec.scrollIntoView({behavior:'smooth'});" class="flex items-center gap-2.5 p-2.5 bg-amber-50/70 hover:bg-amber-50 border border-amber-200/70 rounded-xl text-left cursor-pointer transition-colors">
              <span class="w-6 h-6 rounded-full bg-amber-500 text-white font-black text-xs flex items-center justify-center shrink-0">2</span>
              <div class="min-w-0">
                <p class="text-xs font-black text-slate-900 truncate">${lang === 'ko' ? '무료 골드바 응모' : lang === 'th' ? 'ลุ้นทองคำแท่งฟรี' : lang === 'vi' ? 'Bốc thăm Vàng 24K' : 'Enter Free Raffle'}</p>
                <p class="text-[10px] font-bold text-amber-700 truncate">${lang === 'ko' ? '응모권 2장 즉시 지급' : lang === 'th' ? 'รับตั๋วฟรีทันที 2 ใบ' : '2 Free Tickets'}</p>
              </div>
            </button>
          </div>
          <details class="mt-2.5 pt-2 border-t border-slate-100 text-[11px] text-slate-500">
            <summary class="cursor-pointer font-bold text-slate-600 hover:text-primary select-none">
              ${lang === 'ko' ? '배송 전 단순변심 60% 적립금 전환 안내 보기' : t('howCreditExampleTitle')}
            </summary>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-1.5 mt-2">
              <div class="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span class="font-mono font-bold text-slate-700">${t('howCreditEx1')}</span>
                <span class="font-black text-primary text-[10px]">${t('howCreditEx1Sub')}</span>
              </div>
              <div class="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span class="font-mono font-bold text-slate-700">${t('howCreditEx2')}</span>
                <span class="font-black text-primary text-[10px]">${t('howCreditEx2Sub')}</span>
              </div>
              <div class="bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5 flex items-center justify-between gap-2">
                <span class="font-mono font-bold text-slate-700">${t('howCreditEx3')}</span>
                <span class="font-black text-primary text-[10px]">${t('howCreditEx3Sub')}</span>
              </div>
            </div>
          </details>
        </div>
      </section>

      <!-- STEP 1: Authentic Fixed-Price Products (Large E-Commerce Photo Cards First!) -->
      <section id="box_lineup" class="mb-8">
        <div class="flex flex-wrap justify-between items-end gap-2 mb-3">
          <div>
            <span class="text-[10px] font-black text-primary uppercase tracking-widest">${lang === 'ko' ? 'STEP 1 · 상품 구매' : 'STEP 1 · 100% AUTHENTIC STORE'}</span>
            <h2 class="text-lg sm:text-2xl font-black text-slate-900 mt-0.5">${t('lineupSectionTitle')}</h2>
          </div>
          <div class="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 border border-emerald-200 rounded-full text-[10px] font-bold text-emerald-800">
            <span class="material-symbols-outlined text-emerald-600 text-xs">verified</span>
            <span>${t('guaranteeTitle')}</span>
          </div>
        </div>

        <div class="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
          ${boxes.map(box => renderProductTierCard(box)).join('')}
        </div>
      </section>

      <!-- STEP 2: Super Golden Raffle Showcase (Multi-Group Queue) -->
      <section id="super-raffle-section" class="mb-10">
        <div class="flex justify-between items-end mb-3">
          <div>
            <span class="text-[10px] font-black text-amber-600 uppercase tracking-widest">${lang === 'ko' ? 'STEP 2 · 무료 경품 추첨' : 'STEP 2 · FREE PRIZE DRAW'}</span>
            <h2 class="text-lg sm:text-2xl font-black text-slate-900 mt-0.5">${t('raffleSectionTitle')}</h2>
          </div>
          <span class="text-xs text-slate-500 hidden sm:block">${t('raffleSectionSub')}</span>
        </div>

        ${raffles.length === 0 ? (!isSuperRafflesLoaded() ? `
          <div class="bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-700 shadow-xs">
            <div class="w-9 h-9 border-4 border-primary border-t-transparent rounded-full animate-spin mx-auto mb-3"></div>
            <h4 class="font-bold text-sm text-slate-600">${getCurrentLanguage() === 'th' ? 'กำลังโหลดรายการของรางวัลพิเศษ...' : getCurrentLanguage() !== 'ko' ? 'Loading Special Raffles...' : '스페셜 래플 정보를 불러오는 중...'}</h4>
          </div>
        ` : `
          <div class="bg-white border border-slate-200 rounded-2xl p-8 text-center text-slate-800 shadow-xs">
            <span class="material-symbols-outlined text-4xl text-primary mb-2">military_tech</span>
            <h4 class="font-bold text-base">${t('raffleAllClosedTitle')}</h4>
            <p class="text-xs text-slate-500 mt-1 mb-4">${t('raffleAllClosedDesc')}</p>
            <a href="#history" class="inline-flex items-center gap-1.5 px-5 py-2.5 bg-primary hover:bg-blue-700 text-white font-black rounded-xl text-xs transition-all shadow-xs">
              ${t('viewWinnersHistoryBtn')}
            </a>
          </div>
        `) : `
          <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
            ${raffles.map((raffle, idx) => renderSuperRaffleCard(raffle, idx)).join('')}
          </div>
        `}
      </section>

    </main>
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
