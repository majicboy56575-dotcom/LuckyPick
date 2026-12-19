// ============================================
// LuckyPick - Cloud Functions Backend
// All business logic runs server-side
// ============================================
const crypto = require("crypto");
const { onCall, onRequest, HttpsError } = require("firebase-functions/v2/https");
const { onSchedule } = require("firebase-functions/v2/scheduler");
const { defineSecret } = require("firebase-functions/params");
const { initializeApp } = require("firebase-admin/app");
const { getFirestore, FieldValue } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");

initializeApp();
const db = getFirestore();

// ============================================
// ADMIN EMAIL & Strict Admin Assertion Helper
// ============================================
const ADMIN_EMAIL = "majicboy56575@gmail.com";

function assertAdmin(request, denyMessage = "관리자만 실행할 수 있는 기능입니다.") {
  const isEmulator = process.env.FUNCTIONS_EMULATOR === "true";
  if (isEmulator) return;
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const callerEmail = request.auth.token.email || "";
  if (callerEmail !== ADMIN_EMAIL) {
    throw new HttpsError("permission-denied", denyMessage);
  }
}

// Toss Payments Secret Key (read from environment only — no hardcoded fallback)
const TOSS_SECRET_KEY = process.env.TOSS_SECRET_KEY || "";

// Danal Payments Module
const {
  readyDanalCardPayment,
  decryptDanalReturnParams,
  billDanalCard,
  confirmDanalCardPayment,
  readyDanalPhonePayment
} = require("./danal");

// ============================================
// Helper: Privacy Masking
// ============================================
function maskName(name) {
  if (!name) return "사용자";
  name = name.trim();
  if (/^[가-힣]+$/.test(name)) {
    if (name.length === 2) return name[0] + "X";
    if (name.length >= 3)
      return name[0] + "X".repeat(name.length - 2) + name[name.length - 1];
  }
  const parts = name.split(" ");
  if (parts.length >= 2) {
    const first = parts[0];
    const last = parts[parts.length - 1];
    const maskedFirst =
      first.length > 2 ? first[0] + "***" + first[first.length - 1] : first[0] + "*";
    const maskedLast = last[0] + ".";
    return `${maskedFirst} ${maskedLast}`;
  }
  return name.length > 2
    ? name[0] + "***" + name[name.length - 1]
    : name[0] + "*";
}

function maskEmail(email) {
  if (!email) return "usr****@example.com";
  const parts = email.split("@");
  if (parts.length < 2) return email;
  const user = parts[0];
  const domain = parts[1];
  let maskedUser =
    user.length <= 3 ? user[0] + "***" : user.slice(0, 2) + "****" + user.slice(-1);
  return `${maskedUser}@${domain}`;
}

// ============================================
// 1. addProduct (Callable) - Admin Only
// ============================================
exports.addProduct = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  // Auth check
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }

  // Admin check
  const callerEmail = request.auth.token.email || "";
  const isEmulator = process.env.FUNCTIONS_EMULATOR === "true";
  if (callerEmail !== ADMIN_EMAIL && !isEmulator) {
    throw new HttpsError("permission-denied", "관리자만 상품을 등록할 수 있습니다.");
  }

  const {
    title,
    description,
    imageUrl,
    retailPrice,
    entryPrice,
    maxParticipants,
    timerHours,
    timerMinutes,
  } = request.data;

  // Validation
  if (!title || !retailPrice || !entryPrice || !maxParticipants) {
    throw new HttpsError("invalid-argument", "모든 필수 항목을 입력해주세요.");
  }

  const hours = parseFloat(timerHours) || 0;
  const minutes = parseFloat(timerMinutes) || 0;
  let durationMs = (hours * 3600 + minutes * 60) * 1000;
  if (durationMs <= 0) {
    throw new HttpsError("invalid-argument", "제한 시간을 1분 이상 설정해주세요.");
  }

  const now = Date.now();
  const id =
    "prod_" + now.toString(36) + "_" + Math.random().toString(36).slice(2, 6);

  const newProduct = {
    id,
    title,
    description: description || "",
    category: "NEW",
    imageUrl: imageUrl || "",
    retailPrice: parseFloat(retailPrice) || 0,
    entryPrice: parseFloat(entryPrice) || 1,
    maxParticipants: parseInt(maxParticipants) || 100,
    currentParticipants: 0,
    endTime: now + durationMs,
    status: "active",
    participants: [],
    createdAt: now,
  };

  await db.collection("products").doc(id).set(newProduct);

  return { success: true, product: newProduct };
});

// ============================================
// 2. addParticipation (Callable) - Authenticated Users
// ============================================
exports.addParticipation = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }

  const { productId, paymentId } = request.data;
  if (!productId) {
    throw new HttpsError("invalid-argument", "상품 ID가 필요합니다.");
  }

  const uid = request.auth.uid;
  const userName = request.auth.token.name || request.auth.token.email?.split("@")[0] || "사용자";
  const userEmail = request.auth.token.email || "user@luckypick.com";

  const productRef = db.collection("products").doc(productId);

  const result = await db.runTransaction(async (transaction) => {
    const productDoc = await transaction.get(productRef);
    if (!productDoc.exists) {
      throw new HttpsError("not-found", "상품을 찾을 수 없습니다.");
    }

    const product = productDoc.data();

    // Check if still active
    if (product.status !== "active" || product.endTime <= Date.now()) {
      throw new HttpsError("failed-precondition", "마감된 상품입니다.");
    }

    // Check capacity
    if (product.currentParticipants >= product.maxParticipants) {
      throw new HttpsError("resource-exhausted", "참여 인원이 가득 찼습니다.");
    }

    // Check duplicate participation
    const isDuplicate = (product.participants || []).some((p) => p.uid === uid);
    if (isDuplicate) {
      throw new HttpsError("already-exists", "이미 참여한 상품입니다.");
    }

    const newParticipant = {
      uid,
      name: maskName(userName),
      email: maskEmail(userEmail),
      phone: "",
      initial: userName ? userName.charAt(0).toUpperCase() : "U",
      paymentId: paymentId || "",
      joinedAt: Date.now(),
    };

    transaction.update(productRef, {
      currentParticipants: product.currentParticipants + 1,
      participants: [...(product.participants || []), newParticipant],
    });

    return {
      currentParticipants: product.currentParticipants + 1,
      maxParticipants: product.maxParticipants,
    };
  });

  return { success: true, ...result };
});

// ============================================
// 3. submitShippingInfo (Callable) - Authenticated Winners
// ============================================
exports.submitShippingInfo = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }

  const {
    productId,
    productTitle,
    imageUrl,
    recipientName,
    recipientPhone,
    shippingAddress,
    zipCode,
  } = request.data;

  if (!recipientName || !shippingAddress) {
    throw new HttpsError(
      "invalid-argument",
      "수령인 이름과 배송 주소를 입력해 주세요."
    );
  }

  const uid = request.auth.uid;
  const callerEmail = request.auth.token.email || "";
  const callerName = request.auth.token.name || callerEmail.split("@")[0] || "당첨자";

  const id = "ship_" + Date.now() + "_" + crypto.randomUUID().slice(0, 8);
  const newInfo = {
    id,
    productId: productId || "",
    productTitle: productTitle || "당첨 상품",
    imageUrl: imageUrl || "",
    winnerUid: uid,
    winnerName: callerName,
    winnerEmail: callerEmail,
    recipientName,
    recipientPhone: recipientPhone || "",
    shippingAddress,
    zipCode: zipCode || "",
    status: "pending",
    submittedAt: Date.now(),
  };

  await db.collection("shipping_infos").doc(id).set(newInfo);

  return { success: true, shippingInfo: newInfo };
});

// ============================================
// 4. updateShippingStatus (Callable) - Admin Only
// ============================================
exports.updateShippingStatus = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  const isDev = process.env.FUNCTIONS_EMULATOR === "true";
  if (!isDev) {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    }
    const callerEmail = request.auth.token.email || "";
    if (callerEmail !== ADMIN_EMAIL) {
      throw new HttpsError("permission-denied", "관리자만 배송 상태를 변경할 수 있습니다.");
    }
  }

  const { shippingId, newStatus, carrier, trackingNumber, taxStatus } = request.data;
  if (!shippingId) {
    throw new HttpsError("invalid-argument", "배송 ID가 필요합니다.");
  }

  const shippingRef = db.collection("shipping_infos").doc(shippingId);
  const shippingDoc = await shippingRef.get();
  if (!shippingDoc.exists) {
    throw new HttpsError("not-found", "배송 정보를 찾을 수 없습니다.");
  }

  const updateData = {
    updatedAt: Date.now(),
  };
  if (newStatus) updateData.status = newStatus;
  if (carrier) updateData.carrier = carrier;
  if (trackingNumber) updateData.trackingNumber = trackingNumber;
  if (taxStatus) updateData.taxStatus = taxStatus;

  await shippingRef.update(updateData);

  // Sync to user vault for seamless real-time UI reflection
  const shipData = shippingDoc.data();
  if (shipData.winnerUid) {
    try {
      const userRef = db.collection("users").doc(shipData.winnerUid);
      const userDoc = await userRef.get();
      if (userDoc.exists) {
        const uData = userDoc.data();
        const vault = uData.vault || [];
        const vIdx = vault.findIndex((v) => String(v.id) === String(shipData.productId) || (v.shippingData && v.status === "shipping_requested"));
        if (vIdx !== -1) {
          if (newStatus) vault[vIdx].status = newStatus;
          if (carrier) vault[vIdx].carrier = carrier;
          if (trackingNumber) vault[vIdx].trackingNumber = trackingNumber;
          if (taxStatus) vault[vIdx].taxStatus = taxStatus;
          await userRef.update({ vault, updatedAt: Date.now() });
        }
      }
    } catch (syncErr) {
      console.warn("[updateShippingStatus] Vault sync error:", syncErr);
    }
  }

  return { success: true, ...updateData };
});

// ============================================
// 5. checkExpiredProducts (Scheduled - every 1 minute)
//    Automatically closes expired products, draws winners per completed group,
//    and auto-refunds participants in incomplete groups via PayPal.
// ============================================
exports.checkExpiredProducts = onSchedule(
  { schedule: "every 1 minutes", region: "asia-northeast3", timeoutSeconds: 300 },
  async () => {
    const now = Date.now();
    const productsSnap = await db
      .collection("products")
      .where("endTime", "<=", now)
      .get();

    if (productsSnap.empty) {
      console.log("[Scheduler] No expired products found.");
      return;
    }

    for (const productDoc of productsSnap.docs) {
      const product = productDoc.data();
      const productId = productDoc.id;
      const unitSize = product.maxParticipants || 20;
      const sortedParticipants = [...(product.participants || [])].sort(
        (a, b) => (a.joinedAt || 0) - (b.joinedAt || 0)
      );
      const totalCount = sortedParticipants.length;
      const completedGroups = Math.floor(totalCount / unitSize);
      const remainderCount = totalCount % unitSize;

      const winners = [];
      const refundedParticipants = [];

      if (totalCount === 0) {
        // No participants at all
        winners.push({
          groupNumber: 0,
          name: "미당첨 (참여자 없음)",
          email: "-",
          phone: "-",
          uid: "",
          ticketNumber: "#NONE",
        });
      } else {
        // Draw one winner per completed group
        for (let g = 0; g < completedGroups; g++) {
          const groupStart = g * unitSize;
          const groupMembers = sortedParticipants.slice(
            groupStart,
            groupStart + unitSize
          );
          const winnerIndex = crypto.randomInt(0, groupMembers.length);
          const w = groupMembers[winnerIndex];

          const ticketPrefix = product.title
            .split(" ")
            .map((c) => c[0])
            .join("")
            .toUpperCase()
            .slice(0, 2);
          const ticketNum = String(
            Math.floor(Math.random() * 999)
          ).padStart(3, "0");

          winners.push({
            groupNumber: g + 1,
            name: w.name,
            email: w.email,
            phone: w.phone || "",
            uid: w.uid || "",
            ticketNumber: `#${ticketPrefix}-${ticketNum}`,
          });
        }

        // Auto-refund participants in the incomplete last group
        if (remainderCount > 0) {
          const refundGroup = sortedParticipants.slice(
            completedGroups * unitSize
          );
          for (const p of refundGroup) {
            if (p.paymentId) {
              try {
                if (p.paymentMethod === "TOSS") {
                  // Toss refund via paymentKey
                  await refundTossPayment(
                    p.paymentId,
                    `LuckyPick 자동 환불: ${product.title} - 목표 인원 미달`
                  );
                } else {
                  // PayPal refund (default for legacy participants)
                  await refundPayPalCapture(
                    p.paymentId,
                    null,
                    `LuckyPick 자동 환불: ${product.title} - 목표 인원 미달`
                  );
                }
                console.log(
                  `[Scheduler] Refunded ${p.name} (${p.paymentMethod || "PAYPAL"}: ${p.paymentId})`
                );
              } catch (refundErr) {
                console.error(
                  `[Scheduler] Refund failed for ${p.name}:`,
                  refundErr.message
                );
              }
            }
            refundedParticipants.push({
              uid: p.uid,
              name: p.name,
              email: p.email,
              paymentId: p.paymentId || "",
              paymentMethod: p.paymentMethod || "PAYPAL",
              refundedAt: now,
            });
          }
        }
      }

      // Create closed product document with multi-winner structure
      const closedProduct = {
        id: productId,
        title: product.title,
        description: product.description || "",
        category: product.category || "",
        imageUrl: product.imageUrl,
        retailPrice: product.retailPrice,
        entryPrice: product.entryPrice,
        status: "closed",
        unitSize,
        completedGroups,
        totalParticipants: totalCount,
        maxParticipants: unitSize,
        winners,
        // Keep legacy single winner field for backward compat
        winner:
          winners.length > 0 && winners[0].uid
            ? winners[0]
            : { name: "미당첨 (참여자 없음)", email: "-", phone: "-" },
        ticketNumber:
          winners.length > 0 ? winners[0].ticketNumber : "#NONE",
        refundCount: refundedParticipants.length,
        drawAudit: {
          algorithm: "crypto.randomInt",
          drawnAt: now,
          totalParticipants: totalCount,
          completedGroups
        },
        endTime: product.endTime,
        closedAt: now,
      };

      const batch = db.batch();
      const closedRef = db.collection("closed_products").doc(productId);
      batch.set(closedRef, closedProduct);
      batch.delete(productDoc.ref);
      await batch.commit();

      console.log(
        `[Scheduler] Closed: ${product.title} | Groups: ${completedGroups} | Winners: ${winners.length} | Refunded: ${refundedParticipants.length}`
      );
    }

    console.log(
      `[Scheduler] Processed ${productsSnap.size} expired product(s).`
    );
  }
);

// ============================================
// 6. createUserProfile (Callable) - Authenticated Users
//    Ensures user document exists in Firestore on login/signup
//    + Atomic First-200 Welcome Event (+1 Free Golden Ticket)
// ============================================
const WELCOME_EVENT_ID = "welcome_300";
const WELCOME_EVENT_MAX = 300;
const WELCOME_EVENT_POINTS = 4000;
const WELCOME_EVENT_TICKETS = 0;
const WELCOME_EVENT_EXCLUDED_EMAILS = new Set([
  "majicboy56575@gmail.com",
  "majicboy@naver.com",
  "test@luckypick.com",
  "tester@luckypick.kr",
]);

