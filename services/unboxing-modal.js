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
  convertVaultItemToPointsServer,
  getSuperRaffles,
  applyGoldenTicketsToRaffle
} from './randombox.js';
import { saveUserDocData, createBankTransferOrderServer, verifyBankTransferOrderServer } from './firestore.js';
import { requestDanalCardPayment, requestDanalPhonePayment } from './payment.js';
import { getCurrentAuthUser, requireLogin } from './auth.js';
import { isLocalDev } from '../firebase-config.js';
import { t, getCurrentLanguage, translateProductName, translateRaffleTitle } from '../i18n.js';

// Popbill production EasyFinBank approved & live across all payment flows
const ENABLE_BANK_TRANSFER = true;

export function isBankTransferEnabled() {
  return ENABLE_BANK_TRANSFER;
}

const BT_I18N = {
  ko: {
    hybridBtn: '{pts}P 적용 · {card}원 간편이체 (토스·카뱅·은행앱)',
    fullBtn: '₩{price} 간편이체 (토스·카뱅·은행앱)',
    preparing: '입금 전용 계좌 정보를 준비하고 있습니다...',
    titleProduct: '계좌이체 (자동 입금확인)',
    subProduct: '아래 계좌로 입금하시면 자동으로 상품+응모권이 지급됩니다',
    titleCharge: '포인트 충전 계좌이체 (자동확인)',
    subCharge: '아래 계좌로 입금하시면 포인트가 자동 충전됩니다',
    titleShipping: '배송비 계좌이체 (자동확인)',
    subShipping: '배송비를 입금하시면 자동으로 배송 접수가 완료됩니다',
    titleTax: '제세공과금(22%) 계좌이체 (자동확인)',
    subTax: '제세공과금(22%)을 입금하시면 자동으로 승인 처리됩니다',
    codeWarn: 'STEP 2. 송금 시 "보내는 분 이름"에 아래 코드를 입력하세요',
    officialBadge: '공식 사업자 계좌 · 자동확인',
    holderBrandSuffix: '(럭키픽)',
    allBanksHint: '토스 · 카카오뱅크 · 모든 은행앱 송금 가능 (수수료 0원)',
    benefitTickets: '🎫 입금 즉시 골든티켓 +{n}장 지급 (에어팟 응모)',
    codeExample: '보내는 분: 홍길동 ❌ → {code} ⭕',
    codeReassure: '※ 본인 이름으로 보내셔도 확인 후 100% 정상 처리됩니다.',
    trustTitle: '정식 등록 사업자 공식 계좌 (안심 결제)',
    trustLine1: '현금영수증 · 세금계산서 정식 발행 가능 · 네이버파이낸셜 에스크로 가입',
    trustLine2: '럭키픽(대표 이재영) · 사업자 803-05-03449 · 통신판매 제2026-화성새솔-0099호',
    itemLabel: '결제 항목',
    bankHolder: '은행 / 예금주',
    acctNum: 'STEP 1. 입금 계좌번호',
    exactAmt: '입금액',
    ptsDiscount: '({pts}P 할인 적용)',
    copy: '계좌 복사',
    copied: '✅ {label} 복사 완료!',
    codeLabel: '입금자명 코드',
    copyCode: '코드 복사',
    statusHint: '송금 후 아래 버튼을 누르면 즉시 확인됩니다 (15초 자동확인)',
    checking: '입금 내역 확인 중... (최대 10초)',
    notFoundYet: '아직 입금이 확인되지 않았습니다. 입금 후 10~30초 뒤 다시 눌러주세요.',
    verifyErr: '입금 확인 중 오류가 발생했습니다.',
    verifyBtn: '입금 완료 확인하기',
    closeLater: '닫기 (입금 후 자동으로 처리됩니다)',
    orderErr: '계좌이체 주문 생성 오류: {msg}',
    shipOptTitle: '계좌이체 (무통장 자동입금확인)',
    shipOptBadge: '수수료 0원',
    shipOptSub: 'KB국민은행 송금 시 실시간 자동 입금확인',
    chargeOptTitle: '계좌이체 (무통장 자동입금)',
    chargeOptBadge: '추천',
    chargeOptSub: 'KB국민은행 송금 · 실시간 자동 충전',
    taxBtn: '제세공과금 ₩{amt}원 계좌이체하기 (자동확인)',
    taxBtnShort: '제세공과금 22% 계좌이체 자동확인하기',
    taxHelper: '위 버튼으로 제세공과금을 이체하신 뒤, 아래에서 배송비 결제 및 배송 접수를 진행하세요.',
    creditPtsLabel: '적립 포인트',
    welcomeBuy1000Btn: '🎁 내 4,000원 쓰고 단 1,000원에 구매하기 (응모권 2장)',
    alertChargeOk: '🎉 [계좌이체 포인트 충전 완료]\n₩{added}P 가 즉시 충전되었습니다!\n현재 잔액: ₩{newPts}P',
    alertShipOk: '🎉 [배송비 계좌이체 자동확인 완료]\n\n• 상품: {title}\n• 결제 배송비: ₩{fee}원\n\n입금이 자동 확인되어 배송 요청이 정상 접수되었습니다!',
    alertTaxOk: '🎉 [제세공과금(22%) 계좌이체 자동확인 완료]\n\n• 상품: {title}\n• 납부 세액: ₩{tax}원\n\n제세공과금 입금이 자동 승인되었습니다. 곧 안전하게 발송됩니다!',
  },
  en: {
    hybridBtn: 'Bank Transfer ₩{card} (Use {pts}P)',
    fullBtn: 'Bank Transfer ₩{price} (Auto-Confirm)',
    preparing: 'Preparing dedicated bank transfer details...',
    titleProduct: 'Bank Transfer (Auto-Confirm)',
    subProduct: 'Transfer below to receive your item + raffle tickets automatically',
    titleCharge: 'Point Recharge Transfer (Auto)',
    subCharge: 'Points will be credited automatically once transferred',
    titleShipping: 'Shipping Fee Transfer (Auto)',
    subShipping: 'Shipping request completes automatically once transferred',
    titleTax: 'Prize Tax (22%) Transfer (Auto)',
    subTax: '22% prize tax will be approved automatically once transferred',
    codeWarn: 'STEP 2. Enter this code as the Sender Name when transferring',
    officialBadge: 'OFFICIAL BUSINESS · AUTO',
    holderBrandSuffix: '(LuckyPick)',
    allBanksHint: 'Works with Toss, KakaoBank & all Korean bank apps (₩0 fee)',
    benefitTickets: '🎫 +{n} Golden Tickets credited instantly (AirPods Raffle)',
    codeExample: 'Sender Name: Your Name ❌ → {code} ⭕',
    codeReassure: '※ Even if sent under your own name, we verify & process 100%.',
    trustTitle: 'Verified Official Korean Business Account',
    trustLine1: 'Cash Receipt & Tax Invoice available · Naver Financial Escrow protected',
    trustLine2: 'LuckyPick (CEO Lee Jae-young) · Biz Reg 803-05-03449',
    itemLabel: 'Item',
    bankHolder: 'Bank / Holder',
    acctNum: 'STEP 1. Account Number',
    exactAmt: 'Transfer Amount',
    ptsDiscount: '({pts}P applied)',
    copy: 'Copy Acct',
    copied: '✅ {label} copied!',
    codeLabel: 'Sender Code',
    copyCode: 'Copy Code',
    statusHint: 'Tap below after transferring (auto-checking every 15s)',
    checking: 'Checking deposit... (up to 10s)',
    notFoundYet: 'Deposit not detected yet. Please retry 10–30 seconds after sending.',
    verifyErr: 'Error verifying deposit.',
    verifyBtn: 'Confirm My Transfer',
    closeLater: 'Close (auto-processes after deposit)',
    orderErr: 'Bank transfer order error: {msg}',
    shipOptTitle: 'Bank Transfer (Auto-Confirm)',
    shipOptBadge: '0% Fee',
    shipOptSub: 'KB Kookmin Bank · Real-time auto confirmation',
    chargeOptTitle: 'Bank Transfer (Auto-Confirm)',
    chargeOptBadge: 'Recommended',
    chargeOptSub: 'KB Kookmin Bank · Instant auto recharge',
    taxBtn: 'Transfer 22% Tax ₩{amt} (Auto-Confirm)',
    taxBtnShort: 'Transfer 22% Tax (Auto-Confirm)',
    taxHelper: 'Transfer the 22% tax above, then select a shipping fee method below.',
    creditPtsLabel: 'Points Credited',
    welcomeBuy1000Btn: '🎁 Use ₩4,000 Credit → Buy for ₩1,000 (2 Tickets)',
    alertChargeOk: '🎉 [Bank Transfer Recharge Complete]\n+₩{added}P has been credited!\nBalance: ₩{newPts}P',
    alertShipOk: '🎉 [Shipping Fee Confirmed]\n\n• Item: {title}\n• Fee: ₩{fee}\n\nYour shipping request has been submitted!',
    alertTaxOk: '🎉 [22% Prize Tax Confirmed]\n\n• Item: {title}\n• Tax Paid: ₩{tax}\n\nYour prize tax is approved and shipment is being prepared!',
  },
  vi: {
    hybridBtn: 'Chuyển khoản ₩{card} (Dùng {pts}P)',
    fullBtn: 'Chuyển khoản ₩{price} (Tự động xác nhận)',
    preparing: 'Đang chuẩn bị thông tin tài khoản chuyển khoản...',
    titleProduct: 'Chuyển khoản ngân hàng (Tự động)',
    subProduct: 'Chuyển khoản bên dưới để nhận sản phẩm + vé bốc thăm tự động',
    titleCharge: 'Nạp điểm qua chuyển khoản (Tự động)',
    subCharge: 'Điểm sẽ được cộng tự động ngay sau khi chuyển khoản',
    titleShipping: 'Chuyển khoản phí vận chuyển (Tự động)',
    subShipping: 'Yêu cầu giao hàng sẽ hoàn tất tự động sau khi chuyển khoản',
    titleTax: 'Chuyển khoản thuế giải thưởng 22% (Tự động)',
    subTax: 'Thuế 22% sẽ được xác nhận tự động ngay sau khi chuyển khoản',
    codeWarn: 'BƯỚC 2. Nhập mã này vào mục "Tên người gửi" khi chuyển khoản',
    officialBadge: 'TK DOANH NGHIỆP · TỰ ĐỘNG',
    holderBrandSuffix: '(LuckyPick)',
    allBanksHint: 'Hỗ trợ Toss, KakaoBank & mọi app ngân hàng Hàn Quốc (Phí 0₩)',
    benefitTickets: '🎫 Tặng ngay +{n} Vé Vàng (Bốc thăm AirPods)',
    codeExample: 'Tên người gửi: Tên bạn ❌ → {code} ⭕',
    codeReassure: '※ Nếu lỡ ghi tên bạn, chúng tôi vẫn xác minh & xử lý 100%.',
    trustTitle: 'Tài khoản doanh nghiệp đăng ký chính thức',
    trustLine1: 'Hỗ trợ biên lai & hóa đơn thuế · Bảo vệ người mua Naver Escrow',
    trustLine2: 'LuckyPick (Lee Jae-young) · ĐKKD 803-05-03449',
    itemLabel: 'Mục thanh toán',
    bankHolder: 'Ngân hàng / Chủ TK',
    acctNum: 'BƯỚC 1. Số tài khoản',
    exactAmt: 'Số tiền chuyển',
    ptsDiscount: '(Đã giảm {pts}P)',
    copy: 'Chép STK',
    copied: '✅ Đã sao chép {label}!',
    codeLabel: 'Mã người gửi',
    copyCode: 'Chép mã',
    statusHint: 'Chuyển xong bấm nút dưới để xác nhận ngay (tự kiểm tra 15s)',
    checking: 'Đang kiểm tra giao dịch... (tối đa 10 giây)',
    notFoundYet: 'Chưa thấy giao dịch. Vui lòng thử lại sau 10–30 giây.',
    verifyErr: 'Lỗi khi kiểm tra giao dịch.',
    verifyBtn: 'Xác nhận đã chuyển khoản',
    closeLater: 'Đóng (hệ thống tự xử lý sau khi nhận tiền)',
    orderErr: 'Lỗi tạo đơn chuyển khoản: {msg}',
    shipOptTitle: 'Chuyển khoản ngân hàng (Tự động)',
    shipOptBadge: 'Phí 0₩',
    shipOptSub: 'KB Kookmin Bank · Xác nhận tự động tức thì',
    chargeOptTitle: 'Chuyển khoản ngân hàng (Tự động)',
    chargeOptBadge: 'Khuyên dùng',
    chargeOptSub: 'KB Kookmin Bank · Nạp điểm tự động tức thì',
    taxBtn: 'Chuyển khoản thuế 22% ₩{amt} (Tự động)',
    taxBtnShort: 'Chuyển khoản thuế 22% (Tự động)',
    taxHelper: 'Chuyển thuế 22% bằng nút trên, sau đó chọn cách thanh toán phí ship bên dưới.',
    creditPtsLabel: 'Điểm nhận được',
    welcomeBuy1000Btn: '🎁 Dùng 4.000₩ → Mua ngay chỉ 1.000₩ (Tặng 2 vé)',
    alertChargeOk: '🎉 [Nạp điểm thành công]\nĐã cộng +₩{added}P!\nSố dư hiện tại: ₩{newPts}P',
    alertShipOk: '🎉 [Đã xác nhận phí vận chuyển]\n\n• Sản phẩm: {title}\n• Phí ship: ₩{fee}\n\nYêu cầu giao hàng đã được tiếp nhận!',
    alertTaxOk: '🎉 [Đã xác nhận thuế 22%]\n\n• Sản phẩm: {title}\n• Thuế đã nộp: ₩{tax}\n\nThuế đã được duyệt tự động, sản phẩm sẽ sớm được gửi đi!',
  },
  th: {
    hybridBtn: 'โอนเงินธนาคาร ₩{card} (ใช้พอยต์ {pts}P)',
    fullBtn: 'โอนเงินธนาคาร ₩{price} (ยืนยันอัตโนมัติ)',
    preparing: 'กำลังเตรียมข้อมูลบัญชีโอนเงิน...',
    titleProduct: 'โอนเงินธนาคาร (ตรวจสอบอัตโนมัติ)',
    subProduct: 'โอนเงินตามข้อมูลด้านล่างเพื่อรับสินค้า + ตั๋วลุ้นรางวัลอัตโนมัติ',
    titleCharge: 'โอนเงินเติมพอยต์ (อัตโนมัติ)',
    subCharge: 'พอยต์จะเข้าบัญชีอัตโนมัติทันทีหลังโอนเงิน',
    titleShipping: 'โอนค่าจัดส่ง (อัตโนมัติ)',
    subShipping: 'ระบบจะยืนยันคำขอจัดส่งอัตโนมัติทันทีหลังโอนเงิน',
    titleTax: 'โอนภาษีรางวัล 22% (อัตโนมัติ)',
    subTax: 'ระบบจะอนุมัติภาษี 22% อัตโนมัติทันทีหลังโอนเงิน',
    codeWarn: 'ขั้นที่ 2. ใส่รหัสนี้ในช่อง "ชื่อผู้โอน" ตอนโอนเงิน',
    officialBadge: 'บัญชีธุรกิจทางการ · อัตโนมัติ',
    holderBrandSuffix: '(LuckyPick)',
    allBanksHint: 'โอนได้จาก Toss, KakaoBank และทุกแอปธนาคารเกาหลี (ฟรีค่าธรรมเนียม)',
    benefitTickets: '🎫 รับทันที +{n} ตั๋วทอง (ลุ้น AirPods)',
    codeExample: 'ชื่อผู้โอน: ชื่อของคุณ ❌ → {code} ⭕',
    codeReassure: '※ หากโอนด้วยชื่อจริง ทางร้านตรวจสอบและดำเนินการให้ 100%',
    trustTitle: 'บัญชีธุรกิจจดทะเบียนอย่างเป็นทางการ',
    trustLine1: 'ออกใบเสร็จ/ใบกำกับภาษีได้ · คุ้มครองโดย Naver Financial Escrow',
    trustLine2: 'LuckyPick (Lee Jae-young) · ทะเบียนธุรกิจ 803-05-03449',
    itemLabel: 'รายการชำระเงิน',
    bankHolder: 'ธนาคาร / ชื่อบัญชี',
    acctNum: 'ขั้นที่ 1. เลขที่บัญชี',
    exactAmt: 'ยอดโอนที่ถูกต้อง',
    ptsDiscount: '(ใช้ส่วนลด {pts}P)',
    copy: 'คัดลอก',
    copied: '✅ คัดลอก {label} แล้ว!',
    codeLabel: 'รหัสผู้โอน',
    copyCode: 'คัดลอกรหัส',
    statusHint: 'หลังโอนเงิน กดปุ่มด้านล่างเพื่อยืนยันทันที (ตรวจสอบอัตโนมัติทุก 15 วิ)',
    checking: 'กำลังตรวจสอบยอดโอน... (สูงสุด 10 วิ)',
    notFoundYet: 'ยังไม่พบยอดโอน กรุณากดลองใหม่อีกครั้งใน 10–30 วินาที',
    verifyErr: 'เกิดข้อผิดพลาดในการตรวจสอบยอดโอน',
    verifyBtn: 'ยืนยันการโอนเงิน',
    closeLater: 'ปิด (ระบบจะดำเนินการอัตโนมัติหลังรับยอด)',
    orderErr: 'สร้างคำสั่งโอนเงินไม่สำเร็จ: {msg}',
    shipOptTitle: 'โอนเงินธนาคาร (ยืนยันอัตโนมัติ)',
    shipOptBadge: 'ฟรีค่าธรรมเนียม',
    shipOptSub: 'KB Kookmin Bank · ตรวจสอบยอดอัตโนมัติทันที',
    chargeOptTitle: 'โอนเงินธนาคาร (ยืนยันอัตโนมัติ)',
    chargeOptBadge: 'แนะนำ',
    chargeOptSub: 'KB Kookmin Bank · เติมพอยต์อัตโนมัติทันที',
    taxBtn: 'โอนภาษี 22% ₩{amt} (ยืนยันอัตโนมัติ)',
    taxBtnShort: 'โอนภาษี 22% (ยืนยันอัตโนมัติ)',
    taxHelper: 'โอนภาษี 22% ด้วยปุ่มด้านบน แล้วเลือกวิธีชำระค่าจัดส่งด้านล่าง',
    creditPtsLabel: 'พอยต์ที่ได้รับ',
    welcomeBuy1000Btn: '🎁 ใช้ 4,000 วอน ซื้อแค่ 1,000 วอน (รับตั๋ว 2 ใบ)',
    alertChargeOk: '🎉 [เติมพอยต์สำเร็จ]\nได้รับ +₩{added}P แล้ว!\nยอดคงเหลือ: ₩{newPts}P',
    alertShipOk: '🎉 [ยืนยันค่าจัดส่งสำเร็จ]\n\n• สินค้า: {title}\n• ค่าจัดส่ง: ₩{fee}\n\nรับคำขอจัดส่งเรียบร้อยแล้ว!',
    alertTaxOk: '🎉 [ยืนยันภาษี 22% สำเร็จ]\n\n• สินค้า: {title}\n• ยอดภาษี: ₩{tax}\n\nอนุมัติภาษีอัตโนมัติแล้ว กำลังเตรียมจัดส่ง!',
  },
  es: {
    hybridBtn: 'Transferencia ₩{card} (Usar {pts}P)',
    fullBtn: 'Transferencia ₩{price} (Auto)',
    preparing: 'Preparando datos de transferencia bancaria...',
    titleProduct: 'Transferencia Bancaria (Automática)',
    subProduct: 'Transfiere abajo para recibir tu producto + boletos automáticamente',
    titleCharge: 'Recarga por Transferencia (Automática)',
    subCharge: 'Los puntos se acreditarán automáticamente al transferir',
    titleShipping: 'Envío por Transferencia (Automática)',
    subShipping: 'El envío se confirmará automáticamente al transferir',
    titleTax: 'Impuesto 22% por Transferencia (Automática)',
    subTax: 'El impuesto del 22% se aprobará automáticamente al transferir',
    codeWarn: 'PASO 2. Pon este código como "Nombre del remitente" al transferir',
    officialBadge: 'CUENTA OFICIAL · AUTO',
    holderBrandSuffix: '(LuckyPick)',
    allBanksHint: 'Funciona con Toss, KakaoBank y todos los bancos de Corea (₩0)',
    benefitTickets: '🎫 +{n} Boletos Dorados al instante (Sorteo AirPods)',
    codeExample: 'Remitente: Tu nombre ❌ → {code} ⭕',
    codeReassure: '※ Si transfieres con tu nombre, lo verificamos y procesamos 100%.',
    trustTitle: 'Cuenta comercial oficial verificada en Corea',
    trustLine1: 'Recibo y factura fiscal disponibles · Protección Naver Financial Escrow',
    trustLine2: 'LuckyPick (Lee Jae-young) · Reg. 803-05-03449',
    itemLabel: 'Concepto',
    bankHolder: 'Banco / Titular',
    acctNum: 'Número de cuenta',
    exactAmt: 'Monto exacto',
    ptsDiscount: '({pts}P aplicados)',
    copy: 'Copiar',
    copied: '✅ ¡{label} copiado!',
    codeLabel: 'Código remitente',
    copyCode: 'Copiar código',
    statusHint: 'Pulsa abajo tras transferir (verificación automática cada 15s)',
    checking: 'Verificando depósito... (máx. 10s)',
    notFoundYet: 'Aún no se detecta el depósito. Reintenta en 10–30 segundos.',
    verifyErr: 'Error al verificar el depósito.',
    verifyBtn: 'Confirmar mi transferencia',
    closeLater: 'Cerrar (se procesa automáticamente)',
    orderErr: 'Error de transferencia: {msg}',
    shipOptTitle: 'Transferencia Bancaria (Auto)',
    shipOptBadge: 'Sin comisión',
    shipOptSub: 'KB Kookmin Bank · Confirmación automática en vivo',
    chargeOptTitle: 'Transferencia Bancaria (Auto)',
    chargeOptBadge: 'Recomendado',
    chargeOptSub: 'KB Kookmin Bank · Recarga automática al instante',
    taxBtn: 'Transferir impuesto 22% ₩{amt} (Auto)',
    taxBtnShort: 'Transferir impuesto 22% (Auto)',
    taxHelper: 'Transfiere el impuesto arriba y luego elige cómo pagar el envío abajo.',
    creditPtsLabel: 'Puntos acreditados',
    welcomeBuy1000Btn: '🎁 Usar ₩4,000 → Comprar por ₩1,000 (2 Boletos)',
    alertChargeOk: '🎉 [Recarga completada]\n¡Se acreditaron +₩{added}P!\nSaldo: ₩{newPts}P',
    alertShipOk: '🎉 [Envío confirmado]\n\n• Producto: {title}\n• Envío: ₩{fee}\n\n¡Solicitud de envío registrada!',
    alertTaxOk: '🎉 [Impuesto 22% confirmado]\n\n• Producto: {title}\n• Impuesto: ₩{tax}\n\n¡Aprobado automáticamente! Preparando envío.',
  },
  ru: {
    hybridBtn: 'Перевод ₩{card} (Списать {pts}P)',
    fullBtn: 'Банковский перевод ₩{price} (Авто)',
    preparing: 'Подготовка реквизитов для перевода...',
    titleProduct: 'Банковский перевод (Автоподтверждение)',
    subProduct: 'Переведите сумму ниже — товар и билеты начислятся автоматически',
    titleCharge: 'Пополнение переводом (Авто)',
    subCharge: 'Баллы зачислятся автоматически после перевода',
    titleShipping: 'Оплата доставки переводом (Авто)',
    subShipping: 'Заявка на доставку оформится автоматически после перевода',
    titleTax: 'Налог 22% переводом (Авто)',
    subTax: 'Налог 22% подтвердится автоматически после перевода',
    codeWarn: 'ШАГ 2. Укажите этот код в поле "Имя отправителя" при переводе',
    officialBadge: 'ОФИЦ. СЧЕТ · АВТО',
    holderBrandSuffix: '(LuckyPick)',
    allBanksHint: 'Работает с Toss, KakaoBank и всеми банками Кореи (комиссия 0₩)',
    benefitTickets: '🎫 +{n} Золотых билетов сразу (розыгрыш AirPods)',
    codeExample: 'Отправитель: Ваше имя ❌ → {code} ⭕',
    codeReassure: '※ Даже если переведёте от своего имени — мы проверим и зачислим 100%.',
    trustTitle: 'Официальный бизнес-счет в Корее',
    trustLine1: 'Чек и налоговая накладная · Защита Naver Financial Escrow',
    trustLine2: 'LuckyPick (Lee Jae-young) · Рег. 803-05-03449',
    itemLabel: 'Оплата',
    bankHolder: 'Банк / Получатель',
    acctNum: 'Номер счета',
    exactAmt: 'Точная сумма',
    ptsDiscount: '(Скидка {pts}P)',
    copy: 'Копировать',
    copied: '✅ {label} скопировано!',
    codeLabel: 'Код отправителя',
    copyCode: 'Копировать код',
    statusHint: 'Нажмите ниже после перевода (автопроверка каждые 15 сек)',
    checking: 'Проверка перевода... (до 10 сек)',
    notFoundYet: 'Перевод ещё не найден. Повторите через 10–30 секунд.',
    verifyErr: 'Ошибка проверки перевода.',
    verifyBtn: 'Подтвердить перевод',
    closeLater: 'Закрыть (обработается автоматически)',
    orderErr: 'Ошибка создания перевода: {msg}',
    shipOptTitle: 'Банковский перевод (Авто)',
    shipOptBadge: 'Комиссия 0%',
    shipOptSub: 'KB Kookmin Bank · Мгновенная автопроверка',
    chargeOptTitle: 'Банковский перевод (Авто)',
    chargeOptBadge: 'Рекомендуем',
    chargeOptSub: 'KB Kookmin Bank · Автоматическое зачисление',
    taxBtn: 'Оплатить налог 22% ₩{amt} (Авто)',
    taxBtnShort: 'Оплатить налог 22% (Авто)',
    taxHelper: 'Оплатите налог кнопкой выше, затем выберите оплату доставки ниже.',
    creditPtsLabel: 'Будет начислено',
    welcomeBuy1000Btn: '🎁 Списать ₩4,000 → Купить за ₩1,000 (2 билета)',
    alertChargeOk: '🎉 [Пополнение выполнено]\nНачислено +₩{added}P!\nБаланс: ₩{newPts}P',
    alertShipOk: '🎉 [Доставка оплачена]\n\n• Товар: {title}\n• Доставка: ₩{fee}\n\nЗаявка на доставку принята!',
    alertTaxOk: '🎉 [Налог 22% подтверждён]\n\n• Товар: {title}\n• Налог: ₩{tax}\n\nНалог одобрен автоматически, готовим отправку!',
  },
  id: {
    hybridBtn: 'Transfer Bank ₩{card} (Pakai {pts}P)',
    fullBtn: 'Transfer Bank ₩{price} (Otomatis)',
    preparing: 'Menyiapkan detail rekening transfer...',
    titleProduct: 'Transfer Bank (Konfirmasi Otomatis)',
    subProduct: 'Transfer di bawah untuk menerima produk + tiket otomatis',
    titleCharge: 'Isi Poin Transfer Bank (Otomatis)',
    subCharge: 'Poin akan masuk otomatis setelah transfer',
    titleShipping: 'Transfer Ongkir (Otomatis)',
    subShipping: 'Permintaan pengiriman diproses otomatis setelah transfer',
    titleTax: 'Transfer Pajak 22% (Otomatis)',
    subTax: 'Pajak hadiah 22% disetujui otomatis setelah transfer',
    codeWarn: 'LANGKAH 2. Masukkan kode ini pada "Nama Pengirim" saat transfer',
    officialBadge: 'REKENING RESMI · OTOMATIS',
    holderBrandSuffix: '(LuckyPick)',
    allBanksHint: 'Bisa dari Toss, KakaoBank & semua aplikasi bank Korea (Biaya 0₩)',
    benefitTickets: '🎫 +{n} Tiket Emas langsung masuk (Undian AirPods)',
    codeExample: 'Nama Pengirim: Nama Anda ❌ → {code} ⭕',
    codeReassure: '※ Jika terlanjur pakai nama sendiri, tetap kami proses 100%.',
    trustTitle: 'Rekening Bisnis Resmi Terdaftar di Korea',
    trustLine1: 'Kuitansi & faktur pajak tersedia · Dilindungi Naver Financial Escrow',
    trustLine2: 'LuckyPick (Lee Jae-young) · Reg. 803-05-03449',
    itemLabel: 'Item',
    bankHolder: 'Bank / Pemilik',
    acctNum: 'Nomor Rekening',
    exactAmt: 'Jumlah Tepat',
    ptsDiscount: '(Potongan {pts}P)',
    copy: 'Salin',
    copied: '✅ {label} disalin!',
    codeLabel: 'Kode Pengirim',
    copyCode: 'Salin Kode',
    statusHint: 'Klik tombol di bawah setelah transfer (cek otomatis tiap 15 dtk)',
    checking: 'Memeriksa transfer... (maks 10 dtk)',
    notFoundYet: 'Transfer belum terdeteksi. Coba lagi 10–30 detik kemudian.',
    verifyErr: 'Gagal memeriksa transfer.',
    verifyBtn: 'Konfirmasi Transfer Saya',
    closeLater: 'Tutup (diproses otomatis setelah masuk)',
    orderErr: 'Gagal membuat pesanan transfer: {msg}',
    shipOptTitle: 'Transfer Bank (Otomatis)',
    shipOptBadge: 'Biaya 0₩',
    shipOptSub: 'KB Kookmin Bank · Konfirmasi otomatis real-time',
    chargeOptTitle: 'Transfer Bank (Otomatis)',
    chargeOptBadge: 'Disarankan',
    chargeOptSub: 'KB Kookmin Bank · Isi poin otomatis seketika',
    taxBtn: 'Transfer Pajak 22% ₩{amt} (Otomatis)',
    taxBtnShort: 'Transfer Pajak 22% (Otomatis)',
    taxHelper: 'Transfer pajak 22% di atas, lalu pilih metode pembayaran ongkir di bawah.',
    creditPtsLabel: 'Poin Diterima',
    welcomeBuy1000Btn: '🎁 Pakai ₩4,000 → Beli Hanya ₩1,000 (2 Tiket)',
    alertChargeOk: '🎉 [Isi Poin Berhasil]\n+₩{added}P telah ditambahkan!\nSaldo: ₩{newPts}P',
    alertShipOk: '🎉 [Ongkir Terkonfirmasi]\n\n• Produk: {title}\n• Ongkir: ₩{fee}\n\nPermintaan pengiriman berhasil diproses!',
    alertTaxOk: '🎉 [Pajak 22% Terkonfirmasi]\n\n• Produk: {title}\n• Pajak: ₩{tax}\n\nDisetujui otomatis! Pengiriman sedang disiapkan.',
  },
};

