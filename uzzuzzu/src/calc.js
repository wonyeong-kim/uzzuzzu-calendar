// 금액 계산 모듈
//
// 규칙
//  - 금액은 전부 "원 단위 정수"로만 계산한다. (소수점 오차가 생기는 부동소수 곱셈을 쓰지 않는다)
//  - 공수는 1/100 단위 정수(centi)로 바꿔서 곱한다.  예) 1.1공수 → 110
//  - 세금은 3.3% = 33/1000 이고, 원 미만은 반올림(0.5 이상 올림)한다.
//  - 세금·실수령은 "현장(지급처)별 월 지급액"에 대해 계산하고, 전체 합계는 현장별 값을 더한다.
//    그래서 화면의 현장별 숫자를 더하면 항상 전체 숫자와 정확히 같다.

export const TAX_PERMILLE = 33; // 3.3%

export const toCenti = (v) => Math.round(Number(v) * 100);
const toInt = (v) => Math.round(Number(v) || 0);

// 나누고 반올림 (0.5 이상 올림). 음수는 쓰지 않는다.
const divRound = (a, b) => Math.floor((a * 2 + b) / (b * 2));
// 나누고 버림 (원 미만 절사)
const divFloor = (a, b) => Math.floor(a / b);

// 야근 시간(시간 단위, 0.5 간격) × 시간당 단가 → 원
export const otPayOf = (hours, otRate) => {
  const minutes = Math.round((Number(hours) || 0) * 60);
  if (minutes <= 0) return 0;
  return divRound(minutes * toInt(otRate), 60);
};

// 하루 지급액 = 공수 × 일당 + 야근수당
export const dayPay = (value, rate, otHours = 0, otRate = 0) => {
  const base = divRound(toCenti(value) * toInt(rate), 100);
  const ot = otPayOf(otHours, otRate);
  return { base, ot, gross: base + ot };
};

// 3.3% 세금 (원 미만 반올림) — 기본 규칙
export const taxOf = (gross) => divRound(toInt(gross) * TAX_PERMILLE, 1000);

// ---------------- 세금 종류 / 세율 설정 ----------------
// 세율 기준 (확인한 값): 일용근로소득은 (일급 − 15만원) × 6% × (1 − 55%) = (일급 − 15만원) × 2.7%,
// 지방소득세는 소득세의 10%, 소득세가 1,000원 미만이면 소액부징수로 0원.
// 4대보험(근로자 부담, 2026년): 국민연금 4.75%, 건강보험 3.595%, 장기요양 = 건강보험료 × 13.14%, 고용보험 0.9%.
// 세율은 해마다 바뀌므로 화면에서 고칠 수 있게 하고, 결과는 모두 "예상"으로만 쓴다.
export const TAX_TYPES = [
  { id: "free", label: "프리랜서 3.3%", short: "3.3%" },
  { id: "daily", label: "일용직 (일당 15만원 공제)", short: "일용직" },
  { id: "ins4", label: "4대보험", short: "4대보험" },
  { id: "custom", label: "직접 입력 %", short: "직접" },
  { id: "none", label: "공제 없음", short: "없음" },
];

export const DEFAULT_TAX_SETTINGS = {
  freePct: 3.3,
  dailyDeduct: 150000,
  dailyPct: 2.7,
  localPct: 10,
  minTax: 1000,
  pensionPct: 4.75,
  healthPct: 3.595,
  carePct: 13.14,
  employPct: 0.9,
};

const ppm = (pct) => Math.round(Number(pct) * 10000); // % → 백만분율 (정수)

export const normalizeTaxSettings = (t) => {
  const out = { ...DEFAULT_TAX_SETTINGS };
  if (t && typeof t === "object") {
    for (const k of Object.keys(DEFAULT_TAX_SETTINGS)) {
      const v = Number(t[k]);
      if (t[k] !== "" && t[k] !== null && t[k] !== undefined && Number.isFinite(v) && v >= 0) out[k] = v;
    }
  }
  return out;
};

// 일용직: 하루(현장별) 일급마다 따로 계산해서 더한다
export const dailyTaxOf = (dayGross, settings) => {
  const t = normalizeTaxSettings(settings);
  const base = toInt(dayGross) - toInt(t.dailyDeduct);
  if (base <= 0) return 0;
  const income = divFloor(base * ppm(t.dailyPct), 1000000);
  if (income < toInt(t.minTax)) return 0;
  const local = divFloor(income * ppm(t.localPct), 1000000);
  return income + local;
};

// 4대보험 4종 합계 (월 지급액 기준)
export const insuranceOf = (gross, settings) => {
  const t = normalizeTaxSettings(settings);
  const g = toInt(gross);
  const pension = divRound(g * ppm(t.pensionPct), 1000000);
  const health = divRound(g * ppm(t.healthPct), 1000000);
  const care = divRound(health * Math.round(Number(t.carePct) * 100), 10000);
  const employ = divRound(g * ppm(t.employPct), 1000000);
  return { pension, health, care, employ, total: pension + health + care + employ };
};

