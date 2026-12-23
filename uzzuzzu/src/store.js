// 저장소 · 백업 · CSV
//
// 원칙
//  - 저장된 데이터를 읽지 못하면 "빈 값으로 덮어쓰지 않는다". 원본을 따로 보관하고 화면에 알린다.
//  - 저장이 실패하면 조용히 넘어가지 않고 true/false 로 알려준다.

import { cleanPhotos } from "./company.js";

export const APP_ID = "uzzuzzu";
export const BACKUP_VERSION = 2;

export const DATA_KEYS = [
  { name: "sites", label: "현장", kind: "array" },
  { name: "sitePhotos", label: "업체 사진", kind: "object" },
  { name: "workUnits", label: "공수 기록", kind: "object" },
  { name: "offDays", label: "휴무 기록", kind: "object" },
  { name: "expenses", label: "경비 기록", kind: "object" },
  { name: "workers", label: "팀원", kind: "array" },
  { name: "teamWork", label: "팀원 공수", kind: "object" },
  { name: "dailyReports", label: "작업일보", kind: "object" },
  { name: "taxSettings", label: "세금 설정", kind: "object" },
];

const fullKey = (name) => `uzzuzzu:${name}`;
const META_LAST_BACKUP = "uzzuzzu:meta:lastBackup";
const META_SNOOZE = "uzzuzzu:meta:backupSnooze";
const PRE_RESTORE = "uzzuzzu:preRestore";

const isPlainObject = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const kindOk = (v, kind) => (kind === "array" ? Array.isArray(v) : isPlainObject(v));
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

// ---------- 읽기 ----------
export function loadAll() {
  const data = {};
  const issues = [];
  for (const k of DATA_KEYS) {
    let raw = null;
    try {
      raw = localStorage.getItem(fullKey(k.name));
    } catch {
      issues.push({ name: k.name, label: k.label, raw: null, reason: "브라우저 저장소를 읽을 수 없어요" });
      continue;
    }
    if (raw === null || raw === "") continue;
    try {
      const v = JSON.parse(raw);
      if (!kindOk(v, k.kind)) throw new Error("저장된 형식이 달라요");
      data[k.name] = v;
    } catch (e) {
      issues.push({ name: k.name, label: k.label, raw, reason: String(e && e.message ? e.message : e) });
      // 원본을 한 번만 따로 보관 (이미 있으면 덮어쓰지 않는다)
      try {
        const bk = `uzzuzzu:corrupt:${k.name}`;
        if (localStorage.getItem(bk) === null) localStorage.setItem(bk, raw);
      } catch {
        /* 보관 실패해도 화면의 원본 내려받기는 가능 */
      }
    }
  }
  return { data, issues };
}

// ---------- 쓰기 ----------
export function saveKey(name, value) {
  try {
    localStorage.setItem(fullKey(name), JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export async function requestPersist() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      if (await navigator.storage.persisted()) return true;
      return await navigator.storage.persist();
    }
  } catch {
    /* 지원하지 않는 브라우저 */
  }
  return false;
}

// ---------- 메타 (마지막 백업 시각, 알림 미루기) ----------
const readNum = (k) => {
  try {
    const v = Number(localStorage.getItem(k));
    return Number.isFinite(v) && v > 0 ? v : 0;
  } catch {
    return 0;
  }
};
const writeNum = (k, v) => {
  try {
    localStorage.setItem(k, String(v));
  } catch {
    /* ignore */
  }
};
export const getLastBackup = () => readNum(META_LAST_BACKUP);
export const markBackupDone = () => writeNum(META_LAST_BACKUP, Date.now());
export const getSnoozeUntil = () => readNum(META_SNOOZE);
export const snoozeBackupReminder = (days = 7) => writeNum(META_SNOOZE, Date.now() + days * 86400000);

export function savePreRestoreSnapshot(text) {
  try {
    localStorage.setItem(PRE_RESTORE, text);
    return true;
  } catch {
    return false;
  }
}
export const getPreRestoreSnapshot = () => {
  try {
    return localStorage.getItem(PRE_RESTORE);
  } catch {
    return null;
  }
};

// ---------- 백업 ----------
export function buildBackup(data) {
  const out = {};
  for (const k of DATA_KEYS) {
    // 사진을 뺀 보관본은 항목 자체를 넣지 않는다 (복원할 때 "사진 모두 삭제"로 읽히지 않게)
    if (k.name === "sitePhotos" && data[k.name] === undefined) continue;
    out[k.name] = data[k.name] ?? (k.kind === "array" ? [] : {});
  }
  return JSON.stringify({
    app: APP_ID,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    data: out,
  });
}