exports.createUserProfile = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const email = (request.auth.token.email || "").trim().toLowerCase();
  const displayName = request.auth.token.name || email.split("@")[0] || "사용자";
  const provider = request.auth.token.provider || request.auth.token.firebase?.sign_in_provider || "email";

  // Sanitize optional UTM / ad attribution info sent from client
  const rawUtm = request.data && typeof request.data.utm === "object" ? request.data.utm : null;
  let signupUtm = null;
  if (rawUtm) {
    const cleanStr = (v, max = 64) => (typeof v === "string" ? v.trim().slice(0, max) : "");
    const candidate = {
      source: cleanStr(rawUtm.source, 40),
      medium: cleanStr(rawUtm.medium, 40),
      campaign: cleanStr(rawUtm.campaign, 64),
      content: cleanStr(rawUtm.content, 64),
      lang: cleanStr(rawUtm.lang, 16),
      referrer: cleanStr(rawUtm.referrer, 120),
    };
    if (candidate.source || candidate.campaign || candidate.medium || candidate.lang || candidate.referrer) {
      signupUtm = candidate;
    }
  }

  const userRef = db.collection("users").doc(uid);
  const docSnap = await userRef.get();
  const isAdmin = email === ADMIN_EMAIL;

  if (!docSnap.exists) {
    const now = Date.now();
    const eventRef = db.collection("events").doc(WELCOME_EVENT_ID);
    const eligibleForWelcome = Boolean(uid) && (!email || !WELCOME_EVENT_EXCLUDED_EMAILS.has(email));

    const welcomeResult = await db.runTransaction(async (tx) => {
      const existingSnap = await tx.get(userRef);
      if (existingSnap.exists) return { created: false, granted: false, rank: null };

      let granted = false;
      let rank = null;
      let grantedPoints = 0;
      let maxCap = WELCOME_EVENT_MAX;

      if (eligibleForWelcome) {
        const eventSnap = await tx.get(eventRef);
        const eventData = eventSnap.exists
          ? eventSnap.data()
          : { enabled: true, maxRecipients: WELCOME_EVENT_MAX, grantedCount: 0, pointsAmount: WELCOME_EVENT_POINTS };
        maxCap = Number(eventData.maxRecipients) || WELCOME_EVENT_MAX;
        const curCount = Number(eventData.grantedCount) || 0;
        const cfgPoints = Number(eventData.pointsAmount) || WELCOME_EVENT_POINTS;

        if (eventData.enabled !== false && curCount < maxCap) {
          granted = true;
          rank = curCount + 1;
          grantedPoints = cfgPoints;
          tx.set(eventRef, {
            enabled: true,
            maxRecipients: maxCap,
            grantedCount: rank,
            pointsAmount: cfgPoints,
            updatedAt: now,
          }, { merge: true });
        }
      }

      const newUserDoc = {
        uid,
        displayName,
        email,
        provider,
        isAdmin,
        points: granted ? grantedPoints : 0,
        goldenTickets: 0,
        vault: [],
        shippingRequests: [],
        ticketRefundNotices: [],
        createdAt: now,
      };
      if (signupUtm) {
        newUserDoc.signupUtm = signupUtm;
      }
      if (granted) {
        newUserDoc.welcomeEventNotice = {
          eventId: WELCOME_EVENT_ID,
          points: grantedPoints,
          tickets: 0,
          rank,
          maxRecipients: maxCap,
          grantedAt: now,
          dismissed: false,
        };
      }
      tx.set(userRef, newUserDoc);
      return { created: true, granted, rank, grantedPoints };
    });

    if (welcomeResult.granted) {
      console.log(`[Auth] Created user profile & granted First-300 Welcome ${welcomeResult.grantedPoints}P: ${displayName} (${email}) rank #${welcomeResult.rank}/${WELCOME_EVENT_MAX}`);
    } else if (welcomeResult.created) {
      console.log(`[Auth] Created user profile: ${displayName} (${email}) - Initialized with 0P / 0 Tickets`);
    }
  } else {
    const data = docSnap.data();
    const updates = {};
    if (isAdmin && !data.isAdmin) updates.isAdmin = true;
    if (typeof data.points !== "number") updates.points = 0;
    if (typeof data.goldenTickets !== "number") updates.goldenTickets = 0;
    if (!Array.isArray(data.vault)) updates.vault = [];
    if (!Array.isArray(data.shippingRequests)) updates.shippingRequests = [];
    if (!Array.isArray(data.ticketRefundNotices)) updates.ticketRefundNotices = [];
    // Backfill signupUtm once if created recently (e.g. OAuth custom-token login race) and not yet recorded
    if (!data.signupUtm && signupUtm && data.createdAt && (Date.now() - Number(data.createdAt)) < 5 * 60 * 1000) {
      updates.signupUtm = signupUtm;
    }
    if (Object.keys(updates).length > 0) {
      await userRef.update(updates);
    }
  }
  return { success: true };
});

// ============================================
// PayPal REST API Helpers & Cloud Functions (env-only credentials)
// ============================================
const PAYPAL_CLIENT_ID = process.env.PAYPAL_CLIENT_ID || "";
const PAYPAL_CLIENT_SECRET = process.env.PAYPAL_CLIENT_SECRET || "";
const PAYPAL_ENV = process.env.PAYPAL_ENV || "sandbox";

function getPayPalBaseUrl() {
  return PAYPAL_ENV === "sandbox"
    ? "https://api-m.sandbox.paypal.com"
    : "https://api-m.paypal.com";
}

async function getPayPalAccessToken() {
  const auth = Buffer.from(
    `${PAYPAL_CLIENT_ID}:${PAYPAL_CLIENT_SECRET}`
  ).toString("base64");
  const response = await fetch(`${getPayPalBaseUrl()}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Authorization: `Basic ${auth}`,
    },
    body: "grant_type=client_credentials",
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error("[PayPal] Access token error:", errText);
    throw new HttpsError("internal", "PayPal 인증 토큰 발급에 실패했습니다.");
  }

  const data = await response.json();
  return data.access_token;
}

async function refundPayPalCapture(captureId, amount = null, note = "LuckyPick 환불") {
  const accessToken = await getPayPalAccessToken();
  const body = { note_to_payer: note };
  if (amount) {
    body.amount = {
      currency_code: "USD",
      value: parseFloat(amount).toFixed(2),
    };
  }
  const response = await fetch(
    `${getPayPalBaseUrl()}/v2/payments/captures/${captureId}/refund`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(body),
    }
  );
  if (!response.ok) {
    const errText = await response.text();
    console.error("[PayPal] Refund error:", errText);
    throw new Error(`PayPal 환불 실패: ${errText}`);
  }
  const refundData = await response.json();
  console.log(`[PayPal] Refund success: ${refundData.id} for capture ${captureId}`);
  return refundData;
}

// ============================================
// 7. createPayPalOrder (Callable) - Authenticated Users
// ============================================
exports.createPayPalOrder = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }

  const { amount, orderName, productId } = request.data;
  if (!amount || !productId) {
    throw new HttpsError("invalid-argument", "결제 금액과 상품 ID가 필요합니다.");
  }

  const accessToken = await getPayPalAccessToken();
  const response = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${accessToken}`,
    },
    body: JSON.stringify({
      intent: "CAPTURE",
      purchase_units: [
        {
          description: orderName || "LuckyPick Ticket",
          custom_id: productId,
          amount: {
            currency_code: "USD",
            value: parseFloat(amount).toFixed(2),
          },
        },
      ],
    }),
  });

  if (!response.ok) {
    const errText = await response.text();
    console.error("[PayPal] Order creation error:", errText);
    throw new HttpsError("internal", "PayPal 주문 생성에 실패했습니다.");
  }

  const order = await response.json();
  console.log(`[PayPal] Order created: ${order.id}`);
  return { success: true, orderId: order.id };
});

// ============================================
// 8. capturePayPalOrder (Callable) - Authenticated Users
// ============================================
exports.capturePayPalOrder = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }

  const { orderId, productId } = request.data;
  if (!orderId || !productId) {
    throw new HttpsError("invalid-argument", "주문 ID와 상품 ID가 필요합니다.");
  }

  const uid = request.auth.uid;
  const userName = request.auth.token.name || request.auth.token.email?.split("@")[0] || "사용자";
  const userEmail = request.auth.token.email || "user@luckypick.com";

  const accessToken = await getPayPalAccessToken();
  const response = await fetch(
    `${getPayPalBaseUrl()}/v2/checkout/orders/${orderId}/capture`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${accessToken}`,
      },
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    console.error("[PayPal] Capture error:", errText);
    throw new HttpsError("internal", "PayPal 결제 캡처 승인에 실패했습니다.");
  }

  const captureData = await response.json();
  if (captureData.status !== "COMPLETED") {
    throw new HttpsError(
      "failed-precondition",
      `결제가 완료되지 않았습니다. (상태: ${captureData.status})`
    );
  }

  // Record participation in Firestore via transaction
  const productRef = db.collection("products").doc(productId);
  const result = await db.runTransaction(async (transaction) => {
    const productDoc = await transaction.get(productRef);
    if (!productDoc.exists) {
      throw new HttpsError("not-found", "상품을 찾을 수 없습니다.");
    }
    const product = productDoc.data();

    if (product.status !== "active" || product.endTime <= Date.now()) {
      throw new HttpsError("failed-precondition", "마감된 상품입니다.");
    }

    // No maxParticipants cap - allow multi-slot expansion
    const isDuplicate = (product.participants || []).some((p) => p.uid === uid);
    if (isDuplicate) {
      throw new HttpsError("already-exists", "이미 참여한 상품입니다.");
    }

    // Extract capture ID from PayPal capture response
    const captureId =
      captureData.purchase_units?.[0]?.payments?.captures?.[0]?.id ||
      captureData.id;

    const newParticipant = {
      uid,
      name: maskName(userName),
      email: maskEmail(userEmail),
      phone: "",
      initial: userName ? userName.charAt(0).toUpperCase() : "U",
      paymentId: captureId,
      joinedAt: Date.now(),
    };

    transaction.update(productRef, {
      currentParticipants: product.currentParticipants + 1,
      participants: [...(product.participants || []), newParticipant],
    });

    return {
      currentParticipants: product.currentParticipants + 1,
      maxParticipants: product.maxParticipants,
    };
  });

  console.log(
    `[PayPal] Capture & Participation success for user ${uid}, order ${orderId}`
  );
  return {
    success: true,
    paymentId: captureData.id,
    orderId,
    status: captureData.status,
    ...result,
  };
});

// ============================================
// 9. cancelUserParticipation (Callable) - Authenticated Users
//    Allows a user to cancel their participation and receive a PayPal refund
// ============================================
exports.cancelUserParticipation = onCall(
  { region: "asia-northeast3" },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    }

    const { productId } = request.data;
    if (!productId) {
      throw new HttpsError("invalid-argument", "상품 ID가 필요합니다.");
    }

    const uid = request.auth.uid;
    const productRef = db.collection("products").doc(productId);

    const result = await db.runTransaction(async (transaction) => {
      const productDoc = await transaction.get(productRef);
      if (!productDoc.exists) {
        throw new HttpsError("not-found", "상품을 찾을 수 없습니다.");
      }
      const product = productDoc.data();

      if (product.status !== "active" || product.endTime <= Date.now()) {
        throw new HttpsError(
          "failed-precondition",
          "마감된 상품은 취소할 수 없습니다."
        );
      }

      const participantIndex = (product.participants || []).findIndex(
        (p) => p.uid === uid
      );
      if (participantIndex === -1) {
        throw new HttpsError("not-found", "참여 내역이 없습니다.");
      }

      const participant = product.participants[participantIndex];
      const paymentId = participant.paymentId;
      const paymentMethod = participant.paymentMethod || "PAYPAL";

      // Remove participant from array
      const updatedParticipants = [...product.participants];
      updatedParticipants.splice(participantIndex, 1);

      transaction.update(productRef, {
        currentParticipants: Math.max(
          (product.currentParticipants || 1) - 1,
          0
        ),
        participants: updatedParticipants,
      });

      return { paymentId, paymentMethod, participantName: participant.name };
    });

    // Process refund outside the transaction (branch by payment method)
    if (result.paymentId) {
      try {
        if (result.paymentMethod === "TOSS") {
          await refundTossPayment(
            result.paymentId,
            "LuckyPick 참여 취소 환불"
          );
        } else {
          await refundPayPalCapture(
            result.paymentId,
            null,
            "LuckyPick 참여 취소 환불"
          );
        }
        console.log(
          `[Cancel] Refunded user ${uid}, ${result.paymentMethod}: ${result.paymentId}`
        );
      } catch (refundErr) {
        console.error(`[Cancel] Refund failed for user ${uid}:`, refundErr);
        // Participation is already removed; log the refund failure
      }
    }

    return { success: true, refunded: !!result.paymentId };
  }
);

// ============================================
// Toss Payments REST API Helpers
// ============================================
async function refundTossPayment(paymentKey, cancelReason = "LuckyPick 환불") {
  const encryptedKey = Buffer.from(`${TOSS_SECRET_KEY}:`).toString("base64");

  const response = await fetch(
    `https://api.tosspayments.com/v1/payments/${paymentKey}/cancel`,
    {
      method: "POST",
      headers: {
        Authorization: `Basic ${encryptedKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ cancelReason }),
    }
  );

  if (!response.ok) {
    const errText = await response.text();
    console.error("[Toss] Cancel/Refund error:", errText);
    throw new Error(`토스 환불 실패: ${errText}`);
  }

  const data = await response.json();
  console.log(`[Toss] Refund success: ${data.paymentKey}`);
  return data;
}

// ============================================
// 10. confirmTossPayment (Callable) - Authenticated Users
//     Confirms Toss payment server-side and records participation
// ============================================
exports.confirmTossPayment = onCall(
  {
    region: "asia-northeast3",
  },
  async (request) => {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    }

    const { paymentKey, orderId, amount, productId } = request.data;
    if (!paymentKey || !orderId || !amount || !productId) {
      throw new HttpsError(
        "invalid-argument",
        "paymentKey, orderId, amount, productId가 모두 필요합니다."
      );
    }

    const uid = request.auth.uid;
    const userName =
      request.auth.token.name ||
      request.auth.token.email?.split("@")[0] ||
      "사용자";
    const userEmail = request.auth.token.email || "user@luckypick.com";

    // 1. Toss Payments Confirm API
    const encryptedKey = Buffer.from(`${TOSS_SECRET_KEY}:`).toString("base64");

    const confirmResponse = await fetch(
      "https://api.tosspayments.com/v1/payments/confirm",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${encryptedKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ paymentKey, orderId, amount }),
      }
    );

    if (!confirmResponse.ok) {
      const errText = await confirmResponse.text();
      console.error("[Toss] Confirm error:", errText);
      throw new HttpsError(
        "internal",
        `토스 결제 승인 실패: ${errText}`
      );
    }

    const paymentData = await confirmResponse.json();
    console.log(`[Toss] Payment confirmed: ${paymentData.paymentKey}, status: ${paymentData.status}`);

    if (paymentData.status !== "DONE") {
      throw new HttpsError(
        "failed-precondition",
        `결제가 완료되지 않았습니다. (상태: ${paymentData.status})`
      );
    }

    // Check if this payment is for a LuckyBox (e.g. box_basic, basic, etc.)
    const isLuckyBox =
      String(productId).startsWith("box_") ||
      ["basic", "premium", "vip"].includes(String(productId));

    if (isLuckyBox) {
      // Record payment transaction in payments collection
      const paymentRef = db.collection("payments").doc(paymentKey);
      await paymentRef.set({
        paymentKey,
        orderId,
        amount,
        productId,
        type: "luckybox",
        uid,
        userName: maskName(userName),
        userEmail: maskEmail(userEmail),
        status: "DONE",
        method: "TOSS",
        confirmedAt: Date.now(),
      });

      console.log(
        `[Toss] LuckyBox payment confirmed for user ${uid}, box: ${productId}, amount: ${amount}`
      );
      return {
        success: true,
        paymentKey,
        orderId,
        status: paymentData.status,
        isLuckyBox: true,
        boxId: productId,
      };
    }

    // 2. Record participation in Firestore via transaction (Golden Raffle products)
    const productRef = db.collection("products").doc(productId);
    const result = await db.runTransaction(async (transaction) => {
      const productDoc = await transaction.get(productRef);
      if (!productDoc.exists) {
        throw new HttpsError("not-found", "상품을 찾을 수 없습니다.");
      }
      const product = productDoc.data();

      if (product.status !== "active" || product.endTime <= Date.now()) {
        throw new HttpsError("failed-precondition", "마감된 상품입니다.");
      }

      const isDuplicate = (product.participants || []).some(
        (p) => p.uid === uid
      );
      if (isDuplicate) {
        throw new HttpsError("already-exists", "이미 참여한 상품입니다.");
      }

      const newParticipant = {
        uid,
        name: maskName(userName),
        email: maskEmail(userEmail),
        phone: "",
        initial: userName ? userName.charAt(0).toUpperCase() : "U",
        paymentId: paymentKey,
        paymentMethod: "TOSS",
        tossOrderId: orderId,
        joinedAt: Date.now(),
      };

      transaction.update(productRef, {
        currentParticipants: product.currentParticipants + 1,
        participants: [...(product.participants || []), newParticipant],
      });

      return {
        currentParticipants: product.currentParticipants + 1,
        maxParticipants: product.maxParticipants,
      };
    });

    console.log(
      `[Toss] Confirm & Participation success for user ${uid}, paymentKey ${paymentKey}`
    );
    return {
      success: true,
      paymentKey,
      orderId,
      status: paymentData.status,
      ...result,
    };
  }
);

// ============================================
// 10-A. readyDanalPayment (onRequest with public invoker & Callable protocol)
// Prepare Danal Credit Card or Phone payment
// ============================================
exports.readyDanalPayment = onRequest(
  { region: "asia-northeast3", invoker: "public", cors: true },
  async (req, res) => {
    if (req.method === "OPTIONS") {
      return res.status(204).send("");
    }

    try {
      let authUser = null;
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const idToken = authHeader.split("Bearer ")[1];
        try {
          authUser = await getAuth().verifyIdToken(idToken);
        } catch (e) {
          console.warn("[Danal Ready] Auth token verify failed:", e.message);
        }
      }

      const bodyData = req.body && req.body.data !== undefined ? req.body.data : (req.body || {});
      const isEmulator = process.env.FUNCTIONS_EMULATOR === "true";
      const uid = authUser ? authUser.uid : (isEmulator ? (bodyData.userId || null) : null);

      if (!uid) {
        return res.status(200).json({
          error: { message: "로그인이 필요합니다.", status: "UNAUTHENTICATED" }
        });
      }

      const {
        method = "card", // "card" | "phone"
        amount,
        pointsToUse = 0,
        itemName = "럭키픽 상품",
        productId,
        itemId = "",
        redirectBase = "https://luckypick-ec4cf.web.app/",
        returnUrl,
        cancelUrl,
        userAgent = "PC",
      } = bodyData;
      const safePointsToUse = Math.max(0, Math.floor(Number(pointsToUse) || 0));

      const userEmail = (authUser && authUser.email) || bodyData.userEmail || "";
      const orderId = `LP_DANAL_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

      console.log(`[Danal Ready] Method: ${method}, UA: ${userAgent}, user: ${uid}, amount: ${amount}, product: ${productId}, item: ${itemId || itemName}`);

      if (method === "card") {
        // Always use a clean RETURNURL matching the active Firebase project (dev or prod) with ZERO '&' query params.
        const activeProjectId = process.env.GCLOUD_PROJECT || process.env.GCP_PROJECT || "luckypick-ec4cf";
        const cleanReturnUrl = `https://asia-northeast3-${activeProjectId}.cloudfunctions.net/danalCardReturn`;
        const result = await readyDanalCardPayment({
          amount: Number(amount),
          itemName,
          orderId,
          userId: uid,
          userEmail,
          returnUrl: cleanReturnUrl,
          cancelUrl,
          userAgent,
        });

        console.log(`[Danal Ready] Card response code: ${result.RETURNCODE}, TID: ${result.TID}`);

        if (result.RETURNCODE === "0000") {
          // Persist pending order keyed by Danal TID so danalCardReturn can execute TXTYPE=BILL server-side
          if (result.TID) {
            await db.collection("pending_danal_orders").doc(String(result.TID)).set({
              tid: String(result.TID),
              uid,
              userEmail,
              productId: productId || "box_basic",
              itemId: itemId || "",
              itemName,
              amount: Number(amount),
              pointsToUse: safePointsToUse,
              orderId,
              redirectBase,
              status: "pending",
              createdAt: FieldValue.serverTimestamp(),
            });
          }

          return res.status(200).json({
            result: {
              success: true,
              method: "card",
              orderId,
              tid: result.TID,
              startUrl: result.STARTURL,
              startParams: result.STARTPARAMS,
            }
          });
        } else {
          return res.status(200).json({
            result: {
              success: false,
              returnCode: result.RETURNCODE,
              message: result.RETURNMSG || "다날 결제 준비 중 오류가 발생했습니다.",
            }
          });
        }
      } else if (method === "phone") {
        const phoneReady = readyDanalPhonePayment({
          amount: Number(amount),
          itemName,
          orderId,
          returnUrl,
          cancelUrl,
        });

        return res.status(200).json({
          result: {
            success: true,
            method: "phone",
            orderId,
            startUrl: phoneReady.startUrl,
            params: phoneReady.params,
          }
        });
      } else {
        return res.status(200).json({
          error: { message: "지원하지 않는 결제 수단입니다.", status: "INVALID_ARGUMENT" }
        });
      }
    } catch (err) {
      console.error("[Danal Ready] Error:", err);
      return res.status(200).json({
        error: { message: `다날 결제 준비 실패: ${err.message}`, status: "INTERNAL" }
      });
    }
  }
);

