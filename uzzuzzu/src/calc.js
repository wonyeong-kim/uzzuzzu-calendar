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

// 3.3% 세금 (원 미만 반올림)
export const taxOf = (gross) => divRound(toInt(gross) * TAX_PERMILLE, 1000);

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
}) {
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
    };
  }

  const inMonth = (d) => d.getFullYear() === year && d.getMonth() === month;

  const entries = [];
  for (const [k, e] of Object.entries(workUnits || {})) {
    if (!e || typeof e.value !== "number" || !(e.value > 0)) continue;
    const d = parseKey(k);
    if (!inMonth(d)) continue;
    const site = siteById[e.siteId];
    if (!site) continue;
    const otHours = Number(e.otHours) > 0 ? Number(e.otHours) : 0;
    const p = dayPay(e.value, site.rate, otHours, site.otRate);
    const ps = perSiteMap[site.id];
    ps.workDays += 1;
    ps.unitsCenti += toCenti(e.value);
    ps.otMinutes += Math.round(otHours * 60);
    ps.baseGross += p.base;
    ps.otPay += p.ot;
    ps.gross += p.gross;
    entries.push({
      key: k,
      date: d,
      value: e.value,
      site,
      otHours,
      otPay: p.ot,
      basePay: p.base,
      pay: p.gross,
    });
  }

  const expensesByType = {};
  for (const id of expenseTypeIds) expensesByType[id] = 0;
  const expEntries = [];
  let totalExpenses = 0;
  let unsitedExpenses = 0;
  for (const [k, list] of Object.entries(expenses || {})) {
    if (!Array.isArray(list)) continue;
    const d = parseKey(k);
    if (!inMonth(d)) continue;
    for (const item of list) {
      if (!item || typeof item.amount !== "number" || !(item.amount > 0)) continue;
      const amount = toInt(item.amount);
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
  for (const id in perSiteMap) {
    const p = perSiteMap[id];
    p.tax = taxOf(p.gross);
    p.net = p.gross - p.tax;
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
  const finalProfit = totalNet - totalExpenses;

  const perSite = Object.values(perSiteMap)
    .filter((p) => p.workDays > 0 || p.expenses > 0)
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
