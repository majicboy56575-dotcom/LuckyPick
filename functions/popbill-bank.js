// ============================================
// LuckyPick - Popbill EasyFinBank Service Helper
// Reads credentials from functions/.env ONLY (never committed to git)
// ============================================
const popbill = require("popbill");

let configured = false;
let easyFinBankService = null;

function getPopbillBankConfig() {
  return {
    linkId: String(process.env.POPBILL_LINK_ID || "").trim(),
    secretKey: String(process.env.POPBILL_SECRET_KEY || "").trim(),
    corpNum: String(process.env.POPBILL_CORP_NUM || "8030503449").replace(/[^0-9]/g, ""),
    bankCode: String(process.env.POPBILL_BANK_CODE || "0004").trim(),
    accountNumber: String(process.env.POPBILL_ACCOUNT_NUMBER || "46680204089465").replace(/[^0-9]/g, ""),
    accountDisplay: String(process.env.POPBILL_ACCOUNT_DISPLAY || "466802-04-089465").trim(),
    bankName: String(process.env.POPBILL_BANK_NAME || "KB국민은행").trim(),
    accountHolder: String(process.env.POPBILL_ACCOUNT_HOLDER || "이재영").trim(),
    isTest: String(process.env.POPBILL_IS_TEST || "true").toLowerCase() !== "false",
  };
}

function getEasyFinBankService() {
  const cfg = getPopbillBankConfig();
  if (!cfg.linkId || !cfg.secretKey) {
    throw new Error("POPBILL_LINK_ID / POPBILL_SECRET_KEY 환경변수가 설정되지 않았습니다.");
  }
  if (!configured) {
    popbill.config({
      LinkID: cfg.linkId,
      SecretKey: cfg.secretKey,
      IsTest: cfg.isTest,
      IPRestrictOnOff: false,
      UseStaticIP: false,
      UseLocalTimeYN: true,
      defaultErrorHandler: (err) => {
        console.error("[Popbill] Default error:", err?.code, err?.message);
      },
    });
    easyFinBankService = popbill.EasyFinBankService();
    configured = true;
  }
  return { svc: easyFinBankService, cfg };
}

function formatKstYyyymmdd(offsetDays = 0) {
  const nowKst = new Date(Date.now() + 9 * 60 * 60 * 1000 + offsetDays * 86400000);
  const y = nowKst.getUTCFullYear();
  const m = String(nowKst.getUTCMonth() + 1).padStart(2, "0");
  const d = String(nowKst.getUTCDate()).padStart(2, "0");
  return `${y}${m}${d}`;
}

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function normalizeMatchText(str) {
  return String(str || "")
    .toUpperCase()
    .replace(/\s+/g, "")
    .trim();
}

/**
 * Request a fresh scrape job from Popbill EasyFinBank and return recent incoming deposits (TradeType = "I").
 * Polls getJobState up to ~15 seconds for completion.
 */
async function fetchRecentIncomingDeposits({ daysBack = 1 } = {}) {
  const { svc, cfg } = getEasyFinBankService();
  const sDate = formatKstYyyymmdd(-Math.max(0, daysBack));
  const eDate = formatKstYyyymmdd(0);

  // 1. Request collection job
  const jobID = await new Promise((resolve, reject) => {
    svc.requestJob(
      cfg.corpNum,
      cfg.bankCode,
      cfg.accountNumber,
      sDate,
      eDate,
      (id) => resolve(id),
      (err) => reject(new Error(`[Popbill requestJob ${err?.code || ""}] ${err?.message || err}`))
    );
  });

  // 2. Poll job state until jobState === 3 (completed)
  let state = null;
  for (let i = 0; i < 12; i++) {
    await sleep(i === 0 ? 1200 : 1300);
    state = await new Promise((resolve, reject) => {
      svc.getJobState(
        cfg.corpNum,
        jobID,
        (res) => resolve(res),
        (err) => reject(new Error(`[Popbill getJobState ${err?.code || ""}] ${err?.message || err}`))
      );
    });
    if (Number(state?.jobState) === 3) break;
  }

  if (!state || Number(state.jobState) !== 3) {
    throw new Error("은행 거래내역 수집이 지연되고 있습니다. 10초 후 다시 확인해 주세요.");
  }
  if (Number(state.errorCode) !== 1) {
    throw new Error(`[Popbill Bank Error ${state.errorCode}] ${state.errorReason || "계좌 수집 오류"}`);
  }

  // 3. Search incoming deposits only ("I")
  const searchRes = await new Promise((resolve, reject) => {
    svc.search(
      cfg.corpNum,
      jobID,
      ["I"],
      "",
      1,
      100,
      "D",
      (res) => resolve(res),
      (err) => reject(new Error(`[Popbill search ${err?.code || ""}] ${err?.message || err}`))
    );
  });

  const rawList = Array.isArray(searchRes?.list) ? searchRes.list : [];
  return rawList.map((tx) => {
    const amount = Number(String(tx.accIn || "0").replace(/[^0-9]/g, "")) || 0;
    const remarksRaw = [tx.remark1, tx.remark2, tx.remark3, tx.remark4].filter(Boolean).join(" ");
    return {
      tid: String(tx.tid || ""),
      trdate: String(tx.trdate || ""),
      trdt: String(tx.trdt || ""),
      amount,
      remarksRaw,
      remarksNorm: normalizeMatchText(remarksRaw),
    };
  });
}

module.exports = {
  getPopbillBankConfig,
  fetchRecentIncomingDeposits,
  normalizeMatchText,
};