// ============================================
// 10-B. confirmDanalPayment (onRequest with public invoker & Callable protocol)
// Confirms Danal Credit Card payment server-side
// ============================================
exports.confirmDanalPayment = onRequest(
  { region: "asia-northeast3", invoker: "public", cors: true },
  async (req, res) => {
    if (req.method === "OPTIONS") {
      return res.status(204).send("");
    }

    try {
      let authUser = null;
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith("Bearer ")) {
        const idToken = authHeader.split("Bearer ")[1];
        try {
          authUser = await getAuth().verifyIdToken(idToken);
        } catch (e) {
          console.warn("[Danal Confirm] Auth token verify failed:", e.message);
        }
      }

      const bodyData = req.body && req.body.data !== undefined ? req.body.data : (req.body || {});
      const isEmulator = process.env.FUNCTIONS_EMULATOR === "true";
      const uid = authUser ? authUser.uid : (isEmulator ? (bodyData.userId || null) : null);

      if (!uid) {
        return res.status(200).json({
          error: { message: "로그인이 필요합니다.", status: "UNAUTHENTICATED" }
        });
      }

      const {
        returnParams,
        amount,
        productId,
        orderId,
        method = "card",
      } = bodyData;

      const userEmail = (authUser && authUser.email) || bodyData.userEmail || "";

      console.log(`[Danal Confirm] User: ${uid}, amount: ${amount}, product: ${productId}`);

      let confirmResult;
      try {
        confirmResult = await confirmDanalCardPayment({
          returnParams,
          amount: Number(amount),
        });
      } catch (err) {
        console.error("[Danal Confirm] API Error:", err);
        return res.status(200).json({
          error: { message: `다날 승인 실패: ${err.message}`, status: "INTERNAL" }
        });
      }

      if (confirmResult.RETURNCODE !== "0000") {
        console.warn(`[Danal Confirm] Failed with code ${confirmResult.RETURNCODE}: ${confirmResult.RETURNMSG}`);
        return res.status(200).json({
          result: {
            success: false,
            returnCode: confirmResult.RETURNCODE,
            message: confirmResult.RETURNMSG || "결제 승인에 실패했습니다.",
          }
        });
      }

      const tid = confirmResult.TID || `DANAL_${Date.now()}`;

      // Record Payment in payments collection
      await db.collection("payments").doc(tid).set({
        userId: uid,
        userEmail,
        productId,
        amount: Number(amount),
        orderId: orderId || tid,
        paymentKey: tid,
        method: method === "phone" ? "DANAL_PHONE" : "DANAL_CARD",
        status: "DONE",
        createdAt: FieldValue.serverTimestamp(),
        danalResult: {
          cardName: confirmResult.CARDNAME || "",
          cardNumber: confirmResult.CARDCODE || "",
          tid,
        },
      });

      console.log(`[Danal Confirm] Payment recorded in Firestore: ${tid}`);

      return res.status(200).json({
        result: {
          success: true,
          tid,
          orderId,
          amount: Number(amount),
          isLuckyBox: productId && productId.startsWith("box_"),
          boxId: productId,
        }
      });
    } catch (err) {
      console.error("[Danal Confirm] Error:", err);
      return res.status(200).json({
        error: { message: `결제 승인 처리 오류: ${err.message}`, status: "INTERNAL" }
      });
    }
  }
);


// ============================================
// 10-C. danalCardReturn (Server-Side POST Receiver + Immediate TXTYPE=BILL Approval)
// Danal POSTs RETURNPARAMS here after card auth (works for ALL card issuers on PC & Mobile).
// We decrypt RETURNPARAMS, look up pending_danal_orders/{tid}, execute TXTYPE=BILL
// server-to-server immediately, record payment in Firestore, and redirect to the SPA.
// ============================================
exports.danalCardReturn = onRequest(
  { region: "asia-northeast3", invoker: "public", cors: true },
  async (req, res) => {
    const allowedOrigins = [
      "https://luckypick-ec4cf.web.app",
      "https://luckypick-ec4cf.firebaseapp.com",
      "http://localhost:5000",
      "http://127.0.0.1:5000",
    ];

    const buildSafeRedirect = (rawUrl) => {
      try {
        const parsed = new URL(String(rawUrl || "https://luckypick-ec4cf.web.app/"));
        return allowedOrigins.includes(parsed.origin)
          ? parsed
          : new URL("https://luckypick-ec4cf.web.app/");
      } catch (e) {
        return new URL("https://luckypick-ec4cf.web.app/");
      }
    };

    try {
      const returnParams =
        (req.body && (req.body.RETURNPARAMS || req.body.returnparams)) ||
        req.query.RETURNPARAMS ||
        req.query.returnparams ||
        "";

      console.log(`[Danal Card Return] method=${req.method}, hasReturnParams=${Boolean(returnParams)}, len=${String(returnParams).length}`);

      if (!returnParams) {
        const failUrl = buildSafeRedirect(req.query.redirect);
        failUrl.searchParams.set("danal", "card_failed");
        failUrl.searchParams.set("msg", "다날 인증 결과(RETURNPARAMS)가 전달되지 않았습니다.");
        return res.redirect(302, failUrl.toString());
      }

      // 1. Decrypt RETURNPARAMS on server
      const authData = decryptDanalReturnParams(returnParams);
      const tid = String(authData.TID || "");
      const authCode = String(authData.RETURNCODE || "");
      const authMsg = String(authData.RETURNMSG || "");

      console.log(`[Danal Card Return] Decrypted: RETURNCODE=${authCode}, TID=${tid}, MSG=${authMsg}`);

      // 2. Look up pending order saved during readyDanalPayment
      let pending = null;
      if (tid) {
        const snap = await db.collection("pending_danal_orders").doc(tid).get();
        if (snap.exists) pending = snap.data();
      }

      const targetUrl = buildSafeRedirect(pending?.redirectBase || req.query.redirect);

      // 3. If card authentication itself failed/cancelled
      if (authCode !== "0000") {
        targetUrl.searchParams.set("danal", "card_failed");
        targetUrl.searchParams.set("code", authCode || "AUTH_ERR");
        targetUrl.searchParams.set("msg", authMsg || "카드 인증이 취소되었거나 실패했습니다.");
        return res.redirect(302, targetUrl.toString());
      }

      if (!pending || !pending.amount) {
        console.error(`[Danal Card Return] Pending order not found for TID=${tid}`);
        targetUrl.searchParams.set("danal", "card_failed");
        targetUrl.searchParams.set("code", "NO_ORDER");
        targetUrl.searchParams.set("msg", "주문 정보를 찾을 수 없습니다. 다시 결제해주세요.");
        return res.redirect(302, targetUrl.toString());
      }

      // 4. Idempotency: if already confirmed, redirect straight to confirmed
      if (pending.status === "confirmed") {
        targetUrl.searchParams.set("danal", "card_confirmed");
        targetUrl.searchParams.set("tid", tid);
        targetUrl.searchParams.set("productId", pending.productId || "");
        targetUrl.searchParams.set("itemId", pending.itemId || "");
        targetUrl.searchParams.set("amount", String(pending.amount));
        return res.redirect(302, targetUrl.toString());
      }

      // 5. Execute Final Approval (TXTYPE=BILL) server-to-server right now
      const billResult = await billDanalCard({ tid, amount: Number(pending.amount) });

      if (billResult.RETURNCODE !== "0000") {
        console.warn(`[Danal Card Return] BILL rejected: TID=${tid}, code=${billResult.RETURNCODE}, msg=${billResult.RETURNMSG}`);
        await db.collection("pending_danal_orders").doc(tid).update({
          status: "failed",
          failCode: billResult.RETURNCODE || "",
          failMsg: billResult.RETURNMSG || "",
          updatedAt: FieldValue.serverTimestamp(),
        });
        targetUrl.searchParams.set("danal", "card_failed");
        targetUrl.searchParams.set("code", billResult.RETURNCODE || "BILL_ERR");
        targetUrl.searchParams.set("msg", billResult.RETURNMSG || "카드사 승인이 거절되었습니다.");
        return res.redirect(302, targetUrl.toString());
      }

      // 6. Record confirmed payment in Firestore
      await db.collection("payments").doc(tid).set({
        userId: pending.uid,
        userEmail: pending.userEmail || "",
        productId: pending.productId || "",
        itemId: pending.itemId || "",
        amount: Number(pending.amount),
        pointsToUse: Math.max(0, Math.floor(Number(pending.pointsToUse) || 0)),
        orderId: pending.orderId || tid,
        paymentKey: tid,
        method: "DANAL_CARD",
        status: "DONE",
        consumed: false,
        createdAt: FieldValue.serverTimestamp(),
        danalResult: {
          cardName: billResult.CARDNAME || "",
          cardCode: billResult.CARDCODE || "",
          cardNo: billResult.CARDNO || "",
          tid,
        },
      });

      await db.collection("pending_danal_orders").doc(tid).update({
        status: "confirmed",
        confirmedAt: FieldValue.serverTimestamp(),
      });

      console.log(`[Danal Card Return] Payment CONFIRMED & recorded: TID=${tid}, amount=${pending.amount}, card=${billResult.CARDNAME || ""}`);

      targetUrl.searchParams.set("danal", "card_confirmed");
      targetUrl.searchParams.set("tid", tid);
      targetUrl.searchParams.set("productId", pending.productId || "");
      targetUrl.searchParams.set("itemId", pending.itemId || "");
      targetUrl.searchParams.set("amount", String(pending.amount));
      return res.redirect(302, targetUrl.toString());
    } catch (err) {
      console.error("[Danal Card Return] Error:", err);
      const errUrl = buildSafeRedirect(req.query.redirect);
      errUrl.searchParams.set("danal", "card_failed");
      errUrl.searchParams.set("msg", `결제 승인 처리 중 오류: ${err.message || err}`);
      return res.redirect(302, errUrl.toString());
    }
  }
);


// ============================================
// 10. deleteProduct (Callable) - Admin Only
// ============================================
exports.deleteProduct = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const callerEmail = request.auth.token.email || "";
  const isDev = process.env.FUNCTIONS_EMULATOR === "true";
  if (!isDev && callerEmail !== ADMIN_EMAIL) {
    throw new HttpsError("permission-denied", "관리자만 상품을 삭제할 수 있습니다.");
  }

  const { productId } = request.data;
  if (!productId) {
    throw new HttpsError("invalid-argument", "상품 ID가 필요합니다.");
  }

  const productRef = db.collection("products").doc(productId);
  const doc = await productRef.get();
  if (!doc.exists) {
    throw new HttpsError("not-found", "상품을 찾을 수 없습니다.");
  }

  await productRef.delete();
  console.log(`[Admin] Product ${productId} deleted by ${callerEmail}`);
  return { success: true, productId };
});

// ============================================
// 11. updateUserStatus (Callable) - Admin Only
// ============================================
exports.updateUserStatus = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const callerEmail = request.auth.token.email || "";
  const isDev = process.env.FUNCTIONS_EMULATOR === "true";
  if (!isDev && callerEmail !== ADMIN_EMAIL) {
    throw new HttpsError("permission-denied", "관리자만 회원 상태를 변경할 수 있습니다.");
  }

  const { uid, status, role } = request.data;
  if (!uid) {
    throw new HttpsError("invalid-argument", "유저 UID가 필요합니다.");
  }

  const userRef = db.collection("users").doc(uid);
  const updateData = { updatedAt: Date.now() };
  if (status) updateData.status = status;
  if (role) updateData.role = role;

  await userRef.set(updateData, { merge: true });
  console.log(`[Admin] User ${uid} status updated to ${status || role}`);
  return { success: true, uid, ...updateData };
});

// ============================================
// 12. forceCloseProduct (Callable) - Admin Only
//     Immediately executes draw & closes the product
// ============================================
exports.forceCloseProduct = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const callerEmail = request.auth.token.email || "";
  const isDev = process.env.FUNCTIONS_EMULATOR === "true";
  if (!isDev && callerEmail !== ADMIN_EMAIL) {
    throw new HttpsError("permission-denied", "관리자만 즉시 추첨을 실행할 수 있습니다.");
  }

  const { productId } = request.data;
  if (!productId) {
    throw new HttpsError("invalid-argument", "상품 ID가 필요합니다.");
  }

  const productRef = db.collection("products").doc(productId);
  const productDoc = await productRef.get();
  if (!productDoc.exists) {
    throw new HttpsError("not-found", "상품을 찾을 수 없습니다.");
  }

  const product = productDoc.data();
  const unitSize = product.maxParticipants || 20;
  const participants = product.participants || [];
  const totalCount = participants.length;
  const completedGroupsCount = Math.floor(totalCount / unitSize);
  const remainderCount = totalCount % unitSize;

  const winners = [];
  const ticketPrefix = (product.title || "LP")
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(0, 2)
    .toUpperCase() || "LP";

  for (let g = 0; g < completedGroupsCount; g++) {
    const groupMembers = participants.slice(g * unitSize, (g + 1) * unitSize);
    const winIdx = crypto.randomInt(0, groupMembers.length);
    const winnerMember = groupMembers[winIdx];
    const ticketNumber = `${ticketPrefix}-${100 + winIdx}`;

    winners.push({
      groupNumber: g + 1,
      uid: winnerMember.uid,
      name: winnerMember.name,
      email: winnerMember.email,
      ticketNumber,
      wonAt: Date.now(),
    });
  }

  const incompleteMembers = remainderCount > 0 ? participants.slice(completedGroupsCount * unitSize) : [];

  const closedData = {
    ...product,
    status: "closed",
    closedAt: Date.now(),
    totalParticipants: totalCount,
    completedGroups: completedGroupsCount,
    remainderCount,
    winners,
    refundedParticipants: incompleteMembers,
    unitSize,
  };

  await db.collection("closed_products").doc(productId).set(closedData);
  await productRef.delete();

  console.log(`[Admin] Product ${productId} force-closed. Winners: ${winners.length}`);
  return { success: true, winnersCount: winners.length, refundedCount: incompleteMembers.length };
});