// 현장의 세금 종류에 따라 공제액 계산. dayGrosses = 그 현장의 하루 지급액들
export const taxForSite = (site, dayGrosses, settings) => {
  const type = (site && site.taxType) || "free";
  const t = normalizeTaxSettings(settings);
  const list = (dayGrosses || []).map(toInt);
  const total = list.reduce((a, b) => a + b, 0);
  if (type === "none") return 0;
  if (type === "daily") return list.reduce((a, g) => a + dailyTaxOf(g, t), 0);
  if (type === "ins4") return insuranceOf(total, t).total;
  if (type === "custom") return divRound(total * ppm(Number(site.taxPct) || 0), 1000000);
  return divRound(total * ppm(t.freePct), 1000000);
};

export const parseKey = (k) => {
  const [y, m, d] = String(k).split("-").map(Number);
  return new Date(y, m - 1, d);
};

// 한 달 집계. month 는 0~11.
export function computeMonth({
  year,
  month,
  sites,
  workUnits,
  offDays,
  expenses,
  expenseTypeIds = [],
  offTypeIds = [],
  taxSettings,
}) {
  const settings = normalizeTaxSettings(taxSettings);
  const siteById = {};
  for (const s of sites) siteById[s.id] = s;

  const perSiteMap = {};
  for (const s of sites) {
    perSiteMap[s.id] = {
      site: s,
      workDays: 0,
      unitsCenti: 0,
      totalUnits: 0,
      otMinutes: 0,
      otHours: 0,
      baseGross: 0,
      otPay: 0,
      gross: 0,
      tax: 0,
      net: 0,
      expenses: 0,
      income: 0,
      dayGross: {}, // 날짜 → 그날 지급액 (일용직 세금은 날마다 계산)
      unpaidDayGross: {},
      paidGross: 0,
      unpaidGross: 0,
      unpaidTax: 0,
      unpaidNet: 0,
    };
  }

  const inMonth = (d) => d.getFullYear() === year && d.getMonth() === month;

  const entries = [];
  for (const [k, day] of Object.entries(workUnits || {})) {
    if (!day || typeof day !== "object") continue;
    const d = parseKey(k);
    if (!inMonth(d)) continue;
    // 하루에 현장이 여러 곳이면 첫 기록 + more 목록
    const list = [day, ...(Array.isArray(day.more) ? day.more : [])];
    list.forEach((e, idx) => {
      if (!e || typeof e.value !== "number" || !(e.value > 0)) return;
      const site = siteById[e.siteId];
      if (!site) return;
      const otHours = Number(e.otHours) > 0 ? Number(e.otHours) : 0;
      // 그날만 단가를 따로 정한 경우(e.rate) 우선, 없으면 현장 단가
      const rate = Number(e.rate) > 0 ? Math.round(Number(e.rate)) : site.rate;
      const p = dayPay(e.value, rate, otHours, site.otRate);
      const paid = e.paid === true;
      const ps = perSiteMap[site.id];
      ps.workDays += 1;
      ps.unitsCenti += toCenti(e.value);
      ps.otMinutes += Math.round(otHours * 60);
      ps.baseGross += p.base;
      ps.otPay += p.ot;
      ps.gross += p.gross;
      ps.dayGross[k] = (ps.dayGross[k] || 0) + p.gross;
      if (paid) ps.paidGross += p.gross;
      else {
        ps.unpaidGross += p.gross;
        ps.unpaidDayGross[k] = (ps.unpaidDayGross[k] || 0) + p.gross;
      }
      entries.push({
        key: k,
        idx,
        date: d,
        value: e.value,
        rate,
        site,
        otHours,
        otPay: p.ot,
        basePay: p.base,
        pay: p.gross,
        paid,
      });
    });
  }

  const expensesByType = {};
  for (const id of expenseTypeIds) expensesByType[id] = 0;
  const expEntries = [];
  let totalExpenses = 0;
  let unsitedExpenses = 0;
  let totalIncome = 0;
  let unsitedIncome = 0;
  const incomeEntries = [];
  for (const [k, list] of Object.entries(expenses || {})) {
    if (!Array.isArray(list)) continue;
    const d = parseKey(k);
    if (!inMonth(d)) continue;
    for (let item of list) {
      if (!item || typeof item.amount !== "number" || !(item.amount > 0)) continue;
      const amount = toInt(item.amount);
      // 식대를 회사에서 받는 현장: 식대 기록을 경비가 아니라 추가 수입으로 본다 (세금 없음)
      const mealSite = item.siteId ? siteById[item.siteId] : null;
      if (typeof item.id === "string" && item.id.startsWith("wk-meal-") && mealSite && mealSite.mealIncome !== false) {
        item = { ...item, income: true, otherLabel: item.otherLabel || "식대" };
      }
      if (item.income === true) {
        // 추가 수입: 경비가 아니라 수입으로 더한다 (세금 계산에는 넣지 않는다)
        totalIncome += amount;
        if (item.siteId && perSiteMap[item.siteId]) perSiteMap[item.siteId].income += amount;
        else unsitedIncome += amount;
        incomeEntries.push({ key: k, date: d, ...item, amount });
        continue;
      }
      totalExpenses += amount;
      expensesByType[item.type] = (expensesByType[item.type] || 0) + amount;
      if (item.siteId && perSiteMap[item.siteId]) {
        perSiteMap[item.siteId].expenses += amount;
      } else {
        unsitedExpenses += amount;
      }
      expEntries.push({ key: k, date: d, ...item, amount });
    }
  }
  expEntries.sort((a, b) => a.date - b.date);
  incomeEntries.sort((a, b) => a.date - b.date);

  const offEntries = [];
  const offByType = {};
  for (const id of offTypeIds) offByType[id] = 0;
  let totalOffDays = 0;
  for (const [k, e] of Object.entries(offDays || {})) {
    if (!e || !e.type) continue;
    const d = parseKey(k);
    if (!inMonth(d)) continue;
    totalOffDays += 1;
    offByType[e.type] = (offByType[e.type] || 0) + 1;
    offEntries.push({ key: k, date: d, ...e });
  }
  offEntries.sort((a, b) => a.date - b.date);

  entries.sort((a, b) => a.date - b.date);

  let totalDays = 0;
  let totalUnitsCenti = 0;
  let totalOtMinutes = 0;
  let totalOtPay = 0;
  let totalGross = 0;
  let totalTax = 0;
  let totalNet = 0;
  let totalPaidGross = 0;
  let totalUnpaidGross = 0;
  let totalUnpaidNet = 0;
  for (const id in perSiteMap) {
    const p = perSiteMap[id];
    p.taxType = p.site.taxType || "free";
    p.tax = taxForSite(p.site, Object.values(p.dayGross), settings);
    p.net = p.gross - p.tax;
    // 아직 못 받은 돈(예상): 못 받은 날만 따로 세금을 계산해서 뺀다
    p.unpaidTax = Math.min(p.tax, taxForSite(p.site, Object.values(p.unpaidDayGross), settings));
    p.unpaidNet = p.unpaidGross - p.unpaidTax;
    totalPaidGross += p.paidGross;
    totalUnpaidGross += p.unpaidGross;
    totalUnpaidNet += p.unpaidNet;
    p.totalUnits = p.unitsCenti / 100;
    p.otHours = p.otMinutes / 60;
    totalDays += p.workDays;
    totalUnitsCenti += p.unitsCenti;
    totalOtMinutes += p.otMinutes;
    totalOtPay += p.otPay;
    totalGross += p.gross;
    totalTax += p.tax;
    totalNet += p.net;
  }
  const finalProfit = totalNet + totalIncome - totalExpenses;

  const perSite = Object.values(perSiteMap)
    .filter((p) => p.workDays > 0 || p.expenses > 0 || p.income > 0)
    .sort((a, b) => b.gross - a.gross);

  return {
    perSite,
    entries,
    totalDays,
    totalUnits: totalUnitsCenti / 100,
    totalOtHours: totalOtMinutes / 60,
    totalOtPay,
    totalGross,
    totalTax,
    totalNet,
    totalExpenses,
    unsitedExpenses,
    totalIncome,
    unsitedIncome,
    incomeEntries,
    totalPaidGross,
    totalUnpaidGross,
    totalUnpaidNet,
    finalProfit,
    expensesByType,
    expEntries,
    offEntries,
    totalOffDays,
    offByType,
  };
}