export const backupFileName = (d = new Date()) => {
  const p = (n) => String(n).padStart(2, "0");
  return `uzzuzzu-backup-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}.json`;
};

// 불러올 파일 검사. 문제 있는 항목은 빼고, 몇 건 뺐는지 알려준다.
export function parseBackup(text) {
  let obj;
  try {
    obj = JSON.parse(text);
  } catch {
    return { ok: false, error: "파일을 읽을 수 없어요. 우쭈쭈 백업 파일(.json)이 맞는지 확인해 주세요." };
  }
  if (!isPlainObject(obj) || obj.app !== APP_ID || !isPlainObject(obj.data)) {
    return { ok: false, error: "우쭈쭈 백업 파일이 아니에요." };
  }
  if (Number(obj.version) > BACKUP_VERSION) {
    return { ok: false, error: "더 새로운 버전에서 만든 백업 파일이에요. 앱을 업데이트한 뒤 다시 시도해 주세요." };
  }

  const data = {};
  let dropped = 0;
  for (const k of DATA_KEYS) {
    const v = obj.data[k.name];
    if (v === undefined || v === null) {
      data[k.name] = k.kind === "array" ? [] : {};
      continue;
    }
    if (!kindOk(v, k.kind)) {
      return { ok: false, error: `'${k.label}' 데이터 형식이 올바르지 않아요.` };
    }
    data[k.name] = v;
  }

  // 항목별 검사: 이상한 항목은 제외
  const sites = data.sites.filter((s) => {
    const good = isPlainObject(s) && typeof s.id === "string" && typeof s.name === "string" && Number.isFinite(Number(s.rate));
    if (!good) dropped++;
    return good;
  });
  const siteIds = new Set(sites.map((s) => s.id));
  data.sites = sites.map((s) => {
    const c = { ...s };
    for (const f of ["company", "bizNo"]) if (c[f] !== undefined && typeof c[f] !== "string") delete c[f];
    return c;
  });
  // 사진 항목이 없는 백업(v1.11 이전)은 null: 복원해도 지금 사진을 그대로 둔다
  if (obj.data.sitePhotos === undefined || obj.data.sitePhotos === null) data.sitePhotos = null;
  else {
    const cleaned = cleanPhotos(data.sitePhotos, siteIds);
    data.sitePhotos = cleaned.photos;
    dropped += cleaned.dropped;
  }

  const cleanMap = (m, valid) => {
    const out = {};
    for (const [key, val] of Object.entries(m)) {
      if (DATE_KEY.test(key) && valid(val)) out[key] = val;
      else dropped++;
    }
    return out;
  };
  const goodEntry = (e) =>
    isPlainObject(e) && typeof e.siteId === "string" && typeof e.value === "number" && e.value > 0 && siteIds.has(e.siteId);
  data.workUnits = cleanMap(data.workUnits, goodEntry);
  // 하루에 현장이 여러 곳인 기록(more)에서 이상한 항목은 뺀다
  for (const [k, e] of Object.entries(data.workUnits)) {
    if (e.more === undefined) continue;
    if (!Array.isArray(e.more)) {
      delete e.more;
      dropped++;
      continue;
    }
    const good = e.more.filter(goodEntry);
    dropped += e.more.length - good.length;
    if (good.length) data.workUnits[k] = { ...e, more: good };
    else {
      const { more, ...rest } = e;
      data.workUnits[k] = rest;
    }
  }
  data.offDays = cleanMap(data.offDays, (e) => isPlainObject(e) && typeof e.type === "string");
  data.expenses = cleanMap(data.expenses, (l) => Array.isArray(l));
  for (const key of Object.keys(data.expenses)) {
    data.expenses[key] = data.expenses[key].filter((x) => {
      const good = isPlainObject(x) && typeof x.id === "string" && typeof x.amount === "number" && x.amount > 0;
      if (!good) dropped++;
      return good;
    });
    if (data.expenses[key].length === 0) delete data.expenses[key];
  }
  data.workers = data.workers.filter((w) => {
    const good = isPlainObject(w) && typeof w.id === "string" && typeof w.name === "string";
    if (!good) dropped++;
    return good;
  });
  data.teamWork = cleanMap(data.teamWork, (m) => isPlainObject(m));
  data.dailyReports = cleanMap(data.dailyReports, (r) => isPlainObject(r));

  return { ok: true, data, dropped, counts: countData(data), exportedAt: obj.exportedAt || null };
}