// ============================================
// 13. Secure Helper: Cryptographic Random Float
// ============================================
function secureRandomFloat() {
  const buf = crypto.randomBytes(4);
  return buf.readUInt32BE(0) / 0xffffffff;
}

// Fallback Fixed-Price Store Products (3 items per tier: 5,000 / 10,000 / 20,000)
const SERVER_DEFAULT_BOXES = [
  {
    id: "box_basic",
    name: "5,000원 상품관",
    price: 5000,
    goldenTickets: 2,
    badge: "5,000원 BEST",
    items: [
      { id: "b_item_1", name: "휴대용 접이식 각도조절 메탈 스마트폰 거치대", retailPrice: 5000, wholesalePrice: 1800, prob: 0.334, image: "assets/products/phonestand_metal.jpg", grade: "NORMAL", description: "고강도 알루미늄 합금, 자유로운 각도 조절 및 안정적인 미끄럼 방지 실리콘" },
      { id: "b_item_2", name: "3in1 패브릭 메탈 초고속 충전 케이블 1.5M", retailPrice: 5000, wholesalePrice: 1400, prob: 0.333, image: "assets/products/cable_3in1_braided.jpg", grade: "NORMAL", description: "C타입, 8핀, 5핀 동시 고속 충전, 단선 방지 고내구성 나일론 브레이디드" },
      { id: "b_item_3", name: "304 스테인리스 이중 진공 보온보냉 텀블러 500ml", retailPrice: 5000, wholesalePrice: 2800, prob: 0.333, image: "assets/products/tumbler_500ml.jpg", grade: "NORMAL", description: "식품용 최고급 304 스테인리스, 24시간 보온/보냉 완벽 유지 진공 텀블러" },
    ]
  },
  {
    id: "box_premium",
    name: "10,000원 상품관",
    price: 10000,
    goldenTickets: 5,
    badge: "10,000원 HIT",
    items: [
      { id: "p_item_1", name: "대용량 LED 디지털 잔량표시 보조배터리 10,000mAh", retailPrice: 10000, wholesalePrice: 4800, prob: 0.334, image: "assets/products/powerbank_10000mah.jpg", grade: "RARE", description: "1% 단위 정밀 LED 배터리 잔량 표시, 듀얼 초고속 동시 충전" },
      { id: "p_item_2", name: "맥세이프 15W 3in1 무선 고속 충전패드", retailPrice: 10000, wholesalePrice: 3900, prob: 0.333, image: "https://images.unsplash.com/photo-1588508065123-287b28e013da?w=400&auto=format&fit=crop&q=80", grade: "RARE", description: "스마트폰, 무선이어폰, 스마트워치를 케이블 하나로 동시 고속 무선 충전" },
      { id: "p_item_3", name: "GaN 45W 초고속 듀얼 충전기", retailPrice: 10000, wholesalePrice: 5200, prob: 0.333, image: "https://images.unsplash.com/photo-1583863788434-e58a36330cf0?w=400&auto=format&fit=crop&q=80", grade: "RARE", description: "차세대 질화갈륨(GaN) 기술 적용, 초소형 초경량 45W 초고속 듀얼 포트" },
    ]
  },
  {
    id: "box_vip",
    name: "20,000원 상품관",
    price: 20000,
    goldenTickets: 11,
    badge: "20,000원 VIP",
    items: [
      { id: "v_item_1", name: "블루투스 5.3 초경량 무선 노이즈캔슬링 이어폰", retailPrice: 20000, wholesalePrice: 8900, prob: 0.334, image: "https://images.unsplash.com/photo-1590658268037-6bf12165a8df?w=400&auto=format&fit=crop&q=80", grade: "EPIC", description: "최신 Bluetooth 5.3 탑재, ENC 통화 노이즈 캔슬링 및 Hi-Fi 고음질 사운드" },
      { id: "v_item_2", name: "캠핑/테이블 휴대용 무선 무드등 서큘레이터", retailPrice: 20000, wholesalePrice: 6800, prob: 0.333, image: "https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?w=400&auto=format&fit=crop&q=80", grade: "RARE", description: "무선 대용량 배터리 내장, 3단계 풍속 조절 및 감성 웜톤 LED 무드등" },
      { id: "v_item_3", name: "초고속 프리미엄 PD 65W 20,000mAh 보조배터리", retailPrice: 20000, wholesalePrice: 5900, prob: 0.333, image: "assets/products/powerbank_10000mah.jpg", grade: "RARE", description: "노트북까지 충전 가능한 65W 초고출력 PD 고속 충전 및 메탈릭 슬림 바디" },
    ]
  }
];

// ============================================
// 14. purchaseProduct (Callable) - Fixed Price Product Purchase (Zero Probability)
// ============================================
exports.purchaseProduct = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const { tierId, itemId, payMethod = "points", paymentKey = "" } = request.data;
  if (!itemId && !tierId) {
    throw new HttpsError("invalid-argument", "구매할 상품 정보가 필요합니다.");
  }

  // 1. Fetch catalog
  const catDoc = await db.collection("box_catalogs").doc("default").get();
  const tiers = (catDoc.exists && Array.isArray(catDoc.data().tiers)) ? catDoc.data().tiers : SERVER_DEFAULT_BOXES;

  let targetTier = tiers.find((t) => t.id === tierId);
  let selectedItem = null;
  if (targetTier) {
    selectedItem = (targetTier.items || []).find((it) => it.id === itemId);
  } else {
    for (const t of tiers) {
      const it = (t.items || []).find((item) => item.id === itemId);
      if (it) {
        targetTier = t;
        selectedItem = it;
        break;
      }
    }
  }

  if (!targetTier) targetTier = tiers[0] || SERVER_DEFAULT_BOXES[0];
  if (!selectedItem) selectedItem = (targetTier.items && targetTier.items[0]) || {
    id: itemId || "item_default",
    name: "정가 구매 상품",
    retailPrice: targetTier.price || 5000,
    image: "assets/products/phonestand_metal.jpg"
  };

  const itemPrice = Number(selectedItem.retailPrice || targetTier.price || 5000);
  const earnedTickets = Number(targetTier.goldenTickets) || (itemPrice >= 20000 ? 11 : itemPrice >= 10000 ? 5 : 2);

  const userRef = db.collection("users").doc(uid);

  const result = await db.runTransaction(async (transaction) => {
    const userDoc = await transaction.get(userRef);
    const userData = userDoc.exists ? userDoc.data() : { points: 0, goldenTickets: 0, vault: [] };

    const currentPoints = Number(userData.points) || 0;
    let payRef = null;
    let hybridPointsUsed = 0;

    if (payMethod === "points") {
      if (currentPoints < itemPrice) {
        throw new HttpsError("failed-precondition", `포인트가 부족합니다. (보유: ${currentPoints.toLocaleString()}P / 필요: ${itemPrice.toLocaleString()}P)`);
      }
    } else {
      // Non-point purchase MUST verify a real, unconsumed server-confirmed payment record
      if (!paymentKey || typeof paymentKey !== "string") {
        throw new HttpsError("failed-precondition", "결제 승인 번호(TID)가 누락되어 상품을 지급할 수 없습니다.");
      }
      payRef = db.collection("payments").doc(String(paymentKey));
      const payDoc = await transaction.get(payRef);
      if (!payDoc.exists) {
        throw new HttpsError("failed-precondition", "승인된 결제 내역을 찾을 수 없습니다.");
      }
      const payData = payDoc.data();
      if (payData.status !== "DONE") {
        throw new HttpsError("failed-precondition", "결제 승인이 완료되지 않은 주문입니다.");
      }
      if (payData.userId !== uid && payData.uid !== uid) {
        throw new HttpsError("permission-denied", "본인의 결제 내역만 사용할 수 있습니다.");
      }
      if (payData.consumed === true) {
        throw new HttpsError("already-exists", "이미 상품 지급이 완료된 결제입니다.");
      }
      hybridPointsUsed = Math.max(0, Math.floor(Number(payData.pointsToUse) || 0));
      if (hybridPointsUsed > 0 && currentPoints < hybridPointsUsed) {
        throw new HttpsError("failed-precondition", `복합 결제에 필요한 보유 포인트가 부족합니다. (보유: ${currentPoints.toLocaleString()}P / 필요: ${hybridPointsUsed.toLocaleString()}P)`);
      }
      if (Number(payData.amount) + hybridPointsUsed < itemPrice) {
        throw new HttpsError("failed-precondition", `결제 금액(${(Number(payData.amount) + hybridPointsUsed).toLocaleString()}원)이 상품 가격(${itemPrice.toLocaleString()}원)보다 부족합니다.`);
      }
    }

    const purchasedItem = {
      id: "vault_" + Date.now() + "_" + crypto.randomUUID().slice(0, 6),
      tierId: targetTier.id,
      tierName: targetTier.name,
      itemId: selectedItem.id,
      title: selectedItem.name,
      name: selectedItem.name,
      imageUrl: selectedItem.image,
      retailPrice: itemPrice,
      wholesalePrice: selectedItem.wholesalePrice || Math.round(itemPrice * 0.4),
      grade: selectedItem.grade || "NORMAL",
      refundPoints: Math.round(itemPrice * 0.6),
      status: "in_vault",
      wonAt: Date.now(),
      purchasedAt: Date.now(),
      orderType: "fixed_price",
      paymentKey: payMethod === "points" ? "" : String(paymentKey)
    };

    const newPoints = payMethod === "points"
      ? (currentPoints - itemPrice)
      : Math.max(0, currentPoints - hybridPointsUsed);
    const newTickets = (Number(userData.goldenTickets) || 0) + earnedTickets;
    const updatedVault = [purchasedItem, ...(userData.vault || [])];

    if (payRef) {
      transaction.update(payRef, {
        consumed: true,
        consumedAt: Date.now(),
        consumedBy: "purchaseProduct",
        consumedItemId: purchasedItem.id
      });
    }

    transaction.set(userRef, {
      points: newPoints,
      goldenTickets: newTickets,
      vault: updatedVault,
      updatedAt: Date.now()
    }, { merge: true });

    return {
      wonItem: purchasedItem,
      purchasedItem,
      newPoints,
      newTickets,
      earnedTickets,
      tierName: targetTier.name
    };
  });

  return { success: true, ...result };
});

// Backward-compatible alias for existing callers
exports.openLuckyBox = exports.purchaseProduct;

// ============================================
// 15. convertVaultItemToPoints (Callable) - Server 60% Refund
// ============================================
exports.convertVaultItemToPoints = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const { vaultId } = request.data;
  if (!vaultId) {
    throw new HttpsError("invalid-argument", "보관함 아이템 ID가 필요합니다.");
  }

  const userRef = db.collection("users").doc(uid);

  const result = await db.runTransaction(async (transaction) => {
    const userDoc = await transaction.get(userRef);
    if (!userDoc.exists) {
      throw new HttpsError("not-found", "유저 정보를 찾을 수 없습니다.");
    }
    const userData = userDoc.data();
    const vault = userData.vault || [];
    let itemIdx = vault.findIndex((v) => String(v.id) === String(vaultId));
    if (itemIdx === -1) {
      itemIdx = vault.findIndex((v) => !v.status || v.status === "in_vault");
    }
    if (itemIdx === -1) {
      throw new HttpsError("not-found", "해당 보관함 상품을 찾을 수 없습니다.");
    }

    const item = vault[itemIdx];
    if (item.status === "shipping_requested") {
      throw new HttpsError("failed-precondition", "이미 배송 접수가 진행 중인 상품입니다.");
    }
    if (item.status === "converted_to_points") {
      throw new HttpsError("failed-precondition", "이미 포인트로 전환 완료된 상품입니다.");
    }

    const isSpecialRaffle = item.tierId === "super_raffle" || (item.tierId && item.tierId.includes("raffle")) || item.grade === "LEGENDARY";
    const defaultRate = isSpecialRaffle ? 0.8 : 0.6;
    const refundPoints = item.refundPoints || Math.round(Number(item.retailPrice || 5000) * defaultRate);
    item.status = "converted_to_points";
    item.refundPoints = refundPoints;
    item.convertedAt = Date.now();

    const newPoints = (Number(userData.points) || 0) + refundPoints;
    vault[itemIdx] = item;

    transaction.update(userRef, {
      vault,
      points: newPoints,
      updatedAt: Date.now()
    });

    return { item, addedPoints: refundPoints, newPoints };
  });

  return { success: true, ...result };
});

// ============================================
// 16. applyGoldenRaffle (Callable) - Server Ticket Deduction & Queueing (Multi-Ticket Support)
// ============================================
exports.applyGoldenRaffle = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const { raffleId, count = 1 } = request.data;
  if (!raffleId) {
    throw new HttpsError("invalid-argument", "래플 ID가 필요합니다.");
  }

  const applyCount = Math.max(1, parseInt(count, 10) || 1);
  const callerEmail = request.auth.token.email || "user@example.com";
  const callerName = request.auth.token.name || callerEmail.split("@")[0] || "참여자";

  const userRef = db.collection("users").doc(uid);
  const raffleRef = db.collection("super_raffles").doc(raffleId);

  const result = await db.runTransaction(async (transaction) => {
    const userDoc = await transaction.get(userRef);
    const raffleDoc = await transaction.get(raffleRef);
    if (!raffleDoc.exists) {
      throw new HttpsError("not-found", "해당 골든 래플을 찾을 수 없습니다.");
    }

    const userData = userDoc.exists ? userDoc.data() : { goldenTickets: 0 };
    const curTickets = Number(userData.goldenTickets) || 0;
    if (curTickets < applyCount) {
      throw new HttpsError("failed-precondition", `보유 골든티켓이 부족합니다. (보유: ${curTickets}장 / 요청: ${applyCount}장)`);
    }

    // 1인당 상품별 1일 최대 10회 응모 제한 (Daily Cap)
    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const dailyRaffleByProduct = userData.dailyRaffleByProduct || {};
    const productStats = dailyRaffleByProduct[raffleId] || {};
    const usedToday = productStats.date === today ? (Number(productStats.count) || 0) : 0;
    const remainingToday = Math.max(0, 10 - usedToday);

    if (usedToday >= 10) {
      throw new HttpsError("failed-precondition", "해당 상품의 오늘 응모 한도(10회)를 모두 사용하셨습니다. 다른 스페셜 상품에 응모하시거나 내일 다시 응모해주세요!");
    }
    if (usedToday + applyCount > 10) {
      throw new HttpsError("failed-precondition", `해당 상품의 오늘 추가 응모 가능 횟수는 최대 ${remainingToday}회입니다. (상품별 1일 10회 한도)`);
    }

    const raffle = raffleDoc.data();
    if (raffle.status === "closed" || raffle.status === "drawing") {
      throw new HttpsError("failed-precondition", "이미 마감되었거나 추첨 중인 래플입니다.");
    }

    const legacyCount = (raffle.entries || []).length;
    const baseCount = Math.max(Number(raffle.currentParticipants) || 0, legacyCount);
    const unitSize = Number(raffle.unitSize) || 200;
    const maxGroups = Math.max(0, parseInt(raffle.maxGroups, 10) || 0);
    if (maxGroups > 0) {
      const maxCapacity = unitSize * maxGroups;
      const remainingSlots = Math.max(0, maxCapacity - baseCount);
      if (remainingSlots <= 0) {
        throw new HttpsError("failed-precondition", `모든 모집 그룹(최대 ${maxGroups}그룹)의 정원이 마감되었습니다.`);
      }
      if (applyCount > remainingSlots) {
        throw new HttpsError("failed-precondition", `현재 남은 응모 가능 정원은 최대 ${remainingSlots}장입니다. (최대 ${maxGroups}그룹 한정)`);
      }
    }
    const createdEntries = [];

    for (let i = 0; i < applyCount; i++) {
      const nextSlot = baseCount + i + 1;
      const ticketNumber = `#${crypto.randomInt(1000, 10000)}-${crypto.randomBytes(2).toString("hex").toUpperCase()}`;
      const ticketId = "t_" + Date.now() + "_" + i + "_" + crypto.randomUUID().slice(0, 6);
      const newEntry = {
        ticketId,
        ticketNumber,
        userId: uid,
        userName: maskName(callerName),
        userEmail: maskEmail(callerEmail),
        appliedAt: Date.now(),
        slotIndex: nextSlot,
        status: "active"
      };
      // Store each entry in scalable subcollection (avoids 1MB single-document limit)
      const entryRef = raffleRef.collection("entries").doc(ticketId);
      transaction.set(entryRef, newEntry);
      createdEntries.push(newEntry);
    }

    const newTickets = curTickets - applyCount;
    const newDailyCount = usedToday + applyCount;
    dailyRaffleByProduct[raffleId] = { date: today, count: newDailyCount };

    transaction.update(userRef, {
      goldenTickets: newTickets,
      dailyRaffleByProduct,
      updatedAt: Date.now()
    });
    transaction.update(raffleRef, {
      currentParticipants: baseCount + applyCount,
      entriesStorage: "subcollection",
      updatedAt: Date.now()
    });

    return {
      newTickets,
      appliedCount: applyCount,
      entries: createdEntries,
      raffle: { id: raffleId, title: raffle.title, retailPrice: raffle.retailPrice }
    };
  });

  return { success: true, ...result };
});