export function btT(key, vars = {}) {
  const lang = getCurrentLanguage();
  const dict = BT_I18N[lang] || BT_I18N.en;
  let str = dict[key] || BT_I18N.en[key] || BT_I18N.ko[key] || key;
  Object.keys(vars).forEach((k) => {
    str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(vars[k]));
  });
  return str;
}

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
      <div class="bg-white w-full max-w-md max-h-[90dvh] rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 flex flex-col">
        <!-- Header (Fixed) -->
        <div class="px-4 py-2.5 sm:py-3 bg-gradient-to-r ${tier.color || 'from-slate-900 to-indigo-950'} text-white flex justify-between items-center shrink-0">
          <div>
            <span class="text-[9px] font-black bg-white/20 px-2 py-0.5 rounded-full uppercase tracking-wider">
              ${t('purchaseHeaderBadge')}
            </span>
            <h3 class="text-sm sm:text-base font-black mt-0.5">${t('purchaseHeaderTitle')}</h3>
          </div>
          <button onclick="window.__closePurchaseModal()" class="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors cursor-pointer">
            <span class="material-symbols-outlined text-lg">close</span>
          </button>
        </div>

        <!-- Scrollable Body (Auto-fits any mobile screen) -->
        <div class="px-3.5 py-3 sm:p-4 space-y-2.5 overflow-y-auto flex-1 min-h-0 overscroll-contain custom-scrollbar">
          <!-- 3 Products Selector -->
          <div class="space-y-1">
            <div class="flex justify-between items-center text-[11px]">
              <span class="font-bold text-gray-700">${t('selectProductLabel')}</span>
              <span class="text-[10px] text-primary font-bold">${t('fixedPriceGuarantee')}</span>
            </div>
            <div class="grid grid-cols-3 gap-1.5">
              ${(tier.items || []).map(it => {
                const isSelected = it.id === item.id;
                const itName = locItemName(it);
                return `
                  <button type="button" onclick="window.__switchModalProduct('${it.id}', '${tier.id}')" class="p-1.5 rounded-xl border text-left flex flex-col items-center gap-0.5 transition-all cursor-pointer ${isSelected ? 'bg-primary/5 border-primary ring-2 ring-primary/20 text-gray-900 font-extrabold shadow-xs' : 'bg-white border-slate-200 text-gray-500 hover:bg-slate-50'}">
                    <div class="w-9 h-9 sm:w-10 sm:h-10 rounded-lg bg-slate-50 p-1 flex items-center justify-center overflow-hidden border border-slate-100">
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
          <div class="flex items-center gap-2.5 p-2.5 bg-slate-50 border border-slate-200/80 rounded-xl">
            <div class="w-12 h-12 sm:w-14 sm:h-14 rounded-lg bg-white border border-slate-200 p-1 flex-shrink-0 flex items-center justify-center overflow-hidden shadow-xs">
              <img src="${item.image || 'assets/products/phonestand_metal.jpg'}" alt="${locItemName(item)}" onerror="this.onerror=null; this.src='assets/products/phonestand_metal.jpg';" class="w-full h-full object-contain">
            </div>
            <div class="flex-grow min-w-0">
              <span class="text-[9px] font-extrabold text-primary bg-primary/10 px-1.5 py-0.5 rounded">${locTierName(tier)} ${t('selectedTierSuffix')}</span>
              <h4 class="font-extrabold text-xs sm:text-sm text-gray-900 mt-0.5 line-clamp-1 leading-snug">${locItemName(item)}</h4>
              <div class="flex items-baseline gap-1 mt-0.5">
                <span class="text-[10px] text-gray-400 font-bold">${t('retail')}:</span>
                <span class="text-sm font-black text-gray-900 font-mono">₩${price.toLocaleString()}${t('wonUnit')}</span>
              </div>
            </div>
          </div>

          <!-- Bonus Golden Ticket Promotion Box -->
          <div class="px-2.5 py-2 bg-gradient-to-r from-amber-500/10 via-yellow-500/10 to-amber-500/10 border border-amber-300 rounded-xl flex items-center justify-between text-xs">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-7 h-7 rounded-lg bg-gradient-to-br from-amber-500 to-amber-600 text-slate-950 flex items-center justify-center font-black shadow-xs shrink-0 text-xs">
                🎫
              </span>
              <div class="min-w-0">
                <p class="font-bold text-amber-950 text-[11px] leading-tight">${t('bonusTicketTitle')}</p>
                <p class="text-[10px] text-amber-800 leading-tight mt-0.5 truncate">${t('bonusTicketDesc', { n: earnedTickets })}</p>
              </div>
            </div>
            <span class="text-xs font-black text-amber-600 font-mono shrink-0 ml-2">+${earnedTickets}${t('ticketUnit')}</span>
          </div>

          <!-- Payment Summary -->
          <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 text-[11px] space-y-1">
            <div class="flex justify-between items-center">
              <span class="text-gray-500">${t('orderAmountLabel')}</span>
              <span class="font-black text-gray-900 text-xs font-mono">₩${price.toLocaleString()}${t('wonUnit')}</span>
            </div>
            <div class="flex justify-between items-center gap-2">
              <span class="text-gray-500 shrink-0">${t('deliveryStorageLabel')}</span>
              <span class="font-bold text-emerald-700 text-right">${t('deliveryStorageValue')}</span>
            </div>
            <div class="flex justify-between items-center gap-2">
              <span class="text-gray-500 shrink-0">${t('preShipReturnLabel')}</span>
              <span class="font-semibold text-slate-600 text-right">${t('preShipReturnValue')}</span>
            </div>
            <div class="flex justify-between items-center border-t border-slate-200 pt-1">
              <span class="text-gray-500">${t('myPointsLabel')}</span>
              <span class="font-bold ${hasEnoughPoints ? 'text-gray-900' : 'text-red-500'} font-mono">
                ₩${currentPts.toLocaleString()} P ${!hasEnoughPoints ? t('insufficientTag') : ''}
              </span>
            </div>
          </div>
        </div>

        <!-- Sticky Bottom Payment Actions (Always visible on every mobile screen) -->
        <div class="px-3.5 py-2.5 sm:px-4 sm:py-3 bg-white border-t border-slate-100 shrink-0 space-y-1.5">
          <div class="space-y-1.5">
            ${hasEnoughPoints ? `
              <button onclick="window.__executePurchaseWithPoints('${item.id}', '${tier.id}')" class="w-full py-2.5 sm:py-3 bg-gradient-to-r from-primary to-indigo-700 text-white font-black rounded-xl shadow-md hover:opacity-95 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm">
                <span class="material-symbols-outlined text-base sm:text-lg">shopping_cart_checkout</span>
                <span>${t('payWithPointsBtn', { price: price.toLocaleString() })}</span>
              </button>
              ${ENABLE_BANK_TRANSFER ? `
              <button onclick="window.__openBankTransferCheckout('${tier.id}', '${item.id}', 0)" class="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-black rounded-xl shadow-sm active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm">
                <span class="material-symbols-outlined text-base">account_balance</span>
                <span>${btT('fullBtn', { price: price.toLocaleString() })}</span>
              </button>
              ` : ''}
            ` : currentPts > 0 ? (() => {
              const ptsToUse = Math.min(currentPts, Math.max(0, price - 100));
              const cardRemainder = Math.max(100, price - ptsToUse);
              const bankHybridLabel = btT('hybridBtn', { pts: ptsToUse.toLocaleString(), card: cardRemainder.toLocaleString() });
              return `
                ${ENABLE_BANK_TRANSFER ? `
                <button onclick="window.__openBankTransferCheckout('${tier.id}', '${item.id}', ${ptsToUse})" class="w-full py-3.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-xl shadow-lg shadow-emerald-500/25 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-sm">
                  <span class="material-symbols-outlined text-lg">account_balance</span>
                  <span>${bankHybridLabel}</span>
                </button>
                ` : ''}
                <button onclick="window.__processDirectPayment('${tier.id}', ${cardRemainder}, 'danal_card', '${item.id}', ${ptsToUse})" class="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-extrabold rounded-xl active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs">
                  <span class="material-symbols-outlined text-sm">credit_card</span>
                  <span>${t('payHybridCardBtn', { pts: ptsToUse.toLocaleString(), card: cardRemainder.toLocaleString() })}</span>
                </button>
              `;
            })() : `
              <div class="p-2 bg-red-50 border border-red-200 rounded-xl text-[11px] text-red-700 text-left">
                ${t('insufficientPointsNotice')}
              </div>
              ${ENABLE_BANK_TRANSFER ? `
              <button onclick="window.__openBankTransferCheckout('${tier.id}', '${item.id}', 0)" class="w-full py-3 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-xl shadow-md shadow-emerald-500/20 active:scale-95 transition-all flex items-center justify-center gap-1.5 cursor-pointer text-xs sm:text-sm">
                <span class="material-symbols-outlined text-base sm:text-lg">account_balance</span>
                <span>${btT('fullBtn', { price: price.toLocaleString() })}</span>
              </button>
              ` : ''}
            `}

            ${(hasEnoughPoints || currentPts === 0) ? `
            <button onclick="window.__processDirectPayment('${tier.id}', ${price}, 'danal_card', '${item.id}', 0)" class="w-full py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-800 border border-slate-300 font-extrabold rounded-xl active:scale-95 transition-all flex items-center justify-center gap-1.5 text-xs cursor-pointer">
              <span class="material-symbols-outlined text-sm">credit_card</span>
              <span>${t('payWithCardDirectBtn')}</span>
            </button>
            ` : ''}
          </div>
          <div class="text-center">
            <button onclick="window.__closePurchaseModal()" class="text-[11px] font-bold text-gray-400 hover:text-gray-600 cursor-pointer py-0.5 px-4">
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
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 modal-backdrop" id="direct-pay-modal" onclick="if(event.target===this)window.__closeDirectPayModal()">
      <div class="bg-white w-full max-w-md rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95">
        <div class="px-4 py-3 bg-slate-900 text-white flex justify-between items-center">
          <div>
            <h3 class="font-bold text-base">${t('selectPayMethodTitle')}</h3>
            <p class="text-[11px] text-slate-400">${t('selectPayMethodSub')}</p>
          </div>
          <button onclick="window.__closeDirectPayModal()" class="text-slate-400 hover:text-white">
            <span class="material-symbols-outlined">close</span>
          </button>
        </div>

        <div class="p-4 space-y-3">
          <div class="px-3.5 py-2.5 bg-slate-50 border border-slate-200 rounded-xl flex justify-between items-center">
            <span class="text-xs font-bold text-gray-500">${t('payTargetAmount')}</span>
            <span class="font-black text-xl text-primary font-mono">₩${Number(amount).toLocaleString()}${t('wonUnit')}</span>
          </div>

          <div class="space-y-2">
            ${ENABLE_BANK_TRANSFER ? `
            <!-- 0. Popbill Auto Bank Transfer -->
            <button onclick="window.__closeDirectPayModal(); window.__openBankTransferCheckout('${tierId}', '${itemId || ''}', 0)" class="w-full p-3 bg-gradient-to-r from-emerald-50 to-teal-50 hover:from-emerald-100 hover:to-teal-100 border-2 border-emerald-300 rounded-xl flex items-center justify-between transition-all text-left group shadow-xs cursor-pointer">
              <div class="flex items-center gap-2.5">
                <span class="w-9 h-9 rounded-lg bg-gradient-to-br from-emerald-600 to-teal-600 text-white flex items-center justify-center font-bold shadow-sm shrink-0">
                  <span class="material-symbols-outlined text-lg">account_balance</span>
                </span>
                <div>
                  <div class="flex items-center gap-1.5">
                    <h4 class="font-black text-xs sm:text-sm text-emerald-950">${btT('shipOptTitle')}</h4>
                    <span class="text-[9px] font-black bg-emerald-600 text-white px-1.5 py-0.5 rounded-full">${btT('shipOptBadge')}</span>
                  </div>
                  <p class="text-[11px] text-emerald-700">${btT('shipOptSub')}</p>
                </div>
              </div>
              <span class="material-symbols-outlined text-emerald-600">chevron_right</span>
            </button>
            ` : ''}

            <!-- 1. Credit Card (Danal) -->
            <button onclick="window.__processDirectPayment('${tierId}', ${amount}, 'danal_card', '${itemId || ''}')" class="w-full p-3 bg-gradient-to-r from-blue-50/80 to-indigo-50/80 hover:from-blue-100 hover:to-indigo-100 border border-blue-200/90 rounded-xl flex items-center justify-between transition-all text-left group shadow-xs">
              <div class="flex items-center gap-2.5">
                <span class="w-9 h-9 rounded-lg bg-gradient-to-br from-blue-600 to-indigo-700 text-white flex items-center justify-center font-bold shadow-sm shrink-0">
                  <span class="material-symbols-outlined text-lg">credit_card</span>
                </span>
                <div>
                  <div class="flex items-center gap-1.5">
                    <h4 class="font-bold text-xs sm:text-sm text-gray-900 group-hover:text-primary transition-colors">${t('creditCardPayTitle')}</h4>
                    <span class="text-[9px] font-bold bg-primary/10 text-primary px-1.5 py-0.2 rounded font-mono">${t('allDomesticCardsBadge')}</span>
                  </div>
                  <p class="text-[11px] text-gray-500">${t('creditCardPaySub')}</p>
                </div>
              </div>
              <span class="material-symbols-outlined text-gray-400 group-hover:text-primary transition-colors">chevron_right</span>
            </button>
          </div>
        </div>

        <div class="py-2.5 px-4 bg-gray-50 border-t border-gray-100 text-center">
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

// Open the ticket quantity modal for the chosen raffle directly from Purchase Success Modal
window.__quickEnterFromSuccess = (raffleId, totalTickets) => {
  const targetRaffle = getSuperRaffles().find(r => r.id === raffleId && r.status === 'active');
  if (!targetRaffle) return;
  const title = translateRaffleTitle(targetRaffle);
  const owned = Math.max(Number(totalTickets) || 0, getAvailableGoldenTicketsCount());
  window.__closeSuccessModal();

  const onHome = !window.location.hash || window.location.hash === '#' || window.location.hash.startsWith('#home');
  if (!onHome) {
    window.location.hash = '#home';
  }
  // Wait for home re-render triggered by __closeSuccessModal() events before opening apply modal
  setTimeout(() => {
    if (typeof window.__openApplyTicketModal === 'function') {
      window.__openApplyTicketModal(raffleId, title, owned);
    }
  }, onHome ? 150 : 320);
};

// Show Purchase Success Modal (with instant 1-click raffle selection)
export function showPurchaseSuccessModal(purchasedItem, earnedTickets, totalTickets, newPoints) {
  const lang = getCurrentLanguage();
  const activeRaffles = getSuperRaffles().filter(r => r.status === 'active');
  const promptTitle = lang === 'ko'
    ? `추첨권 ${earnedTickets}장을 받았습니다! 지금 바로 응모하시겠습니까?`
    : lang === 'th'
      ? `คุณได้รับตั๋วฟรี ${earnedTickets} ใบ! ต้องการลุ้นรางวัลเลยไหม?`
      : lang === 'vi'
        ? `Bạn nhận được ${earnedTickets} vé! Tham gia bốc thăm ngay nhé?`
        : `You received ${earnedTickets} free tickets! Enter a prize draw now?`;
  const enterNowLabel = lang === 'ko' ? '응모하기' : lang === 'th' ? 'ลุ้นเลย' : lang === 'vi' ? 'Tham gia' : 'Enter';
  const modalHtml = `
    <div class="fixed inset-0 z-[100] flex items-center justify-center p-2.5 sm:p-4 bg-black/80 backdrop-blur-md animate-in fade-in" id="purchase-success-modal">
      <div class="relative z-10 text-center text-white max-w-md w-full animate-in zoom-in-95">
        <div class="bg-white text-gray-900 rounded-2xl p-4 sm:p-5 shadow-2xl border border-slate-200 max-h-[88dvh] overflow-y-auto custom-scrollbar">
          <!-- Header -->
          <div class="text-center mb-3">
            <span class="text-[10px] font-black uppercase tracking-widest px-2.5 py-0.5 rounded-full bg-emerald-500 text-white shadow-sm">
              ${t('purchaseDoneBadge')}
            </span>
            <h2 class="text-lg font-black text-gray-900 mt-1.5">${t('purchaseDoneTitle')}</h2>
          </div>

          <!-- Purchased Item Card (Compact Horizontal) -->
          <div class="bg-slate-50 border border-slate-200 rounded-xl p-3 mb-3 flex items-center gap-3 text-left">
            <div class="w-16 h-16 shrink-0 flex items-center justify-center bg-white rounded-lg p-1.5 border border-slate-200 shadow-xs">
              <img src="${purchasedItem.imageUrl || purchasedItem.image || 'assets/products/phonestand_metal.jpg'}" class="w-full h-full object-contain" alt="${locItemName(purchasedItem)}">
            </div>
            <div class="min-w-0 flex-1">
              <h3 class="font-extrabold text-sm text-gray-900 mb-1 leading-snug line-clamp-2">${locItemName(purchasedItem)}</h3>
              <div class="flex items-center gap-1.5 flex-wrap text-[11px]">
                <span class="text-gray-500">${t('paidAmountLabel')}: <strong class="text-gray-900">₩${(purchasedItem.retailPrice || 0).toLocaleString()}${t('wonUnit')}</strong></span>
                <span class="text-emerald-700 font-bold bg-emerald-100 px-1.5 py-0.5 rounded">${t('storedInVaultBadge')}</span>
              </div>
            </div>
          </div>

          <!-- Bonus Raffle Tickets + Instant 1-Click Prize Selection -->
          <div id="success-quick-raffle-list" class="bg-blue-50/70 border border-blue-200 rounded-xl p-3 mb-3.5 text-left space-y-2">
            <div class="flex items-center justify-between gap-2">
              <span class="font-black text-xs text-slate-900 leading-snug">🎫 ${promptTitle}</span>
              <span class="text-[10px] font-black bg-primary text-white px-2 py-0.5 rounded-full shrink-0">
                +${earnedTickets}${t('ticketUnit')}
              </span>
            </div>
            ${activeRaffles.length > 0 ? `
              <div class="space-y-1.5">
                ${activeRaffles.map(r => {
                  const rTitle = translateRaffleTitle(r);
                  return `
                  <div class="flex items-center justify-between gap-2 p-2 bg-white border border-slate-200 rounded-xl">
                    <div class="flex items-center gap-2 min-w-0">
                      <img src="${r.imageUrl || 'assets/products/samsung_goldbar_1g.jpg'}" alt="${rTitle}" class="w-9 h-9 rounded-lg object-contain bg-slate-50 border border-slate-100 p-0.5 shrink-0">
                      <div class="min-w-0">
                        <p class="text-xs font-extrabold text-slate-900 truncate">${rTitle}</p>
                        <p class="text-[10px] text-slate-500 font-mono">₩${Number(r.retailPrice || 0).toLocaleString()}${t('wonUnit')}</p>
                      </div>
                    </div>
                    <button type="button" onclick="window.__quickEnterFromSuccess('${r.id}', ${totalTickets})" class="px-3 py-1.5 bg-primary hover:bg-blue-700 text-white font-black text-[11px] rounded-lg shrink-0 active:scale-95 transition-all cursor-pointer">
                      ${enterNowLabel}
                    </button>
                  </div>`;
                }).join('')}
              </div>
            ` : `
              <p class="text-[11px] text-slate-600 leading-snug">${t('bonusTicketsUseDesc')}</p>
            `}
          </div>

          <!-- Action Buttons -->
          <div class="space-y-1.5">
            <button onclick="window.__closeSuccessModal(); window.location.hash='#profile';" class="w-full py-2.5 bg-slate-900 text-white font-extrabold rounded-xl hover:bg-slate-800 transition-colors flex items-center justify-center gap-1.5 text-xs cursor-pointer">
              <span class="material-symbols-outlined text-base">local_shipping</span>
              <span>${t('goToVaultBtn')}</span>
            </button>

            <button onclick="window.__closeSuccessModal()" class="w-full py-2 bg-gray-100 text-gray-600 font-semibold rounded-xl text-xs hover:bg-gray-200 transition-colors cursor-pointer">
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

let bankTransferOnSuccess = null;

function stopBankTransferTimer() {
  if (bankTransferAutoTimer) {
    clearInterval(bankTransferAutoTimer);
    bankTransferAutoTimer = null;
  }
}

window.__closeBankTransferModal = () => {
  stopBankTransferTimer();
  bankTransferOnSuccess = null;
  const modal = document.getElementById('bank-transfer-modal');
  if (modal) modal.remove();
};

window.__copyBankText = (text, label = '') => {
  if (navigator.clipboard && navigator.clipboard.writeText) {
    navigator.clipboard.writeText(String(text)).then(() => {
      const toast = document.getElementById('bank-copy-toast');
      if (toast) {
        toast.textContent = btT('copied', { label: label || text });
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
    btn.innerHTML = `<span class="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin"></span><span>${btT('checking')}</span>`;
  }
  try {
    const res = await verifyBankTransferOrderServer(orderId);
    if (res && res.matched) {
      const cb = bankTransferOnSuccess;
      window.__closeBankTransferModal();
      if (typeof cb === 'function') {
        cb(res);
        return;
      }
      if (res.orderType === 'charge') {
        const added = Number(res.creditedPoints || res.chargedAmount || 0);
        const newPts = Number(res.newPoints || 0);
        alert(btT('alertChargeOk', { added: added.toLocaleString(), newPts: newPts.toLocaleString() }));
        window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
        if (window.__switchProfileTab) window.__switchProfileTab('vault');
        const ptsHeader = document.querySelector('#profile-points-display, .font-black.text-2xl.text-amber-300');
        if (ptsHeader) ptsHeader.textContent = `₩${newPts.toLocaleString()} P`;
        return;
      }
      if (res.orderType === 'shipping') {
        const feeTxt = Number(res.fee || 3000).toLocaleString();
        alert(btT('alertShipOk', { title: res.itemTitle || 'Item', fee: feeTxt }));
        if (window.__closeSingleShipModal) window.__closeSingleShipModal();
        window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
        if (window.__switchProfileTab) window.__switchProfileTab('vault');
        return;
      }
      if (res.orderType === 'tax') {
        alert(btT('alertTaxOk', { title: res.itemTitle || 'Special Gift', tax: Number(res.taxAmount || 0).toLocaleString() }));
        window.dispatchEvent(new CustomEvent('firestoreDataChanged'));
        if (window.__switchProfileTab) window.__switchProfileTab('vault');
        return;
      }
      const item = res.item || { title: '구매 상품', name: '구매 상품', retailPrice: 5000, imageUrl: 'assets/products/phonestand_metal.jpg' };
      const earned = res.earnedTickets || 2;
      const totalTickets = res.newTickets ?? getAvailableGoldenTicketsCount();
      showPurchaseSuccessModal(item, earned, totalTickets, res.newPoints);
      return;
    }
    if (!isAuto && statusEl) {
      statusEl.textContent = res?.message || btT('notFoundYet');
      statusEl.className = 'text-[11px] font-bold text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5 text-center';
    }
  } catch (err) {
    if (!isAuto && statusEl) {
      statusEl.textContent = err?.message || btT('verifyErr');
      statusEl.className = 'text-[11px] font-bold text-red-700 bg-red-50 border border-red-200 rounded-xl p-2.5 text-center';
    }
  } finally {
    if (!isAuto && btn) {
      btn.disabled = false;
      btn.innerHTML = `<span class="material-symbols-outlined text-lg">check_circle</span><span>${btT('verifyBtn')}</span>`;
    }
  }
};

export async function openGenericBankTransferModal(payload, options = {}) {
  if (!requireLogin()) return;
  const confirmModal = document.getElementById('purchase-confirm-modal');
  if (confirmModal) confirmModal.remove();

  // Show loading shell immediately
  const existing = document.getElementById('bank-transfer-modal');
  if (existing) existing.remove();
  document.body.insertAdjacentHTML('beforeend', `
    <div class="fixed inset-0 z-[120] flex items-center justify-center p-4 modal-backdrop" id="bank-transfer-modal">
      <div class="bg-white w-full max-w-md rounded-3xl shadow-2xl p-8 text-center">
        <div class="w-10 h-10 border-4 border-emerald-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
        <p class="font-bold text-sm text-gray-800">${btT('preparing')}</p>
      </div>
    </div>
  `);

  try {
    bankTransferOnSuccess = typeof options.onSuccess === 'function' ? options.onSuccess : null;
    const order = await createBankTransferOrderServer(payload);

    const titleTxt = options.title || (
      order.orderType === 'charge' ? btT('titleCharge')
      : order.orderType === 'shipping' ? btT('titleShipping')
      : order.orderType === 'tax' ? btT('titleTax')
      : btT('titleProduct')
    );
    const subTxt = options.subtitle || (
      order.orderType === 'charge' ? btT('subCharge')
      : order.orderType === 'shipping' ? btT('subShipping')
      : order.orderType === 'tax' ? btT('subTax')
      : btT('subProduct')
    );
    const codeWarnTxt = btT('codeWarn');

    const amountLabel = order.pointsToUse > 0
      ? `${btT('exactAmt')} ${btT('ptsDiscount', { pts: order.pointsToUse.toLocaleString() })}`
      : btT('exactAmt');

    let productEarnedTickets = 0;
    if (order.orderType === 'product') {
      const tiers = getRandomBoxTiers();
      const matchedTier = tiers.find(b => b.id === payload?.tierId);
      productEarnedTickets = Number(order.earnedTickets || matchedTier?.goldenTickets || (Number(order.amount) >= 20000 ? 11 : Number(order.amount) >= 10000 ? 5 : 2));
    }

    const modalEl = document.getElementById('bank-transfer-modal');
    if (!modalEl) return;
    modalEl.innerHTML = `
      <div class="bg-white w-full max-w-md max-h-[94dvh] rounded-2xl shadow-2xl overflow-hidden flex flex-col animate-in zoom-in-95">
        <!-- Ultra-Slim 1-Row Header -->
        <div class="px-3.5 py-2.5 bg-gradient-to-r from-emerald-600 to-teal-700 text-white flex justify-between items-center shrink-0">
          <div class="min-w-0 pr-2 flex items-center gap-1.5 flex-wrap">
            <span class="material-symbols-outlined text-base text-emerald-200 shrink-0">verified_user</span>
            <h3 class="text-sm font-black truncate">${titleTxt}</h3>
            ${order.isTest ? '<span class="text-[9px] font-black bg-amber-400 text-slate-950 px-1.5 py-0.5 rounded-full">TEST</span>' : ''}
          </div>
          <button onclick="window.__closeBankTransferModal()" class="w-7 h-7 rounded-full bg-white/15 hover:bg-white/25 flex items-center justify-center cursor-pointer shrink-0">
            <span class="material-symbols-outlined text-base">close</span>
          </button>
        </div>

        <!-- 1-Screen Compact Body (No Scroll Needed on Mobile) -->
        <div class="p-3 space-y-2 overflow-y-auto flex-1 custom-scrollbar">
          <div id="bank-copy-toast" class="hidden text-center text-[11px] font-bold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg py-1"></div>

          ${order.itemName ? `
          <div class="bg-emerald-50/80 border border-emerald-200 rounded-xl px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]">
            <span class="font-extrabold text-emerald-950 truncate">${order.itemName}</span>
            ${productEarnedTickets > 0 ? `
            <span class="text-[10px] font-black text-amber-900 bg-amber-200/80 px-2 py-0.5 rounded-full shrink-0 whitespace-nowrap">🎫 +${productEarnedTickets}${t('ticketUnit')}</span>
            ` : ''}
          </div>
          ` : ''}

          <!-- STEP 1: Compact Bank Account + Amount Card -->
          <div class="bg-slate-50 border border-slate-200 rounded-xl p-2.5 space-y-1.5 text-xs">
            <div class="flex justify-between items-center gap-2">
              <span class="font-bold text-gray-700 text-[11px] truncate">${order.bank.bankName} · ${order.bank.accountHolder} ${btT('holderBrandSuffix')}</span>
              <span class="font-mono font-black text-base text-emerald-700 shrink-0">₩${Number(order.amount).toLocaleString()}${t('wonUnit')}</span>
            </div>
            <div class="flex justify-between items-center gap-2 pt-1.5 border-t border-slate-200/80">
              <div class="min-w-0">
                <span class="text-[9px] text-emerald-700 font-bold block leading-none mb-0.5">${btT('acctNum')}${order.pointsToUse > 0 ? ` · ${btT('ptsDiscount', { pts: order.pointsToUse.toLocaleString() })}` : ''}</span>
                <span class="font-mono font-black text-sm text-gray-900">${order.bank.accountNumber}</span>
              </div>
              <button type="button" onclick="window.__copyBankText('${order.bank.accountNumberRaw}', '${btT('acctNum')}')" class="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-white font-bold rounded-lg text-[11px] cursor-pointer active:scale-95 shrink-0">
                ${btT('copy')}
              </button>
            </div>
            <p class="text-[10px] text-slate-500 font-medium leading-none pt-0.5">💳 ${btT('allBanksHint')}</p>
          </div>

          <!-- STEP 2: Compact Depositor Name Code Card -->
          <div class="bg-amber-50 border-2 border-amber-400 rounded-xl p-2 space-y-1">
            <div class="flex items-center justify-between gap-1 flex-wrap">
              <span class="text-[10px] font-extrabold text-amber-950">${btT('codeExample', { code: order.depositorCode })}</span>
            </div>
            <div class="flex items-center justify-between bg-white border border-amber-300 rounded-lg px-2.5 py-1.5">
              <div>
                <span class="text-[9px] text-amber-700 font-bold block leading-none">${btT('codeLabel')}</span>
                <span class="font-mono font-black text-base text-slate-900 tracking-wider">${order.depositorCode}</span>
              </div>
              <button type="button" onclick="window.__copyBankText('${order.depositorCode}', '${btT('codeLabel')}')" class="px-3 py-1.5 bg-amber-400 hover:bg-amber-300 text-slate-950 font-black rounded-lg text-[11px] cursor-pointer active:scale-95 shrink-0">
                ${btT('copyCode')}
              </button>
            </div>
            <p class="text-[9.5px] text-amber-800 leading-tight">${btT('codeReassure')}</p>
          </div>

          <!-- Ultra-Slim Official Business & Escrow Trust Strip -->
          <div class="bg-blue-50/70 border border-blue-200/80 rounded-xl px-2.5 py-1.5 text-[9.5px] text-slate-600 leading-tight space-y-0.5">
            <p class="font-bold text-blue-950 flex items-center gap-1">
              <span class="material-symbols-outlined text-[13px] text-blue-600 shrink-0">verified</span>
              <span>${btT('trustLine1')}</span>
            </p>
            <p class="text-slate-500 font-mono text-[9px] pl-4">${btT('trustLine2')}</p>
          </div>

          <div id="bank-verify-status" class="hidden text-[11px] text-center"></div>
        </div>

        <!-- Compact Footer -->
        <div class="px-3 py-2 bg-white border-t border-slate-100 shrink-0 space-y-1">
          <button id="bank-verify-btn" type="button" onclick="window.__verifyBankTransfer('${order.orderId}', false)" class="w-full py-2.5 bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-black rounded-xl shadow-md active:scale-95 transition-all flex items-center justify-center gap-1.5 text-sm cursor-pointer">
            <span class="material-symbols-outlined text-base">check_circle</span>
            <span>${btT('verifyBtn')}</span>
          </button>
          <button type="button" onclick="window.__closeBankTransferModal()" class="w-full py-0.5 text-[10px] font-bold text-gray-400 hover:text-gray-600 cursor-pointer">
            ${btT('closeLater')}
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
    alert(btT('orderErr', { msg: err?.message || err }));
  }
}

window.__openGenericBankTransferModal = openGenericBankTransferModal;

window.__openBankTransferCheckout = async (tierId, itemId, pointsToUse = 0) => {
  return openGenericBankTransferModal({
    orderType: 'product',
    tierId,
    itemId,
    pointsToUse: Number(pointsToUse) || 0,
  });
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