// 연간 집계: 12개월을 각각 계산해서 더한다 (세금도 월 단위로 계산한 값의 합)
export function computeYear(args) {
  const months = [];
  const sum = {
    workDays: 0,
    unitsCenti: 0,
    otMinutes: 0,
    gross: 0,
    tax: 0,
    net: 0,
    expenses: 0,
    income: 0,
    unpaidNet: 0,
    finalProfit: 0,
    offDays: 0,
  };
  for (let m = 0; m < 12; m++) {
    const s = computeMonth({ ...args, month: m });
    months.push({ month: m, summary: s });
    sum.workDays += s.totalDays;
    sum.unitsCenti += Math.round(s.totalUnits * 100);
    sum.otMinutes += Math.round(s.totalOtHours * 60);
    sum.gross += s.totalGross;
    sum.tax += s.totalTax;
    sum.net += s.totalNet;
    sum.expenses += s.totalExpenses;
    sum.income += s.totalIncome;
    sum.unpaidNet += s.totalUnpaidNet;
    sum.finalProfit += s.finalProfit;
    sum.offDays += s.totalOffDays;
  }
  return {
    year: args.year,
    months,
    totals: {
      ...sum,
      totalUnits: sum.unitsCenti / 100,
      otHours: sum.otMinutes / 60,
    },
  };
}