// ============================================
// 16-1. cancelGoldenRaffle (Callable) - Server Ticket Cancellation & FIFO Shift
// ============================================
exports.cancelGoldenRaffle = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const { raffleId, ticketId } = request.data;
  if (!raffleId || !ticketId) {
    throw new HttpsError("invalid-argument", "래플 ID와 티켓 ID가 필요합니다.");
  }

  const userRef = db.collection("users").doc(uid);
  const raffleRef = db.collection("super_raffles").doc(raffleId);
  const subEntryRef = raffleRef.collection("entries").doc(String(ticketId));

  const result = await db.runTransaction(async (transaction) => {
    const [userDoc, raffleDoc, subEntryDoc] = await Promise.all([
      transaction.get(userRef),
      transaction.get(raffleRef),
      transaction.get(subEntryRef)
    ]);
    if (!raffleDoc.exists) throw new HttpsError("not-found", "해당 골든 래플을 찾을 수 없습니다.");

    const raffle = raffleDoc.data();
    if (raffle.status === "closed" || raffle.status === "drawing") {
      throw new HttpsError("failed-precondition", "이미 마감되었거나 추첨 중인 래플의 응모는 취소할 수 없습니다.");
    }

    const unitSize = Number(raffle.unitSize) || 200;
    const legacyEntries = raffle.entries || [];
    const totalCount = Math.max(Number(raffle.currentParticipants) || 0, legacyEntries.length);

    let removedEntry = null;
    if (subEntryDoc.exists) {
      const entry = subEntryDoc.data();
      if (entry.userId !== uid) throw new HttpsError("permission-denied", "본인의 티켓만 취소할 수 있습니다.");
      const groupIndex = Math.floor((Math.max(1, Number(entry.slotIndex) || 1) - 1) / unitSize);
      const isCompletedGroup = (groupIndex + 1) * unitSize <= totalCount;
      if (isCompletedGroup) {
        throw new HttpsError("failed-precondition", "이미 목표 인원을 100% 달성하여 추첨이 확정된 그룹은 취소할 수 없습니다.");
      }
      removedEntry = entry;
      transaction.delete(subEntryRef);
      transaction.update(raffleRef, {
        currentParticipants: Math.max(0, totalCount - 1),
        updatedAt: Date.now()
      });
    } else {
      const entries = [...legacyEntries];
      const index = entries.findIndex((e) => e.ticketId === ticketId);
      if (index === -1) throw new HttpsError("not-found", "해당 티켓 응모 내역을 찾을 수 없습니다.");

      const entry = entries[index];
      if (entry.userId !== uid) throw new HttpsError("permission-denied", "본인의 티켓만 취소할 수 있습니다.");

      const groupIndex = Math.floor(index / unitSize);
      const isCompletedGroup = (groupIndex + 1) * unitSize <= totalCount;
      if (isCompletedGroup) {
        throw new HttpsError("failed-precondition", "이미 목표 인원을 100% 달성하여 추첨이 확정된 그룹은 취소할 수 없습니다.");
      }

      [removedEntry] = entries.splice(index, 1);
      entries.forEach((e, idx) => {
        e.slotIndex = idx + 1;
      });
      transaction.update(raffleRef, {
        entries,
        currentParticipants: Math.max(0, totalCount - 1),
        updatedAt: Date.now()
      });
    }

    const userData = userDoc.exists ? userDoc.data() : { goldenTickets: 0 };
    const newTickets = (Number(userData.goldenTickets) || 0) + 1;

    const today = new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
    const dailyRaffleByProduct = userData.dailyRaffleByProduct || {};
    if (dailyRaffleByProduct[raffleId] && dailyRaffleByProduct[raffleId].date === today && (dailyRaffleByProduct[raffleId].count || 0) > 0) {
      dailyRaffleByProduct[raffleId].count = Math.max(0, dailyRaffleByProduct[raffleId].count - 1);
    }

    transaction.update(userRef, {
      goldenTickets: newTickets,
      dailyRaffleByProduct,
      updatedAt: Date.now()
    });

    return { newTickets, removedEntry };
  });

  return { success: true, ...result };
});

// ============================================
// 16-2. forceDrawRaffle (Callable) - Atomic Lock, Crypto RNG, BulkWriter Auto-Refund
// ============================================
exports.forceDrawRaffle = onCall({ region: "asia-northeast3", invoker: "public", timeoutSeconds: 300, memory: "512MiB" }, async (request) => {
  assertAdmin(request, "관리자만 추첨을 진행할 수 있습니다.");

  const { raffleId } = request.data || {};
  if (!raffleId) throw new HttpsError("invalid-argument", "래플 ID가 필요합니다.");

  const raffleRef = db.collection("super_raffles").doc(raffleId);

  // 1. Atomic status lock: active -> drawing (prevents concurrent or double draw/refund)
  const raffle = await db.runTransaction(async (transaction) => {
    const raffleDoc = await transaction.get(raffleRef);
    if (!raffleDoc.exists) throw new HttpsError("not-found", "해당 래플을 찾을 수 없습니다.");
    const data = raffleDoc.data();
    if (data.status === "closed") throw new HttpsError("failed-precondition", "이미 마감된 래플입니다.");
    if (data.status === "drawing") throw new HttpsError("failed-precondition", "이미 추첨이 진행 중입니다. 잠시 후 새로고침해주세요.");
    transaction.update(raffleRef, { status: "drawing", drawStartedAt: Date.now(), updatedAt: Date.now() });
    return { id: raffleDoc.id, ...data };
  });

  try {
    // 2. Collect active entries from BOTH legacy array and scalable subcollection
    const entryMap = new Map();
    for (const e of (raffle.entries || [])) {
      if (e && e.status !== "cancelled") {
        const key = e.ticketId || `${e.userId}_${e.slotIndex}`;
        entryMap.set(key, e);
      }
    }
    const subSnap = await raffleRef.collection("entries").get();
    subSnap.forEach((docSnap) => {
      const e = docSnap.data();
      if (e && e.status !== "cancelled") {
        const key = e.ticketId || docSnap.id;
        entryMap.set(key, e);
      }
    });

    const entries = Array.from(entryMap.values()).sort((a, b) => {
      const slotDiff = (Number(a.slotIndex) || 0) - (Number(b.slotIndex) || 0);
      if (slotDiff !== 0) return slotDiff;
      return (Number(a.appliedAt) || 0) - (Number(b.appliedAt) || 0);
    });

    const unitSize = Number(raffle.unitSize) || 200;
    const fullGroupsCount = Math.floor(entries.length / unitSize);
    const remainderCount = entries.length % unitSize;
    const drawnAt = Date.now();

    const winners = [];
    for (let g = 0; g < fullGroupsCount; g++) {
      const groupEntries = entries.slice(g * unitSize, (g + 1) * unitSize);
      const winnerIndex = crypto.randomInt(0, groupEntries.length);
      const winnerEntry = groupEntries[winnerIndex];
      winners.push({
        groupNumber: g + 1,
        startSlot: g * unitSize + 1,
        endSlot: (g + 1) * unitSize,
        winner: winnerEntry,
        wonAt: drawnAt
      });

      // Deliver to winner's vault idempotently (keyed by winning ticketId so reopened raffles always award properly)
      if (winnerEntry.userId) {
        const winnerUserRef = db.collection("users").doc(winnerEntry.userId);
        await db.runTransaction(async (tx) => {
          const userDoc = await tx.get(winnerUserRef);
          if (!userDoc.exists) {
            console.warn(`[forceDrawRaffle] Winner user doc not found for UID=${winnerEntry.userId}, ticket=${winnerEntry.ticketNumber}`);
            return;
          }
          const vault = userDoc.data().vault || [];
          const ticketKey = winnerEntry.ticketId || String(drawnAt);
          const uniqueVaultId = `vault_raffle_${raffle.id}_g${g + 1}_${ticketKey}`;
          const alreadyAwarded = vault.some((v) =>
            v.id === uniqueVaultId ||
            (winnerEntry.ticketId && v.winningTicketId === winnerEntry.ticketId)
          );
          if (!alreadyAwarded) {
            vault.unshift({
              id: uniqueVaultId,
              tierId: "super_raffle",
              tierName: `스페셜 래플 [그룹 ${g + 1}] 1등 당첨`,
              itemId: raffle.id,
              winningTicketId: winnerEntry.ticketId || "",
              winningTicketNumber: winnerEntry.ticketNumber || "",
              title: raffle.title,
              imageUrl: raffle.imageUrl || "",
              retailPrice: raffle.retailPrice || 1000000,
              grade: "LEGENDARY",
              refundPoints: Math.round(Number(raffle.retailPrice || 1000000) * 0.8),
              status: "in_vault",
              isDigital: Boolean(raffle.isDigital),
              wonAt: drawnAt
            });
            tx.update(winnerUserRef, { vault, updatedAt: Date.now() });
            console.log(`[forceDrawRaffle] Awarded vault item ${uniqueVaultId} to UID=${winnerEntry.userId} (ticket=${winnerEntry.ticketNumber})`);
          } else {
            console.log(`[forceDrawRaffle] Skipped duplicate award ${uniqueVaultId} for UID=${winnerEntry.userId}`);
          }
        });
      }
    }

    // 3. Refund remainder tickets using BulkWriter (scales cleanly to thousands of users)
    if (remainderCount > 0) {
      const incompleteEntries = entries.slice(fullGroupsCount * unitSize);
      const refundCounts = {};
      incompleteEntries.forEach((e) => {
        if (e.userId) {
          refundCounts[e.userId] = (refundCounts[e.userId] || 0) + 1;
        }
      });

      const bulkWriter = db.bulkWriter();
      bulkWriter.onWriteError((error) => {
        console.warn(`[forceDrawRaffle] Refund BulkWriter error on ${error.documentRef.path}:`, error.message);
        return error.failedAttempts < 2;
      });

      for (const [userId, count] of Object.entries(refundCounts)) {
        const uRef = db.collection("users").doc(userId);
        bulkWriter.update(uRef, {
          goldenTickets: FieldValue.increment(count),
          updatedAt: Date.now()
        });
      }
      await bulkWriter.close();
    }

    // 4. Finalize closed state with cryptographic audit metadata
    await raffleRef.update({
      status: "closed",
      winners,
      currentParticipants: entries.length,
      refundCount: remainderCount,
      drawAudit: {
        algorithm: "crypto.randomInt",
        drawnAt,
        totalEntries: entries.length,
        fullGroupsCount,
        remainderCount
      },
      closedAt: drawnAt,
      updatedAt: Date.now()
    });

    return {
      success: true,
      fullGroupsCount,
      remainderCount,
      winners,
      raffle: {
        id: raffleId,
        title: raffle.title,
        retailPrice: Number(raffle.retailPrice) || 0,
        image: raffle.image || ""
      }
    };
  } catch (err) {
    console.error(`[forceDrawRaffle] Error while drawing ${raffleId}:`, err);
    await raffleRef.update({ status: "draw_error", drawError: String(err.message || err), updatedAt: Date.now() }).catch(() => {});
    throw err;
  }
});

// ============================================
// 16-3. chargeUserPoints (Callable) - User Point Top-Up
// ============================================
exports.chargeUserPoints = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const { method = "danal_card", paymentKey } = request.data;
  if (!paymentKey || typeof paymentKey !== "string") {
    throw new HttpsError("failed-precondition", "승인된 결제 번호(TID)가 없어 포인트를 충전할 수 없습니다.");
  }

  const userRef = db.collection("users").doc(uid);
  const payRef = db.collection("payments").doc(String(paymentKey));

  const result = await db.runTransaction(async (transaction) => {
    const [userDoc, payDoc] = await Promise.all([
      transaction.get(userRef),
      transaction.get(payRef)
    ]);

    if (!payDoc.exists) {
      throw new HttpsError("failed-precondition", "승인된 결제 내역을 찾을 수 없습니다.");
    }
    const payData = payDoc.data();
    if (payData.status !== "DONE") {
      throw new HttpsError("failed-precondition", "결제 승인이 완료되지 않았습니다.");
    }
    if (payData.userId !== uid && payData.uid !== uid) {
      throw new HttpsError("permission-denied", "본인의 결제 내역만 충전할 수 있습니다.");
    }
    if (payData.consumed === true) {
      throw new HttpsError("already-exists", "이미 포인트가 지급된 결제입니다.");
    }
    if (!String(payData.productId || "").startsWith("points_")) {
      throw new HttpsError("failed-precondition", "포인트 충전용 결제가 아닙니다.");
    }

    const paidAmount = Number(payData.amount) || 0;
    if (paidAmount <= 0) {
      throw new HttpsError("failed-precondition", "결제 금액이 올바르지 않습니다.");
    }

    // Server-authoritative point calculation (allow up to 20% package bonus if encoded in productId)
    const parts = String(payData.productId).split("_");
    const parsedPts = parseInt(parts[1], 10);
    const verifiedPoints = (parsedPts > 0 && parsedPts <= Math.round(paidAmount * 1.2))
      ? parsedPts
      : paidAmount;

    const userData = userDoc.exists ? userDoc.data() : { points: 0 };
    const curPts = Number(userData.points) || 0;
    const newPts = curPts + verifiedPoints;

    transaction.update(payRef, {
      consumed: true,
      consumedAt: Date.now(),
      consumedBy: "chargeUserPoints",
      creditedPoints: verifiedPoints
    });

    transaction.set(userRef, {
      points: newPts,
      updatedAt: Date.now()
    }, { merge: true });

    const txRef = db.collection("transactions").doc("tx_" + Date.now() + "_" + crypto.randomUUID().slice(0, 8));
    transaction.set(txRef, {
      uid,
      type: "charge",
      points: verifiedPoints,
      paidAmount,
      method,
      paymentKey: String(paymentKey),
      createdAt: Date.now()
    });

    return { newPoints: newPts, addedPoints: verifiedPoints };
  });

  return { success: true, ...result };
});