export function countData(data) {
  let expenseCount = 0;
  for (const l of Object.values(data.expenses || {})) expenseCount += Array.isArray(l) ? l.length : 0;
  return {
    sites: (data.sites || []).length,
    workDays: Object.keys(data.workUnits || {}).length,
    offDays: Object.keys(data.offDays || {}).length,
    expenses: expenseCount,
    workers: (data.workers || []).length,
    teamWorkDays: Object.keys(data.teamWork || {}).length,
    reports: Object.keys(data.dailyReports || {}).length,
  };
}

// ---------- 파일 내려받기 / 공유 ----------
export function downloadFile(filename, text, mime = "application/json") {
  const blob = new Blob([text], { type: `${mime};charset=utf-8` });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

export function canShareFiles() {
  try {
    const f = new File(["x"], "a.json", { type: "application/json" });
    return !!(navigator.canShare && navigator.canShare({ files: [f] }));
  } catch {
    return false;
  }
}

export async function shareFile(filename, text, mime = "application/json") {
  const file = new File([text], filename, { type: mime });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    await navigator.share({ files: [file], title: filename });
    return true;
  }
  return false;
}

// ---------- CSV (엑셀에서 한글이 깨지지 않게 BOM 포함) ----------
const csvCell = (v) => {
  if (v === null || v === undefined) return "";
  let s = String(v);
  // 엑셀 수식으로 실행되는 것을 막는다 (숫자는 그대로 둔다)
  if (typeof v === "string" && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const toCsv = (rows) => "﻿" + rows.map((r) => r.map(csvCell).join(",")).join("\r\n") + "\r\n";

const WD = ["일", "월", "화", "수", "목", "금", "토"];
const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

// 공수 내역: 하루 한 줄
export function workCsv(yearSummary) {
  // 수금 체크를 한 번이라도 쓴 경우에만 '수금' 열을 넣는다
  const tracking = yearSummary.months.some(({ summary }) => summary.entries.some((e) => e.paid));
  const head = ["날짜", "요일", "현장", "공수", "일당", "기본 지급액", "야근시간", "야근 수당", "하루 지급액"];
  const rows = [tracking ? [...head, "수금"] : head];
  let units = 0;
  let base = 0;
  let ot = 0;
  let pay = 0;
  for (const { summary } of yearSummary.months) {
    for (const e of summary.entries) {
      const row = [ymd(e.date), WD[e.date.getDay()], e.site.name, e.value, e.rate, e.basePay, e.otHours || "", e.otPay || 0, e.pay];
      rows.push(tracking ? [...row, e.paid ? "수금" : "미수"] : row);
      units += Math.round(e.value * 100);
      base += e.basePay;
      ot += e.otPay;
      pay += e.pay;
    }
  }
  const total = ["합계", "", "", units / 100, "", base, "", ot, pay];
  rows.push(tracking ? [...total, ""] : total);
  return toCsv(rows);
}

// 월·현장별 정산: 세금은 월·현장별 지급액에 3.3%를 적용한 예상치
export function settlementCsv(yearSummary) {
  const rows = [["월", "현장", "근무일수", "공수", "야근시간", "지급액", "세금(예상)", "예상 실수령", "경비"]];
  for (const { month, summary } of yearSummary.months) {
    for (const p of summary.perSite) {
      rows.push([`${month + 1}월`, p.site.name, p.workDays, p.totalUnits, p.otHours || "", p.gross, p.tax, p.net, p.expenses]);
    }
  }
  const t = yearSummary.totals;
  rows.push(["연간 합계", "", t.workDays, t.totalUnits, t.otHours || "", t.gross, t.tax, t.net, t.expenses]);
  return toCsv(rows);
}

// 경비 내역
export function expenseCsv(yearSummary, typeLabel, siteName) {
  const rows = [["날짜", "현장", "분류", "금액", "메모"]];
  let total = 0;
  for (const { summary } of yearSummary.months) {
    for (const x of summary.expEntries) {
      rows.push([ymd(x.date), x.siteId ? siteName(x.siteId) : "미지정", typeLabel(x), x.amount, x.memo || ""]);
      total += x.amount;
    }
  }
  rows.push(["경비 합계", "", "", total, ""]);
  let income = 0;
  for (const { summary } of yearSummary.months) {
    for (const x of summary.incomeEntries || []) {
      rows.push([ymd(x.date), x.siteId ? siteName(x.siteId) : "미지정", "추가수입", x.amount, x.otherLabel || x.memo || ""]);
      income += x.amount;
    }
  }
  if (income > 0) rows.push(["추가수입 합계", "", "", income, ""]);
  return toCsv(rows);
}