// ============================================
// 17. requestVaultShipping (Callable) - Server Shipping & Fee
// ============================================
exports.requestVaultShipping = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const { vaultId, shippingData } = request.data;
  if (!vaultId || !shippingData) {
    throw new HttpsError("invalid-argument", "배송 정보가 올바르지 않습니다.");
  }

  const userRef = db.collection("users").doc(uid);

  const result = await db.runTransaction(async (transaction) => {
    const userDoc = await transaction.get(userRef);
    if (!userDoc.exists) throw new HttpsError("not-found", "유저 정보 없음");
    const userData = userDoc.data();
    const vault = userData.vault || [];
    const idx = vault.findIndex((v) => String(v.id) === String(vaultId));
    if (idx === -1) throw new HttpsError("not-found", "해당 보관함 상품 없음");

    const item = vault[idx];
    if (item.status === "shipping_requested") throw new HttpsError("failed-precondition", "이미 배송 신청됨");
    if (item.status === "converted_to_points") throw new HttpsError("failed-precondition", "이미 포인트 전환됨");

    const fee = Math.max(3000, Number(shippingData.fee) || 3000);
    let newPoints = Number(userData.points) || 0;
    let raffleIsDigital = false;
    if (!item.isDigital && item.itemId) {
      const rDoc = await transaction.get(db.collection("super_raffles").doc(String(item.itemId)));
      if (rDoc.exists && rDoc.data()?.isDigital) raffleIsDigital = true;
    }
    const isDigitalItem = Boolean(item.isDigital || raffleIsDigital);
    const effectiveFee = isDigitalItem ? 0 : fee;
    let shipPayRef = null;
    if (isDigitalItem && effectiveFee === 0) {
      // Digital gift card / mobile voucher: ₩0 free SMS/Kakao delivery (no points or PG charge)
    } else if (shippingData.payMethod === "points") {
      if (newPoints < effectiveFee) throw new HttpsError("failed-precondition", "배송비 결제를 위한 포인트가 부족합니다.");
      newPoints -= effectiveFee;
    } else {
      const shipPaymentKey = shippingData.paymentKey;
      if (!shipPaymentKey || typeof shipPaymentKey !== "string") {
        throw new HttpsError("failed-precondition", "배송비 결제 승인 번호(TID)가 누락되었습니다.");
      }
      shipPayRef = db.collection("payments").doc(String(shipPaymentKey));
      const shipPayDoc = await transaction.get(shipPayRef);
      if (!shipPayDoc.exists) throw new HttpsError("failed-precondition", "승인된 배송비 결제 내역을 찾을 수 없습니다.");
      const shipPayData = shipPayDoc.data();
      if (shipPayData.status !== "DONE") throw new HttpsError("failed-precondition", "배송비 결제가 완료되지 않았습니다.");
      if (shipPayData.userId !== uid && shipPayData.uid !== uid) throw new HttpsError("permission-denied", "본인의 결제 내역만 사용할 수 있습니다.");
      if (shipPayData.consumed === true) throw new HttpsError("already-exists", "이미 배송 접수에 사용된 결제입니다.");
      if (Number(shipPayData.amount) < effectiveFee) throw new HttpsError("failed-precondition", "결제된 배송비가 부족합니다.");
    }

    const isSpecialGift = Number(item.retailPrice || 0) > 50000;
    const taxAmount = isSpecialGift ? Math.round(Number(item.retailPrice) * 0.22) : 0;
    const taxStatus = isSpecialGift ? "pending" : "none";
    const taxDepositName = shippingData.depositName || shippingData.name || shippingData.recipientName || "";
    const taxIdCardImage = shippingData.idCardImage || "";

    item.status = "shipping_requested";
    item.isSpecialGift = isSpecialGift;
    item.taxAmount = taxAmount;
    item.taxStatus = taxStatus;
    item.taxDepositName = taxDepositName;
    item.taxIdCardImage = taxIdCardImage;
    item.shippingData = shippingData;
    vault[idx] = item;

    if (shipPayRef) {
      transaction.update(shipPayRef, {
        consumed: true,
        consumedAt: Date.now(),
        consumedBy: "requestVaultShipping",
        vaultId
      });
    }

    transaction.update(userRef, { vault, points: newPoints, updatedAt: Date.now() });

    const shippingId = "ship_" + Date.now() + "_" + crypto.randomUUID().slice(0, 8);
    const shippingRecord = {
      shippingId,
      productId: item.id || vaultId,
      productTitle: item.title || item.name || "보관함 상품",
      retailPrice: item.retailPrice || 0,
      imageUrl: item.imageUrl || "",
      winnerUid: uid,
      winnerName: shippingData.name || shippingData.recipientName || userData.displayName || "회원",
      recipientName: shippingData.name || shippingData.recipientName,
      recipientPhone: shippingData.phone || shippingData.recipientPhone,
      shippingAddress: shippingData.address + (shippingData.detail ? " " + shippingData.detail : ""),
      zipCode: shippingData.zipCode || "",
      shippingMemo: shippingData.memo || "",
      shippingFee: effectiveFee,
      shippingPayMethod: isDigitalItem ? "free_digital" : (shippingData.payMethod || "points"),
      isDigital: isDigitalItem,
      isSpecialGift,
      taxAmount,
      taxStatus,
      taxDepositName,
      taxIdCardImage,
      status: "pending",
      submittedAt: Date.now()
    };

    const shipRef = db.collection("shipping_infos").doc(shippingId);
    transaction.set(shipRef, shippingRecord);

    return { shippingInfo: shippingRecord, newPoints };
  });

  return { success: true, ...result };
});

// ============================================
// 18. grantUserBalance (Callable) - Admin Only Balance Grant
// ============================================
exports.grantUserBalance = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  const isDev = process.env.FUNCTIONS_EMULATOR === "true";
  if (!isDev) {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    }
    const callerEmail = request.auth.token.email || "";
    if (callerEmail !== ADMIN_EMAIL) {
      throw new HttpsError("permission-denied", "관리자만 재화를 지급할 수 있습니다.");
    }
  }

  const { targetEmail, targetUid, points, goldenTickets } = request.data;
  let userRef = null;
  if (targetUid) {
    userRef = db.collection("users").doc(targetUid);
  } else if (targetEmail) {
    const snap = await db.collection("users").where("email", "==", targetEmail).limit(1).get();
    if (!snap.empty) {
      userRef = snap.docs[0].ref;
    } else {
      userRef = db.collection("users").doc("admin_master");
    }
  } else {
    userRef = db.collection("users").doc(request.auth.uid);
  }

  const updateData = { updatedAt: Date.now() };
  if (typeof points === "number") updateData.points = points;
  if (typeof goldenTickets === "number") updateData.goldenTickets = goldenTickets;

  await userRef.set(updateData, { merge: true });
  console.log(`[Admin] Granted balance to ${userRef.id}: points=${points}, tickets=${goldenTickets}`);
  return { success: true, uid: userRef.id, ...updateData };
});

// ============================================
// 19. syncBoxCatalog (Callable) - Admin Only Sync Version 3.0 Box Catalog
// ============================================
exports.syncBoxCatalog = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  assertAdmin(request, "관리자만 기본 상품 카탈로그를 동기화할 수 있습니다.");
  const catRef = db.collection("box_catalogs").doc("default");
  const catalogPayload = {
    tiers: SERVER_DEFAULT_BOXES,
    version: "3.0",
    updatedAt: Date.now()
  };
  await catRef.set(catalogPayload, { merge: true });
  console.log("[Catalog] Successfully synchronized box catalog to Version 3.0");
  return { success: true, ...catalogPayload };
});

// ============================================
// 20. saveBoxCatalogAdmin (Callable) - Save Box Tiers from Admin
// ============================================
exports.saveBoxCatalogAdmin = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  assertAdmin(request, "관리자만 박스 카탈로그를 수정할 수 있습니다.");

  const { tiers } = request.data;
  if (!tiers || !Array.isArray(tiers)) {
    throw new HttpsError("invalid-argument", "올바른 상품 픽 카탈로그 데이터가 필요합니다.");
  }

  const catRef = db.collection("box_catalogs").doc("default");
  const payload = {
    tiers,
    version: "3.0",
    updatedAt: Date.now()
  };
  await catRef.set(payload, { merge: true });
  console.log("[Admin] Successfully saved box catalog to Firestore (tiers:", tiers.length, ")");
  return { success: true, count: tiers.length };
});

// ============================================
// 21. saveSuperRaffleAdmin (Callable) - Save/Create Super Raffle from Admin
// ============================================
exports.saveSuperRaffleAdmin = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  const isDev = process.env.FUNCTIONS_EMULATOR === "true";
  if (!isDev) {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    }
    const callerEmail = request.auth.token.email || "";
    if (callerEmail !== ADMIN_EMAIL) {
      throw new HttpsError("permission-denied", "관리자만 스페셜 래플을 등록/수정할 수 있습니다.");
    }
  }

  const { raffle } = request.data;
  if (!raffle || !raffle.id) {
    throw new HttpsError("invalid-argument", "올바른 스페셜 래플 정보가 필요합니다.");
  }

  const raffleRef = db.collection("super_raffles").doc(raffle.id);
  const payload = {
    ...raffle,
    updatedAt: Date.now()
  };
  await raffleRef.set(payload, { merge: true });
  console.log(`[Admin] Successfully saved super raffle ${raffle.id} to Firestore`);
  return { success: true, raffleId: raffle.id };
});

// ============================================
// 22. deleteSuperRaffleAdmin (Callable) - Delete Super Raffle from Admin
// ============================================
exports.deleteSuperRaffleAdmin = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  const isDev = process.env.FUNCTIONS_EMULATOR === "true";
  if (!isDev) {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    }
    const callerEmail = request.auth.token.email || "";
    if (callerEmail !== ADMIN_EMAIL) {
      throw new HttpsError("permission-denied", "관리자만 스페셜 래플을 삭제할 수 있습니다.");
    }
  }

  const { raffleId } = request.data;
  if (!raffleId) {
    throw new HttpsError("invalid-argument", "삭제할 래플 ID가 필요합니다.");
  }

  await db.collection("super_raffles").doc(raffleId).delete();
  console.log(`[Admin] Successfully deleted super raffle ${raffleId} from Firestore`);
  return { success: true, deletedRaffleId: raffleId };
});

// ============================================
// 23. deleteShippingAdmin (Callable) - Delete Shipping Request from Admin
// ============================================
exports.deleteShippingAdmin = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  const isDev = process.env.FUNCTIONS_EMULATOR === "true";
  if (!isDev) {
    if (!request.auth) {
      throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
    }
    const callerEmail = request.auth.token.email || "";
    if (callerEmail !== ADMIN_EMAIL) {
      throw new HttpsError("permission-denied", "관리자만 배송 내역을 삭제할 수 있습니다.");
    }
  }

  const { shippingId } = request.data;
  if (!shippingId) {
    throw new HttpsError("invalid-argument", "삭제할 배송 ID가 필요합니다.");
  }

  await db.collection("shipping_infos").doc(shippingId).delete();
  console.log(`[Admin] Successfully deleted shipping info ${shippingId} from Firestore`);
  return { success: true, deletedShippingId: shippingId };
});

// ============================================
// 25. cleanDuplicateVaultItems (Callable) - Clean Duplicate Special Raffle Vault Items
// ============================================
exports.cleanDuplicateVaultItems = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const uid = request.auth.uid;
  const userRef = db.collection("users").doc(uid);
  const userDoc = await userRef.get();
  if (!userDoc.exists) throw new HttpsError("not-found", "유저 정보를 찾을 수 없습니다.");

  const vault = userDoc.data().vault || [];
  const seen = new Set();
  const cleanedVault = [];
  let removedCount = 0;

  for (const item of vault) {
    const key = `${item.itemId || item.title}_${item.tierName || ""}`;
    if (item.tierId === "super_raffle" && seen.has(key)) {
      removedCount++;
      continue;
    }
    seen.add(key);
    cleanedVault.push(item);
  }

  if (removedCount > 0) {
    await userRef.update({ vault: cleanedVault, updatedAt: Date.now() });
    console.log(`[Vault] Cleaned ${removedCount} duplicate items for UID ${uid}`);
  }

  return { success: true, removedCount, remainingCount: cleanedVault.length, vault: cleanedVault };
});

// ============================================
// 26. deleteVaultItem (Callable) - Authenticated User Deletes Own Vault Item
// ============================================
exports.deleteVaultItem = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const uid = request.auth.uid;
  const { vaultId } = request.data || {};
  if (!vaultId) throw new HttpsError("invalid-argument", "삭제할 보관함 아이템 ID가 필요합니다.");

  const userRef = db.collection("users").doc(uid);
  const result = await db.runTransaction(async (transaction) => {
    const userDoc = await transaction.get(userRef);
    if (!userDoc.exists) throw new HttpsError("not-found", "유저 정보를 찾을 수 없습니다.");
    const vault = userDoc.data().vault || [];
    const idx = vault.findIndex((v) => String(v.id) === String(vaultId));
    if (idx === -1) return { removed: false, vault };
    vault.splice(idx, 1);
    transaction.update(userRef, { vault, updatedAt: Date.now() });
    return { removed: true, vault };
  });

  return { success: true, ...result };
});

// ============================================
// 27. clearTicketRefundNotices (Callable) - Clear User Refund Notices
// ============================================
exports.clearTicketRefundNotices = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const uid = request.auth.uid;
  await db.collection("users").doc(uid).set({
    ticketRefundNotices: [],
    updatedAt: Date.now()
  }, { merge: true });
  return { success: true };
});

// ============================================
// 28. getAdminDashboardCounts (Callable) - Scalable Aggregation Counts for 1M+ Users
// ============================================
exports.getAdminDashboardCounts = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  assertAdmin(request, "관리자만 통계를 조회할 수 있습니다.");
  const [usersCountSnap, pendingShipSnap, rafflesCountSnap] = await Promise.all([
    db.collection("users").count().get(),
    db.collection("shipping_infos").where("status", "==", "pending").count().get(),
    db.collection("super_raffles").count().get()
  ]);
  return {
    success: true,
    totalMembers: usersCountSnap.data().count,
    pendingShipments: pendingShipSnap.data().count,
    totalRaffles: rafflesCountSnap.data().count
  };
});

// ============================================
// 29. getAdminMembers (Callable) - Paginated / Email-Searchable Admin Member Directory
// ============================================
exports.getAdminMembers = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  assertAdmin(request, "관리자만 회원 목록을 조회할 수 있습니다.");
  const { limitCount = 50, searchEmail = "", startAfterUid = "" } = request.data || {};
  const pageSize = Math.min(200, Math.max(1, parseInt(limitCount, 10) || 50));

  let snap;
  if (searchEmail && String(searchEmail).trim()) {
    const emailQuery = String(searchEmail).trim();
    snap = await db.collection("users").where("email", "==", emailQuery).limit(20).get();
  } else {
    let q = db.collection("users").orderBy("createdAt", "desc").limit(pageSize);
    if (startAfterUid) {
      const cursorDoc = await db.collection("users").doc(String(startAfterUid)).get();
      if (cursorDoc.exists) {
        q = db.collection("users").orderBy("createdAt", "desc").startAfter(cursorDoc).limit(pageSize);
      }
    }
    snap = await q.get();
  }

  const members = [];
  snap.forEach((d) => {
    const u = d.data();
    members.push({
      id: d.id,
      uid: d.id,
      displayName: u.displayName || u.name || "",
      email: u.email || "",
      points: Number(u.points) || 0,
      goldenTickets: Number(u.goldenTickets) || 0,
      vaultCount: Array.isArray(u.vault) ? u.vault.length : 0,
      status: u.status || "ACTIVE",
      createdAt: u.createdAt || u.updatedAt || 0
    });
  });

  const lastId = members.length > 0 ? members[members.length - 1].id : null;
  return { success: true, members, nextCursor: members.length === pageSize ? lastId : null };
});

// ============================================
// 30. dismissWelcomeEventNotice (Callable) - Mark Welcome 200 Notice Read
// ============================================
exports.dismissWelcomeEventNotice = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const uid = request.auth.uid;
  await db.collection("users").doc(uid).set({
    welcomeEventNotice: { dismissed: true, dismissedAt: Date.now() },
    updatedAt: Date.now()
  }, { merge: true });
  return { success: true };
});

// ============================================
// 31. markPwaInstalled (Callable) - Record PWA Standalone Install & Auto-Grant First-200 Welcome Ticket
// ============================================
exports.markPwaInstalled = onCall({ region: "asia-northeast3", invoker: "public" }, async (request) => {
  if (!request.auth) throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  const uid = request.auth.uid;
  const email = (request.auth.token.email || "").trim().toLowerCase();
  const userRef = db.collection("users").doc(uid);
  const eventRef = db.collection("events").doc(WELCOME_EVENT_ID);

  const result = await db.runTransaction(async (tx) => {
    const [userSnap, eventSnap] = await Promise.all([
      tx.get(userRef),
      tx.get(eventRef),
    ]);
    const userData = userSnap.exists ? userSnap.data() : {};
    const now = Date.now();
    const updates = {};
    let grantedWelcome = false;
    let rank = null;

    if (userData.pwaInstalled !== true) {
      updates.pwaInstalled = true;
      updates.pwaInstalledAt = now;
    }

    const alreadyGotWelcome = userData.welcomeEventNotice && userData.welcomeEventNotice.eventId === WELCOME_EVENT_ID;
    if (!alreadyGotWelcome && !WELCOME_EVENT_EXCLUDED_EMAILS.has(email)) {
      const eventData = eventSnap.exists
        ? eventSnap.data()
        : { enabled: true, maxRecipients: WELCOME_EVENT_MAX, grantedCount: 0, ticketAmount: WELCOME_EVENT_TICKETS };

      const maxCap = Number(eventData.maxRecipients) || WELCOME_EVENT_MAX;
      const curCount = Number(eventData.grantedCount) || 0;
      const ticketAmt = Number(eventData.ticketAmount) || WELCOME_EVENT_TICKETS;

      if (eventData.enabled !== false && curCount < maxCap) {
        rank = curCount + 1;
        grantedWelcome = true;
        updates.goldenTickets = FieldValue.increment(ticketAmt);
        updates.welcomeEventNotice = {
          eventId: WELCOME_EVENT_ID,
          tickets: ticketAmt,
          rank,
          maxRecipients: maxCap,
          grantedAt: now,
          dismissed: false,
        };
        tx.set(eventRef, {
          enabled: true,
          maxRecipients: maxCap,
          grantedCount: rank,
          ticketAmount: ticketAmt,
          updatedAt: now,
        }, { merge: true });
      }
    }

    if (Object.keys(updates).length > 0) {
      updates.updatedAt = now;
      tx.set(userRef, updates, { merge: true });
    }

    return {
      alreadyRecorded: userData.pwaInstalled === true,
      grantedWelcome,
      rank,
    };
  });

  if (result.grantedWelcome) {
    console.log(`[PWA Welcome] Granted +1 Golden Ticket to ${email} (rank #${result.rank}/${WELCOME_EVENT_MAX})`);
  }
  return { success: true, ...result };
});

// ============================================
// 32. grantWelcomeEventRetroactive (Callable) - Admin 1-Click Retroactive Grant for Existing Real Signups
// ============================================
exports.grantWelcomeEventRetroactive = onCall({ region: "asia-northeast3", invoker: "public", timeoutSeconds: 120 }, async (request) => {
  assertAdmin(request, "관리자만 선착순 300명 이벤트 소급 지급을 실행할 수 있습니다.");
  const eventRef = db.collection("events").doc(WELCOME_EVENT_ID);
  const usersSnap = await db.collection("users").orderBy("createdAt", "asc").limit(350).get();

  const eligibleDocs = [];
  usersSnap.forEach((docSnap) => {
    const u = docSnap.data() || {};
    const email = String(u.email || "").trim().toLowerCase();
    if (!email || WELCOME_EVENT_EXCLUDED_EMAILS.has(email)) return;
    if (u.welcomeEventNotice && u.welcomeEventNotice.eventId === WELCOME_EVENT_ID) return;
    eligibleDocs.push(docSnap);
  });

  const now = Date.now();
  const result = await db.runTransaction(async (tx) => {
    const eventSnap = await tx.get(eventRef);
    const eventData = eventSnap.exists
      ? eventSnap.data()
      : { enabled: true, maxRecipients: WELCOME_EVENT_MAX, grantedCount: 0, ticketAmount: WELCOME_EVENT_TICKETS };

    const maxCap = Number(eventData.maxRecipients) || WELCOME_EVENT_MAX;
    let curCount = Number(eventData.grantedCount) || 0;
    const ticketAmt = Number(eventData.ticketAmount) || WELCOME_EVENT_TICKETS;

    const grantedUsers = [];
    for (const uDoc of eligibleDocs) {
      if (curCount >= maxCap) break;
      curCount += 1;
      const uData = uDoc.data() || {};
      tx.update(uDoc.ref, {
        goldenTickets: FieldValue.increment(ticketAmt),
        welcomeEventNotice: {
          eventId: WELCOME_EVENT_ID,
          tickets: ticketAmt,
          rank: curCount,
          maxRecipients: maxCap,
          grantedAt: now,
          dismissed: false,
        },
        updatedAt: now,
      });
      grantedUsers.push({
        uid: uDoc.id,
        name: uData.displayName || uData.name || uData.email,
        email: uData.email || "",
        rank: curCount,
      });
    }

    tx.set(eventRef, {
      enabled: true,
      maxRecipients: maxCap,
      grantedCount: curCount,
      ticketAmount: ticketAmt,
      updatedAt: now,
    }, { merge: true });

    return { grantedNow: grantedUsers.length, totalGranted: curCount, maxRecipients: maxCap, grantedUsers };
  });

  return { success: true, ...result };
});

// ============================================
// 33. kakaoLogin (Callable) - Kakao OAuth -> Firebase Custom Token
// Works seamlessly inside Instagram/Facebook/Kakao in-app browsers (no popups!)
// ============================================
const KAKAO_REST_API_KEY = process.env.KAKAO_REST_API_KEY || "ac12a3c43ed395ed4788c99decef6890";
const ALLOWED_KAKAO_REDIRECTS = new Set([
  "https://luckypick-ec4cf.web.app",
  "https://luckypick-ec4cf.firebaseapp.com",
  "https://lucky-pick-dev.web.app",
  "https://lucky-pick-dev.firebaseapp.com",
  "http://localhost:5000",
  "http://127.0.0.1:5000",
]);

exports.kakaoLogin = onCall({ region: "asia-northeast3", invoker: "public", timeoutSeconds: 30 }, async (request) => {
  const code = String(request.data?.code || "").trim();
  const rawRedirect = String(request.data?.redirectUri || "").trim().replace(/\/+$/, "");

  if (!code) {
    throw new HttpsError("invalid-argument", "카카오 인증 코드가 누락되었습니다.");
  }
  const redirectUri = ALLOWED_KAKAO_REDIRECTS.has(rawRedirect)
    ? rawRedirect
    : "https://luckypick-ec4cf.web.app";

  // 1. Exchange authorization code for Kakao access token
  const tokenParams = new URLSearchParams({
    grant_type: "authorization_code",
    client_id: KAKAO_REST_API_KEY,
    redirect_uri: redirectUri,
    code,
  });
  if (process.env.KAKAO_CLIENT_SECRET) {
    tokenParams.set("client_secret", process.env.KAKAO_CLIENT_SECRET);
  }

  const tokenRes = await fetch("https://kauth.kakao.com/oauth/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded;charset=utf-8" },
    body: tokenParams.toString(),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) {
    console.error("[KakaoLogin] Token exchange failed:", tokenJson);
    throw new HttpsError(
      "internal",
      `카카오 인증 토큰 발급 실패: ${tokenJson.error_description || tokenJson.error || "다시 시도해주세요."}`
    );
  }

  // 2. Fetch Kakao user profile
  const profileRes = await fetch("https://kapi.kakao.com/v2/user/me", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${tokenJson.access_token}`,
      "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
    },
  });
  const profileJson = await profileRes.json();
  if (!profileRes.ok || !profileJson.id) {
    console.error("[KakaoLogin] Profile fetch failed:", profileJson);
    throw new HttpsError("internal", "카카오 사용자 정보를 가져오지 못했습니다.");
  }

  const kakaoId = String(profileJson.id);
  const kakaoAccount = profileJson.kakao_account || {};
  const kakaoProfile = kakaoAccount.profile || profileJson.properties || {};
  const nickname = String(kakaoProfile.nickname || "카카오 회원").trim();
  const photoURL = String(kakaoProfile.profile_image_url || kakaoProfile.thumbnail_image_url || "").trim();
  const rawEmail = String(kakaoAccount.email || "").trim().toLowerCase();
  const fallbackEmail = `kakao_${kakaoId}@kakao.luckypick.local`;
  const uid = `kakao_${kakaoId}`;

  // 3. Create or update Firebase Auth user
  const authAdmin = getAuth();
  let isNewUser = false;
  let finalEmail = rawEmail || fallbackEmail;

  try {
    const existing = await authAdmin.getUser(uid);
    finalEmail = existing.email || finalEmail;
    const updates = {};
    if (nickname && existing.displayName !== nickname) updates.displayName = nickname;
    if (photoURL && existing.photoURL !== photoURL) updates.photoURL = photoURL;
    if (Object.keys(updates).length > 0) {
      await authAdmin.updateUser(uid, updates);
    }
  } catch (err) {
    if (err.code === "auth/user-not-found") {
      isNewUser = true;
      try {
        await authAdmin.createUser({
          uid,
          email: finalEmail,
          displayName: nickname,
          ...(photoURL ? { photoURL } : {}),
        });
      } catch (createErr) {
        if (createErr.code === "auth/email-already-exists") {
          finalEmail = fallbackEmail;
          await authAdmin.createUser({
            uid,
            email: finalEmail,
            displayName: nickname,
            ...(photoURL ? { photoURL } : {}),
          });
        } else {
          throw createErr;
        }
      }
    } else {
      throw err;
    }
  }

  // 4. Issue Firebase Custom Token
  const customToken = await authAdmin.createCustomToken(uid, {
    provider: "kakao",
    email: finalEmail,
    name: nickname,
  });

  console.log(`[KakaoLogin] Issued custom token for ${uid} (${nickname}, isNewUser=${isNewUser})`);
  return {
    success: true,
    customToken,
    isNewUser,
    user: {
      uid,
      displayName: nickname,
      email: finalEmail,
      photoURL: photoURL || null,
      provider: "kakao",
    },
  };
});

// ============================================
// 34. translateTexts (Callable) - Admin Auto-Translate to 7 Languages
// Called once when Admin adds/edits a product or raffle; cached in Firestore.
// ============================================
const AUTO_TRANSLATE_TARGETS = ["en", "th", "vi", "id", "es", "ru"];

async function translateSingleText(text, targetLang) {
  const clean = String(text || "").trim();
  if (!clean) return "";
  try {
    const url =
      `https://translate.googleapis.com/translate_a/single` +
      `?client=gtx&sl=auto&tl=${encodeURIComponent(targetLang)}&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url, { method: "GET" });
    if (!res.ok) return clean;
    const data = await res.json();
    if (Array.isArray(data) && Array.isArray(data[0])) {
      const joined = data[0].map((seg) => (Array.isArray(seg) ? seg[0] : "")).join("").trim();
      return joined || clean;
    }
    return clean;
  } catch (err) {
    console.warn(`[translateTexts] ${targetLang} failed:`, err.message);
    return clean;
  }
}

exports.translateTexts = onCall({ region: "asia-northeast3", invoker: "public", timeoutSeconds: 60 }, async (request) => {
  assertAdmin(request, "관리자만 자동 번역을 실행할 수 있습니다.");
  const texts = Array.isArray(request.data?.texts) ? request.data.texts.slice(0, 40) : [];
  if (texts.length === 0) {
    return { success: true, results: [] };
  }

  const results = await Promise.all(
    texts.map(async (raw) => {
      const original = String(raw || "").trim();
      if (!original) return { original: "", translations: {} };
      const entries = await Promise.all(
        AUTO_TRANSLATE_TARGETS.map(async (lang) => [lang, await translateSingleText(original, lang)])
      );
      return {
        original,
        translations: Object.fromEntries(entries),
      };
    })
  );

  return { success: true, results };
});

// ============================================
// 35. lineLogin (Callable) - LINE 3-Second OAuth Login -> Firebase Custom Token
// ============================================
const LINE_CHANNEL_ID = process.env.LINE_CHANNEL_ID || "2013119581";

exports.lineLogin = onCall({ region: "asia-northeast3", invoker: "public", timeoutSeconds: 30 }, async (request) => {
  const code = String(request.data?.code || "").trim();
  const redirectUri = String(request.data?.redirectUri || "").trim();
  const clientSecret = String(process.env.LINE_CHANNEL_SECRET || "").trim();

  if (!code || !redirectUri) {
    throw new HttpsError("invalid-argument", "LINE 인증 코드와 redirectUri가 필요합니다.");
  }
  if (!clientSecret) {
    console.error("[LineLogin] LINE_CHANNEL_SECRET is not configured in functions/.env");
    throw new HttpsError("failed-precondition", "LINE 로그인 서버 설정이 완료되지 않았습니다.");
  }

  // Validate redirectUri against allowed origins
  const allowedOrigins = [
    "https://luckypick-ec4cf.web.app",
    "https://luckypick-ec4cf.firebaseapp.com",
    "https://lucky-pick-dev.web.app",
    "https://lucky-pick-dev.firebaseapp.com",
    "http://localhost:5000",
    "http://127.0.0.1:5000",
  ];
  const matchedOrigin = allowedOrigins.some((origin) => redirectUri === origin || redirectUri.startsWith(origin + "/"));
  if (!matchedOrigin) {
    throw new HttpsError("invalid-argument", "허용되지 않은 리다이렉트 주소입니다.");
  }

  // 1. Exchange authorization code for LINE access token
  const tokenParams = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    redirect_uri: redirectUri,
    client_id: LINE_CHANNEL_ID,
    client_secret: clientSecret,
  });

  const tokenRes = await fetch("https://api.line.me/oauth2/v2.1/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: tokenParams.toString(),
  });
  const tokenJson = await tokenRes.json();
  if (!tokenRes.ok || !tokenJson.access_token) {
    console.error("[LineLogin] Token exchange failed:", tokenJson);
    throw new HttpsError(
      "unauthenticated",
      tokenJson.error_description || tokenJson.error || "LINE 토큰 발급에 실패했습니다."
    );
  }

  // 2. Fetch LINE user profile
  const profileRes = await fetch("https://api.line.me/v2/profile", {
    method: "GET",
    headers: {
      Authorization: `Bearer ${tokenJson.access_token}`,
    },
  });
  const profileJson = await profileRes.json();
  if (!profileRes.ok || !profileJson.userId) {
    console.error("[LineLogin] Profile fetch failed:", profileJson);
    throw new HttpsError("internal", "LINE 사용자 정보를 가져오지 못했습니다.");
  }

  const lineId = String(profileJson.userId);
  const displayName = String(profileJson.displayName || "LINE User").trim();
  const photoURL = String(profileJson.pictureUrl || "").trim();
  const fallbackEmail = `line_${lineId}@line.luckypick.local`;
  const uid = `line_${lineId}`;

  // 3. Create or update Firebase Auth user
  const authAdmin = getAuth();
  let isNewUser = false;
  let finalEmail = fallbackEmail;

  try {
    const existing = await authAdmin.getUser(uid);
    finalEmail = existing.email || finalEmail;
    const updates = {};
    if (displayName && existing.displayName !== displayName) updates.displayName = displayName;
    if (photoURL && existing.photoURL !== photoURL) updates.photoURL = photoURL;
    if (Object.keys(updates).length > 0) {
      await authAdmin.updateUser(uid, updates);
    }
  } catch (err) {
    if (err.code === "auth/user-not-found") {
      isNewUser = true;
      await authAdmin.createUser({
        uid,
        email: finalEmail,
        displayName,
        ...(photoURL ? { photoURL } : {}),
      });
    } else {
      throw err;
    }
  }

  // 4. Issue Firebase Custom Token
  const customToken = await authAdmin.createCustomToken(uid, {
    provider: "line",
    email: finalEmail,
    name: displayName,
  });

  console.log(`[LineLogin] Issued custom token for ${uid} (${displayName}, isNewUser=${isNewUser})`);
  return {
    success: true,
    customToken,
    isNewUser,
    user: {
      uid,
      displayName,
      email: finalEmail,
      photoURL: photoURL || null,
      provider: "line",
    },
  };
});

// ============================================
// 36. Popbill EasyFinBank Automatic Bank Transfer
// createBankTransferOrder, verifyBankTransferOrder, pollPendingBankTransfers
// ============================================
const {
  getPopbillBankConfig,
  fetchRecentIncomingDeposits,
  normalizeMatchText,
} = require("./popbill-bank");

function generateDepositorCode() {
  const digits = String(Math.floor(1000 + Math.random() * 9000));
  return `LP${digits}`;
}

async function resolveProductForBankOrder(tierId, itemId) {
  const catDoc = await db.collection("box_catalogs").doc("default").get();
  const tiers = (catDoc.exists && Array.isArray(catDoc.data().tiers)) ? catDoc.data().tiers : SERVER_DEFAULT_BOXES;

  let targetTier = tiers.find((t) => t.id === tierId);
  let selectedItem = null;
  if (targetTier) {
    selectedItem = (targetTier.items || []).find((it) => it.id === itemId);
  } else {
    for (const t of tiers) {
      const it = (t.items || []).find((item) => item.id === itemId);
      if (it) {
        targetTier = t;
        selectedItem = it;
        break;
      }
    }
  }
  if (!targetTier) targetTier = tiers[0] || SERVER_DEFAULT_BOXES[0];
  if (!selectedItem) {
    selectedItem = (targetTier.items && targetTier.items[0]) || {
      id: itemId || "item_default",
      name: "정가 구매 상품",
      retailPrice: targetTier.price || 5000,
      image: "assets/products/phonestand_metal.jpg",
    };
  }
  const itemPrice = Number(selectedItem.retailPrice || targetTier.price || 5000);
  const earnedTickets = Number(targetTier.goldenTickets) || (itemPrice >= 20000 ? 11 : itemPrice >= 10000 ? 5 : 2);
  return { targetTier, selectedItem, itemPrice, earnedTickets };
}

async function fulfillBankTransferOrderTx(orderId, matchedTx) {
  const orderRef = db.collection("bankTransferOrders").doc(orderId);
  const tidDocId = `popbill_${matchedTx.tid}`;
  const tidRef = db.collection("usedBankTids").doc(tidDocId);

  return db.runTransaction(async (tx) => {
    const orderSnap = await tx.get(orderRef);
    if (!orderSnap.exists) {
      throw new HttpsError("not-found", "입금 주문을 찾을 수 없습니다.");
    }
    const order = orderSnap.data();
    if (order.status === "completed") {
      return { alreadyCompleted: true, order };
    }
    if (order.status !== "pending") {
      throw new HttpsError("failed-precondition", "이미 취소되거나 만료된 주문입니다.");
    }

    // Lock the Popbill transaction ID so the same deposit can NEVER be credited twice
    const tidSnap = await tx.get(tidRef);
    if (tidSnap.exists) {
      return { tidAlreadyUsed: true };
    }

    const userRef = db.collection("users").doc(order.uid);
    const userSnap = await tx.get(userRef);
    const userData = userSnap.exists ? userSnap.data() : { points: 0, goldenTickets: 0, vault: [] };
    const currentPoints = Number(userData.points) || 0;
    const currentTickets = Number(userData.goldenTickets) || 0;
    const now = Date.now();

    tx.set(tidRef, {
      tid: matchedTx.tid,
      orderId,
      uid: order.uid,
      amount: matchedTx.amount,
      remarksRaw: matchedTx.remarksRaw,
      trdt: matchedTx.trdt,
      usedAt: now,
    });

    if (order.orderType === "charge") {
      const creditPoints = Number(order.chargePoints) || Number(order.amount);
      const newPoints = currentPoints + creditPoints;
      tx.set(userRef, { points: newPoints, updatedAt: now }, { merge: true });
      tx.update(orderRef, {
        status: "completed",
        matchedTid: matchedTx.tid,
        matchedRemarks: matchedTx.remarksRaw,
        completedAt: now,
      });
      return {
        matched: true,
        orderType: "charge",
        chargedAmount: Number(order.amount),
        creditedPoints: creditPoints,
        newPoints,
      };
    }

    if (order.orderType === "shipping") {
      const existingVault = Array.isArray(userData.vault) ? [...userData.vault] : [];
      const vIdx = existingVault.findIndex((v) => String(v.id) === String(order.vaultId));
      if (vIdx === -1) {
        throw new HttpsError("not-found", "해당 보관함 상품을 찾을 수 없습니다.");
      }
      const vItem = { ...existingVault[vIdx] };
      const sData = order.shippingData || {};
      const fee = Number(order.fee) || 3000;
      const isSpecialGift = Boolean(order.isSpecialGift);
      const taxAmount = Number(order.taxAmount) || 0;
      const includeTax = Boolean(order.includeTax);
      const taxStatus = isSpecialGift ? (includeTax ? "verified" : "pending") : "none";
      const taxDepositName = includeTax
        ? `${order.depositorCode} (팝빌 자동확인)`
        : (sData.depositName || sData.name || userData.displayName || "");

      vItem.status = "shipping_requested";
      vItem.isSpecialGift = isSpecialGift;
      vItem.taxAmount = taxAmount;
      vItem.taxStatus = taxStatus;
      vItem.taxDepositName = taxDepositName;
      vItem.taxDepositAutoVerified = includeTax;
      vItem.taxIdCardImage = sData.idCardImage || "";
      vItem.shippingData = {
        ...sData,
        fee,
        payMethod: "bank_transfer",
        payMethodName: includeTax ? "계좌이체 (배송비+제세공과금 자동확인)" : "계좌이체 (자동확인)",
        paymentKey: tidDocId,
      };
      existingVault[vIdx] = vItem;

      tx.set(userRef, { vault: existingVault, updatedAt: now }, { merge: true });

      const shippingId = "ship_" + now + "_" + crypto.randomUUID().slice(0, 8);
      const shippingRecord = {
        shippingId,
        productId: vItem.id || order.vaultId,
        productTitle: vItem.title || vItem.name || order.itemName || "보관함 상품",
        retailPrice: Number(vItem.retailPrice) || 0,
        imageUrl: vItem.imageUrl || "",
        winnerUid: order.uid,
        winnerName: sData.name || sData.recipientName || userData.displayName || "회원",
        recipientName: sData.name || sData.recipientName || "",
        recipientPhone: sData.phone || sData.recipientPhone || "",
        shippingAddress: (sData.address || "") + (sData.detail ? " " + sData.detail : ""),
        zipCode: sData.zipCode || "",
        shippingMemo: sData.memo || "",
        shippingFee: fee,
        shippingPayMethod: "bank_transfer",
        shippingPayTid: matchedTx.tid,
        isSpecialGift,
        taxAmount,
        taxStatus,
        taxDepositName,
        taxDepositAutoVerified: includeTax,
        taxIdCardImage: sData.idCardImage || "",
        status: "pending",
        submittedAt: now,
      };
      tx.set(db.collection("shipping_infos").doc(shippingId), shippingRecord);
      tx.update(orderRef, {
        status: "completed",
        matchedTid: matchedTx.tid,
        matchedRemarks: matchedTx.remarksRaw,
        shippingId,
        completedAt: now,
      });

      return {
        matched: true,
        orderType: "shipping",
        shippingId,
        itemTitle: shippingRecord.productTitle,
        fee,
        taxAmount,
        includeTax,
        newPoints: currentPoints,
      };
    }

    if (order.orderType === "tax") {
      const existingVault = Array.isArray(userData.vault) ? [...userData.vault] : [];
      const vIdx = existingVault.findIndex((v) => String(v.id) === String(order.vaultId));
      if (vIdx !== -1) {
        existingVault[vIdx] = {
          ...existingVault[vIdx],
          taxStatus: "verified",
          taxDepositName: `${order.depositorCode} (팝빌 자동확인)`,
          taxDepositAutoVerified: true,
          taxDepositMatchedTid: matchedTx.tid,
        };
        tx.set(userRef, { vault: existingVault, updatedAt: now }, { merge: true });
      }
      if (order.shippingId) {
        const sRef = db.collection("shipping_infos").doc(String(order.shippingId));
        const sSnap = await tx.get(sRef);
        if (sSnap.exists) {
          tx.update(sRef, {
            taxStatus: "verified",
            taxDepositName: `${order.depositorCode} (팝빌 자동확인)`,
            taxDepositAutoVerified: true,
            taxDepositMatchedTid: matchedTx.tid,
            updatedAt: now,
          });
        }
      }
      tx.update(orderRef, {
        status: "completed",
        matchedTid: matchedTx.tid,
        matchedRemarks: matchedTx.remarksRaw,
        completedAt: now,
      });
      return {
        matched: true,
        orderType: "tax",
        vaultId: order.vaultId,
        itemTitle: order.itemName || "스페셜 사은품",
        taxAmount: Number(order.amount),
      };
    }

    // Product purchase (optional hybrid pointsToUse + bank transfer amount)
    const pointsToUse = Math.min(currentPoints, Math.max(0, Math.floor(Number(order.pointsToUse) || 0)));
    const newPoints = Math.max(0, currentPoints - pointsToUse);
    const earnedTickets = Number(order.earnedTickets) || 2;
    const newTickets = currentTickets + earnedTickets;

    const purchasedItem = {
      id: "vault_" + now + "_" + crypto.randomUUID().slice(0, 6),
      tierId: order.tierId,
      tierName: order.tierName || "",
      itemId: order.itemId,
      title: order.itemName || "정가 구매 상품",
      name: order.itemName || "정가 구매 상품",
      imageUrl: order.itemImage || "assets/products/phonestand_metal.jpg",
      retailPrice: Number(order.itemPrice) || Number(order.amount),
      wholesalePrice: Math.round((Number(order.itemPrice) || Number(order.amount)) * 0.4),
      grade: "NORMAL",
      refundPoints: Math.round((Number(order.itemPrice) || Number(order.amount)) * 0.6),
      status: "in_vault",
      wonAt: now,
      purchasedAt: now,
      orderType: "fixed_price",
      paymentKey: tidDocId,
    };

    const existingVault = Array.isArray(userData.vault) ? userData.vault : [];
    tx.set(userRef, {
      points: newPoints,
      goldenTickets: newTickets,
      vault: [purchasedItem, ...existingVault],
      updatedAt: now,
    }, { merge: true });

    tx.update(orderRef, {
      status: "completed",
      matchedTid: matchedTx.tid,
      matchedRemarks: matchedTx.remarksRaw,
      purchasedVaultId: purchasedItem.id,
      completedAt: now,
    });

    return {
      matched: true,
      orderType: "product",
      item: purchasedItem,
      earnedTickets,
      newPoints,
      newTickets,
    };
  });
}

exports.createBankTransferOrder = onCall({ region: "asia-northeast3", invoker: "public", timeoutSeconds: 30 }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const rawType = String(request.data?.orderType || "product");
  const orderType = ["charge", "shipping", "tax", "product"].includes(rawType) ? rawType : "product";
  const cfg = getPopbillBankConfig();
  const now = Date.now();
  const expiresAt = now + 30 * 60 * 1000; // 30 minutes
  const orderId = `BT_${now}_${crypto.randomUUID().slice(0, 6).toUpperCase()}`;
  const depositorCode = generateDepositorCode();

  let orderDoc = {
    orderId,
    uid,
    orderType,
    depositorCode,
    status: "pending",
    createdAt: now,
    expiresAt,
    isTest: cfg.isTest,
  };

  if (orderType === "charge") {
    const amount = Math.floor(Number(request.data?.amount) || 0);
    if (amount < 1000 || amount > 1000000) {
      throw new HttpsError("invalid-argument", "충전 금액은 1,000원 ~ 1,000,000원 사이여야 합니다.");
    }
    const BONUS_TIERS = { 30000: 32000, 50000: 55000, 100000: 115000 };
    const creditPoints = BONUS_TIERS[amount] || amount;
    orderDoc.amount = amount;
    orderDoc.chargePoints = creditPoints;
    orderDoc.itemName = `럭키픽 포인트 ${creditPoints.toLocaleString()}P 충전`;
  } else if (orderType === "shipping") {
    const vaultId = String(request.data?.vaultId || "").trim();
    const shippingData = request.data?.shippingData || {};
    if (!vaultId || !shippingData.name || !shippingData.phone || !shippingData.address) {
      throw new HttpsError("invalid-argument", "배송지 필수 정보가 누락되었습니다.");
    }
    const userSnap = await db.collection("users").doc(uid).get();
    if (!userSnap.exists) throw new HttpsError("not-found", "회원 정보를 찾을 수 없습니다.");
    const vault = Array.isArray(userSnap.data().vault) ? userSnap.data().vault : [];
    const item = vault.find((v) => String(v.id) === vaultId);
    if (!item) throw new HttpsError("not-found", "해당 보관함 상품을 찾을 수 없습니다.");
    if (item.status === "shipping_requested" || item.status === "shipped") {
      throw new HttpsError("failed-precondition", "이미 배송 신청된 상품입니다.");
    }
    if (item.status === "converted_to_points") {
      throw new HttpsError("failed-precondition", "이미 포인트로 전환된 상품입니다.");
    }

    const isRemote = Boolean(shippingData.isRemote);
    const fee = isRemote ? 6000 : 3000;
    const isSpecialGift = Number(item.retailPrice || 0) > 50000;
    const taxAmount = isSpecialGift ? Math.round(Number(item.retailPrice) * 0.22) : 0;
    const includeTax = isSpecialGift && request.data?.includeTax !== false;
    const totalTransfer = fee + (includeTax ? taxAmount : 0);

    orderDoc = {
      ...orderDoc,
      vaultId,
      shippingData,
      fee,
      isSpecialGift,
      taxAmount,
      includeTax,
      amount: totalTransfer,
      itemName: includeTax
        ? `[${item.title || item.name || "스페셜 사은품"}] 배송비 + 제세공과금(22%)`
        : `[${item.title || item.name || "보관함 상품"}] 택배 배송비`,
    };
  } else if (orderType === "tax") {
    const vaultId = String(request.data?.vaultId || "").trim();
    if (!vaultId) throw new HttpsError("invalid-argument", "상품 ID가 필요합니다.");
    const userSnap = await db.collection("users").doc(uid).get();
    if (!userSnap.exists) throw new HttpsError("not-found", "회원 정보를 찾을 수 없습니다.");
    const vault = Array.isArray(userSnap.data().vault) ? userSnap.data().vault : [];
    const item = vault.find((v) => String(v.id) === vaultId);
    if (!item) throw new HttpsError("not-found", "해당 보관함 상품을 찾을 수 없습니다.");
    const taxAmount = Math.round(Number(item.retailPrice || 0) * 0.22);
    if (taxAmount <= 0) throw new HttpsError("failed-precondition", "제세공과금 대상 상품이 아닙니다.");

    // Find matching shipping_infos doc if already submitted
    let matchedShippingId = "";
    const shipQ = await db.collection("shipping_infos")
      .where("winnerUid", "==", uid)
      .where("productId", "==", item.id || vaultId)
      .limit(1)
      .get();
    if (!shipQ.empty) matchedShippingId = shipQ.docs[0].id;

    orderDoc = {
      ...orderDoc,
      vaultId,
      shippingId: matchedShippingId,
      isSpecialGift: true,
      taxAmount,
      amount: taxAmount,
      itemName: `[${item.title || item.name || "스페셜 사은품"}] 제세공과금(22%)`,
    };
  } else {
    const tierId = String(request.data?.tierId || "box_basic");
    const itemId = String(request.data?.itemId || "");
    const requestedPts = Math.max(0, Math.floor(Number(request.data?.pointsToUse) || 0));

    const userSnap = await db.collection("users").doc(uid).get();
    const currentPts = userSnap.exists ? (Number(userSnap.data().points) || 0) : 0;
    const { targetTier, selectedItem, itemPrice, earnedTickets } = await resolveProductForBankOrder(tierId, itemId);

    const pointsToUse = Math.min(currentPts, requestedPts, Math.max(0, itemPrice - 100));
    const transferAmount = Math.max(100, itemPrice - pointsToUse);

    orderDoc = {
      ...orderDoc,
      amount: transferAmount,
      pointsToUse,
      itemPrice,
      earnedTickets,
      tierId: targetTier.id,
      tierName: targetTier.name || "",
      itemId: selectedItem.id,
      itemName: selectedItem.name || "정가 구매 상품",
      itemImage: selectedItem.image || "assets/products/phonestand_metal.jpg",
    };
  }

  await db.collection("bankTransferOrders").doc(orderId).set(orderDoc);
  console.log(`[BankTransfer] Created order ${orderId} for ${uid}: ₩${orderDoc.amount} (${depositorCode})`);

  return {
    success: true,
    orderId,
    orderType,
    amount: orderDoc.amount,
    pointsToUse: orderDoc.pointsToUse || 0,
    itemName: orderDoc.itemName,
    earnedTickets: orderDoc.earnedTickets || 0,
    depositorCode,
    expiresAt,
    bank: {
      bankName: cfg.bankName,
      accountNumber: cfg.accountDisplay,
      accountNumberRaw: cfg.accountNumber,
      accountHolder: cfg.accountHolder,
    },
    isTest: cfg.isTest,
  };
});

exports.verifyBankTransferOrder = onCall({ region: "asia-northeast3", invoker: "public", timeoutSeconds: 45 }, async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "로그인이 필요합니다.");
  }
  const uid = request.auth.uid;
  const orderId = String(request.data?.orderId || "").trim();
  if (!orderId) {
    throw new HttpsError("invalid-argument", "주문번호(orderId)가 필요합니다.");
  }

  const orderSnap = await db.collection("bankTransferOrders").doc(orderId).get();
  if (!orderSnap.exists) {
    throw new HttpsError("not-found", "입금 주문을 찾을 수 없습니다.");
  }
  const order = orderSnap.data();
  if (order.uid !== uid) {
    throw new HttpsError("permission-denied", "본인의 주문만 확인할 수 있습니다.");
  }
  if (order.status === "completed") {
    return { success: true, matched: true, alreadyCompleted: true, orderType: order.orderType, earnedTickets: order.earnedTickets || 0 };
  }
  if (order.expiresAt && Date.now() > order.expiresAt) {
    await orderSnap.ref.update({ status: "expired" });
    throw new HttpsError("deadline-exceeded", "입금 대기 시간(30분)이 만료되었습니다. 새로 주문해 주세요.");
  }

  let deposits;
  try {
    deposits = await fetchRecentIncomingDeposits({ daysBack: 1 });
  } catch (err) {
    console.error("[BankTransfer] Popbill fetch failed:", err.message);
    throw new HttpsError("unavailable", err.message || "은행 입금 내역 조회 중 일시 오류가 발생했습니다.");
  }

  const targetCode = normalizeMatchText(order.depositorCode);
  const targetAmount = Number(order.amount);

  for (const tx of deposits) {
    if (tx.amount === targetAmount && tx.remarksNorm.includes(targetCode)) {
      const res = await fulfillBankTransferOrderTx(orderId, tx);
      if (res.tidAlreadyUsed) continue;
      console.log(`[BankTransfer] Matched order ${orderId} with Popbill TID ${tx.tid} (₩${tx.amount})`);
      return { success: true, ...res };
    }
  }

  return {
    success: true,
    matched: false,
    checkedCount: deposits.length,
    message: "아직 입금 내역이 확인되지 않았습니다. 입금 후 10~30초 뒤 다시 눌러주세요.",
  };
});

exports.pollPendingBankTransfers = onSchedule(
  { schedule: "every 2 minutes", region: "asia-northeast3", timeoutSeconds: 60 },
  async () => {
    const now = Date.now();
    const pendingSnap = await db
      .collection("bankTransferOrders")
      .where("status", "==", "pending")
      .limit(30)
      .get();

    if (pendingSnap.empty) return;

    const activeOrders = [];
    for (const docSnap of pendingSnap.docs) {
      const data = docSnap.data();
      if (data.expiresAt && now > data.expiresAt) {
        await docSnap.ref.update({ status: "expired" });
      } else {
        activeOrders.push({ id: docSnap.id, ...data });
      }
    }
    if (activeOrders.length === 0) return;

    let deposits = [];
    try {
      deposits = await fetchRecentIncomingDeposits({ daysBack: 1 });
    } catch (err) {
      console.warn("[BankTransfer Scheduler] Popbill fetch skipped:", err.message);
      return;
    }

    for (const order of activeOrders) {
      const targetCode = normalizeMatchText(order.depositorCode);
      const targetAmount = Number(order.amount);
      for (const tx of deposits) {
        if (tx.amount === targetAmount && tx.remarksNorm.includes(targetCode)) {
          const res = await fulfillBankTransferOrderTx(order.id, tx);
          if (!res.tidAlreadyUsed) {
            console.log(`[BankTransfer Scheduler] Auto-fulfilled ${order.id} (TID ${tx.tid})`);
            break;
          }
        }
      }
    }
  }
);





