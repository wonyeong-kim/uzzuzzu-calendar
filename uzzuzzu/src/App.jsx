import { useState, useEffect, useMemo, useRef } from "react";
import {
  ChevronLeft,
  ChevronRight,
  X,
  Trash2,
  Calendar as CalendarIcon,
  Building2,
  Plus,
  Pencil,
  ArrowLeft,
  Briefcase,
  Coffee,
  Wallet,
  BarChart3,
  ListChecks,
  Receipt,
  Users,
  ClipboardList,
  Copy,
  Check,
  Database,
  Download,
  Upload,
  AlertTriangle,
  FileSpreadsheet,
  Share2,
  RotateCcw,
  Camera,
  Image as ImageIcon,
} from "lucide-react";
import {
  computeMonth,
  computeYear,
  dayPay,
  taxForSite,
  normalizeTaxSettings,
  insuranceOf,
  TAX_TYPES,
  DEFAULT_TAX_SETTINGS,
} from "./calc.js";
import {
  loadAll,
  saveKey,
  requestPersist,
  buildBackup,
  backupFileName,
  parseBackup,
  countData,
  downloadFile,
  canShareFiles,
  shareFile,
  workCsv,
  settlementCsv,
  expenseCsv,
  getLastBackup,
  markBackupDone,
  getSnoozeUntil,
  snoozeBackupReminder,
  savePreRestoreSnapshot,
  getPreRestoreSnapshot,
} from "./store.js";
import { PHOTO_KINDS, bizDigits, formatBizNo, isValidBizNo, shrinkPhoto } from "./company.js";

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];
const QUICK_VALUES = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

// 야근 시간 선택지 (시간 단위)
const OT_OPTIONS = [0.5, 1, 2, 2.5, 3];
const fmtOt = (h) => {
  if (!h) return "";
  const hours = Math.floor(h);
  const mins = Math.round((h - hours) * 60);
  if (hours === 0) return `${mins}분`;
  if (mins === 0) return `${hours}시간`;
  return `${hours}시간 ${mins}분`;
};
// 공수 입력창에서 같이 기록하는 식대/추가경비는 이 id로 저장해서 날짜별로 덮어쓴다
const wkMealId = (k) => `wk-meal-${k}`;
const wkExtraId = (k, i) => `wk-extra-${k}-${i}`;
const wkIncomeId = (k, i) => `wk-income-${k}-${i}`;
const isWkIncome = (id, k) => id.startsWith(`wk-income-${k}-`);
const isWkExtra = (id, k) => id === `wk-extra-${k}` || id.startsWith(`wk-extra-${k}-`);
const EXTRA_SUGGEST = ["주유비", "택시비", "톨비", "주차비", "물품구입", "잡비"];
const EMPTY_EXTRA = () => [{ label: "", amount: "" }];

// 공수별 색: 0.5 초록, 1 파랑, 1.5 주황, 2 빨강, 그 밖은 보라
const unitColor = (v) =>
  v === 0.5 ? "#1f9d74" : v === 1 ? "#2f80d1" : v === 1.5 ? "#e08a12" : v === 2 ? "#d8264d" : "#8b3fd9";

const PALETTE = [
  "#2563eb",
  "#e5352b",
  "#16a34a",
  "#f59e0b",
  "#8b3fd9",
  "#0ea5b7",
  "#ec4899",
  "#475569",
];

// 휴무 카테고리
const OFFDAY_TYPES = [
  { id: "holiday", label: "휴일", color: "#3b5998", short: "휴" },
  { id: "company_off", label: "회사휴무", color: "#6b4c7a", short: "회" },
  { id: "hospital", label: "병원", color: "#c53030", short: "병" },
  { id: "personal", label: "개인업무", color: "#c69a1f", short: "개" },
  { id: "other", label: "기타", color: "#8c8070", short: "기" },
];

// 경비 분류
const EXPENSE_TYPES = [
  { id: "transport", label: "교통비", icon: "🚗" },
  { id: "meal", label: "식대", icon: "🍱" },
  { id: "material", label: "자재비", icon: "🔧" },
  { id: "gear", label: "장비·작업복", icon: "👷" },
  { id: "other", label: "기타", icon: "📝" },
];

const C = {
  bg: "#f8f9fb",
  surface: "#f5f6f8",
  card: "#ffffff",
  ink: "#111827",
  inkSoft: "#374151",
  muted: "#586172",
  border: "#dde1e8",
  borderSoft: "#eceff3",
  gridLine: "#dde2ea",
  gridHead: "#f2f4f8",
  gridEmpty: "#fafbfc",
  accent: "#2563eb",
  accentSoft: "#e5eefe",
  accentDark: "#1747b3",
  green: "#16a34a",
  greenSoft: "#dcf5e5",
  orange: "#f08a00",
  orangeSoft: "#fff0d9",
  sun: "#e5352b",
  sat: "#2563eb",
};

const FONT_DISPLAY = "'Noto Sans KR', 'Pretendard', -apple-system, sans-serif";
const FONT_BODY = "'Noto Sans KR', 'Pretendard', -apple-system, sans-serif";

const pad = (n) => String(n).padStart(2, "0");
const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parseKey = (k) => {
  const [y, m, d] = k.split("-").map(Number);
  return new Date(y, m - 1, d);
};
const isSameDay = (a, b) => dateKey(a) === dateKey(b);
const won = (n) => Math.round(n).toLocaleString("ko-KR");
const fmtUnits = (n) =>
  Number.isInteger(n) ? String(n) : n.toFixed(2).replace(/0+$/, "").replace(/\.$/, "");
const genId = (prefix = "s") =>
  `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
const suggestAbbr = (name) => {
  if (!name) return "";
  const cleaned = name.replace(/\s+/g, "");
  return cleaned.slice(0, 2);
};

const tint = (hex, alpha) => {
  const h = hex.replace("#", "");
  const r = parseInt(h.slice(0, 2), 16);
  const g = parseInt(h.slice(2, 4), 16);
  const b = parseInt(h.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export default function App() {
  const today = new Date();
  const [cursor, setCursor] = useState(new Date(today.getFullYear(), today.getMonth(), 1));
  const [sites, setSites] = useState([]);
  const [sitePhotos, setSitePhotos] = useState({}); // { siteId: {face, card} } 업체 담당자 사진·명함
  const [workUnits, setWorkUnits] = useState({}); // { dateKey: {siteId, value} }
  const [offDays, setOffDays] = useState({}); // { dateKey: {type, memo} }
  const [expenses, setExpenses] = useState({}); // { dateKey: [{id, type, amount, memo, siteId|null}] }

  // ===== Team management (팀장 기능) =====
  const [workers, setWorkers] = useState([]); // [{id, name, role, siteId, rate, active}]
  const [teamWork, setTeamWork] = useState({}); // { dateKey: { workerId: value } }
  const [dailyReports, setDailyReports] = useState({}); // { dateKey: { siteId, content, note } }
  const [showTeamModal, setShowTeamModal] = useState(false);
  const [editingWorker, setEditingWorker] = useState(null); // worker obj or {new:true}
  const [confirmDeleteWorker, setConfirmDeleteWorker] = useState(null);

  // Tab in day modal: "work" | "off" | "expense"
  const [selectedKey, setSelectedKey] = useState(null);
  const [modalTab, setModalTab] = useState("work");

  // Work tab state
  const [draftSiteId, setDraftSiteId] = useState(null);
  const [inputValue, setInputValue] = useState("");
  const [lastUsedSiteId, setLastUsedSiteId] = useState(null);
  const [draftOt, setDraftOt] = useState(0); // 야근 시간 (0 = 없음)
  const [draftRate, setDraftRate] = useState(""); // 그날 단가 (비우면 현장 단가)
  const [draftMeal, setDraftMeal] = useState(""); // 그날 식대
  const [draftExtras, setDraftExtras] = useState(EMPTY_EXTRA); // 그날 추가경비 (여러 건) [{label, amount}]
  const [draftIncomes, setDraftIncomes] = useState(EMPTY_EXTRA); // 그날 추가 수입 (여러 건)
  const [draftPaid, setDraftPaid] = useState(false); // 수금 여부
  const [draftMore, setDraftMore] = useState([]); // 같은 날 다른 현장 [{siteId,value,ot,rate,paid}]
  const [taxSettings, setTaxSettings] = useState(DEFAULT_TAX_SETTINGS);
  const [showStats, setShowStats] = useState(false);
  const [showTax, setShowTax] = useState(false);

  // Off tab state
  const [draftOffType, setDraftOffType] = useState("holiday");
  const [draftOffMemo, setDraftOffMemo] = useState("");

  const [showSitesList, setShowSitesList] = useState(false);
  const [editingSite, setEditingSite] = useState(null);
  const [confirmDeleteSite, setConfirmDeleteSite] = useState(null);

  // Expense editing
  const [editingExpense, setEditingExpense] = useState(null); // {dateKey, expense} or {dateKey, new: true}

  const [loaded, setLoaded] = useState(false);
  const blockedRef = useRef(new Set()); // 읽기 실패로 저장을 막아둔 항목
  const failedRef = useRef(new Set()); // 저장에 실패한 항목
  const [loadIssues, setLoadIssues] = useState([]);
  const [saveFailed, setSaveFailed] = useState(false);
  const [showData, setShowData] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [lastBackup, setLastBackup] = useState(0);
  const [snoozeUntil, setSnoozeUntil] = useState(0);

  // Google Fonts
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@300;400;500;700;900&display=swap";
    document.head.appendChild(link);
    return () => {
      try {
        document.head.removeChild(link);
      } catch {}
    };
  }, []);

  // Load: 읽기에 실패한 항목은 빈 값으로 덮어쓰지 않고(저장 차단) 화면에 알린다
  useEffect(() => {
    const { data, issues } = loadAll();
    if (issues.length) {
      blockedRef.current = new Set(issues.map((i) => i.name));
      setLoadIssues(issues);
    }

    let loadedSites = data.sites || null;
    if (!loadedSites && !blockedRef.current.has("sites")) {
      loadedSites = [
        {
          id: genId(),
          name: "기본 현장",
          abbr: "기본",
          rate: 200000,
          color: PALETTE[0],
        },
      ];
    }

    setSites(loadedSites || []);
    setSitePhotos(data.sitePhotos || {});
    setWorkUnits(data.workUnits || {});
    setOffDays(data.offDays || {});
    setExpenses(data.expenses || {});
    setWorkers(data.workers || []);
    setTeamWork(data.teamWork || {});
    setDailyReports(data.dailyReports || {});
    setTaxSettings(normalizeTaxSettings(data.taxSettings));
    setLastBackup(getLastBackup());
    setSnoozeUntil(getSnoozeUntil());
    setLoaded(true);
    requestPersist();
  }, []);

  // Save: 실패하면 조용히 넘어가지 않고 화면에 경고를 띄운다
  const persist = (name, value) => {
    if (!loaded || blockedRef.current.has(name)) return;
    const ok = saveKey(name, value);
    if (ok) failedRef.current.delete(name);
    else failedRef.current.add(name);
    setSaveFailed(failedRef.current.size > 0);
  };
  useEffect(() => persist("sites", sites), [sites, loaded]);
  useEffect(() => persist("sitePhotos", sitePhotos), [sitePhotos, loaded]);
  useEffect(() => persist("workUnits", workUnits), [workUnits, loaded]);
  useEffect(() => persist("offDays", offDays), [offDays, loaded]);
  useEffect(() => persist("expenses", expenses), [expenses, loaded]);
  useEffect(() => persist("workers", workers), [workers, loaded]);
  useEffect(() => persist("teamWork", teamWork), [teamWork, loaded]);
  useEffect(() => persist("dailyReports", dailyReports), [dailyReports, loaded]);
  useEffect(() => persist("taxSettings", taxSettings), [taxSettings, loaded]);

  // 일괄 변경: 적용 전 상태를 '복원 전' 스냅샷으로 남겨 되돌릴 수 있게 한다
  const applyBulk = (keys, ch) => {
    // 일괄 변경은 사진을 건드리지 않으므로 사진은 빼고 보관한다 (없으면 되돌릴 때 지금 사진 유지)
    savePreRestoreSnapshot(buildBackup({ ...currentData(), sitePhotos: undefined }));
    setWorkUnits((prev) => {
      const next = { ...prev };
      for (const k of keys) {
        if (!next[k]) continue;
        const e = { ...next[k] };
        if (ch.siteId) e.siteId = ch.siteId;
        if (ch.paid === true || ch.paid === false) {
          // 수금 처리: 그날의 모든 현장 기록에 적용
          if (ch.paid) e.paid = true;
          else delete e.paid;
          if (Array.isArray(e.more)) {
            e.more = e.more.map((m) => {
              const mm = { ...m };
              if (ch.paid) mm.paid = true;
              else delete mm.paid;
              return mm;
            });
          }
        }
        if (ch.value > 0) e.value = Math.round(ch.value * 100) / 100;
        if (ch.rate !== null && ch.rate !== undefined) {
          const st = siteById[e.siteId];
          if (ch.rate > 0 && st && ch.rate !== Math.round(Number(st.rate))) e.rate = ch.rate;
          else delete e.rate;
        }
        next[k] = e;
      }
      return next;
    });
    if (ch.siteId) {
      // 그날 공수와 같이 입력한 식대·추가경비도 새 현장으로 옮긴다
      setExpenses((prev) => {
        const next = { ...prev };
        for (const k of keys) {
          if (!next[k]) continue;
          next[k] = next[k].map((x) =>
            x.id === wkMealId(k) || isWkExtra(x.id, k) || isWkIncome(x.id, k) ? { ...x, siteId: ch.siteId } : x
          );
        }
        return next;
      });
    }
  };

  // 백업 알림: 기록이 어느 정도 쌓였고, 백업이 없거나 30일이 지났을 때
  const showReminder =
    loaded &&
    loadIssues.length === 0 &&
    Object.keys(workUnits).length >= 5 &&
    Date.now() > snoozeUntil &&
    (lastBackup === 0 || Date.now() - lastBackup >= 30 * 86400000);

  const currentData = () => ({ sites, sitePhotos, workUnits, offDays, expenses, workers, teamWork, dailyReports, taxSettings });

  // 백업 파일로 복원: 복원 직전 데이터는 따로 보관해 두었다가 되돌릴 수 있게 한다
  const restoreData = (data) => {
    // 사진까지 보관할 공간이 없으면 사진만 빼고라도 기록은 보관한다
    if (!savePreRestoreSnapshot(buildBackup(currentData()))) {
      savePreRestoreSnapshot(buildBackup({ ...currentData(), sitePhotos: undefined }));
    }
    blockedRef.current.clear();
    failedRef.current.clear();
    setSaveFailed(false);
    setLoadIssues([]);
    setSites(data.sites);
    if (data.sitePhotos) setSitePhotos(data.sitePhotos); // 사진이 없던 예전 백업이면 지금 사진을 유지
    setWorkUnits(data.workUnits);
    setOffDays(data.offDays);
    setExpenses(data.expenses);
    setWorkers(data.workers);
    setTeamWork(data.teamWork);
    setDailyReports(data.dailyReports);
    setTaxSettings(normalizeTaxSettings(data.taxSettings));
  };

  const siteById = useMemo(() => {
    const m = {};
    for (const s of sites) m[s.id] = s;
    return m;
  }, [sites]);

  const offTypeById = useMemo(() => {
    const m = {};
    for (const t of OFFDAY_TYPES) m[t.id] = t;
    return m;
  }, []);

  const expTypeById = useMemo(() => {
    const m = {};
    for (const t of EXPENSE_TYPES) m[t.id] = t;
    return m;
  }, []);

  const cells = useMemo(() => {
    const year = cursor.getFullYear();
    const month = cursor.getMonth();
    const startWeekday = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const arr = [];
    for (let i = 0; i < startWeekday; i++) arr.push(null);
    for (let d = 1; d <= daysInMonth; d++) arr.push(new Date(year, month, d));
    while (arr.length % 7 !== 0) arr.push(null);
    return arr;
  }, [cursor]);

  const summary = useMemo(
    () =>
      computeMonth({
        year: cursor.getFullYear(),
        month: cursor.getMonth(),
        sites,
        workUnits,
        offDays,
        expenses,
        expenseTypeIds: EXPENSE_TYPES.map((t) => t.id),
        offTypeIds: OFFDAY_TYPES.map((t) => t.id),
        taxSettings,
      }),
    [workUnits, sites, cursor, expenses, offDays, taxSettings]
  );

  // 수금 표시는 한 번이라도 수금 체크를 했거나 현장에 정산일을 넣었을 때만 보여준다
  const trackPaid = useMemo(
    () =>
      sites.some((s) => Number(s.payDay) > 0) ||
      Object.values(workUnits).some((e) => e && (e.paid === true || (e.more || []).some((m) => m && m.paid === true))),
    [sites, workUnits]
  );

  const openDay = (d) => {
    const k = dateKey(d);
    setSelectedKey(k);
    const existing = workUnits[k];
    const off = offDays[k];

    // 이 날짜에 공수 입력창에서 같이 기록해둔 식대/추가경비
    const dayList = expenses[k] || [];
    const linkedMeal = dayList.find((x) => x.id === wkMealId(k));
    const linkedExtras = dayList.filter((x) => isWkExtra(x.id, k));
    const linkedIncomes = dayList.filter((x) => isWkIncome(x.id, k));
    setDraftIncomes(
      linkedIncomes.length
        ? linkedIncomes.map((x) => ({ label: x.otherLabel || "", amount: String(x.amount) }))
        : EMPTY_EXTRA()
    );
    setDraftPaid(!!(existing && existing.paid === true));
    setDraftMore(
      existing && Array.isArray(existing.more)
        ? existing.more.map((m) => ({
            siteId: m.siteId,
            value: String(m.value),
            ot: Number(m.otHours) > 0 ? Number(m.otHours) : 0,
            rate: Number(m.rate) > 0 ? String(Math.round(m.rate)) : "",
            paid: m.paid === true,
          }))
        : []
    );

    // Default tab logic
    if (existing) {
      setModalTab("work");
      setDraftSiteId(existing.siteId);
      setInputValue(String(existing.value));
      setDraftOt(Number(existing.otHours) > 0 ? Number(existing.otHours) : 0);
      setDraftRate(Number(existing.rate) > 0 ? String(Math.round(existing.rate)) : "");
      setDraftMeal(linkedMeal ? String(linkedMeal.amount) : "");
      setDraftExtras(
        linkedExtras.length
          ? linkedExtras.map((x) => ({ label: x.otherLabel || "", amount: String(x.amount) }))
          : EMPTY_EXTRA()
      );
    } else {
      const defSiteId = lastUsedSiteId || sites[0]?.id || null;
      const defSite = sites.find((s) => s.id === defSiteId);
      setDraftOt(0);
      setDraftRate("");
      setDraftExtras(EMPTY_EXTRA());
      if (off) {
        setModalTab("off");
        setDraftMeal("");
      } else {
        setModalTab("work");
        setDraftSiteId(defSiteId);
        setInputValue("");
        // 현장에 하루 식대가 설정돼 있으면 미리 채워둔다 (지우거나 바꿀 수 있음)
        setDraftMeal(defSite?.mealDefault ? String(defSite.mealDefault) : "");
      }
    }

    setDraftOffType(off?.type || "holiday");
    setDraftOffMemo(off?.memo || "");
  };

  // 공수 입력창의 식대/추가경비를 경비 목록에 날짜별로 덮어쓴다 (금액이 비면 삭제)
  const syncDayExpenses = (k, siteId, mealStr, extras, incomes = []) => {
    const meal = Math.round(Number(mealStr)) || 0;
    const extraRows = (extras || [])
      .map((e) => ({ label: (e.label || "").trim() || "추가경비", amount: Math.round(Number(e.amount)) || 0 }))
      .filter((e) => e.amount > 0);
    const incomeRows = (incomes || [])
      .map((e) => ({ label: (e.label || "").trim() || "추가수입", amount: Math.round(Number(e.amount)) || 0 }))
      .filter((e) => e.amount > 0);
    setExpenses((prev) => {
      const next = { ...prev };
      const rest = (next[k] || []).filter((x) => x.id !== wkMealId(k) && !isWkExtra(x.id, k) && !isWkIncome(x.id, k));
      if (meal > 0) {
        rest.push({ id: wkMealId(k), type: "meal", otherLabel: "", amount: meal, memo: "", siteId });
      }
      extraRows.forEach((e, i) => {
        rest.push({ id: wkExtraId(k, i), type: "other", otherLabel: e.label, amount: e.amount, memo: "", siteId });
      });
      incomeRows.forEach((e, i) => {
        rest.push({ id: wkIncomeId(k, i), type: "other", otherLabel: e.label, amount: e.amount, memo: "", siteId, income: true });
      });
      if (rest.length === 0) delete next[k];
      else next[k] = rest;
      return next;
    });
  };

  const saveDay = () => {
    if (!selectedKey || !draftSiteId) return;
    const v = parseFloat(inputValue);
    const ot = Number(draftOt) > 0 ? Number(draftOt) : 0;
    setWorkUnits((prev) => {
      const next = { ...prev };
      if (!Number.isFinite(v) || v <= 0) {
        delete next[selectedKey];
      } else {
        const entry = { siteId: draftSiteId, value: Math.round(v * 100) / 100 };
        if (ot > 0) entry.otHours = ot;
        // 현장 단가와 다를 때만 그날 단가를 따로 저장
        const dr = Math.round(Number(draftRate));
        const siteRate = siteById[draftSiteId]?.rate;
        if (dr > 0 && dr !== Math.round(Number(siteRate))) entry.rate = dr;
        if (draftPaid) entry.paid = true;
        const more = [];
        for (const m of draftMore) {
          const mv = parseFloat(m.value);
          if (!m.siteId || !siteById[m.siteId] || !Number.isFinite(mv) || mv <= 0) continue;
          const me = { siteId: m.siteId, value: Math.round(mv * 100) / 100 };
          if (Number(m.ot) > 0) me.otHours = Number(m.ot);
          const mr = Math.round(Number(m.rate));
          if (mr > 0 && mr !== Math.round(Number(siteById[m.siteId].rate))) me.rate = mr;
          if (m.paid) me.paid = true;
          more.push(me);
        }
        if (more.length) entry.more = more;
        next[selectedKey] = entry;
      }
      return next;
    });
    // 공수가 있을 때만 식대/추가경비를 같이 저장, 공수를 지우면 같이 지움
    if (Number.isFinite(v) && v > 0) {
      syncDayExpenses(selectedKey, draftSiteId, draftMeal, draftExtras, draftIncomes);
    } else {
      syncDayExpenses(selectedKey, draftSiteId, "", []);
    }
    // If saving work, remove off-day
    if (parseFloat(inputValue) > 0) {
      setOffDays((prev) => {
        const next = { ...prev };
        delete next[selectedKey];
        return next;
      });
    }
    setSelectedKey(null);
  };

  const deleteDay = () => {
    if (!selectedKey) return;
    setWorkUnits((prev) => {
      const next = { ...prev };
      delete next[selectedKey];
      return next;
    });
    // 이 날 공수와 같이 입력한 식대/추가경비도 함께 삭제
    syncDayExpenses(selectedKey, null, "", []);
    setSelectedKey(null);
  };

  const saveOffDay = () => {
    if (!selectedKey) return;
    setOffDays((prev) => {
      const next = { ...prev };
      if (!draftOffType) {
        delete next[selectedKey];
      } else {
        next[selectedKey] = { type: draftOffType, memo: draftOffMemo.trim() };
      }
      return next;
    });
    // If saving off-day, remove work entry (and the meal/extra entered with it)
    setWorkUnits((prev) => {
      const next = { ...prev };
      delete next[selectedKey];
      return next;
    });
    syncDayExpenses(selectedKey, null, "", []);
    setSelectedKey(null);
  };

  const deleteOffDay = () => {
    if (!selectedKey) return;
    setOffDays((prev) => {
      const next = { ...prev };
      delete next[selectedKey];
      return next;
    });
    setSelectedKey(null);
  };

  const addExpense = (dateKeyStr, expenseData) => {
    setExpenses((prev) => {
      const next = { ...prev };
      const list = next[dateKeyStr] ? [...next[dateKeyStr]] : [];
      if (expenseData.id) {
        // edit
        const idx = list.findIndex((e) => e.id === expenseData.id);
        if (idx >= 0) list[idx] = expenseData;
        else list.push(expenseData);
      } else {
        list.push({ ...expenseData, id: genId("e") });
      }
      next[dateKeyStr] = list;
      return next;
    });
  };

  const deleteExpense = (dateKeyStr, expenseId) => {
    setExpenses((prev) => {
      const next = { ...prev };
      if (!next[dateKeyStr]) return next;
      const filtered = next[dateKeyStr].filter((e) => e.id !== expenseId);
      if (filtered.length === 0) delete next[dateKeyStr];
      else next[dateKeyStr] = filtered;
      return next;
    });
  };

  const prevMonth = () => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() - 1, 1));
  const nextMonth = () => setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + 1, 1));
  const goToday = () => setCursor(new Date(today.getFullYear(), today.getMonth(), 1));

  const upsertSite = (site) => {
    setSites((prev) => {
      const exists = prev.find((s) => s.id === site.id);
      if (exists) return prev.map((s) => (s.id === site.id ? site : s));
      return [...prev, site];
    });
  };

  const deleteSiteCascade = (siteId) => {
    setWorkUnits((prev) => {
      const next = {};
      for (const [k, e] of Object.entries(prev)) {
        const rest = (Array.isArray(e.more) ? e.more : []).filter((m) => m.siteId !== siteId);
        if (e.siteId !== siteId) {
          const { more, ...base } = e;
          next[k] = rest.length ? { ...base, more: rest } : base;
        } else if (rest.length) {
          // 첫 현장이 지워지면 남은 현장이 첫 기록이 된다
          const [first, ...others] = rest;
          next[k] = others.length ? { ...first, more: others } : first;
        }
      }
      return next;
    });
    // Also remove site from expenses
    setExpenses((prev) => {
      const next = {};
      for (const [k, list] of Object.entries(prev)) {
        const filtered = list.map((e) =>
          e.siteId === siteId ? { ...e, siteId: null } : e
        );
        next[k] = filtered;
      }
      return next;
    });
    setSites((prev) => prev.filter((s) => s.id !== siteId));
    setSitePhotos((prev) => {
      const { [siteId]: _gone, ...rest } = prev;
      return rest;
    });
  };

  const entriesCountForSite = (siteId) =>
    Object.values(workUnits).filter(
      (e) => e.siteId === siteId || (Array.isArray(e.more) && e.more.some((m) => m.siteId === siteId))
    ).length;

  // ===== Team management functions =====
  const upsertWorker = (worker) => {
    setWorkers((prev) => {
      const exists = prev.find((w) => w.id === worker.id);
      if (exists) return prev.map((w) => (w.id === worker.id ? worker : w));
      return [...prev, worker];
    });
  };

  const deleteWorkerCascade = (workerId) => {
    setTeamWork((prev) => {
      const next = {};
      for (const [k, m] of Object.entries(prev)) {
        if (!m[workerId]) {
          next[k] = m;
          continue;
        }
        const { [workerId]: _omit, ...rest } = m;
        next[k] = rest;
      }
      return next;
    });
    setWorkers((prev) => prev.filter((w) => w.id !== workerId));
  };

  const setTeamWorkValue = (dateKeyStr, workerId, value) => {
    setTeamWork((prev) => {
      const next = { ...prev };
      const dayMap = { ...(next[dateKeyStr] || {}) };
      if (value === null || value === 0) {
        delete dayMap[workerId];
      } else {
        dayMap[workerId] = value;
      }
      if (Object.keys(dayMap).length === 0) {
        delete next[dateKeyStr];
      } else {
        next[dateKeyStr] = dayMap;
      }
      return next;
    });
  };

  const upsertDailyReport = (dateKeyStr, data) => {
    setDailyReports((prev) => ({ ...prev, [dateKeyStr]: data }));
  };

  const selectedDate = selectedKey ? parseKey(selectedKey) : null;
  const selectedEntry = selectedKey ? workUnits[selectedKey] : null;
  const selectedOff = selectedKey ? offDays[selectedKey] : null;
  const selectedExpenses = selectedKey ? expenses[selectedKey] || [] : [];
  const draftSite = draftSiteId ? siteById[draftSiteId] : null;
  const previewValue = parseFloat(inputValue);
  const effectiveRate = Math.round(Number(draftRate)) > 0 ? Math.round(Number(draftRate)) : draftSite?.rate;
  const rateChanged = !!draftSite && Math.round(Number(effectiveRate)) !== Math.round(Number(draftSite.rate));
  const previewPay =
    Number.isFinite(previewValue) && previewValue > 0 && draftSite
      ? dayPay(previewValue, effectiveRate, draftOt, draftSite.otRate)
      : { base: 0, ot: 0, gross: 0 };
  const previewBase = previewPay.base;
  const previewOtPay = previewPay.ot;
  const previewGross = previewPay.gross;
  // 더 입력한 현장(투잡)도 같이 계산
  const morePreview = draftMore.map((m) => {
    const st = siteById[m.siteId];
    const v = parseFloat(m.value);
    if (!st || !Number.isFinite(v) || v <= 0) return { st, gross: 0 };
    const r = Math.round(Number(m.rate)) > 0 ? Math.round(Number(m.rate)) : st.rate;
    return { st, gross: dayPay(v, r, m.ot, st.otRate).gross };
  });
  const previewTax =
    taxForSite(draftSite, previewGross > 0 ? [previewGross] : [], taxSettings) +
    morePreview.reduce((a, m) => a + (m.gross > 0 ? taxForSite(m.st, [m.gross], taxSettings) : 0), 0);
  const previewAllGross = previewGross + morePreview.reduce((a, m) => a + m.gross, 0);
  const previewNet = previewAllGross - previewTax;
  const previewIncome = draftIncomes.reduce((sum, e) => sum + (Math.round(Number(e.amount)) || 0), 0);
  const setIncomeField = (i, field, value) =>
    setDraftIncomes((prev) => prev.map((e, idx) => (idx === i ? { ...e, [field]: value } : e)));
  const removeIncomeRow = (i) =>
    setDraftIncomes((prev) => (prev.length <= 1 ? EMPTY_EXTRA() : prev.filter((_, idx) => idx !== i)));
  const addIncomeRow = () => setDraftIncomes((prev) => [...prev, { label: "", amount: "" }]);
  const setMoreField = (i, patch) => setDraftMore((prev) => prev.map((m, idx) => (idx === i ? { ...m, ...patch } : m)));
  const removeMore = (i) => setDraftMore((prev) => prev.filter((_, idx) => idx !== i));
  const addMore = () => {
    const other = sites.find((s) => s.id !== draftSiteId) || sites[0];
    setDraftMore((prev) => [...prev, { siteId: other?.id || null, value: "", ot: 0, rate: "", paid: false }]);
  };
  const previewMeal = Math.round(Number(draftMeal)) || 0;
  const mealIsIncome = !!(draftSite && draftSite.mealIncome !== false);
  const previewMealIncome = mealIsIncome ? previewMeal : 0;
  const previewExtra = draftExtras.reduce((sum, e) => sum + (Math.round(Number(e.amount)) || 0), 0);
  const setExtraField = (i, field, value) =>
    setDraftExtras((prev) => prev.map((e, idx) => (idx === i ? { ...e, [field]: value } : e)));
  const removeExtraRow = (i) =>
    setDraftExtras((prev) => (prev.length <= 1 ? EMPTY_EXTRA() : prev.filter((_, idx) => idx !== i)));
  const addExtraRow = () => setDraftExtras((prev) => [...prev, { label: "", amount: "" }]);

  return (
    <div
      className="min-h-screen w-full"
      style={{ background: C.bg, color: C.ink, fontFamily: FONT_BODY }}
    >
      <style>{`
        * { box-sizing: border-box; }
        button { transition: transform 0.1s ease, opacity 0.15s ease, background 0.15s ease; -webkit-tap-highlight-color: transparent; }
        button:active { transform: scale(0.97); }
        .num { font-variant-numeric: tabular-nums; }
        input:focus, textarea:focus { outline: 2px solid ${C.accent}; outline-offset: 1px; }
        .hide-scrollbar::-webkit-scrollbar { display: none; }
        .hide-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
      `}</style>

      <div className="max-w-5xl mx-auto px-4 pt-5 md:pt-10" style={{ paddingBottom: 96 }}>
        <header className="flex items-center justify-between mb-4 gap-3" style={{ minHeight: 40 }}>
          <h1
            className="whitespace-nowrap"
            style={{ fontWeight: 900, letterSpacing: "-0.5px", color: C.ink, fontSize: 20 }}
          >
            오늘도 <span style={{ color: C.accent }}>우쭈쭈</span>
          </h1>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => setShowSitesList(true)}
              aria-label="현장 관리"
              className="relative flex items-center justify-center rounded-xl"
              style={{ width: 40, height: 40, background: C.card, color: C.inkSoft }}
            >
              <Building2 size={20} />
            </button>
            <button
              onClick={() => setShowBulk(true)}
              aria-label="일괄 변경"
              className="relative flex items-center justify-center rounded-xl"
              style={{ width: 40, height: 40, background: C.card, color: C.inkSoft }}
            >
              <ListChecks size={20} />
            </button>
            <button
              onClick={() => setShowTeamModal(true)}
              aria-label="팀 관리"
              className="relative flex items-center justify-center rounded-xl"
              style={{ width: 40, height: 40, background: C.card, color: C.inkSoft }}
            >
              <Users size={20} />
            </button>
            <button
              onClick={() => setShowData(true)}
              aria-label="백업·연간"
              className="relative flex items-center justify-center rounded-xl"
              style={{ width: 40, height: 40, background: C.card, color: C.inkSoft }}
            >
              <Database size={20} />
              {(loadIssues.length > 0 || saveFailed) && (
                <span
                  className="absolute rounded-full"
                  style={{ width: 9, height: 9, background: C.accent, top: 5, right: 5 }}
                />
              )}
            </button>
          </div>
        </header>

        <NoticeBanners
          loadIssues={loadIssues}
          saveFailed={saveFailed}
          showReminder={showReminder}
          lastBackup={lastBackup}
          onOpenData={() => setShowData(true)}
          onSnooze={() => {
            snoozeBackupReminder(7);
            setSnoozeUntil(getSnoozeUntil());
          }}
          onDownloadRaw={(issue) =>
            downloadFile(`uzzuzzu-damaged-${issue.name}.txt`, issue.raw || "", "text/plain")
          }
          onResolveIssue={(issue) => {
            blockedRef.current.delete(issue.name);
            setLoadIssues((prev) => prev.filter((i) => i.name !== issue.name));
            // 이제부터 이 항목도 저장된다 (원본은 'uzzuzzu:corrupt:*' 에 보관돼 있음)
            const ok = saveKey(issue.name, currentData()[issue.name]);
            if (!ok) {
              failedRef.current.add(issue.name);
              setSaveFailed(true);
            }
          }}
        />

        {/* 이번 달 한눈에 보기 */}
        <div
          className="rounded-3xl mb-3 md:mb-4"
          style={{ background: C.card, padding: "18px 20px 16px" }}
        >
          <div className="flex items-center justify-between">
            <div className="text-sm font-medium" style={{ color: C.muted }}>
              {cursor.getMonth() + 1}월 예상 실수령
            </div>
            <div className="flex items-center gap-2">
              <span className="text-xs num" style={{ color: C.muted }}>
                세전 {won(summary.totalGross)}원
              </span>
              <button
                onClick={() => setShowStats(true)}
                aria-label="통계"
                className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs"
                style={{ background: C.accentSoft, color: C.accent, fontWeight: 800 }}
              >
                <BarChart3 size={13} /> 통계
              </button>
            </div>
          </div>
          <div className="flex items-baseline gap-0.5 mt-0.5" style={{ color: C.accent }}>
            <span
              className="num"
              style={{ fontSize: 34, fontWeight: 900, letterSpacing: "-1px", lineHeight: 1.2 }}
            >
              {won(summary.totalNet)}
            </span>
            <span style={{ fontSize: 18, fontWeight: 700 }}>원</span>
          </div>
          {(summary.totalExpenses > 0 || summary.totalIncome > 0) && (
            <div className="text-xs num mt-0.5" style={{ color: C.muted }}>
              {summary.totalIncome > 0 ? `추가수입 +${won(summary.totalIncome)}원 · ` : ""}
              {summary.totalExpenses > 0 ? `경비 −${won(summary.totalExpenses)}원 · ` : ""}
              순수익 {won(summary.finalProfit)}원
            </div>
          )}
          {trackPaid && summary.totalUnpaidGross > 0 && (
            <div className="text-xs num mt-0.5" style={{ color: C.sun, fontWeight: 700 }}>
              미수금 {won(summary.totalUnpaidNet)}원 (예상 실수령 기준)
            </div>
          )}
          <div className="grid grid-cols-3 gap-2 mt-3">
            {[
              ["근무", `${summary.totalDays}일`],
              ["공수", summary.totalUnits === 0 ? "0" : fmtUnits(summary.totalUnits)],
              ["야근", summary.totalOtHours > 0 ? fmtOt(summary.totalOtHours) : "-"],
            ].map(([k, v]) => (
              <div
                key={k}
                className="rounded-xl text-center num"
                style={{ background: C.surface, padding: "9px 6px" }}
              >
                <div className="text-[11px]" style={{ color: C.muted }}>
                  {k}
                </div>
                <div className="text-[15px]" style={{ fontWeight: 700 }}>
                  {v}
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="grid lg:grid-cols-5 gap-3 md:gap-5">
          {/* Calendar */}
          <div className="lg:col-span-3" id="sec-calendar">
            <div
              className="rounded-3xl p-3 md:p-5"
              style={{ background: C.card }}
            >
              <div className="flex items-center justify-between mb-4 md:mb-5">
                <button
                  onClick={prevMonth}
                  className="flex items-center justify-center rounded-lg"
                  style={{ width: 40, height: 40, background: C.surface, color: C.ink }}
                  aria-label="이전 달"
                >
                  <ChevronLeft size={20} />
                </button>

                <div className="text-center">
                  <div
                    className="leading-none num"
                    style={{
                      fontFamily: FONT_DISPLAY,
                      fontWeight: 700,
                      fontSize: "clamp(22px, 5vw, 30px)",
                    }}
                  >
                    <span>{cursor.getFullYear()}</span>
                    <span style={{ fontSize: "0.6em", color: C.muted, margin: "0 2px 0 3px" }}>
                      년
                    </span>
                    <span style={{ color: C.accent, marginLeft: 6 }}>{cursor.getMonth() + 1}</span>
                    <span style={{ fontSize: "0.6em", color: C.muted, marginLeft: 2 }}>월</span>
                  </div>
                  <button
                    onClick={goToday}
                    className="mt-1.5 text-xs inline-flex items-center gap-1 px-2 py-0.5 rounded-full"
                    style={{
                      color: C.muted,
                      background: C.surface,
                      border: `1px solid ${C.borderSoft}`,
                    }}
                  >
                    <CalendarIcon size={11} /> 오늘
                  </button>
                </div>

                <button
                  onClick={nextMonth}
                  className="flex items-center justify-center rounded-lg"
                  style={{ width: 40, height: 40, background: C.surface, color: C.ink }}
                  aria-label="다음 달"
                >
                  <ChevronRight size={20} />
                </button>
              </div>

              <div
                style={{
                  border: `1px solid ${C.gridLine}`,
                  borderRadius: 10,
                  overflow: "hidden",
                  background: C.gridLine,
                }}
              >
              <div className="grid" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 1, background: C.gridLine }}>
                {WEEKDAYS.map((w, i) => (
                  <div
                    key={w}
                    className="text-center text-xs py-1.5"
                    style={{
                      background: C.gridHead,
                      fontWeight: 700,
                      color: i === 0 ? C.sun : i === 6 ? C.sat : C.inkSoft,
                    }}
                  >
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid" style={{ gridTemplateColumns: "repeat(7, minmax(0, 1fr))", gap: 1, background: C.gridLine, marginTop: 1 }}>
                {cells.map((d, i) => {
                  if (!d) return <div key={i} style={{ background: C.gridEmpty, minHeight: 60 }} />;
                  const k = dateKey(d);
                  const entry = workUnits[k];
                  const dayEntries = [entry, ...(entry && Array.isArray(entry.more) ? entry.more : [])].filter(
                    (e) => e && e.value > 0 && siteById[e.siteId]
                  );
                  const off = offDays[k];
                  const offType = off ? offTypeById[off.type] : null;
                  const dayExpenses = expenses[k] || [];
                  const expenseTotal = dayExpenses.reduce(
                    (sum, e) => sum + (e.income ? 0 : e.amount || 0),
                    0
                  );
                  const incomeTotal = dayExpenses.reduce((sum, e) => sum + (e.income ? e.amount || 0 : 0), 0);

                  const isToday = isSameDay(d, today);
                  const dow = d.getDay();
                  const hasWork = dayEntries.length > 0;
                  const hasOff = !!off && !hasWork;
                  const hasExp = expenseTotal > 0;

                  const dayColor = dow === 0 ? C.sun : dow === 6 ? C.sat : C.ink;
                  return (
                    <button
                      key={i}
                      onClick={() => openDay(d)}
                      aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일`}
                      className="flex flex-col items-stretch relative text-left"
                      style={{
                        minHeight: 60,
                        padding: "3px 2px 3px",
                        gap: 2,
                        background: hasOff && offType ? tint(offType.color, 0.1) : C.card,
                        boxShadow: isToday ? `inset 0 0 0 2px ${C.accent}` : "none",
                        color: C.ink,
                        zIndex: isToday ? 1 : 0,
                      }}
                    >
                      <span
                        className="flex items-center justify-center relative"
                        style={{ padding: "0 2px 2px", borderBottom: `1px solid ${C.gridLine}`, marginBottom: 1 }}
                      >
                        <span
                          className="num leading-none"
                          style={{
                            fontSize: 12,
                            lineHeight: "16px",
                            fontWeight: isToday ? 900 : 700,
                            color: isToday ? C.accent : dayColor,
                          }}
                        >
                          {d.getDate()}
                        </span>
                      </span>
                      {dayEntries.map((e, ei) => {
                        const st = siteById[e.siteId];
                        const uc = unitColor(e.value);
                        return (
                          <span
                            key={ei}
                            className="relative flex items-center justify-center w-full overflow-hidden"
                            style={{
                              flex: 1,
                              minHeight: dayEntries.length > 1 ? 24 : 34,
                              background: tint(uc, 0.04),
                              borderRadius: 4,
                            }}
                          >
                            <span
                              className="num absolute"
                              style={{
                                left: 0,
                                right: 0,
                                top: "50%",
                                transform: "translateY(-50%)",
                                textAlign: "center",
                                fontSize: dayEntries.length > 1 ? 16 : 22,
                                lineHeight: 1,
                                fontWeight: 500,
                                color: uc,
                                opacity: 0.45,
                                letterSpacing: "-1px",
                                pointerEvents: "none",
                              }}
                            >
                              {fmtUnits(e.value)}
                            </span>
                            <span
                              className="relative text-center"
                              style={{
                                fontSize: 8,
                                lineHeight: "10px",
                                fontWeight: 300,
                                color: "#4b5563",
                                padding: "0 1px",
                                whiteSpace: "nowrap",
                                letterSpacing: "-0.4px",
                                overflow: "hidden",
                              }}
                            >
                              {st.name}
                              {Number(e.otHours) > 0 && (
                                <span className="num" style={{ fontSize: 8, color: uc, fontWeight: 700 }}> +{e.otHours}h</span>
                              )}
                              {trackPaid && (
                                <span style={{ fontSize: 8, fontWeight: 800, color: e.paid ? C.green : C.sun }}>
                                  {e.paid ? " ✓" : " 미"}
                                </span>
                              )}
                            </span>
                          </span>
                        );
                      })}
                      {hasOff && !hasWork && offType && (
                        <span
                          className="whitespace-nowrap text-center"
                          style={{
                            fontSize: 11,
                            lineHeight: "18px",
                            fontWeight: 700,
                            padding: "0 6px",
                            borderRadius: 9,
                            background: tint(offType.color, 0.18),
                            color: offType.color,
                          }}
                        >
                          {offType.label}
                        </span>
                      )}
                      {(hasExp || incomeTotal > 0) && (
                        <span className="absolute flex gap-0.5" style={{ top: 5, right: 17 }}>
                          {hasExp && (
                            <span
                              className="rounded-full"
                              style={{ width: 6, height: 6, background: C.orange }}
                              title={`경비 ${won(expenseTotal)}원`}
                            />
                          )}
                          {incomeTotal > 0 && (
                            <span
                              className="rounded-full"
                              style={{ width: 6, height: 6, background: C.green }}
                              title={`추가 수입 ${won(incomeTotal)}원`}
                            />
                          )}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
              </div>

              <div
                className="mt-4 pt-3 flex items-center gap-3 flex-wrap text-xs"
                style={{ borderTop: `1px dashed ${C.border}`, color: C.muted }}
              >
                {summary.perSite.length > 0 &&
                  summary.perSite.map((p) => (
                    <div key={p.site.id} className="flex items-center gap-1.5">
                      <span
                        className="inline-block rounded-full"
                        style={{ width: 10, height: 10, background: p.site.color }}
                      />
                      <span style={{ color: C.inkSoft }}>{p.site.name}</span>
                    </div>
                  ))}
                <div className="flex items-center gap-1.5">
                  <span
                    className="inline-block rounded-full"
                    style={{ width: 6, height: 6, background: C.orange }}
                  />
                  <span>경비</span>
                </div>
              </div>
            </div>
          </div>

          {/* Summary */}
          <aside className="lg:col-span-2 space-y-3" id="sec-summary">
            {/* Grand total */}
            <div
              className="rounded-3xl p-5 md:p-6"
              style={{ background: C.card }}
            >
              <div className="flex items-baseline justify-between mb-4">
                <h2 className="text-lg" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
                  {cursor.getMonth() + 1}월 종합
                </h2>
                <span className="text-xs" style={{ color: C.muted }}>
                  전체 합계
                </span>
              </div>

              <div
                className="space-y-2.5 mb-4 pb-4"
                style={{ borderBottom: `1px dashed ${C.border}` }}
              >
                <StatRow label="작업 일수" value={summary.totalDays} unit="일" />
                <StatRow
                  label="총 공수"
                  value={summary.totalUnits === 0 ? "0" : fmtUnits(summary.totalUnits)}
                  unit="공수"
                  displayFont
                  big
                />
                {summary.totalOtHours > 0 && (
                  <StatRow label="야근 시간" value={fmtOt(summary.totalOtHours)} unit="" />
                )}
                {summary.totalOffDays > 0 && (
                  <StatRow label="휴무 일수" value={summary.totalOffDays} unit="일" />
                )}
              </div>

              <div className="space-y-2.5 mb-4">
                <AmountRow label="총 지급액" value={summary.totalGross} color={C.inkSoft} />
                <AmountRow label="세금·공제 (예상)" value={summary.totalTax} color={C.muted} minus />
                <AmountRow
                  label="예상 실수령액"
                  value={summary.totalNet}
                  color={C.green}
                  bold
                />
                {summary.totalIncome > 0 && (
                  <AmountRow label="추가 수입 (세금 제외)" value={summary.totalIncome} color={C.green} />
                )}
                {summary.totalExpenses > 0 && (
                  <AmountRow
                    label="경비 지출"
                    value={summary.totalExpenses}
                    color={C.orange}
                    minus
                  />
                )}
                {trackPaid && (
                  <>
                    <AmountRow label="수금 완료 (지급액)" value={summary.totalPaidGross} color={C.green} />
                    <AmountRow label="미수금 (예상 실수령)" value={summary.totalUnpaidNet} color={C.sun} bold />
                  </>
                )}
              </div>

              <div className="rounded-xl p-4" style={{ background: C.greenSoft }}>
                <div
                  className="text-xs mb-1"
                  style={{ color: C.green, fontWeight: 600, letterSpacing: "0.02em" }}
                >
                  {summary.totalExpenses > 0 || summary.totalIncome > 0 ? "예상 순수익 (수입·경비 반영)" : "이번 달 예상 실수령액"}
                </div>
                <div
                  className="leading-none num"
                  style={{
                    fontFamily: FONT_DISPLAY,
                    fontWeight: 700,
                    color: C.green,
                    fontSize: "clamp(24px, 5vw, 32px)",
                  }}
                >
                  {won(summary.finalProfit)}
                  <span className="text-base ml-1" style={{ fontWeight: 500 }}>
                    원
                  </span>
                </div>
              </div>
            </div>

            {/* Per-site breakdown */}
            {summary.perSite.length > 0 && (
              <div
                className="rounded-3xl p-5 md:p-6"
                style={{ background: C.card }}
              >
                <h3
                  className="text-base mb-3"
                  style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}
                >
                  현장별 내역
                </h3>
                <div className="space-y-2.5">
                  {summary.perSite.map((p) => (
                    <div
                      key={p.site.id}
                      className="rounded-xl p-3"
                      style={{
                        background: tint(p.site.color, 0.08),
                        border: `1px solid ${tint(p.site.color, 0.2)}`,
                      }}
                    >
                      <div className="flex items-center justify-between mb-1.5 gap-2">
                        <div className="flex items-center gap-2 min-w-0">
                          <span
                            className="inline-block rounded-full shrink-0"
                            style={{ width: 10, height: 10, background: p.site.color }}
                          />
                          <span
                            className="font-semibold truncate"
                            style={{ color: C.ink, fontSize: "0.95rem" }}
                          >
                            {p.site.name}
                          </span>
                        </div>
                        <span className="text-xs num shrink-0" style={{ color: C.muted }}>
                          1공수 {won(p.site.rate)}원
                        </span>
                      </div>
                      {(p.site.company || p.site.bizNo) && (
                        <div className="flex flex-wrap items-center gap-x-1.5 text-xs mb-1.5" style={{ color: C.inkSoft }}>
                          <Building2 size={12} className="shrink-0" />
                          {p.site.company && <span style={{ fontWeight: 700 }}>{p.site.company}</span>}
                          {p.site.bizNo && <span className="num">{formatBizNo(p.site.bizNo)}</span>}
                        </div>
                      )}
                      <div className="flex flex-wrap items-center gap-1.5 mb-1.5">
                        <span
                          className="text-[10px] px-1.5 rounded-full"
                          style={{ background: C.accentSoft, color: C.accent, fontWeight: 800, lineHeight: "16px" }}
                        >
                          {TAX_TYPES.find((t) => t.id === p.taxType)?.short || "3.3%"} · 공제 {won(p.tax)}원
                        </span>
                        {Number(p.site.payDay) > 0 && (
                          <span className="text-[10px]" style={{ color: C.muted }}>
                            정산일 매월 {p.site.payDay}일
                          </span>
                        )}
                        {p.site.manager && (
                          <span className="text-[10px]" style={{ color: C.muted }}>
                            담당 {p.site.manager}
                            {p.site.phone ? (
                              <a href={`tel:${p.site.phone}`} style={{ color: C.accent, marginLeft: 3 }}>
                                {p.site.phone}
                              </a>
                            ) : null}
                          </span>
                        )}
                      </div>

                      <div className="flex items-baseline justify-between mb-1">
                        <span className="text-xs num" style={{ color: C.muted }}>
                          {p.workDays}일 · {fmtUnits(p.totalUnits)}공수
                          {p.otHours > 0 ? ` · 야근 ${fmtOt(p.otHours)}` : ""}
                        </span>
                        <span className="text-xs num" style={{ color: C.muted }}>
                          지급 {won(p.gross)}원
                        </span>
                      </div>

                      {p.income > 0 && (
                        <div className="flex items-baseline justify-between mb-1">
                          <span className="text-xs" style={{ color: C.green }}>
                            추가 수입
                          </span>
                          <span className="text-xs num" style={{ color: C.green }}>
                            +{won(p.income)}원
                          </span>
                        </div>
                      )}
                      {trackPaid && p.unpaidGross > 0 && (
                        <div className="flex items-baseline justify-between mb-1">
                          <span className="text-xs" style={{ color: C.sun, fontWeight: 700 }}>
                            미수금
                          </span>
                          <span className="text-xs num" style={{ color: C.sun, fontWeight: 700 }}>
                            {won(p.unpaidNet)}원
                          </span>
                        </div>
                      )}
                      {p.expenses > 0 && (
                        <div className="flex items-baseline justify-between mb-1">
                          <span className="text-xs" style={{ color: C.orange }}>
                            경비
                          </span>
                          <span className="text-xs num" style={{ color: C.orange }}>
                            −{won(p.expenses)}원
                          </span>
                        </div>
                      )}

                      <div
                        className="flex items-baseline justify-between pt-1.5"
                        style={{ borderTop: `1px dashed ${tint(p.site.color, 0.25)}` }}
                      >
                        <span className="text-xs" style={{ color: C.green, fontWeight: 600 }}>
                          {p.expenses > 0 || p.income > 0 ? "예상 순수익" : "예상 실수령"}
                        </span>
                        <span
                          className="num"
                          style={{
                            color: C.green,
                            fontFamily: FONT_DISPLAY,
                            fontWeight: 700,
                            fontSize: "1.05rem",
                          }}
                        >
                          {won(p.net + p.income - p.expenses)}원
                        </span>
                      </div>
                    </div>
                  ))}

                  {summary.unsitedExpenses > 0 && (
                    <div
                      className="rounded-xl p-3"
                      style={{
                        background: tint(C.orange, 0.08),
                        border: `1px dashed ${tint(C.orange, 0.3)}`,
                      }}
                    >
                      <div className="flex items-baseline justify-between">
                        <span className="text-sm font-semibold" style={{ color: C.inkSoft }}>
                          공통 / 미지정 경비
                        </span>
                        <span
                          className="num"
                          style={{ color: C.orange, fontWeight: 600 }}
                        >
                          {won(summary.unsitedExpenses)}원
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Expense breakdown */}
            {summary.totalExpenses > 0 && (
              <div
                id="sec-expense"
                className="rounded-3xl p-5 md:p-6"
                style={{ background: C.card, border: `1px solid ${C.border}` }}
              >
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-base" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
                    경비 분류
                  </h3>
                  <span className="text-xs num" style={{ color: C.orange, fontWeight: 600 }}>
                    총 {won(summary.totalExpenses)}원
                  </span>
                </div>
                <div className="space-y-1.5">
                  {EXPENSE_TYPES.map((t) => {
                    const amount = summary.expensesByType[t.id] || 0;
                    if (amount === 0) return null;
                    const pct = (amount / summary.totalExpenses) * 100;
                    return (
                      <div key={t.id} className="space-y-1">
                        <div className="flex items-baseline justify-between text-sm">
                          <span style={{ color: C.inkSoft }}>
                            {t.icon} {t.label}
                          </span>
                          <span className="num" style={{ color: C.inkSoft }}>
                            {won(amount)}원
                          </span>
                        </div>
                        <div
                          className="h-1.5 rounded-full overflow-hidden"
                          style={{ background: C.surface }}
                        >
                          <div
                            className="h-full"
                            style={{
                              width: `${pct}%`,
                              background: C.orange,
                              borderRadius: "inherit",
                            }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Off-day breakdown */}
            {summary.totalOffDays > 0 && (
              <div
                className="rounded-3xl p-5 md:p-6"
                style={{ background: C.card }}
              >
                <div className="flex items-baseline justify-between mb-3">
                  <h3 className="text-base" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
                    휴무 내역
                  </h3>
                  <span className="text-xs num" style={{ color: C.muted }}>
                    총 {summary.totalOffDays}일
                  </span>
                </div>
                <div className="flex flex-wrap gap-2">
                  {OFFDAY_TYPES.map((t) => {
                    const cnt = summary.offByType[t.id] || 0;
                    if (cnt === 0) return null;
                    return (
                      <div
                        key={t.id}
                        className="px-2.5 py-1 rounded-full text-xs flex items-center gap-1.5"
                        style={{
                          background: tint(t.color, 0.1),
                          border: `1px solid ${tint(t.color, 0.25)}`,
                          color: t.color,
                          fontWeight: 600,
                        }}
                      >
                        {t.label} <span className="num">{cnt}일</span>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Daily log */}
            {(summary.entries.length > 0 || summary.expEntries.length > 0 || summary.incomeEntries.length > 0 || summary.offEntries.length > 0) && (
              <div
                className="rounded-3xl p-5 md:p-6"
                style={{ background: C.card }}
              >
                <h3
                  className="text-base mb-3"
                  style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}
                >
                  일자별 내역
                </h3>
                <div
                  className="space-y-0.5 hide-scrollbar"
                  style={{ maxHeight: 280, overflowY: "auto" }}
                >
                  {[
                    ...summary.entries.map((e) => ({ ...e, kind: "work" })),
                    ...summary.offEntries.map((e) => ({ ...e, kind: "off" })),
                    ...summary.expEntries.map((e) => ({ ...e, kind: "exp" })),
                    ...summary.incomeEntries.map((e) => ({ ...e, kind: "inc" })),
                  ]
                    .sort((a, b) => a.date - b.date)
                    .map((e, idx) => {
                      if (e.kind === "work") {
                        return (
                          <button
                            key={`w-${e.key}-${idx}`}
                            onClick={() => openDay(e.date)}
                            className="w-full flex items-center justify-between text-sm py-1.5 px-2 rounded gap-2"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="inline-block rounded-full shrink-0"
                                style={{ width: 8, height: 8, background: e.site.color }}
                              />
                              <span className="num shrink-0" style={{ color: C.inkSoft }}>
                                {e.date.getMonth() + 1}/{e.date.getDate()}
                              </span>
                              <span className="text-xs truncate" style={{ color: C.muted }}>
                                {e.site.name}
                              </span>
                            </span>
                            <span className="flex items-baseline gap-2 shrink-0">
                              <span
                                className="num font-semibold"
                                style={{
                                  color: e.site.color,
                                  fontFamily: FONT_DISPLAY,
                                  fontSize: "1.05em",
                                }}
                              >
                                {fmtUnits(e.value)}
                              </span>
                              {e.otHours > 0 && (
                                <span
                                  className="text-[11px] num"
                                  style={{ color: C.orange, fontWeight: 600 }}
                                >
                                  야근 {fmtOt(e.otHours)}
                                </span>
                              )}
                              <span
                                className="text-xs num"
                                style={{ color: C.muted, minWidth: 68, textAlign: "right" }}
                              >
                                {won(e.pay)}원
                              </span>
                              {trackPaid && (
                                <span className="text-[10px]" style={{ color: e.paid ? C.green : C.sun, fontWeight: 800 }}>
                                  {e.paid ? "수금" : "미수"}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      }
                      if (e.kind === "off") {
                        const offType = offTypeById[e.type];
                        return (
                          <button
                            key={`o-${e.key}-${idx}`}
                            onClick={() => openDay(e.date)}
                            className="w-full flex items-center justify-between text-sm py-1.5 px-2 rounded gap-2"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span
                                className="inline-block rounded-full shrink-0"
                                style={{ width: 8, height: 8, background: offType?.color }}
                              />
                              <span className="num shrink-0" style={{ color: C.inkSoft }}>
                                {e.date.getMonth() + 1}/{e.date.getDate()}
                              </span>
                              <span
                                className="text-xs truncate"
                                style={{ color: offType?.color, fontWeight: 600 }}
                              >
                                {offType?.label}
                              </span>
                              {e.memo && (
                                <span
                                  className="text-xs truncate"
                                  style={{ color: C.muted }}
                                >
                                  · {e.memo}
                                </span>
                              )}
                            </span>
                          </button>
                        );
                      }
                      if (e.kind === "inc") {
                        const isite = e.siteId ? siteById[e.siteId] : null;
                        return (
                          <button
                            key={`i-${e.id}-${idx}`}
                            onClick={() => openDay(e.date)}
                            className="w-full flex items-center justify-between text-sm py-1.5 px-2 rounded gap-2"
                          >
                            <span className="flex items-center gap-2 min-w-0">
                              <span style={{ fontSize: "0.9em", color: C.green, fontWeight: 800 }}>＋</span>
                              <span className="num shrink-0" style={{ color: C.inkSoft }}>
                                {e.date.getMonth() + 1}/{e.date.getDate()}
                              </span>
                              <span className="text-xs truncate" style={{ color: C.muted }}>
                                {e.otherLabel || "추가수입"}
                                {isite && ` · ${isite.abbr}`}
                              </span>
                            </span>
                            <span className="text-xs num shrink-0" style={{ color: C.green, fontWeight: 600 }}>
                              +{won(e.amount)}원
                            </span>
                          </button>
                        );
                      }
                      // expense
                      const expType = expTypeById[e.type];
                      const site = e.siteId ? siteById[e.siteId] : null;
                      return (
                        <button
                          key={`e-${e.id}-${idx}`}
                          onClick={() => openDay(e.date)}
                          className="w-full flex items-center justify-between text-sm py-1.5 px-2 rounded gap-2"
                        >
                          <span className="flex items-center gap-2 min-w-0">
                            <span style={{ fontSize: "0.9em" }}>{expType?.icon}</span>
                            <span className="num shrink-0" style={{ color: C.inkSoft }}>
                              {e.date.getMonth() + 1}/{e.date.getDate()}
                            </span>
                            <span className="text-xs truncate" style={{ color: C.muted }}>
                              {e.type === "other" && e.otherLabel ? e.otherLabel : expType?.label}
                              {site && ` · ${site.abbr}`}
                            </span>
                          </span>
                          <span
                            className="text-xs num shrink-0"
                            style={{ color: C.orange, fontWeight: 600 }}
                          >
                            −{won(e.amount)}원
                          </span>
                        </button>
                      );
                    })}
                </div>
              </div>
            )}

            {sites.length === 0 && (
              <div
                className="rounded-2xl p-5 md:p-6 text-center"
                style={{ background: C.card, border: `1px dashed ${C.accent}` }}
              >
                <Building2 size={28} style={{ color: C.accent, margin: "0 auto 8px" }} />
                <p className="text-sm mb-3" style={{ color: C.inkSoft }}>
                  먼저 일하는 현장을 등록해주세요
                </p>
                <button
                  onClick={() => setEditingSite("new")}
                  className="px-4 py-2 rounded-lg text-sm font-semibold"
                  style={{ background: C.accent, color: "#fff" }}
                >
                  첫 현장 추가하기
                </button>
              </div>
            )}
          </aside>
        </div>

        <footer className="mt-6 text-center text-xs" style={{ color: C.muted }}>
          예상 실수령 = 지급액 − 현장별 세금·공제(설정에서 변경) · 순수익 = 실수령 + 추가수입 − 경비 · 실제 공제액과 몇 원 차이 날 수 있어요
        </footer>
      </div>

      {/* 하단 정산 바 */}
      <div
        className="fixed left-0 right-0 bottom-0 z-40"
        style={{ background: C.card, borderTop: `1px solid ${C.border}` }}
      >
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2 px-4" style={{ height: 68 }}>
          <div className="num shrink-0" style={{ minWidth: 84 }}>
            <div className="flex justify-between text-xs" style={{ color: C.muted }}>
              <span>공수</span>
              <span style={{ color: C.ink, fontWeight: 700, fontSize: 15 }}>
                {summary.totalUnits === 0 ? "0" : fmtUnits(summary.totalUnits)}
              </span>
            </div>
            <div className="flex justify-between text-xs" style={{ color: C.muted }}>
              <span>근무일</span>
              <span style={{ color: C.ink, fontWeight: 700, fontSize: 15 }}>{summary.totalDays}</span>
            </div>
          </div>
          <button
            onClick={() => document.getElementById("sec-summary")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="rounded-full shrink-0"
            style={{ background: C.accent, color: "#fff", fontWeight: 700, fontSize: 15, padding: "12px 26px" }}
          >
            정산
          </button>
          <button
            onClick={() => document.getElementById("sec-summary")?.scrollIntoView({ behavior: "smooth", block: "start" })}
            className="text-right min-w-0"
            aria-label="월 정산 보기"
          >
            <div className="text-xs" style={{ color: C.muted }}>
              예상 실수령
            </div>
            <div className="num truncate" style={{ fontWeight: 900, fontSize: 18, color: C.accent }}>
              {won(summary.totalNet)}원
            </div>
          </button>
        </div>
      </div>

      {/* Day Modal with Tabs */}
      {selectedDate && (
        <Modal onClose={() => setSelectedKey(null)}>
          <div className="flex items-center justify-between mb-4">
            <div>
              <div className="text-xs num" style={{ color: C.muted }}>
                {selectedDate.getFullYear()}년
              </div>
              <div
                className="text-2xl num"
                style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}
              >
                {selectedDate.getMonth() + 1}월 {selectedDate.getDate()}일
                <span
                  className="text-base ml-2"
                  style={{
                    color:
                      selectedDate.getDay() === 0
                        ? C.sun
                        : selectedDate.getDay() === 6
                        ? C.sat
                        : C.muted,
                    fontWeight: 400,
                  }}
                >
                  ({WEEKDAYS[selectedDate.getDay()]})
                </span>
              </div>
            </div>
            <button
              onClick={() => setSelectedKey(null)}
              className="flex items-center justify-center rounded-lg"
              style={{ width: 36, height: 36, background: C.surface, color: C.ink }}
              aria-label="닫기"
            >
              <X size={18} />
            </button>
          </div>

          {/* Tab buttons */}
          <div className="flex gap-1 mb-4 p-1 rounded-lg" style={{ background: C.surface }}>
            <TabButton
              active={modalTab === "work"}
              onClick={() => setModalTab("work")}
              icon={<Briefcase size={14} />}
              label="공수"
              badge={selectedEntry ? "●" : null}
            />
            <TabButton
              active={modalTab === "off"}
              onClick={() => setModalTab("off")}
              icon={<Coffee size={14} />}
              label="휴무"
              badge={selectedOff ? "●" : null}
            />
            <TabButton
              active={modalTab === "expense"}
              onClick={() => setModalTab("expense")}
              icon={<Wallet size={14} />}
              label="경비"
              badge={selectedExpenses.length > 0 ? String(selectedExpenses.length) : null}
            />
          </div>

          {/* Work tab */}
          {modalTab === "work" && (
            <>
              {sites.length === 0 ? (
                <div className="text-center py-6">
                  <Building2 size={32} style={{ color: C.muted, margin: "0 auto 10px" }} />
                  <p className="text-sm mb-4" style={{ color: C.inkSoft }}>
                    등록된 현장이 없어요.
                  </p>
                  <button
                    onClick={() => {
                      setSelectedKey(null);
                      setEditingSite("new");
                    }}
                    className="px-4 py-1.5 rounded-lg text-sm font-semibold"
                    style={{ background: C.accent, color: "#fff" }}
                  >
                    현장 추가하기
                  </button>
                </div>
              ) : (
                <>
                  <div className="mb-4">
                    <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
                      현장 선택
                    </label>
                    <div
                      className="flex gap-1.5 overflow-x-auto hide-scrollbar pb-1 -mx-1 px-1"
                      style={{ scrollSnapType: "x mandatory" }}
                    >
                      {[...sites].reverse().map((s) => {
                        const active = draftSiteId === s.id;
                        return (
                          <button
                            key={s.id}
                            onClick={() => {
                              setDraftSiteId(s.id);
                              setLastUsedSiteId(s.id);
                              setDraftRate("");
                              // 새로 입력하는 날이면 이 현장의 하루 식대 기본값으로 바꿔준다
                              if (!selectedEntry) {
                                setDraftMeal(s.mealDefault ? String(s.mealDefault) : "");
                              }
                            }}
                            className="rounded-lg px-3 py-2 shrink-0 text-left"
                            style={{
                              background: active ? tint(s.color, 0.15) : C.surface,
                              border: `1.5px solid ${active ? s.color : C.border}`,
                              minWidth: 110,
                              scrollSnapAlign: "start",
                              opacity: active ? 1 : 0.5,
                            }}
                          >
                            <div className="flex items-center gap-1.5 mb-0.5">
                              <span
                                className="inline-block rounded-full shrink-0"
                                style={{ width: 8, height: 8, background: s.color }}
                              />
                              <span
                                className="text-sm truncate"
                                style={{
                                  color: active ? s.color : C.ink,
                                  fontWeight: active ? 700 : 500,
                                }}
                              >
                                {s.name}
                              </span>
                            </div>
                            <div className="text-[11px] num" style={{ color: C.muted }}>
                              {won(s.rate)}원
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mb-4">
                    <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
                      공수 선택
                    </label>
                    <div className="flex items-center justify-between gap-1 mb-2">
                      {[
                        [0.5, "#1f9d74"],
                        [1, "#2f80d1"],
                        [1.5, "#e08a12"],
                        [2, "#d8264d"],
                      ].map(([v, color]) => {
                        const active = parseFloat(inputValue) === v;
                        return (
                          <button
                            key={v}
                            onClick={() => setInputValue(String(v))}
                            aria-label={`${v}공수`}
                            className="rounded-full flex items-center justify-center num shrink-0"
                            style={{
                              width: 52,
                              height: 52,
                              background: color,
                              color: "#fff",
                              fontWeight: 700,
                              fontSize: 16,
                              opacity: active ? 1 : 0.55,
                              boxShadow: active ? `0 0 0 3px ${C.card}, 0 0 0 5px ${color}` : "none",
                            }}
                          >
                            {v.toFixed(1)}
                          </button>
                        );
                      })}
                      <button
                        onClick={() => setModalTab("off")}
                        aria-label="휴무로 입력"
                        className="rounded-full flex items-center justify-center shrink-0"
                        style={{ width: 52, height: 52, background: "#8b95a1", color: "#fff", fontWeight: 700, fontSize: 15 }}
                      >
                        휴
                      </button>
                    </div>
                    <div className="grid grid-cols-6 gap-1.5">
                      {QUICK_VALUES.filter((v) => ![0.5, 1, 1.5, 2].includes(v)).map((v) => {
                        const active = parseFloat(inputValue) === v;
                        return (
                          <button
                            key={v}
                            onClick={() => setInputValue(String(v))}
                            className="py-2 rounded-lg text-sm num"
                            style={{
                              background: active ? C.accent : C.surface,
                              color: active ? "#fff" : C.inkSoft,
                              border: `1px solid ${active ? C.accent : C.border}`,
                              fontWeight: 600,
                            }}
                          >
                            {v}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mb-4">
                    <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
                      직접 입력
                    </label>
                    <input
                      type="number"
                      inputMode="decimal"
                      step="0.25"
                      min="0"
                      value={inputValue}
                      onChange={(e) => setInputValue(e.target.value)}
                      placeholder="예: 1.5"
                      className="w-full px-3 py-2 rounded-lg text-lg num"
                      style={{
                        background: C.surface,
                        border: `1px solid ${C.border}`,
                        color: C.ink,
                        fontFamily: FONT_DISPLAY,
                        fontWeight: 600,
                      }}
                    />
                  </div>

                  {/* 단가 (그날만 바꿀 수 있음) */}
                  {draftSite && (
                    <div className="mb-4">
                      <div className="flex items-baseline justify-between mb-2">
                        <label className="text-xs font-medium" style={{ color: C.muted }}>
                          단가 (1공수)
                        </label>
                        {rateChanged ? (
                          <button
                            type="button"
                            onClick={() => setDraftRate("")}
                            className="text-xs"
                            style={{ color: C.accent, fontWeight: 600 }}
                          >
                            현장 단가로 되돌리기 ({won(draftSite.rate)}원)
                          </button>
                        ) : (
                          <span className="text-[11px]" style={{ color: C.muted }}>
                            이날만 바꿀 수 있어요
                          </span>
                        )}
                      </div>
                      <div
                        className="text-center num mb-2"
                        style={{
                          fontSize: 26,
                          fontWeight: 900,
                          letterSpacing: "-0.5px",
                          color: rateChanged ? C.accent : C.ink,
                        }}
                      >
                        {won(effectiveRate)}
                        <span style={{ fontSize: 14, fontWeight: 500, marginLeft: 2 }}>원</span>
                      </div>
                      <div className="grid grid-cols-4 gap-1.5">
                        {[-10000, -1000, 1000, 10000].map((d) => (
                          <button
                            key={d}
                            type="button"
                            onClick={() => setDraftRate(String(Math.max(0, Math.round(Number(effectiveRate)) + d)))}
                            className="py-1.5 rounded-xl text-sm num"
                            style={{ background: C.surface, color: C.inkSoft, border: `1px solid ${C.border}`, fontWeight: 600 }}
                          >
                            {d > 0 ? "+" : "−"}
                            {won(Math.abs(d))}
                          </button>
                        ))}
                      </div>
                      <input
                        type="number"
                        inputMode="numeric"
                        min="0"
                        value={draftRate}
                        onChange={(e) => setDraftRate(e.target.value)}
                        placeholder={`직접 입력 (비우면 ${won(draftSite.rate)}원)`}
                        aria-label="이날 단가 직접 입력"
                        className="w-full px-3 py-1.5 rounded-lg text-sm num mt-2"
                        style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
                      />
                    </div>
                  )}

                  {/* 야근 시간 */}
                  <div className="mb-4">
                    <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
                      야근 시간 (선택)
                    </label>
                    <div className="grid grid-cols-6 gap-1.5">
                      {[0, ...OT_OPTIONS].map((h) => {
                        const active = draftOt === h;
                        return (
                          <button
                            key={h}
                            onClick={() => setDraftOt(h)}
                            className="py-1.5 rounded-lg num leading-tight"
                            style={{
                              background: active ? C.orange : C.surface,
                              color: active ? "#fff" : C.ink,
                              border: `1px solid ${active ? C.orange : C.border}`,
                              fontWeight: 600,
                              fontSize: "0.72rem",
                            }}
                          >
                            {h === 0 ? "없음" : fmtOt(h)}
                          </button>
                        );
                      })}
                    </div>
                    {draftOt > 0 && draftSite && !(Number(draftSite.otRate) > 0) && (
                      <p className="text-[11px] mt-1.5" style={{ color: C.orange }}>
                        이 현장에 야근 시간당 단가가 없어서 시간만 기록돼요. 현장 관리에서
                        단가를 넣으면 금액에 반영됩니다.
                      </p>
                    )}
                  </div>

                  {/* 수금 */}
                  <label
                    className="mb-4 flex items-center gap-2 px-3 py-1.5 rounded-lg cursor-pointer"
                    style={{ background: draftPaid ? C.greenSoft : C.surface, border: `1px solid ${draftPaid ? C.green : C.border}` }}
                  >
                    <input
                      type="checkbox"
                      checked={draftPaid}
                      onChange={(e) => setDraftPaid(e.target.checked)}
                      aria-label="수금 완료"
                      style={{ width: 18, height: 18, accentColor: C.green }}
                    />
                    <span className="text-sm" style={{ fontWeight: 700, color: draftPaid ? C.green : C.inkSoft }}>
                      수금 완료
                    </span>
                    <span className="text-[11px] ml-auto" style={{ color: C.muted }}>
                      체크 안 하면 미수금으로 계산돼요
                    </span>
                  </label>

                  {/* 같은 날 다른 현장 (투잡) */}
                  {draftMore.map((m, i) => {
                    const ms = siteById[m.siteId];
                    const mc = ms ? ms.color : C.accent;
                    return (
                      <div
                        key={i}
                        className="mb-4 p-3 rounded-lg"
                        style={{ border: `1.5px solid ${mc}`, background: tint(mc, 0.06) }}
                      >
                        <div className="flex items-center gap-2 mb-2">
                          <span className="text-xs shrink-0" style={{ color: mc, fontWeight: 800 }}>
                            +{i + 1} 현장
                          </span>
                          <select
                            value={m.siteId || ""}
                            onChange={(e) => setMoreField(i, { siteId: e.target.value, rate: "" })}
                            aria-label={`추가 현장 ${i + 1} 선택`}
                            className="flex-1 min-w-0 px-2 py-2 rounded-lg text-sm"
                            style={{ background: C.card, border: `1px solid ${C.border}`, color: C.ink }}
                          >
                            {sites.map((s2) => (
                              <option key={s2.id} value={s2.id}>
                                {s2.name} ({won(s2.rate)}원)
                              </option>
                            ))}
                          </select>
                          <button
                            type="button"
                            onClick={() => removeMore(i)}
                            aria-label={`추가 현장 ${i + 1} 삭제`}
                            className="shrink-0 flex items-center justify-center rounded-lg"
                            style={{ width: 36, height: 38, color: C.muted, background: C.card, border: `1px solid ${C.border}` }}
                          >
                            <X size={16} />
                          </button>
                        </div>
                        <div className="grid grid-cols-5 gap-1.5 mb-2">
                          {[0.5, 1, 1.5, 2].map((v) => (
                            <button
                              key={v}
                              type="button"
                              onClick={() => setMoreField(i, { value: String(v) })}
                              aria-label={`추가 현장 ${i + 1} ${v}공수`}
                              className="py-2 rounded-lg text-sm num"
                              style={{
                                background: parseFloat(m.value) === v ? mc : C.card,
                                color: parseFloat(m.value) === v ? "#fff" : C.inkSoft,
                                border: `1px solid ${parseFloat(m.value) === v ? mc : C.border}`,
                                fontWeight: 700,
                              }}
                            >
                              {v}
                            </button>
                          ))}
                          <input
                            type="number"
                            inputMode="decimal"
                            step="0.25"
                            min="0"
                            value={m.value}
                            onChange={(e) => setMoreField(i, { value: e.target.value })}
                            placeholder="직접"
                            aria-label={`추가 현장 ${i + 1} 공수 직접 입력`}
                            className="min-w-0 px-2 py-2 rounded-lg text-sm num"
                            style={{ background: C.card, border: `1px solid ${C.border}`, color: C.ink }}
                          />
                        </div>
                        <div className="flex items-center gap-2">
                          <input
                            type="number"
                            inputMode="numeric"
                            min="0"
                            value={m.rate}
                            onChange={(e) => setMoreField(i, { rate: e.target.value })}
                            placeholder={ms ? `단가 (비우면 ${won(ms.rate)}원)` : "단가"}
                            aria-label={`추가 현장 ${i + 1} 단가`}
                            className="flex-1 min-w-0 px-2 py-2 rounded-lg text-sm num"
                            style={{ background: C.card, border: `1px solid ${C.border}`, color: C.ink }}
                          />
                          <label className="flex items-center gap-1 text-xs shrink-0" style={{ color: C.inkSoft, fontWeight: 700 }}>
                            <input
                              type="checkbox"
                              checked={m.paid}
                              onChange={(e) => setMoreField(i, { paid: e.target.checked })}
                              aria-label={`추가 현장 ${i + 1} 수금 완료`}
                              style={{ width: 16, height: 16, accentColor: C.green }}
                            />
                            수금
                          </label>
                        </div>
                        {morePreview[i] && morePreview[i].gross > 0 && (
                          <div className="text-xs num text-right mt-2" style={{ color: mc, fontWeight: 700 }}>
                            지급 {won(morePreview[i].gross)}원
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <button
                    type="button"
                    onClick={addMore}
                    disabled={sites.length === 0}
                    className="mb-4 w-full flex items-center justify-center gap-1 px-3 py-1.5 rounded-lg text-sm"
                    style={{ color: C.accent, border: `1.5px dashed ${C.accent}`, fontWeight: 700 }}
                  >
                    <Plus size={14} /> 같은 날 다른 현장 추가 (투잡)
                  </button>

                  {/* 식대 / 추가경비 */}
                  <div className="mb-4">
                    <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
                      이날 식대 · 추가경비 (선택)
                    </label>
                    <div className="space-y-2">
                      <div className="flex items-center gap-2">
                        <span
                          className="text-sm shrink-0"
                          style={{ color: C.inkSoft, width: 64 }}
                        >
                          🍱 식대
                        </span>
                        <input
                          type="number"
                          inputMode="numeric"
                          step="1000"
                          min="0"
                          value={draftMeal}
                          onChange={(e) => setDraftMeal(e.target.value)}
                          placeholder="예: 40000"
                          className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-sm num"
                          style={{
                            background: C.surface,
                            border: `1px solid ${C.border}`,
                            color: C.ink,
                          }}
                        />
                        <span className="text-xs shrink-0" style={{ color: C.muted }}>
                          원
                        </span>
                      </div>
                      <datalist id="extra-suggest">
                        {EXTRA_SUGGEST.map((x) => (
                          <option key={x} value={x} />
                        ))}
                      </datalist>
                      {draftExtras.map((ex, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="text-sm shrink-0" style={{ color: C.inkSoft, width: 64 }}>
                            {i === 0 ? "📝 추가" : ""}
                          </span>
                          <input
                            type="text"
                            list="extra-suggest"
                            value={ex.label}
                            onChange={(e) => setExtraField(i, "label", e.target.value)}
                            placeholder="항목 (예: 주유비)"
                            maxLength={20}
                            aria-label={`추가경비 ${i + 1} 항목명`}
                            className="px-3 py-1.5 rounded-lg text-sm"
                            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink, width: "36%", minWidth: 0 }}
                          />
                          <input
                            type="number"
                            inputMode="numeric"
                            step="1000"
                            min="0"
                            value={ex.amount}
                            onChange={(e) => setExtraField(i, "amount", e.target.value)}
                            placeholder="금액"
                            aria-label={`추가경비 ${i + 1} 금액`}
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-sm num"
                            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
                          />
                          <button
                            type="button"
                            onClick={() => removeExtraRow(i)}
                            aria-label={`추가경비 ${i + 1} 삭제`}
                            className="shrink-0 flex items-center justify-center rounded-lg"
                            style={{ width: 36, height: 40, color: C.muted, background: C.surface, border: `1px solid ${C.border}` }}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                      <div className="flex items-center gap-2">
                        <span className="shrink-0" style={{ width: 64 }} />
                        <button
                          type="button"
                          onClick={addExtraRow}
                          className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm"
                          style={{ color: C.accent, border: `1px dashed ${C.accent}`, fontWeight: 600 }}
                        >
                          <Plus size={14} /> 경비 추가
                        </button>
                        {draftExtras.filter((e) => Number(e.amount) > 0).length > 1 && (
                          <span className="text-xs num ml-auto" style={{ color: C.muted }}>
                            추가경비 합계 {won(previewExtra)}원
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* 추가 수입 */}
                  <div className="mb-4">
                    <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
                      이날 추가 수입 (선택 · 세금 계산에 넣지 않아요)
                    </label>
                    <div className="space-y-2">
                      {draftIncomes.map((ex, i) => (
                        <div key={i} className="flex items-center gap-2">
                          <span className="text-sm shrink-0" style={{ color: C.green, width: 64, fontWeight: 700 }}>
                            {i === 0 ? "＋ 수입" : ""}
                          </span>
                          <input
                            type="text"
                            value={ex.label}
                            onChange={(e) => setIncomeField(i, "label", e.target.value)}
                            placeholder="항목 (예: 일비)"
                            maxLength={20}
                            aria-label={`추가수입 ${i + 1} 항목명`}
                            className="px-3 py-1.5 rounded-lg text-sm"
                            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink, width: "36%", minWidth: 0 }}
                          />
                          <input
                            type="number"
                            inputMode="numeric"
                            step="1000"
                            min="0"
                            value={ex.amount}
                            onChange={(e) => setIncomeField(i, "amount", e.target.value)}
                            placeholder="금액"
                            aria-label={`추가수입 ${i + 1} 금액`}
                            className="flex-1 min-w-0 px-3 py-1.5 rounded-lg text-sm num"
                            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
                          />
                          <button
                            type="button"
                            onClick={() => removeIncomeRow(i)}
                            aria-label={`추가수입 ${i + 1} 삭제`}
                            className="shrink-0 flex items-center justify-center rounded-lg"
                            style={{ width: 36, height: 40, color: C.muted, background: C.surface, border: `1px solid ${C.border}` }}
                          >
                            <X size={16} />
                          </button>
                        </div>
                      ))}
                      <div className="flex items-center gap-2">
                        <span className="shrink-0" style={{ width: 64 }} />
                        <button
                          type="button"
                          onClick={addIncomeRow}
                          className="flex items-center gap-1 px-3 py-2 rounded-lg text-sm"
                          style={{ color: C.green, border: `1px dashed ${C.green}`, fontWeight: 600 }}
                        >
                          <Plus size={14} /> 수입 추가
                        </button>
                        {previewIncome > 0 && (
                          <span className="text-xs num ml-auto" style={{ color: C.green }}>
                            추가수입 {won(previewIncome)}원
                          </span>
                        )}
                      </div>
                    </div>
                  </div>

                  {draftSite && ((Number.isFinite(previewValue) && previewValue > 0) || previewIncome > 0 || previewMealIncome > 0) && (
                    <div
                      className="mb-4 p-3 rounded-lg space-y-1.5"
                      style={{
                        background: tint(draftSite.color, 0.08),
                        border: `1px dashed ${tint(draftSite.color, 0.3)}`,
                      }}
                    >
                      {previewGross > 0 && (<>
                      <div className="flex justify-between text-xs">
                        <span style={{ color: C.muted }}>
                          {draftSite.name} × {fmtUnits(previewValue)}공수
                        </span>
                        <span className="num" style={{ color: C.inkSoft }}>
                          {won(previewBase)}원
                        </span>
                      </div>
                      {draftOt > 0 && (
                        <div className="flex justify-between text-xs">
                          <span style={{ color: C.muted }}>
                            야근 {fmtOt(draftOt)}
                            {Number(draftSite.otRate) > 0
                              ? ` × ${won(draftSite.otRate)}원`
                              : ""}
                          </span>
                          <span className="num" style={{ color: C.inkSoft }}>
                            +{won(previewOtPay)}원
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between text-xs">
                        <span style={{ color: C.muted }}>
                          세금 ({TAX_TYPES.find((t) => t.id === (draftSite.taxType || "free"))?.short || "3.3%"} 예상)
                        </span>
                        <span className="num" style={{ color: C.muted }}>
                          −{won(previewTax)}원
                        </span>
                      </div>
                      <div
                        className="flex justify-between text-sm pt-1.5"
                        style={{ borderTop: `1px dashed ${tint(draftSite.color, 0.3)}` }}
                      >
                        <span style={{ color: C.green, fontWeight: 600 }}>예상 실수령</span>
                        <span
                          className="num font-semibold"
                          style={{ color: C.green, fontFamily: FONT_DISPLAY }}
                        >
                          {won(previewNet)}원
                        </span>
                      </div>
                      </>)}
                      {previewMealIncome > 0 && (
                        <div className="flex justify-between text-xs">
                          <span style={{ color: C.green }}>식대 (받는 돈 · 세금 없음)</span>
                          <span className="num" style={{ color: C.green }}>+{won(previewMealIncome)}원</span>
                        </div>
                      )}
                      {previewIncome > 0 && (
                        <div className="flex justify-between text-xs">
                          <span style={{ color: C.green }}>추가 수입 (세금 없음)</span>
                          <span className="num" style={{ color: C.green }}>+{won(previewIncome)}원</span>
                        </div>
                      )}
                      {previewNet + previewMealIncome + previewIncome > 0 && (previewMealIncome > 0 || previewIncome > 0) && (
                        <div
                          className="flex justify-between text-sm pt-1.5"
                          style={{ borderTop: `1px dashed ${tint(draftSite.color, 0.3)}` }}
                        >
                          <span style={{ color: C.accent, fontWeight: 800 }}>내가 받는 돈</span>
                          <span className="num" style={{ color: C.accent, fontWeight: 800 }}>
                            {won(previewNet + previewMealIncome + previewIncome)}원
                          </span>
                        </div>
                      )}
                      {(previewMealIncome > 0 ? 0 : previewMeal) + previewExtra > 0 && (
                        <div className="flex justify-between text-xs">
                          <span style={{ color: C.orange }}>
                            식대·추가경비 (경비로 기록)
                          </span>
                          <span className="num" style={{ color: C.orange }}>
                            {won((previewMealIncome > 0 ? 0 : previewMeal) + previewExtra)}원
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2">
                    {selectedEntry && (
                      <button
                        onClick={deleteDay}
                        className="flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg text-sm"
                        style={{
                          background: C.surface,
                          color: C.muted,
                          border: `1px solid ${C.border}`,
                        }}
                      >
                        <Trash2 size={16} /> 삭제
                      </button>
                    )}
                    <button
                      onClick={saveDay}
                      disabled={!draftSiteId}
                      className="flex-1 py-2 rounded-lg text-sm font-semibold"
                      style={{
                        background: draftSiteId ? C.accent : C.border,
                        color: "#fff",
                        opacity: draftSiteId ? 1 : 0.6,
                      }}
                    >
                      {previewAllGross + previewMealIncome + previewIncome > 0 ? `저장 (지급 ${won(previewAllGross + previewMealIncome + previewIncome)}원)` : "저장"}
                    </button>
                  </div>
                </>
              )}
            </>
          )}

          {/* Off-day tab */}
          {modalTab === "off" && (
            <>
              <div className="mb-4">
                <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
                  휴무 사유 (직접 입력)
                </label>
                <div className="flex gap-1.5 flex-wrap mb-2">
                  {OFFDAY_TYPES.filter(t => t.id !== "other").map((t) => (
                    <button
                      key={t.id}
                      onClick={() => setDraftOffMemo(t.label)}
                      className="px-3 py-1.5 rounded-lg text-xs"
                      style={{
                        background: draftOffMemo === t.label ? t.color : C.surface,
                        color: draftOffMemo === t.label ? "#fff" : C.ink,
                        border: `1px solid ${draftOffMemo === t.label ? t.color : C.border}`,
                        fontWeight: 600,
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
                <input
                  value={draftOffMemo}
                  onChange={(e) => setDraftOffMemo(e.target.value)}
                  placeholder="예: 정기 건강검진, 개인 사정 등"
                  maxLength={50}
                  className="w-full px-3 py-3 rounded-lg text-sm"
                  style={{
                    background: C.surface,
                    border: `1px solid ${C.border}`,
                    color: C.ink,
                  }}
                />
              </div>

              {selectedEntry && (
                <div
                  className="mb-4 p-3 rounded-lg text-xs"
                  style={{
                    background: tint(C.accent, 0.08),
                    border: `1px dashed ${tint(C.accent, 0.3)}`,
                    color: C.accentDark,
                  }}
                >
                  ⚠️ 이 날에 공수 기록({fmtUnits(selectedEntry.value)})이 있어요.
                  휴무로 저장하면 공수 기록은 삭제됩니다.
                </div>
              )}

              <div className="flex gap-2">
                {selectedOff && (
                  <button
                    onClick={deleteOffDay}
                    className="flex items-center justify-center gap-1.5 px-4 py-3 rounded-lg text-sm"
                    style={{
                      background: C.surface,
                      color: C.muted,
                      border: `1px solid ${C.border}`,
                    }}
                  >
                    <Trash2 size={16} /> 삭제
                  </button>
                )}
                <button
                  onClick={saveOffDay}
                  className="flex-1 py-3 rounded-lg text-sm font-semibold"
                  style={{ background: C.accent, color: "#fff" }}
                >
                  저장
                </button>
              </div>
            </>
          )}

          {/* Expense tab */}
          {modalTab === "expense" && (
            <>
              {selectedExpenses.length === 0 ? (
                <div className="text-center py-6" style={{ color: C.muted }}>
                  <Receipt size={32} style={{ margin: "0 auto 10px" }} />
                  <p className="text-sm">이 날 등록된 경비가 없어요</p>
                </div>
              ) : (
                <div className="space-y-2 mb-4">
                  {selectedExpenses.map((exp) => {
                    const expType = expTypeById[exp.type];
                    const site = exp.siteId ? siteById[exp.siteId] : null;
                    return (
                      <div
                        key={exp.id}
                        className="rounded-xl p-3"
                        style={{
                          background: tint(C.orange, 0.08),
                          border: `1px solid ${tint(C.orange, 0.2)}`,
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span style={{ fontSize: "1.2em" }}>{expType?.icon}</span>
                            <div className="min-w-0">
                              <div
                                className="text-sm font-semibold truncate"
                                style={{ color: C.ink }}
                              >
                                {exp.type === "other" && exp.otherLabel ? exp.otherLabel : expType?.label}
                              </div>
                              <div className="text-xs" style={{ color: C.muted }}>
                                {site ? site.name : "공통/미지정"}
                                {exp.memo && ` · ${exp.memo}`}
                              </div>
                            </div>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className="num font-semibold"
                              style={{ color: C.orange, fontFamily: FONT_DISPLAY }}
                            >
                              {won(exp.amount)}원
                            </span>
                            <button
                              onClick={() =>
                                setEditingExpense({ dateKey: selectedKey, expense: exp })
                              }
                              className="flex items-center justify-center rounded ml-1"
                              style={{
                                width: 28,
                                height: 28,
                                background: C.card,
                                color: C.inkSoft,
                                border: `1px solid ${C.border}`,
                              }}
                              aria-label="편집"
                            >
                              <Pencil size={12} />
                            </button>
                            <button
                              onClick={() => deleteExpense(selectedKey, exp.id)}
                              className="flex items-center justify-center rounded"
                              style={{
                                width: 28,
                                height: 28,
                                background: C.card,
                                color: C.muted,
                                border: `1px solid ${C.border}`,
                              }}
                              aria-label="삭제"
                            >
                              <Trash2 size={12} />
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  <div
                    className="flex items-baseline justify-between pt-2"
                    style={{ borderTop: `1px dashed ${C.border}` }}
                  >
                    <span className="text-sm" style={{ color: C.muted }}>
                      합계
                    </span>
                    <span
                      className="num"
                      style={{
                        color: C.orange,
                        fontFamily: FONT_DISPLAY,
                        fontWeight: 700,
                        fontSize: "1.1rem",
                      }}
                    >
                      {won(selectedExpenses.reduce((s, e) => s + e.amount, 0))}원
                    </span>
                  </div>
                </div>
              )}

              <button
                onClick={() =>
                  setEditingExpense({
                    dateKey: selectedKey,
                    expense: { type: "transport", amount: 0, memo: "", siteId: null },
                  })
                }
                className="w-full flex items-center justify-center gap-1.5 py-3 rounded-lg text-sm font-semibold"
                style={{ background: C.orange, color: "#fff" }}
              >
                <Plus size={16} /> 경비 추가
              </button>
            </>
          )}
        </Modal>
      )}

      {/* Expense Edit Modal */}
      {editingExpense && (
        <ExpenseEditModal
          dateKey={editingExpense.dateKey}
          expense={editingExpense.expense}
          sites={sites}
          siteById={siteById}
          workUnits={workUnits}
          onClose={() => setEditingExpense(null)}
          onSave={(data) => {
            addExpense(editingExpense.dateKey, data);
            setEditingExpense(null);
          }}
        />
      )}

      {/* Sites List Modal */}
      {showSitesList && !editingSite && (
        <Modal onClose={() => setShowSitesList(false)}>
          <div className="flex items-center justify-between mb-5">
            <h3 className="text-xl" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
              현장 관리
            </h3>
            <button
              onClick={() => setShowSitesList(false)}
              className="flex items-center justify-center rounded-lg"
              style={{ width: 36, height: 36, background: C.surface, color: C.ink }}
              aria-label="닫기"
            >
              <X size={18} />
            </button>
          </div>

          {sites.length === 0 ? (
            <div className="text-center py-8">
              <Building2 size={36} style={{ color: C.muted, margin: "0 auto 10px" }} />
              <p className="text-sm" style={{ color: C.muted }}>
                등록된 현장이 없어요
              </p>
            </div>
          ) : (
            <div className="space-y-2 mb-4">
              {sites.map((s) => {
                const count = entriesCountForSite(s.id);
                return (
                  <div
                    key={s.id}
                    className="rounded-xl p-3 flex items-center gap-3"
                    style={{
                      background: tint(s.color, 0.08),
                      border: `1px solid ${tint(s.color, 0.25)}`,
                    }}
                  >
                    <div
                      className="flex items-center justify-center rounded-md shrink-0"
                      style={{
                        width: 40,
                        height: 40,
                        background: s.color,
                        color: "#fff",
                        fontFamily: FONT_DISPLAY,
                        fontWeight: 700,
                        fontSize: 13,
                      }}
                    >
                      {s.abbr}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-semibold truncate" style={{ color: C.ink }}>
                        {s.name}
                      </div>
                      <div className="text-xs num" style={{ color: C.muted }}>
                        1공수 {won(s.rate)}원 {count > 0 && `· ${count}건 기록`}
                      </div>
                      {s.company && (
                        <div className="text-xs truncate" style={{ color: C.inkSoft }}>
                          {s.company}
                        </div>
                      )}
                    </div>
                    <button
                      onClick={() => setEditingSite(s)}
                      className="flex items-center justify-center rounded-lg shrink-0"
                      style={{
                        width: 34,
                        height: 34,
                        background: C.card,
                        color: C.inkSoft,
                        border: `1px solid ${C.border}`,
                      }}
                      aria-label="편집"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      onClick={() => setConfirmDeleteSite(s)}
                      className="flex items-center justify-center rounded-lg shrink-0"
                      style={{
                        width: 34,
                        height: 34,
                        background: C.card,
                        color: C.muted,
                        border: `1px solid ${C.border}`,
                      }}
                      aria-label="삭제"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          <button
            onClick={() => setEditingSite("new")}
            className="w-full flex items-center justify-center gap-1.5 py-3 rounded-lg text-sm font-semibold"
            style={{ background: C.accent, color: "#fff" }}
          >
            <Plus size={16} /> 현장 추가
          </button>
          <button
            onClick={() => setShowTax(true)}
            className="w-full mt-2 flex items-center justify-center gap-1.5 py-3 rounded-lg text-sm"
            style={{ color: C.accent, border: `1px solid ${C.accent}`, fontWeight: 700 }}
          >
            <Receipt size={16} /> 세금 설정
          </button>
        </Modal>
      )}

      {editingSite && (
        <SiteEditModal
          site={editingSite === "new" ? null : editingSite}
          onClose={() => setEditingSite(null)}
          photos={editingSite === "new" ? null : sitePhotos[editingSite.id]}
          onSave={(s, photos) => {
            upsertSite(s);
            setSitePhotos((prev) => {
              const { [s.id]: _old, ...rest } = prev;
              return Object.keys(photos).length ? { ...rest, [s.id]: photos } : rest;
            });
            setEditingSite(null);
          }}
          existingColors={sites.map((s) => s.color)}
          onOpenTax={() => setShowTax(true)}
        />
      )}

      {showTax && (
        <TaxSettingsModal
          settings={taxSettings}
          onClose={() => setShowTax(false)}
          onChange={(t) => setTaxSettings(normalizeTaxSettings(t))}
        />
      )}

      {showStats && (
        <StatsModal
          cursor={cursor}
          sites={sites}
          workUnits={workUnits}
          offDays={offDays}
          expenses={expenses}
          taxSettings={taxSettings}
          onClose={() => setShowStats(false)}
        />
      )}

      {confirmDeleteSite && (
        <Modal onClose={() => setConfirmDeleteSite(null)}>
          <h3 className="text-lg mb-2" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
            현장 삭제
          </h3>
          <p className="text-sm mb-4" style={{ color: C.inkSoft }}>
            <span className="font-semibold" style={{ color: confirmDeleteSite.color }}>
              {confirmDeleteSite.name}
            </span>{" "}
            을(를) 삭제할까요?
            {entriesCountForSite(confirmDeleteSite.id) > 0 && (
              <>
                <br />
                <span style={{ color: C.accent }}>
                  이 현장의 공수 기록 {entriesCountForSite(confirmDeleteSite.id)}건이 함께
                  삭제됩니다. (경비는 미지정으로 변경)
                </span>
              </>
            )}
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirmDeleteSite(null)}
              className="flex-1 py-3 rounded-lg text-sm"
              style={{
                background: C.surface,
                color: C.inkSoft,
                border: `1px solid ${C.border}`,
              }}
            >
              취소
            </button>
            <button
              onClick={() => {
                deleteSiteCascade(confirmDeleteSite.id);
                setConfirmDeleteSite(null);
              }}
              className="flex-1 py-3 rounded-lg text-sm font-semibold"
              style={{ background: C.accent, color: "#fff" }}
            >
              삭제
            </button>
          </div>
        </Modal>
      )}

      {showBulk && (
        <BulkModal
          sites={sites}
          siteById={siteById}
          workUnits={workUnits}
          initialMonth={cursor}
          onApply={applyBulk}
          onClose={() => setShowBulk(false)}
        />
      )}

      {showData && (
        <DataModal
          currentData={currentData()}
          sites={sites}
          siteById={siteById}
          workUnits={workUnits}
          offDays={offDays}
          expenses={expenses}
          expTypeById={expTypeById}
          initialYear={cursor.getFullYear()}
          lastBackup={lastBackup}
          onBackedUp={() => {
            markBackupDone();
            setLastBackup(getLastBackup());
          }}
          onRestore={restoreData}
          onClose={() => setShowData(false)}
        />
      )}

      {showTeamModal && (
        <TeamModal
          workers={workers}
          sites={sites}
          siteById={siteById}
          teamWork={teamWork}
          dailyReports={dailyReports}
          today={today}
          onClose={() => setShowTeamModal(false)}
          onAddWorker={() => setEditingWorker({ new: true })}
          onEditWorker={(w) => setEditingWorker(w)}
          onDeleteWorker={(w) => setConfirmDeleteWorker(w)}
          onSetTeamWork={setTeamWorkValue}
          onSaveReport={upsertDailyReport}
        />
      )}

      {editingWorker && (
        <WorkerEditor
          worker={editingWorker.new ? null : editingWorker}
          sites={sites}
          onClose={() => setEditingWorker(null)}
          onSave={(w) => {
            upsertWorker(w);
            setEditingWorker(null);
          }}
        />
      )}

      {confirmDeleteWorker && (
        <Modal onClose={() => setConfirmDeleteWorker(null)}>
          <h3
            className="text-lg mb-2"
            style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: C.ink }}
          >
            팀원 삭제
          </h3>
          <p className="text-sm mb-5" style={{ color: C.inkSoft }}>
            "{confirmDeleteWorker.name}" 님을 삭제하면 기록된 공수 데이터도 함께 삭제됩니다.
            계속할까요?
          </p>
          <div className="flex gap-2">
            <button
              onClick={() => setConfirmDeleteWorker(null)}
              className="flex-1 py-3 rounded-lg text-sm"
              style={{
                background: C.surface,
                color: C.inkSoft,
                border: `1px solid ${C.border}`,
              }}
            >
              취소
            </button>
            <button
              onClick={() => {
                deleteWorkerCascade(confirmDeleteWorker.id);
                setConfirmDeleteWorker(null);
              }}
              className="flex-1 py-3 rounded-lg text-sm font-semibold"
              style={{ background: C.accent, color: "#fff" }}
            >
              삭제
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ==================== Tab Button ====================
function TabButton({ active, onClick, icon, label, badge }) {
  return (
    <button
      onClick={onClick}
      className="flex-1 flex items-center justify-center gap-1 py-2 rounded-md text-sm relative"
      style={{
        background: active ? C.card : "transparent",
        color: active ? C.ink : C.muted,
        fontWeight: active ? 600 : 500,
        boxShadow: active ? "0 1px 2px rgba(0,0,0,0.05)" : "none",
      }}
    >
      {icon}
      <span>{label}</span>
      {badge && (
        <span
          style={{
            fontSize: "0.7em",
            color: C.accent,
            fontWeight: 700,
            marginLeft: 2,
          }}
        >
          {badge}
        </span>
      )}
    </button>
  );
}

// ==================== Expense Edit Modal ====================
function ExpenseEditModal({ dateKey, expense, sites, siteById, workUnits, onClose, onSave }) {
  const isNew = !expense.id;
  const [type, setType] = useState(expense.type || "transport");
  const [otherLabel, setOtherLabel] = useState(expense.otherLabel || "");
  const [amount, setAmount] = useState(expense.amount ? String(expense.amount) : "");
  const [memo, setMemo] = useState(expense.memo || "");

  // Auto-link site: if work entry exists on this day, default to that site
  const workEntry = workUnits[dateKey];
  const [siteId, setSiteId] = useState(
    expense.siteId !== undefined ? expense.siteId : workEntry ? workEntry.siteId : null
  );

  const canSave = Number(amount) > 0 && (type !== "other" || otherLabel.trim().length > 0);

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      id: expense.id,
      type,
      otherLabel: type === "other" ? otherLabel.trim() : "",
      amount: Math.round(Number(amount)),
      memo: memo.trim(),
      siteId: siteId,
    });
  };

  const d = parseKey(dateKey);

  return (
    <Modal onClose={onClose}>
      <div className="flex items-center gap-2 mb-5">
        <button
          onClick={onClose}
          className="flex items-center justify-center rounded-lg"
          style={{ width: 36, height: 36, background: C.surface, color: C.ink }}
          aria-label="뒤로"
        >
          <ArrowLeft size={18} />
        </button>
        <h3 className="text-xl flex-1" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
          {isNew ? "경비 추가" : "경비 편집"}
        </h3>
        <span className="text-xs num" style={{ color: C.muted }}>
          {d.getMonth() + 1}/{d.getDate()}
        </span>
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
            분류
          </label>
          <div className="grid grid-cols-5 gap-1.5">
            {EXPENSE_TYPES.map((t) => {
              const active = type === t.id;
              return (
                <button
                  key={t.id}
                  onClick={() => setType(t.id)}
                  className="py-2.5 rounded-lg text-xs flex flex-col items-center gap-0.5"
                  style={{
                    background: active ? tint(C.orange, 0.15) : C.surface,
                    color: active ? C.orange : C.ink,
                    border: `1px solid ${active ? C.orange : C.border}`,
                    fontWeight: active ? 600 : 500,
                  }}
                >
                  <span style={{ fontSize: "1.2em" }}>{t.icon}</span>
                  <span style={{ fontSize: "0.85em" }}>{t.label}</span>
                </button>
              );
            })}
          </div>
          {type === "other" && (
            <input
              type="text"
              value={otherLabel}
              onChange={(e) => setOtherLabel(e.target.value)}
              placeholder="항목명 직접 입력 (예: 주차비, 공구구입)"
              maxLength={20}
              className="mt-2 w-full px-3 py-2.5 rounded-lg text-sm"
              style={{
                background: C.surface,
                border: `1px solid ${C.orange}`,
                color: C.ink,
              }}
              autoFocus
            />
          )}
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            금액 (원)
          </label>
          <input
            type="number"
            inputMode="numeric"
            step="1000"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="예: 8000"
            autoFocus={isNew}
            className="w-full px-3 py-3 rounded-lg text-lg num"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.ink,
              fontFamily: FONT_DISPLAY,
              fontWeight: 600,
            }}
          />
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            연결 현장 {workEntry && <span style={{ color: C.green }}>(근무일 자동 연결됨)</span>}
          </label>
          <div
            className="flex gap-1.5 overflow-x-auto hide-scrollbar pb-1 -mx-1 px-1"
            style={{ scrollSnapType: "x mandatory" }}
          >
            <button
              onClick={() => setSiteId(null)}
              className="rounded-lg px-3 py-2 shrink-0 text-left"
              style={{
                background: siteId === null ? tint(C.orange, 0.15) : C.surface,
                border: `1.5px solid ${siteId === null ? C.orange : C.border}`,
                minWidth: 100,
                scrollSnapAlign: "start",
              }}
            >
              <div className="text-sm font-semibold" style={{ color: siteId === null ? C.orange : C.ink }}>
                공통/미지정
              </div>
              <div className="text-[11px]" style={{ color: C.muted }}>
                개인비용 등
              </div>
            </button>
            {sites.map((s) => {
              const active = siteId === s.id;
              return (
                <button
                  key={s.id}
                  onClick={() => setSiteId(s.id)}
                  className="rounded-lg px-3 py-2 shrink-0 text-left"
                  style={{
                    background: active ? tint(s.color, 0.15) : C.surface,
                    border: `1.5px solid ${active ? s.color : C.border}`,
                    minWidth: 110,
                    scrollSnapAlign: "start",
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="inline-block rounded-full shrink-0"
                      style={{ width: 8, height: 8, background: s.color }}
                    />
                    <span
                      className="text-sm font-semibold truncate"
                      style={{ color: active ? s.color : C.ink }}
                    >
                      {s.name}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            메모 (선택)
          </label>
          <input
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="예: 점심 식사"
            maxLength={50}
            className="w-full px-3 py-3 rounded-lg text-sm"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.ink,
            }}
          />
        </div>
      </div>

      <button
        onClick={handleSave}
        disabled={!canSave}
        className="w-full mt-5 py-3 rounded-lg text-sm font-semibold"
        style={{
          background: canSave ? C.orange : C.border,
          color: "#fff",
          opacity: canSave ? 1 : 0.6,
        }}
      >
        {isNew ? "추가" : "저장"}
      </button>
    </Modal>
  );
}

// 사진 한 칸: 촬영 / 갤러리 선택, 누르면 크게 보기, 교체·삭제
function PhotoSlot({ kind, src, onChange }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [zoom, setZoom] = useState(false);
  const pick = async (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    setBusy(true);
    setError("");
    try {
      onChange(await shrinkPhoto(file, kind.max));
    } catch {
      setError("이 사진은 읽을 수 없어요. 다른 사진으로 해 주세요.");
    } finally {
      setBusy(false);
    }
  };
  const btn = { background: C.card, border: `1px solid ${C.border}`, color: C.ink, minHeight: 40 };
  return (
    <div className="min-w-0">
      <div className="text-xs mb-1.5 font-medium" style={{ color: C.muted }}>
        {kind.label}
      </div>
      <button
        type="button"
        onClick={() => setZoom(true)}
        disabled={!src}
        aria-label={src ? `${kind.label} 크게 보기` : `${kind.label} 없음`}
        className="w-full rounded-lg overflow-hidden flex items-center justify-center text-xs"
        style={{ height: 110, background: C.card, border: `1px ${src ? "solid" : "dashed"} ${C.border}`, color: C.muted }}
      >
        {busy ? "불러오는 중…" : src ? (
          <img src={src} alt={kind.label} style={{ width: "100%", height: "100%", objectFit: "contain" }} />
        ) : "사진 없음"}
      </button>
      <div className="grid grid-cols-2 gap-1 mt-1">
        <label className="flex items-center justify-center gap-1 rounded-lg text-xs cursor-pointer" style={btn}>
          <Camera size={14} /> 촬영
          <input type="file" accept="image/*" capture="environment" onChange={pick} disabled={busy} className="sr-only" aria-label={`${kind.label} 촬영`} />
        </label>
        <label className="flex items-center justify-center gap-1 rounded-lg text-xs cursor-pointer" style={btn}>
          <ImageIcon size={14} /> 갤러리
          <input type="file" accept="image/*" onChange={pick} disabled={busy} className="sr-only" aria-label={`${kind.label} 갤러리`} />
        </label>
      </div>
      {src && (
        <button
          type="button"
          onClick={() => onChange(null)}
          aria-label={`${kind.label} 삭제`}
          className="w-full mt-1 flex items-center justify-center gap-1 rounded-lg text-xs"
          style={{ color: C.muted, minHeight: 36 }}
        >
          <Trash2 size={13} /> 삭제
        </button>
      )}
      {error && <p className="text-xs mt-1" style={{ color: C.accent }}>{error}</p>}
      {zoom && src && (
        <div
          className="fixed inset-0 flex items-center justify-center p-3"
          style={{ background: "rgba(0,0,0,0.88)", zIndex: 70 }}
          onClick={() => setZoom(false)}
          role="dialog"
          aria-label={`${kind.label} 크게 보기 창`}
        >
          <img src={src} alt={kind.label} style={{ maxWidth: "100%", maxHeight: "88vh", objectFit: "contain" }} />
          <button type="button" aria-label="사진 닫기" className="absolute flex items-center justify-center rounded-full" style={{ top: 14, right: 14, width: 44, height: 44, background: "rgba(255,255,255,0.9)", color: "#111" }}>
            <X size={22} />
          </button>
        </div>
      )}
    </div>
  );
}

// ==================== Site Edit Modal (same as before) ====================
function SiteEditModal({ site, photos: savedPhotos, onClose, onSave, existingColors, onOpenTax }) {
  const isNew = !site;
  const [name, setName] = useState(site?.name || "");
  const [abbr, setAbbr] = useState(site?.abbr || "");
  const [rate, setRate] = useState(site?.rate ? String(site.rate) : "200000");
  const [otRate, setOtRate] = useState(site?.otRate ? String(site.otRate) : "");
  const [mealIncome, setMealIncome] = useState(site?.mealIncome !== false);
  const [mealDefault, setMealDefault] = useState(
    site?.mealDefault ? String(site.mealDefault) : ""
  );
  const [color, setColor] = useState(
    site?.color ||
      PALETTE.find((c) => !existingColors.includes(c)) ||
      PALETTE[0]
  );
  const [abbrEdited, setAbbrEdited] = useState(!!site?.abbr);
  const [company, setCompany] = useState(site?.company || "");
  const [bizNo, setBizNo] = useState(formatBizNo(site?.bizNo));
  const [photos, setPhotos] = useState(savedPhotos || {});
  const bizBad = bizNo !== "" && !isValidBizNo(bizNo);
  const [manager, setManager] = useState(site?.manager || "");
  const [phone, setPhone] = useState(site?.phone || "");
  const [address, setAddress] = useState(site?.address || "");
  const [memo, setMemo] = useState(site?.memo || "");
  const [payDay, setPayDay] = useState(site?.payDay ? String(site.payDay) : "");
  const [taxType, setTaxType] = useState(site?.taxType || "free");
  const [taxPct, setTaxPct] = useState(site?.taxPct ? String(site.taxPct) : "");
  const colorChoices = site?.color && !PALETTE.includes(site.color) ? [site.color, ...PALETTE] : PALETTE;

  useEffect(() => {
    if (!abbrEdited) {
      setAbbr(suggestAbbr(name));
    }
  }, [name, abbrEdited]);

  const canSave = name.trim().length > 0 && abbr.trim().length > 0 && Number(rate) > 0;

  const handleSave = () => {
    if (!canSave) return;
    onSave({
      id: site?.id || genId(),
      name: name.trim(),
      abbr: abbr.trim().slice(0, 3),
      rate: Number(rate),
      otRate: Number(otRate) > 0 ? Math.round(Number(otRate)) : 0,
      mealDefault: Number(mealDefault) > 0 ? Math.round(Number(mealDefault)) : 0,
      mealIncome,
      color,
      company: company.trim(),
      bizNo: bizDigits(bizNo),
      manager: manager.trim(),
      phone: phone.trim(),
      address: address.trim(),
      memo: memo.trim(),
      payDay: Number(payDay) >= 1 && Number(payDay) <= 31 ? Math.round(Number(payDay)) : 0,
      taxType,
      taxPct: taxType === "custom" && Number(taxPct) > 0 ? Number(taxPct) : 0,
    }, photos);
  };

  return (
    <Modal onClose={onClose}>
      <div className="flex items-center gap-2 mb-5">
        {!isNew && (
          <button
            onClick={onClose}
            className="flex items-center justify-center rounded-lg"
            style={{ width: 36, height: 36, background: C.surface, color: C.ink }}
            aria-label="뒤로"
          >
            <ArrowLeft size={18} />
          </button>
        )}
        <h3 className="text-xl flex-1" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
          {isNew ? "현장 추가" : "현장 편집"}
        </h3>
        {isNew && (
          <button
            onClick={onClose}
            className="flex items-center justify-center rounded-lg"
            style={{ width: 36, height: 36, background: C.surface, color: C.ink }}
            aria-label="닫기"
          >
            <X size={18} />
          </button>
        )}
      </div>

      <div className="space-y-4">
        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            현장 이름
          </label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 강남 A빌딩"
            maxLength={20}
            className="w-full px-3 py-3 rounded-lg"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.ink,
              fontSize: "1rem",
            }}
          />
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            약자 (달력 표시용, 1~3자)
          </label>
          <input
            type="text"
            value={abbr}
            onChange={(e) => {
              setAbbr(e.target.value.slice(0, 3));
              setAbbrEdited(true);
            }}
            placeholder="예: 강A"
            maxLength={3}
            className="w-full px-3 py-3 rounded-lg"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.ink,
              fontSize: "1rem",
              fontFamily: FONT_DISPLAY,
              fontWeight: 600,
            }}
          />
        </div>

        <div
          className="rounded-xl p-3 space-y-3"
          style={{ background: C.surface, border: `1px solid ${C.border}` }}
        >
          <div className="flex items-center gap-1.5 text-sm" style={{ color: C.ink, fontWeight: 700 }}>
            <Building2 size={15} /> 돈 받을 업체 <span className="text-xs" style={{ color: C.muted, fontWeight: 500 }}>(선택)</span>
          </div>
          <div>
            <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
              업체명
            </label>
            <input
              type="text"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
              placeholder="사업자등록증에 적힌 상호"
              maxLength={40}
              aria-label="업체명"
              className="w-full px-3 py-3 rounded-lg"
              style={{ background: C.card, border: `1px solid ${C.border}`, color: C.ink, fontSize: "1rem" }}
            />
          </div>
          <div>
            <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
              사업자번호
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={bizNo}
              onChange={(e) => setBizNo(formatBizNo(e.target.value))}
              placeholder="000-00-00000"
              aria-label="사업자번호"
              className="w-full px-3 py-3 rounded-lg num"
              style={{ background: C.card, border: `1px solid ${C.border}`, color: C.ink, fontSize: "1rem" }}
            />
            {bizBad && (
              <p className="text-xs mt-1" style={{ color: C.accent }}>
                {bizDigits(bizNo).length < 10
                  ? `숫자 10자리예요. 지금 ${bizDigits(bizNo).length}자리`
                  : "없는 번호 형식이에요. 숫자를 다시 확인해 주세요."}
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
                담당자 이름
              </label>
              <input
                type="text"
                value={manager}
                onChange={(e) => setManager(e.target.value)}
                maxLength={20}
                aria-label="담당자"
                className="w-full px-3 py-2.5 rounded-lg text-sm"
                style={{ background: C.card, border: `1px solid ${C.border}`, color: C.ink }}
              />
            </div>
            <div>
              <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
                전화번호
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                maxLength={20}
                aria-label="전화번호"
                className="w-full px-3 py-2.5 rounded-lg text-sm num"
                style={{ background: C.card, border: `1px solid ${C.border}`, color: C.ink }}
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            {PHOTO_KINDS.map((k) => (
              <PhotoSlot
                key={k.id}
                kind={k}
                src={photos[k.id]}
                onChange={(v) =>
                  setPhotos((prev) => {
                    const { [k.id]: _old, ...rest } = prev;
                    return v ? { ...rest, [k.id]: v } : rest;
                  })
                }
              />
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            1공수 단가 (원)
          </label>
          <input
            type="number"
            inputMode="numeric"
            step="1000"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            className="w-full px-3 py-3 rounded-lg num"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.ink,
              fontSize: "1.1rem",
              fontFamily: FONT_DISPLAY,
              fontWeight: 600,
            }}
          />
          <div className="flex gap-1.5 mt-2 flex-wrap">
            {[150000, 180000, 200000, 220000, 250000, 300000].map((v) => (
              <button
                key={v}
                onClick={() => setRate(String(v))}
                className="px-3 py-1 rounded-full text-xs num"
                style={{
                  background: Number(rate) === v ? C.accentSoft : C.surface,
                  border: `1px solid ${Number(rate) === v ? C.accent : C.border}`,
                  color: Number(rate) === v ? C.accentDark : C.inkSoft,
                }}
              >
                {won(v)}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            야근 시간당 단가 (원, 선택)
          </label>
          <input
            type="number"
            inputMode="numeric"
            step="1000"
            min="0"
            value={otRate}
            onChange={(e) => setOtRate(e.target.value)}
            placeholder="예: 44000 (비우면 야근 금액 없음)"
            className="w-full px-3 py-3 rounded-lg num"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.ink,
              fontSize: "1rem",
              fontFamily: FONT_DISPLAY,
              fontWeight: 600,
            }}
          />
          <p className="text-[11px] mt-1" style={{ color: C.muted }}>
            공수 입력 시 야근 시간을 고르면 시간 × 이 단가가 지급액에 더해져요.
          </p>
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            하루 식대 기본값 (원, 선택)
          </label>
          <input
            type="number"
            inputMode="numeric"
            step="1000"
            min="0"
            value={mealDefault}
            onChange={(e) => setMealDefault(e.target.value)}
            placeholder="예: 40000"
            className="w-full px-3 py-3 rounded-lg num"
            style={{
              background: C.surface,
              border: `1px solid ${C.border}`,
              color: C.ink,
              fontSize: "1rem",
              fontFamily: FONT_DISPLAY,
              fontWeight: 600,
            }}
          />
          <p className="text-[11px] mt-1" style={{ color: C.muted }}>
            넣어두면 이 현장 공수를 입력할 때 식대 칸이 자동으로 채워져요.
          </p>
          <label className="flex items-center gap-2 mt-2 text-sm" style={{ color: C.inkSoft, fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={mealIncome}
              onChange={(e) => setMealIncome(e.target.checked)}
              aria-label="식대는 회사에서 받는 돈"
              style={{ width: 18, height: 18, accentColor: C.green }}
            />
            식대는 회사에서 받는 돈 (지급액에 더함 · 세금 없음)
          </label>
        </div>


        <div>
          <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
            세금 종류 (이 현장 급여에서 빼는 금액)
          </label>
          <div className="grid grid-cols-2 gap-1.5">
            {TAX_TYPES.map((t) => {
              const active = taxType === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setTaxType(t.id)}
                  className="px-2 py-2.5 rounded-lg text-sm text-left"
                  style={{
                    background: active ? C.accentSoft : C.surface,
                    border: `1.5px solid ${active ? C.accent : C.border}`,
                    color: active ? C.accentDark : C.inkSoft,
                    fontWeight: active ? 800 : 500,
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
          {taxType === "custom" && (
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              min="0"
              value={taxPct}
              onChange={(e) => setTaxPct(e.target.value)}
              placeholder="세율 % (예: 10)"
              aria-label="직접 입력 세율"
              className="w-full px-3 py-2.5 rounded-lg text-sm num mt-2"
              style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
            />
          )}
          {onOpenTax && (
            <button
              type="button"
              onClick={onOpenTax}
              className="mt-2 text-xs px-3 py-2 rounded-lg"
              style={{ color: C.accent, border: `1px solid ${C.accent}`, fontWeight: 700 }}
            >
              세금 설정 (세율 보기·수정)
            </button>
          )}
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            정산일 (매월 몇 일, 선택)
          </label>
          <input
            type="number"
            inputMode="numeric"
            min="1"
            max="31"
            value={payDay}
            onChange={(e) => setPayDay(e.target.value)}
            placeholder="예: 25"
            aria-label="정산일"
            className="w-full px-3 py-3 rounded-lg num"
            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink, fontSize: "1rem" }}
          />
          <p className="text-[11px] mt-1" style={{ color: C.muted }}>
            넣으면 수금·미수금 표시가 켜져요.
          </p>
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            주소 (선택)
          </label>
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            maxLength={80}
            aria-label="주소"
            className="w-full px-3 py-2.5 rounded-lg text-sm"
            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
          />
        </div>

        <div>
          <label className="text-xs mb-1.5 block font-medium" style={{ color: C.muted }}>
            메모 (선택)
          </label>
          <textarea
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            maxLength={200}
            rows={2}
            aria-label="현장 메모"
            className="w-full px-3 py-2.5 rounded-lg text-sm"
            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
          />
        </div>

        <div>
          <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
            색상
          </label>
          <div className="flex gap-2 flex-wrap">
            {colorChoices.map((c) => {
              const active = color === c;
              return (
                <button
                  key={c}
                  onClick={() => setColor(c)}
                  className="rounded-full flex items-center justify-center"
                  style={{
                    width: 36,
                    height: 36,
                    background: c,
                    border: active ? `3px solid ${C.ink}` : `2px solid ${C.border}`,
                    color: "#fff",
                  }}
                  aria-label={`색상 ${c}`}
                >
                  {active && (
                    <span style={{ fontSize: 16, fontWeight: 700, lineHeight: 1 }}>✓</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <button
        onClick={handleSave}
        disabled={!canSave}
        className="w-full mt-5 py-3 rounded-lg text-sm font-semibold"
        style={{
          background: canSave ? C.accent : C.border,
          color: "#fff",
          opacity: canSave ? 1 : 0.6,
        }}
      >
        {isNew ? "추가" : "저장"}
      </button>
    </Modal>
  );
}

function TaxSettingsModal({ settings, onClose, onChange }) {
  const t = normalizeTaxSettings(settings);
  const [draft, setDraft] = useState(() => {
    const d = {};
    for (const k of Object.keys(DEFAULT_TAX_SETTINGS)) d[k] = String(t[k]);
    return d;
  });
  const commit = (next) => {
    setDraft(next);
    onChange(next);
  };
  const set = (k, v) => commit({ ...draft, [k]: v });
  const reset = () => {
    const d = {};
    for (const k of Object.keys(DEFAULT_TAX_SETTINGS)) d[k] = String(DEFAULT_TAX_SETTINGS[k]);
    commit(d);
  };
  const eff = normalizeTaxSettings(draft);
  const ins = insuranceOf(1000000, eff);
  const field = (k, label, unit = "%", step = "0.01") => (
    <div key={k}>
    <div className="flex items-center gap-2 py-1.5">
      <span className="text-sm flex-1" style={{ color: C.inkSoft }}>
        {label}
      </span>
      <input
        type="number"
        inputMode="decimal"
        step={step}
        min="0"
        value={draft[k]}
        onChange={(e) => set(k, e.target.value)}
        aria-label={label}
        className="px-2 py-2 rounded-lg text-sm num text-right"
        style={{ width: 96, background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
      />
      <span className="text-xs" style={{ color: C.muted, width: 18 }}>
        {unit}
      </span>
    </div>
    </div>
  );
  return (
    <Modal onClose={onClose}>
      <div className="flex items-center gap-2 mb-4">
        <h3 className="text-xl flex-1" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
          세금 설정
        </h3>
        <button
          onClick={reset}
          className="flex items-center gap-1 px-3 py-2 rounded-lg text-xs"
          style={{ background: C.surface, color: C.inkSoft, border: `1px solid ${C.border}`, fontWeight: 700 }}
        >
          <RotateCcw size={13} /> 초기화
        </button>
        <button
          onClick={onClose}
          aria-label="닫기"
          className="flex items-center justify-center rounded-lg"
          style={{ width: 36, height: 36, background: C.surface, color: C.ink }}
        >
          <X size={18} />
        </button>
      </div>
      <p className="text-[11px] mb-3" style={{ color: C.muted }}>
        세율은 해마다 바뀔 수 있어요. 바뀌면 여기서 고치세요. 모든 금액은 "예상"이고, 실제 공제액과 몇 원 차이 날 수 있어요.
      </p>

      <div className="rounded-xl p-3 mb-3" style={{ border: `1px solid ${C.border}` }}>
        <div className="text-sm mb-1" style={{ fontWeight: 800, color: C.ink }}>프리랜서 (3.3%)</div>
        {field("freePct", "사업소득 + 지방소득세", "%", "0.01")}
      </div>

      <div className="rounded-xl p-3 mb-3" style={{ border: `1px solid ${C.border}` }}>
        <div className="text-sm mb-1" style={{ fontWeight: 800, color: C.ink }}>일용직 (일당마다 계산)</div>
        {field("dailyDeduct", "하루 공제액", "원", "1000")}
        {field("dailyPct", "소득세율 (6% × 45%)", "%", "0.01")}
        {field("localPct", "지방소득세 (소득세의)", "%", "0.01")}
        {field("minTax", "소액부징수 (소득세 미만이면 0원)", "원", "100")}
        <p className="text-[11px] mt-1" style={{ color: C.muted }}>
          (일당 − 공제액) × 소득세율, 거기에 지방소득세를 더해요.
        </p>
      </div>

      <div className="rounded-xl p-3 mb-3" style={{ border: `1px solid ${C.border}` }}>
        <div className="text-sm mb-1" style={{ fontWeight: 800, color: C.ink }}>4대보험 (근로자 부담)</div>
        {field("pensionPct", "국민연금", "%", "0.01")}
        {field("healthPct", "건강보험", "%", "0.01")}
        {field("carePct", "장기요양 (건강보험료의)", "%", "0.01")}
        {field("employPct", "고용보험", "%", "0.01")}
        <p className="text-[11px] mt-1 num" style={{ color: C.muted }}>
          100만원 기준 합계 {won(ins.total)}원 (연금 {won(ins.pension)} · 건강 {won(ins.health)} · 요양 {won(ins.care)} · 고용 {won(ins.employ)})
        </p>
      </div>
      <p className="text-[11px]" style={{ color: C.muted }}>
        직접 입력 %(사업자 등)는 현장 편집에서 현장마다 정해요.
      </p>
    </Modal>
  );
}

function StatsModal({ cursor, sites, workUnits, offDays, expenses, taxSettings, onClose }) {
  const [tab, setTab] = useState("month");
  const [ym, setYm] = useState({ y: cursor.getFullYear(), m: cursor.getMonth() });
  const base = { sites, workUnits, offDays, expenses, expenseTypeIds: EXPENSE_TYPES.map((t) => t.id), offTypeIds: OFFDAY_TYPES.map((t) => t.id), taxSettings };
  const monthOf = (y, m) => computeMonth({ ...base, year: y, month: m });
  const shift = (d) =>
    setYm(({ y, m }) => {
      const t = y * 12 + m + d;
      return { y: Math.floor(t / 12), m: t % 12 };
    });
  const cur = monthOf(ym.y, ym.m);
  const prev = (() => {
    const t = ym.y * 12 + ym.m - 1;
    return monthOf(Math.floor(t / 12), t % 12);
  })();
  const trend = [2, 1, 0].map((back) => {
    const t = ym.y * 12 + ym.m - back;
    const y = Math.floor(t / 12);
    const m = t % 12;
    return { y, m, s: monthOf(y, m) };
  });
  const year = computeYear({ ...base, year: ym.y });
  const avg = (g, d) => (d > 0 ? Math.floor((g * 2 + d) / (d * 2)) : 0); // 일 평균 (반올림)
  const pct = (a, b) => (b > 0 ? `${a >= b ? "+" : "−"}${(Math.round((Math.abs(a - b) * 1000) / b) / 10).toFixed(1)}%` : "-");
  const rows = [
    ["총 지급액", cur.totalGross, prev.totalGross, "원"],
    ["예상 실수령", cur.totalNet, prev.totalNet, "원"],
    ["근무일", cur.totalDays, prev.totalDays, "일"],
    ["총 공수", cur.totalUnits, prev.totalUnits, "공수"],
    ["일 평균 지급액", avg(cur.totalGross, cur.totalDays), avg(prev.totalGross, prev.totalDays), "원"],
  ];
  const maxNet = Math.max(1, ...trend.map((x) => x.s.totalNet));
  const siteYear = {};
  for (const { summary } of year.months)
    for (const p of summary.perSite) {
      const a = (siteYear[p.site.id] = siteYear[p.site.id] || { site: p.site, days: 0, units: 0, gross: 0, net: 0 });
      a.days += p.workDays;
      a.units += Math.round(p.totalUnits * 100);
      a.gross += p.gross;
      a.net += p.net;
    }
  const siteRows = Object.values(siteYear).filter((a) => a.days > 0).sort((a, b) => b.gross - a.gross);
  const tabs = [["month", "월별"], ["compare", "비교"], ["site", "현장별"]];
  return (
    <Modal onClose={onClose}>
      <div className="flex items-center gap-2 mb-3">
        <h3 className="text-xl flex-1" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700 }}>
          통계
        </h3>
        <button onClick={onClose} aria-label="닫기" className="flex items-center justify-center rounded-lg" style={{ width: 36, height: 36, background: C.surface, color: C.ink }}>
          <X size={18} />
        </button>
      </div>
      <div className="flex gap-1 mb-3 p-1 rounded-lg" style={{ background: C.surface }}>
        {tabs.map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className="flex-1 py-2 rounded-md text-sm"
            style={{ background: tab === id ? C.accent : "transparent", color: tab === id ? "#fff" : C.inkSoft, fontWeight: 800 }}
          >
            {label}
          </button>
        ))}
      </div>
      {tab !== "site" && (
        <div className="flex items-center justify-between mb-3">
          <button onClick={() => shift(-1)} aria-label="이전 달" className="rounded-lg flex items-center justify-center" style={{ width: 36, height: 36, background: C.surface }}>
            <ChevronLeft size={18} />
          </button>
          <span className="num" style={{ fontWeight: 800 }}>
            {ym.y}년 {ym.m + 1}월
          </span>
          <button onClick={() => shift(1)} aria-label="다음 달" className="rounded-lg flex items-center justify-center" style={{ width: 36, height: 36, background: C.surface }}>
            <ChevronRight size={18} />
          </button>
        </div>
      )}

      {tab === "month" && (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {[
              ["총 지급액", `${won(cur.totalGross)}원`, C.ink],
              ["예상 실수령", `${won(cur.totalNet)}원`, C.accent],
              ["근무일", `${cur.totalDays}일`, C.ink],
              ["총 공수", fmtUnits(cur.totalUnits), C.ink],
              ["일 평균 지급액", `${won(avg(cur.totalGross, cur.totalDays))}원`, C.ink],
              ["세금·공제(예상)", `${won(cur.totalTax)}원`, C.muted],
            ].map(([k, v, c]) => (
              <div key={k} className="rounded-xl p-3" style={{ background: C.surface }}>
                <div className="text-[11px]" style={{ color: C.muted }}>{k}</div>
                <div className="num" style={{ fontWeight: 900, color: c, fontSize: "1.05rem" }}>{v}</div>
              </div>
            ))}
          </div>
          <div className="rounded-xl p-3 space-y-1" style={{ border: `1px solid ${C.border}` }}>
            <div className="flex justify-between text-sm"><span style={{ color: C.green }}>추가 수입</span><span className="num">+{won(cur.totalIncome)}원</span></div>
            <div className="flex justify-between text-sm"><span style={{ color: C.orange }}>경비</span><span className="num">−{won(cur.totalExpenses)}원</span></div>
            <div className="flex justify-between text-sm pt-1" style={{ borderTop: `1px dashed ${C.border}`, fontWeight: 800 }}><span>예상 순수익</span><span className="num">{won(cur.finalProfit)}원</span></div>
            {cur.totalUnpaidGross > 0 && (
              <div className="flex justify-between text-sm" style={{ color: C.sun, fontWeight: 700 }}><span>미수금(예상 실수령)</span><span className="num">{won(cur.totalUnpaidNet)}원</span></div>
            )}
          </div>
        </div>
      )}

      {tab === "compare" && (
        <div>
          <div className="text-[11px] mb-2" style={{ color: C.muted }}>
            {ym.y}년 {ym.m + 1}월을 바로 전 달과 비교해요.
          </div>
          <div className="rounded-xl overflow-hidden mb-4" style={{ border: `1px solid ${C.border}` }}>
            {rows.map(([k, a, b, unit], i) => {
              const up = a >= b;
              return (
                <div key={k} className="flex items-center gap-2 px-3 py-2.5 text-sm" style={{ borderTop: i ? `1px solid ${C.borderSoft}` : "none" }}>
                  <span className="flex-1" style={{ color: C.inkSoft }}>{k}</span>
                  <span className="num" style={{ fontWeight: 800 }}>{unit === "원" ? won(a) : fmtUnits(a)}{unit}</span>
                  <span className="num text-xs" style={{ width: 58, textAlign: "right", fontWeight: 800, color: a === b ? C.muted : up ? C.green : C.sun }}>
                    {pct(a, b)}
                  </span>
                </div>
              );
            })}
          </div>
          <div className="text-sm mb-2" style={{ fontWeight: 800 }}>최근 3개월 실수령</div>
          <div className="flex items-end gap-3" style={{ height: 120 }}>
            {trend.map(({ y, m, s: ts }) => (
              <div key={`${y}-${m}`} className="flex-1 flex flex-col items-center justify-end h-full">
                <span className="num text-[10px] mb-1" style={{ color: C.inkSoft }}>{won(ts.totalNet)}</span>
                <div style={{ width: "100%", height: `${Math.round((ts.totalNet * 80) / maxNet)}px`, minHeight: 2, background: C.accent, borderRadius: 4 }} />
                <span className="text-[11px] mt-1" style={{ color: C.muted }}>{m + 1}월</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === "site" && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <button onClick={() => setYm(({ y, m }) => ({ y: y - 1, m }))} aria-label="이전 해" className="rounded-lg flex items-center justify-center" style={{ width: 36, height: 36, background: C.surface }}>
              <ChevronLeft size={18} />
            </button>
            <span className="num" style={{ fontWeight: 800 }}>{ym.y}년 현장별</span>
            <button onClick={() => setYm(({ y, m }) => ({ y: y + 1, m }))} aria-label="다음 해" className="rounded-lg flex items-center justify-center" style={{ width: 36, height: 36, background: C.surface }}>
              <ChevronRight size={18} />
            </button>
          </div>
          {siteRows.length === 0 ? (
            <p className="text-sm text-center py-6" style={{ color: C.muted }}>이 해에는 기록이 없어요.</p>
          ) : (
            <div className="space-y-2 mb-4">
              {siteRows.map((a) => (
                <div key={a.site.id} className="rounded-xl p-3" style={{ background: tint(a.site.color, 0.08), border: `1px solid ${tint(a.site.color, 0.25)}` }}>
                  <div className="flex items-center gap-2 mb-0.5">
                    <span className="rounded-full" style={{ width: 9, height: 9, background: a.site.color }} />
                    <span className="text-sm" style={{ fontWeight: 800 }}>{a.site.name}</span>
                  </div>
                  <div className="flex justify-between text-xs num" style={{ color: C.muted }}>
                    <span>{a.days}일 · {fmtUnits(a.units / 100)}공수</span>
                    <span>지급 {won(a.gross)}원</span>
                  </div>
                  <div className="text-right num text-sm" style={{ color: C.green, fontWeight: 800 }}>실수령 {won(a.net)}원</div>
                </div>
              ))}
            </div>
          )}
          <div className="text-sm mb-2" style={{ fontWeight: 800 }}>{ym.y}년 월별</div>
          <div className="rounded-xl overflow-hidden" style={{ border: `1px solid ${C.border}` }}>
            <div className="grid text-[11px] px-2 py-1.5" style={{ gridTemplateColumns: "34px 1fr 1fr 1.4fr", background: C.gridHead, color: C.muted, fontWeight: 700 }}>
              <span>월</span><span className="text-right">근무일</span><span className="text-right">공수</span><span className="text-right">실수령</span>
            </div>
            {year.months.map(({ month, summary: ms }) => (
              <div key={month} className="grid text-xs num px-2 py-1.5" style={{ gridTemplateColumns: "34px 1fr 1fr 1.4fr", borderTop: `1px solid ${C.borderSoft}` }}>
                <span>{month + 1}월</span>
                <span className="text-right">{ms.totalDays}</span>
                <span className="text-right">{fmtUnits(ms.totalUnits)}</span>
                <span className="text-right">{won(ms.totalNet)}</span>
              </div>
            ))}
            <div className="grid text-xs num px-2 py-1.5" style={{ gridTemplateColumns: "34px 1fr 1fr 1.4fr", borderTop: `1px solid ${C.border}`, fontWeight: 800, background: C.gridHead }}>
              <span>합계</span>
              <span className="text-right">{year.totals.workDays}</span>
              <span className="text-right">{fmtUnits(year.totals.totalUnits)}</span>
              <span className="text-right">{won(year.totals.net)}</span>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

function StatRow({ label, value, unit, displayFont = false, big = false }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-sm" style={{ color: C.muted }}>
        {label}
      </span>
      <span className="flex items-baseline gap-1">
        <span
          className="num"
          style={{
            fontWeight: 700,
            fontFamily: displayFont ? FONT_DISPLAY : "inherit",
            color: C.ink,
            fontSize: big ? "1.5rem" : "1.15rem",
            lineHeight: 1,
          }}
        >
          {value}
        </span>
        <span className="text-xs" style={{ color: C.muted }}>
          {unit}
        </span>
      </span>
    </div>
  );
}

function AmountRow({ label, value, color, minus = false, bold = false }) {
  return (
    <div className="flex items-baseline justify-between">
      <span className="text-sm" style={{ color: C.muted }}>
        {label}
      </span>
      <span
        className="num"
        style={{ color, fontWeight: bold ? 700 : 500, fontSize: "0.95rem" }}
      >
        {minus && value > 0 ? "−" : ""}
        {won(value)}원
      </span>
    </div>
  );
}

function Modal({ children, onClose }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      style={{ background: "rgba(31, 27, 22, 0.55)" }}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl p-5 sm:p-6"
        style={{
          background: C.card,
          border: `1px solid ${C.border}`,
          maxHeight: "92vh",
          overflowY: "auto",
          boxShadow: "0 -8px 32px rgba(31, 27, 22, 0.2)",
        }}
      >
        {children}
      </div>
    </div>
  );
}

// ==================== Team Modal (팀 관리: 팀원/공수체크/작업일보) ====================
function TeamModal({
  workers,
  sites,
  siteById,
  teamWork,
  dailyReports,
  today,
  onClose,
  onAddWorker,
  onEditWorker,
  onDeleteWorker,
  onSetTeamWork,
  onSaveReport,
}) {
  const [tab, setTab] = useState("workers"); // workers | gongsu | report
  const [selDate, setSelDate] = useState(dateKey(today));

  const activeWorkers = workers.filter((w) => w.active !== false);
  const dayMap = teamWork[selDate] || {};

  // 월간 합계 (선택한 날짜가 속한 달)
  const [y, m] = selDate.split("-").map(Number);
  const monthTotals = useMemo(() => {
    const totals = {};
    for (const w of workers) totals[w.id] = 0;
    for (const [k, map] of Object.entries(teamWork)) {
      const [ky, km] = k.split("-").map(Number);
      if (ky === y && km === m) {
        for (const [wid, val] of Object.entries(map)) {
          totals[wid] = (totals[wid] || 0) + val;
        }
      }
    }
    return totals;
  }, [teamWork, y, m, workers]);

  return (
    <Modal onClose={onClose}>
      <div className="flex items-center justify-between mb-4">
        <h3
          className="text-lg flex items-center gap-2"
          style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: C.ink }}
        >
          <Users size={18} /> 팀 관리
        </h3>
        <button onClick={onClose} style={{ color: C.muted }}>
          <X size={20} />
        </button>
      </div>

      <div
        className="grid grid-cols-3 gap-1 p-1 rounded-lg mb-4"
        style={{ background: C.surface }}
      >
        <TabButton
          active={tab === "workers"}
          onClick={() => setTab("workers")}
          icon={<Users size={14} />}
          label="팀원"
        />
        <TabButton
          active={tab === "gongsu"}
          onClick={() => setTab("gongsu")}
          icon={<Briefcase size={14} />}
          label="공수체크"
        />
        <TabButton
          active={tab === "report"}
          onClick={() => setTab("report")}
          icon={<ClipboardList size={14} />}
          label="작업일보"
        />
      </div>

      {tab === "workers" && (
        <div>
          <button
            onClick={onAddWorker}
            className="w-full flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-medium mb-3"
            style={{ background: C.accent, color: "#fff" }}
          >
            <Plus size={16} /> 팀원 추가
          </button>
          {activeWorkers.length === 0 && (
            <p className="text-sm text-center py-6" style={{ color: C.muted }}>
              아직 등록된 팀원이 없어요
            </p>
          )}
          <div className="space-y-2">
            {workers.map((w) => {
              const site = w.siteId ? siteById[w.siteId] : null;
              return (
                <div
                  key={w.id}
                  className="flex items-center justify-between p-3 rounded-lg"
                  style={{ background: C.surface, border: `1px solid ${C.borderSoft}` }}
                >
                  <div>
                    <div className="text-sm font-medium" style={{ color: C.ink }}>
                      {w.name}
                      {w.active === false && (
                        <span className="ml-1.5 text-xs" style={{ color: C.muted }}>
                          (비활성)
                        </span>
                      )}
                    </div>
                    <div className="text-xs mt-0.5" style={{ color: C.muted }}>
                      {w.role || "팀원"}
                      {site ? ` · ${site.name}` : ""}
                      {w.rate ? ` · ${won(w.rate)}원/공수` : ""}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button onClick={() => onEditWorker(w)} style={{ color: C.muted }}>
                      <Pencil size={16} />
                    </button>
                    <button onClick={() => onDeleteWorker(w)} style={{ color: C.muted }}>
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {tab === "gongsu" && (
        <div>
          <input
            type="date"
            value={selDate}
            onChange={(e) => setSelDate(e.target.value)}
            className="w-full mb-3 px-3 py-2 rounded-lg text-sm"
            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
          />
          {activeWorkers.length === 0 ? (
            <p className="text-sm text-center py-6" style={{ color: C.muted }}>
              먼저 "팀원" 탭에서 팀원을 등록해주세요
            </p>
          ) : (
            <div className="space-y-3">
              {activeWorkers.map((w) => {
                const val = dayMap[w.id] || 0;
                return (
                  <div
                    key={w.id}
                    className="p-3 rounded-lg"
                    style={{ background: C.surface, border: `1px solid ${C.borderSoft}` }}
                  >
                    <div className="flex items-center justify-between mb-2">
                      <span className="text-sm font-medium" style={{ color: C.ink }}>
                        {w.name}
                      </span>
                      <span className="text-sm num" style={{ color: C.accent, fontWeight: 700 }}>
                        {val > 0 ? val : "-"}
                      </span>
                    </div>
                    <div className="flex gap-1.5 flex-wrap">
                      {[0, 0.5, 1, 1.5, 2].map((v) => (
                        <button
                          key={v}
                          onClick={() => onSetTeamWork(selDate, w.id, v === 0 ? null : v)}
                          className="px-2.5 py-1.5 rounded-md text-xs num"
                          style={{
                            background: val === v ? C.accent : C.card,
                            color: val === v ? "#fff" : C.inkSoft,
                            border: `1px solid ${val === v ? C.accent : C.border}`,
                            fontWeight: val === v ? 700 : 500,
                          }}
                        >
                          {v === 0 ? "없음" : v}
                        </button>
                      ))}
                    </div>

                    <WorkerMiniCalendar
                      year={y}
                      month={m}
                      workerId={w.id}
                      teamWork={teamWork}
                      selDate={selDate}
                    />
                  </div>
                );
              })}

              <div
                className="mt-4 p-3 rounded-lg"
                style={{ background: tint(C.accent, 0.08) }}
              >
                <div className="text-xs mb-2" style={{ color: C.muted }}>
                  {y}년 {m}월 팀원별 공수 합계
                </div>
                <div className="space-y-1">
                  {activeWorkers.map((w) => (
                    <div key={w.id} className="flex justify-between text-sm">
                      <span style={{ color: C.inkSoft }}>{w.name}</span>
                      <span className="num" style={{ color: C.ink, fontWeight: 600 }}>
                        {monthTotals[w.id] || 0}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {tab === "report" && (
        <DailyReportEditor
          selDate={selDate}
          setSelDate={setSelDate}
          sites={sites}
          workers={activeWorkers}
          dayMap={dayMap}
          report={dailyReports[selDate]}
          onSave={(data) => onSaveReport(selDate, data)}
        />
      )}
    </Modal>
  );
}

// ==================== Worker Editor ====================
function WorkerEditor({ worker, sites, onClose, onSave }) {
  const [name, setName] = useState(worker?.name || "");
  const [role, setRole] = useState(worker?.role || "");
  const [siteId, setSiteId] = useState(worker?.siteId || (sites[0]?.id ?? null));
  const [rate, setRate] = useState(worker?.rate ? String(worker.rate) : "150000");
  const [active, setActive] = useState(worker?.active !== false);

  const handleSave = () => {
    if (!name.trim()) return;
    onSave({
      id: worker?.id || genId("w"),
      name: name.trim(),
      role: role.trim(),
      siteId,
      rate: Number(rate) || 0,
      active,
    });
  };

  return (
    <Modal onClose={onClose}>
      <h3
        className="text-lg mb-4"
        style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: C.ink }}
      >
        {worker ? "팀원 수정" : "팀원 추가"}
      </h3>

      <div className="space-y-3">
        <div>
          <label className="text-xs mb-1 block" style={{ color: C.muted }}>
            이름
          </label>
          <input
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="예: 김철수"
            className="w-full px-3 py-2.5 rounded-lg text-sm"
            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
          />
        </div>
        <div>
          <label className="text-xs mb-1 block" style={{ color: C.muted }}>
            직급 / 역할
          </label>
          <input
            value={role}
            onChange={(e) => setRole(e.target.value)}
            placeholder="예: 계장공, 보조"
            className="w-full px-3 py-2.5 rounded-lg text-sm"
            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
          />
        </div>
        <div>
          <label className="text-xs mb-1 block" style={{ color: C.muted }}>
            소속 현장
          </label>
          <select
            value={siteId || ""}
            onChange={(e) => setSiteId(e.target.value || null)}
            className="w-full px-3 py-2.5 rounded-lg text-sm"
            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
          >
            <option value="">미지정</option>
            {sites.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="text-xs mb-1 block" style={{ color: C.muted }}>
            공수 단가 (원)
          </label>
          <input
            type="number"
            value={rate}
            onChange={(e) => setRate(e.target.value)}
            className="w-full px-3 py-2.5 rounded-lg text-sm num"
            style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
          />
        </div>
        <label className="flex items-center gap-2 text-sm" style={{ color: C.inkSoft }}>
          <input type="checkbox" checked={active} onChange={(e) => setActive(e.target.checked)} />
          활성 (현재 근무 중)
        </label>
      </div>

      <div className="flex gap-2 mt-5">
        <button
          onClick={onClose}
          className="flex-1 py-3 rounded-lg text-sm"
          style={{ background: C.surface, color: C.inkSoft, border: `1px solid ${C.border}` }}
        >
          취소
        </button>
        <button
          onClick={handleSave}
          disabled={!name.trim()}
          className="flex-1 py-3 rounded-lg text-sm font-semibold"
          style={{ background: C.accent, color: "#fff", opacity: name.trim() ? 1 : 0.5 }}
        >
          저장
        </button>
      </div>
    </Modal>
  );
}

// ==================== Daily Report Editor (일일 작업일보) ====================
function DailyReportEditor({ selDate, setSelDate, sites, workers, dayMap, report, onSave }) {
  const presentWorkerIds = Object.keys(dayMap || {});
  const presentWorkers = workers.filter((w) => presentWorkerIds.includes(w.id));

  const [siteId, setSiteId] = useState(report?.siteId || sites[0]?.id || null);
  const [content, setContent] = useState(report?.content || "");
  const [note, setNote] = useState(report?.note || "");
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    setSiteId(report?.siteId || sites[0]?.id || null);
    setContent(report?.content || "");
    setNote(report?.note || "");
    setCopied(false);
    setSaved(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selDate]);

  const siteName = sites.find((s) => s.id === siteId)?.name || "";

  const buildReportText = () => {
    const lines = [];
    lines.push(`[일일 작업일보] ${selDate}`);
    if (siteName) lines.push(`현장: ${siteName}`);
    lines.push(
      `참여 인원: ${
        presentWorkers.length > 0
          ? presentWorkers.map((w) => `${w.name}(${dayMap[w.id]})`).join(", ")
          : "없음"
      }`
    );
    lines.push("");
    lines.push("[작업 내용]");
    lines.push(content || "(미입력)");
    if (note.trim()) {
      lines.push("");
      lines.push("[특이사항]");
      lines.push(note);
    }
    return lines.join("\n");
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(buildReportText());
      setCopied(true);
      setTimeout(() => setCopied(false), 1500);
    } catch {}
  };

  const handleSave = () => {
    onSave({ siteId, content, note });
    setSaved(true);
    setTimeout(() => setSaved(false), 1500);
  };

  return (
    <div>
      <input
        type="date"
        value={selDate}
        onChange={(e) => setSelDate(e.target.value)}
        className="w-full mb-3 px-3 py-2 rounded-lg text-sm"
        style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
      />

      <div className="mb-3">
        <label className="text-xs mb-1 block" style={{ color: C.muted }}>
          현장
        </label>
        <select
          value={siteId || ""}
          onChange={(e) => setSiteId(e.target.value || null)}
          className="w-full px-3 py-2.5 rounded-lg text-sm"
          style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
        >
          {sites.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      <div
        className="mb-3 p-3 rounded-lg"
        style={{ background: tint(C.accent, 0.08) }}
      >
        <div className="text-xs mb-1.5" style={{ color: C.muted }}>
          참여 인원 (해당일 공수입력 기준)
        </div>
        <div className="text-sm" style={{ color: C.ink }}>
          {presentWorkers.length > 0
            ? presentWorkers.map((w) => `${w.name}(${dayMap[w.id]})`).join(", ")
            : "공수체크 탭에서 먼저 인원별 공수를 입력해주세요"}
        </div>
      </div>

      <div className="mb-3">
        <label className="text-xs mb-1 block" style={{ color: C.muted }}>
          작업 내용
        </label>
        <textarea
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={4}
          placeholder="오늘 진행한 작업 내용을 적어주세요"
          className="w-full px-3 py-2.5 rounded-lg text-sm"
          style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
        />
      </div>

      <div className="mb-4">
        <label className="text-xs mb-1 block" style={{ color: C.muted }}>
          특이사항 (안전·자재·지연 등)
        </label>
        <textarea
          value={note}
          onChange={(e) => setNote(e.target.value)}
          rows={2}
          placeholder="없으면 비워두세요"
          className="w-full px-3 py-2.5 rounded-lg text-sm"
          style={{ background: C.surface, border: `1px solid ${C.border}`, color: C.ink }}
        />
      </div>

      <div className="flex gap-2">
        <button
          onClick={handleCopy}
          className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-lg text-sm"
          style={{ background: C.surface, color: C.inkSoft, border: `1px solid ${C.border}` }}
        >
          {copied ? <Check size={15} /> : <Copy size={15} />}
          {copied ? "복사됨" : "텍스트 복사"}
        </button>
        <button
          onClick={handleSave}
          className="flex-1 flex items-center justify-center gap-1.5 py-3 rounded-lg text-sm font-semibold"
          style={{ background: saved ? "#2d5f4e" : C.accent, color: "#fff" }}
        >
          {saved ? <Check size={15} /> : null}
          {saved ? "저장됨" : "저장"}
        </button>
      </div>
      {saved && (
        <p className="text-xs text-center mt-2" style={{ color: "#2d5f4e" }}>
          작업일보가 저장되었습니다
        </p>
      )}
    </div>
  );
}

// ==================== Worker Mini Calendar (개인별 공수 달력) ====================
function WorkerMiniCalendar({ year, month, workerId, teamWork, selDate }) {
  const first = new Date(year, month - 1, 1);
  const startDow = first.getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells = [];
  for (let i = 0; i < startDow; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  return (
    <div className="mt-3 pt-3" style={{ borderTop: `1px dashed ${C.borderSoft}` }}>
      <div className="grid grid-cols-7 gap-0.5 mb-1">
        {WEEKDAYS.map((w) => (
          <div
            key={w}
            className="text-center"
            style={{ fontSize: 9, color: C.muted }}
          >
            {w}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((d, i) => {
          if (!d) return <div key={i} />;
          const k = `${year}-${pad(month)}-${pad(d)}`;
          const val = teamWork[k]?.[workerId];
          const isSel = k === selDate;
          const isToday = (() => {
            const t = new Date();
            return (
              t.getFullYear() === year &&
              t.getMonth() + 1 === month &&
              t.getDate() === d
            );
          })();
          return (
            <div
              key={i}
              className="aspect-square flex flex-col items-center justify-center rounded"
              style={{
                background: val ? tint(C.accent, 0.16) : "transparent",
                border: isSel
                  ? `1.5px solid ${C.accent}`
                  : isToday
                  ? `1px solid ${C.border}`
                  : "1px solid transparent",
              }}
            >
              <span style={{ fontSize: 9, color: val ? C.ink : C.muted }}>{d}</span>
              {val ? (
                <span
                  className="num"
                  style={{ fontSize: 9, color: C.accent, fontWeight: 700, lineHeight: 1 }}
                >
                  {val}
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
    </div>
  );
}

// ==================== 안내 배너 (읽기 실패 / 저장 실패 / 백업 알림) ====================
function NoticeBanners({
  loadIssues,
  saveFailed,
  showReminder,
  lastBackup,
  onOpenData,
  onSnooze,
  onDownloadRaw,
  onResolveIssue,
}) {
  const boxStyle = (bg, border) => ({
    background: bg,
    border: `1px solid ${border}`,
    borderRadius: 12,
    padding: "12px 14px",
  });
  const btn = (primary) => ({
    background: primary ? C.accent : C.card,
    color: primary ? "#fff" : C.inkSoft,
    border: `1px solid ${primary ? C.accent : C.border}`,
    borderRadius: 8,
    padding: "8px 12px",
    fontSize: 13,
    fontWeight: 600,
  });
  if (!loadIssues.length && !saveFailed && !showReminder) return null;
  const days = lastBackup ? Math.floor((Date.now() - lastBackup) / 86400000) : null;

  return (
    <div className="space-y-2.5 mb-5">
      {loadIssues.map((issue) => (
        <div key={issue.name} style={boxStyle(C.accentSoft, C.accent)}>
          <div className="flex items-start gap-2">
            <AlertTriangle size={18} style={{ color: C.accent, marginTop: 2 }} className="shrink-0" />
            <div className="text-sm" style={{ color: C.ink }}>
              <div style={{ fontWeight: 700 }}>저장된 '{issue.label}' 데이터를 읽지 못했어요</div>
              <p className="mt-1" style={{ color: C.inkSoft, fontSize: 13 }}>
                원본은 지우지 않고 보관해 두었어요. 이 항목은 아래에서 정리하기 전까지 새로 입력한 내용이
                저장되지 않아요. 백업 파일이 있다면 '백업·연간'에서 복원하세요.
              </p>
              <div className="flex gap-2 mt-2.5 flex-wrap">
                {issue.raw ? (
                  <button onClick={() => onDownloadRaw(issue)} style={btn(false)}>
                    원본 파일로 저장
                  </button>
                ) : null}
                <button onClick={onOpenData} style={btn(true)}>
                  백업에서 복원
                </button>
                <button onClick={() => onResolveIssue(issue)} style={btn(false)}>
                  무시하고 새로 시작
                </button>
              </div>
            </div>
          </div>
        </div>
      ))}

      {saveFailed && (
        <div style={boxStyle(C.orangeSoft, C.orange)}>
          <div className="flex items-start gap-2">
            <AlertTriangle size={18} style={{ color: C.orange, marginTop: 2 }} className="shrink-0" />
            <div className="text-sm" style={{ color: C.ink }}>
              <div style={{ fontWeight: 700 }}>저장에 실패했어요</div>
              <p className="mt-1" style={{ color: C.inkSoft, fontSize: 13 }}>
                저장 공간이 부족하거나 브라우저가 저장을 막고 있어요. 지금 입력한 내용이 사라질 수 있으니
                백업 파일부터 저장해 두세요.
              </p>
              <div className="mt-2.5">
                <button onClick={onOpenData} style={btn(true)}>
                  지금 백업하기
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showReminder && !loadIssues.length && !saveFailed && (
        <div style={boxStyle(C.surface, C.border)}>
          <div className="flex items-start gap-2">
            <Database size={18} style={{ color: C.green, marginTop: 2 }} className="shrink-0" />
            <div className="text-sm" style={{ color: C.ink }}>
              <div style={{ fontWeight: 700 }}>
                {days === null ? "아직 백업한 적이 없어요" : `마지막 백업이 ${days}일 전이에요`}
              </div>
              <p className="mt-1" style={{ color: C.inkSoft, fontSize: 13 }}>
                기록은 이 기기의 브라우저에만 저장돼요. 폰을 바꾸거나 브라우저 데이터를 지우면 사라지니,
                백업 파일을 한 번 저장해 두세요.
              </p>
              <div className="flex gap-2 mt-2.5">
                <button onClick={onOpenData} style={btn(true)}>
                  백업하기
                </button>
                <button onClick={onSnooze} style={btn(false)}>
                  7일 뒤에 알림
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ==================== 백업 · 복원 · 연간 요약 ====================
function DataModal({
  currentData,
  sites,
  siteById,
  workUnits,
  offDays,
  expenses,
  expTypeById,
  initialYear,
  lastBackup,
  onBackedUp,
  onRestore,
  onClose,
}) {
  const [view, setView] = useState("main"); // main | annual
  const [year, setYear] = useState(initialYear);
  const [msg, setMsg] = useState(null); // {tone, text}
  const [pending, setPending] = useState(null); // 불러오기 확인 대기 {parsed, fileName}
  const fileRef = useRef(null);
  const shareOk = useMemo(() => canShareFiles(), []);
  const preRestore = getPreRestoreSnapshot();

  const yearSummary = useMemo(
    () =>
      computeYear({
        year,
        sites,
        workUnits,
        offDays,
        expenses,
        expenseTypeIds: Object.keys(expTypeById),
        offTypeIds: [],
      }),
    [year, sites, workUnits, offDays, expenses, expTypeById]
  );

  const counts = countData(currentData);
  const fmtDate = (ms) => {
    const d = new Date(ms);
    return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
  };
  const daysAgo = lastBackup ? Math.floor((Date.now() - lastBackup) / 86400000) : null;

  const saveBackup = () => {
    downloadFile(backupFileName(), buildBackup(currentData), "application/json");
    onBackedUp();
    setMsg({ tone: "ok", text: "백업 파일을 저장했어요. 다운로드 폴더를 확인해 보세요." });
  };
  const shareBackup = async () => {
    try {
      const ok = await shareFile(backupFileName(), buildBackup(currentData), "application/json");
      if (ok) {
        onBackedUp();
        setMsg({ tone: "ok", text: "공유 창으로 백업 파일을 보냈어요." });
      }
    } catch (e) {
      if (!e || e.name !== "AbortError") setMsg({ tone: "err", text: "공유하지 못했어요. '백업 파일 저장'을 사용해 주세요." });
    }
  };

  const readFile = async (file) => {
    setMsg(null);
    setPending(null);
    if (!file) return;
    let text = "";
    try {
      text = await file.text();
    } catch {
      setMsg({ tone: "err", text: "파일을 읽지 못했어요." });
      return;
    }
    const parsed = parseBackup(text);
    if (!parsed.ok) {
      setMsg({ tone: "err", text: parsed.error });
      return;
    }
    setPending({ parsed, fileName: file.name });
  };

  const applyRestore = (backupFirst) => {
    if (backupFirst) {
      downloadFile(`uzzuzzu-before-restore-${backupFileName().replace("uzzuzzu-backup-", "")}`, buildBackup(currentData), "application/json");
    }
    onRestore(pending.parsed.data);
    setPending(null);
    setMsg({ tone: "ok", text: "복원했어요. 복원 직전 데이터는 '복원 전으로 되돌리기'로 되살릴 수 있어요." });
  };

  const undoRestore = () => {
    const parsed = parseBackup(preRestore || "");
    if (!parsed.ok) {
      setMsg({ tone: "err", text: "되돌릴 데이터를 읽지 못했어요." });
      return;
    }
    onRestore(parsed.data);
    setMsg({ tone: "ok", text: "복원 전 상태로 되돌렸어요." });
  };

  const csv = (kind) => {
    if (kind === "work") downloadFile(`uzzuzzu-${year}-work.csv`, workCsv(yearSummary), "text/csv");
    if (kind === "settle") downloadFile(`uzzuzzu-${year}-settlement.csv`, settlementCsv(yearSummary), "text/csv");
    if (kind === "exp")
      downloadFile(
        `uzzuzzu-${year}-expenses.csv`,
        expenseCsv(
          yearSummary,
          (x) => (x.type === "other" && x.otherLabel ? x.otherLabel : expTypeById[x.type]?.label || x.type),
          (id) => siteById[id]?.name || "삭제된 현장"
        ),
        "text/csv"
      );
  };

  const card = { background: C.surface, border: `1px solid ${C.borderSoft}`, borderRadius: 12, padding: 14 };
  const btn = (primary) => ({
    background: primary ? C.accent : C.card,
    color: primary ? "#fff" : C.inkSoft,
    border: `1px solid ${primary ? C.accent : C.border}`,
    borderRadius: 10,
    padding: "11px 12px",
    fontSize: 14,
    fontWeight: 600,
  });
  const t = yearSummary.totals;

  return (
    <Modal onClose={onClose}>
      <div className="flex items-center justify-between mb-4">
        <h3
          className="text-lg flex items-center gap-2"
          style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, color: C.ink }}
        >
          {view === "annual" ? (
            <button onClick={() => setView("main")} aria-label="뒤로" style={{ color: C.muted }}>
              <ArrowLeft size={18} />
            </button>
          ) : (
            <Database size={18} />
          )}
          {view === "annual" ? "연간 요약" : "백업 · 연간 내역"}
        </h3>
        <button onClick={onClose} aria-label="닫기" style={{ color: C.muted }}>
          <X size={20} />
        </button>
      </div>

      {msg && (
        <div
          className="mb-3 text-sm rounded-lg px-3 py-2.5"
          style={{
            background: msg.tone === "ok" ? C.greenSoft : C.accentSoft,
            color: msg.tone === "ok" ? C.green : C.accentDark,
            fontWeight: 600,
          }}
        >
          {msg.text}
        </div>
      )}

      {view === "main" && (
        <div className="space-y-3">
          <div style={card}>
            <div className="text-sm" style={{ color: C.ink, fontWeight: 700 }}>
              백업
            </div>
            <p className="text-xs mt-1" style={{ color: C.muted }}>
              {lastBackup
                ? `마지막 백업 ${fmtDate(lastBackup)} (${daysAgo === 0 ? "오늘" : `${daysAgo}일 전`})`
                : "아직 백업한 적이 없어요"}
              {" · "}현장 {counts.sites} · 공수 {counts.workDays}일 · 경비 {counts.expenses}건 · 팀원 {counts.workers}명
            </p>
            <div className="grid gap-2 mt-3">
              <button onClick={saveBackup} style={btn(true)} className="flex items-center justify-center gap-2">
                <Download size={16} /> 백업 파일 저장
              </button>
              {shareOk && (
                <button onClick={shareBackup} style={btn(false)} className="flex items-center justify-center gap-2">
                  <Share2 size={16} /> 카톡·드라이브로 보내기
                </button>
              )}
            </div>
            <p className="text-[11px] mt-2.5" style={{ color: C.muted }}>
              기록은 이 기기의 이 브라우저에만 저장돼요. 기기를 바꿀 때는 백업 파일을 옮겨서 '불러오기' 하세요.
            </p>
          </div>

          <div style={card}>
            <div className="text-sm" style={{ color: C.ink, fontWeight: 700 }}>
              백업 불러오기
            </div>
            <input
              ref={fileRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                readFile(e.target.files && e.target.files[0]);
                e.target.value = "";
              }}
            />
            <button
              onClick={() => fileRef.current && fileRef.current.click()}
              style={{ ...btn(false), width: "100%", marginTop: 10 }}
              className="flex items-center justify-center gap-2"
            >
              <Upload size={16} /> 백업 파일 선택
            </button>

            {pending && (
              <div className="mt-3 rounded-lg p-3" style={{ background: C.card, border: `1px solid ${C.accent}` }}>
                <div className="text-sm" style={{ color: C.ink, fontWeight: 700 }}>
                  이 파일로 복원할까요?
                </div>
                <p className="text-xs mt-1" style={{ color: C.inkSoft }}>
                  {pending.fileName}
                  {pending.parsed.exportedAt ? ` · ${pending.parsed.exportedAt.slice(0, 10)} 저장` : ""}
                </p>
                <p className="text-xs mt-1" style={{ color: C.inkSoft }}>
                  현장 {pending.parsed.counts.sites} · 공수 {pending.parsed.counts.workDays}일 · 휴무{" "}
                  {pending.parsed.counts.offDays}일 · 경비 {pending.parsed.counts.expenses}건 · 팀원{" "}
                  {pending.parsed.counts.workers}명
                </p>
                {pending.parsed.dropped > 0 && (
                  <p className="text-xs mt-1" style={{ color: C.orange }}>
                    형식이 맞지 않는 {pending.parsed.dropped}건은 제외하고 불러와요.
                  </p>
                )}
                <p className="text-xs mt-1.5" style={{ color: C.accentDark, fontWeight: 600 }}>
                  지금 기기의 데이터(공수 {counts.workDays}일 · 경비 {counts.expenses}건)가 이 파일 내용으로 바뀌어요.
                </p>
                <div className="grid gap-2 mt-3">
                  <button onClick={() => applyRestore(true)} style={btn(true)}>
                    지금 데이터를 먼저 백업하고 복원
                  </button>
                  <button onClick={() => applyRestore(false)} style={btn(false)}>
                    바로 복원
                  </button>
                  <button onClick={() => setPending(null)} style={btn(false)}>
                    취소
                  </button>
                </div>
              </div>
            )}

            {preRestore && !pending && (
              <button
                onClick={undoRestore}
                style={{ ...btn(false), width: "100%", marginTop: 8, fontSize: 13 }}
                className="flex items-center justify-center gap-2"
              >
                <RotateCcw size={15} /> 복원 전 상태로 되돌리기
              </button>
            )}
          </div>

          <button
            onClick={() => {
              setMsg(null);
              setView("annual");
            }}
            style={{ ...btn(false), width: "100%", background: C.greenSoft, color: C.green, borderColor: C.green }}
            className="flex items-center justify-center gap-2"
          >
            <FileSpreadsheet size={16} /> 연간 요약 · 엑셀(CSV) 내보내기
          </button>
          <p className="text-[11px] text-center" style={{ color: C.muted }}>
            오늘도 우쭈쭈 v1.12
          </p>
        </div>
      )}

      {view === "annual" && (
        <div>
          <div className="flex items-center justify-between mb-3">
            <button
              onClick={() => setYear((y) => y - 1)}
              aria-label="이전 해"
              className="p-2 rounded-lg"
              style={{ background: C.surface, border: `1px solid ${C.border}` }}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="num" style={{ fontFamily: FONT_DISPLAY, fontWeight: 700, fontSize: 20, color: C.ink }}>
              {year}년
            </span>
            <button
              onClick={() => setYear((y) => y + 1)}
              aria-label="다음 해"
              className="p-2 rounded-lg"
              style={{ background: C.surface, border: `1px solid ${C.border}` }}
            >
              <ChevronRight size={16} />
            </button>
          </div>

          <div style={{ ...card, padding: 0, overflow: "hidden" }}>
            <div
              className="grid text-[11px] px-3 py-2"
              style={{
                gridTemplateColumns: "34px 1fr 1.5fr 1.5fr",
                color: C.muted,
                borderBottom: `1px solid ${C.border}`,
                fontWeight: 600,
              }}
            >
              <span>월</span>
              <span className="text-right">공수</span>
              <span className="text-right">지급액</span>
              <span className="text-right">예상 실수령</span>
            </div>
            {yearSummary.months.map(({ month, summary }) => {
              const empty = summary.totalDays === 0;
              return (
                <div
                  key={month}
                  className="grid text-xs px-3 py-2 num"
                  style={{
                    gridTemplateColumns: "34px 1fr 1.5fr 1.5fr",
                    color: empty ? C.muted : C.ink,
                    borderBottom: `1px solid ${C.borderSoft}`,
                    opacity: empty ? 0.55 : 1,
                  }}
                >
                  <span style={{ fontWeight: 600 }}>{month + 1}월</span>
                  <span className="text-right">{empty ? "-" : fmtUnits(summary.totalUnits)}</span>
                  <span className="text-right">{empty ? "-" : won(summary.totalGross)}</span>
                  <span className="text-right">{empty ? "-" : won(summary.totalNet)}</span>
                </div>
              );
            })}
          </div>

          <div className="mt-3 rounded-xl p-3.5 space-y-1.5" style={{ background: C.greenSoft }}>
            {[
              ["근무일수", `${t.workDays}일`],
              ["총 공수", `${fmtUnits(t.totalUnits)}공수`],
              ["총 지급액", `${won(t.gross)}원`],
              ["세금 (3.3% 예상)", `−${won(t.tax)}원`],
              ["예상 실수령액", `${won(t.net)}원`],
              ["경비", `${won(t.expenses)}원`],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between text-sm">
                <span style={{ color: C.inkSoft }}>{k}</span>
                <span className="num" style={{ color: C.ink, fontWeight: 600 }}>
                  {v}
                </span>
              </div>
            ))}
            <div className="flex justify-between pt-2 mt-1" style={{ borderTop: `1px dashed ${C.green}` }}>
              <span style={{ color: C.green, fontWeight: 700 }}>예상 순수익</span>
              <span className="num" style={{ color: C.green, fontWeight: 700, fontFamily: FONT_DISPLAY, fontSize: 18 }}>
                {won(t.finalProfit)}원
              </span>
            </div>
          </div>
          <p className="text-[11px] mt-2" style={{ color: C.muted }}>
            세금은 월·현장별 지급액에 3.3%를 적용하고 원 미만은 반올림한 예상치예요. 실제 원천징수액과 몇 원
            차이 날 수 있으니 신고 전에는 지급명세서와 맞춰 보세요.
          </p>

          <div className="grid gap-2 mt-3">
            <button onClick={() => csv("work")} style={btn(true)} className="flex items-center justify-center gap-2">
              <FileSpreadsheet size={16} /> 공수 내역 CSV (하루 한 줄)
            </button>
            <button onClick={() => csv("settle")} style={btn(false)} className="flex items-center justify-center gap-2">
              <FileSpreadsheet size={16} /> 월·현장별 정산 CSV
            </button>
            <button onClick={() => csv("exp")} style={btn(false)} className="flex items-center justify-center gap-2">
              <FileSpreadsheet size={16} /> 경비 내역 CSV
            </button>
          </div>
        </div>
      )}
    </Modal>
  );
}


// ==================== 일괄 변경 ====================
function BulkModal({ sites, siteById, workUnits, initialMonth, onApply, onClose }) {
  const y = initialMonth.getFullYear();
  const m = initialMonth.getMonth();
  const [start, setStart] = useState(dateKey(new Date(y, m, 1)));
  const [end, setEnd] = useState(dateKey(new Date(y, m + 1, 0)));
  const [days, setDays] = useState([true, true, true, true, true, true, true]);
  const [chUnits, setChUnits] = useState(false);
  const [units, setUnits] = useState("");
  const [chRate, setChRate] = useState(false);
  const [rate, setRate] = useState("");
  const [chSite, setChSite] = useState(false);
  const [siteId, setSiteId] = useState(sites[0]?.id || "");
  const [chPaid, setChPaid] = useState(false);
  const [paidTo, setPaidTo] = useState(true);
  const [confirm, setConfirm] = useState(false);
  const [doneCount, setDoneCount] = useState(null);

  const keys = useMemo(
    () =>
      Object.keys(workUnits)
        .filter((k) => k >= start && k <= end && days[parseKey(k).getDay()] && workUnits[k] && workUnits[k].value > 0)
        .sort(),
    [workUnits, start, end, days]
  );
  const unitsNum = parseFloat(units);
  const rateNum = Math.round(Number(rate));
  const valid =
    keys.length > 0 &&
    (chUnits || chRate || chSite || chPaid) &&
    (!chUnits || (Number.isFinite(unitsNum) && unitsNum > 0)) &&
    (!chRate || rateNum >= 0) &&
    (!chRate || rate !== "") &&
    (!chSite || !!siteById[siteId]);

  const summaryText = [
    chUnits && Number.isFinite(unitsNum) ? `공수 ${unitsNum}` : null,
    chRate && rate !== "" ? (rateNum > 0 ? `단가 ${won(rateNum)}원` : "단가 현장 기준") : null,
    chSite && siteById[siteId] ? `현장 ${siteById[siteId].name}` : null,
    chPaid ? (paidTo ? "수금 완료로" : "미수금으로") : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const run = () => {
    onApply(keys, {
      value: chUnits ? unitsNum : 0,
      rate: chRate ? rateNum : null,
      siteId: chSite ? siteId : null,
      paid: chPaid ? paidTo : null,
    });
    setDoneCount(keys.length);
    setConfirm(false);
  };

  const box = { background: C.surface, borderRadius: 14, padding: 14 };
  const check = (on, set, label) => (
    <label className="flex items-center gap-2 mb-2" style={{ fontWeight: 700, fontSize: 14 }}>
      <input type="checkbox" checked={on} onChange={(e) => set(e.target.checked)} style={{ width: 18, height: 18, accentColor: C.accent }} />
      {label}
    </label>
  );
  const inputStyle = { background: C.card, border: `1px solid ${C.border}`, color: C.ink };

  return (
    <Modal onClose={onClose}>
      <div className="flex items-center justify-between mb-4">
        <h3 className="text-lg flex items-center gap-2" style={{ fontWeight: 700 }}>
          <ListChecks size={18} /> 일괄 변경
        </h3>
        <button onClick={onClose} aria-label="닫기" style={{ color: C.muted }}>
          <X size={20} />
        </button>
      </div>

      {doneCount !== null ? (
        <div>
          <div className="rounded-xl p-4 mb-3" style={{ background: C.greenSoft, color: C.green, fontWeight: 700 }}>
            {doneCount}일을 바꿨어요. ({summaryText})
          </div>
          <p className="text-xs mb-4" style={{ color: C.muted }}>
            바꾸기 전 상태는 저장해 두었어요. 되돌리려면 '백업·연간' → '복원 전 상태로 되돌리기'를 눌러 주세요.
          </p>
          <button onClick={onClose} className="w-full py-3 rounded-xl" style={{ background: C.accent, color: "#fff", fontWeight: 700 }}>
            확인
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          <div style={box}>
            <div className="text-xs mb-2" style={{ color: C.muted, fontWeight: 700 }}>
              바꿀 기간
            </div>
            <div className="flex items-center gap-2">
              <input type="date" value={start} onChange={(e) => setStart(e.target.value)} aria-label="시작일" className="flex-1 min-w-0 px-3 py-2.5 rounded-lg text-sm" style={inputStyle} />
              <span style={{ color: C.muted }}>~</span>
              <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} aria-label="종료일" className="flex-1 min-w-0 px-3 py-2.5 rounded-lg text-sm" style={inputStyle} />
            </div>
            <div className="flex gap-1.5 mt-3">
              {WEEKDAYS.map((w, i) => (
                <button
                  key={w}
                  type="button"
                  onClick={() => setDays((prev) => prev.map((v, idx) => (idx === i ? !v : v)))}
                  aria-pressed={days[i]}
                  className="flex-1 py-2 rounded-lg text-sm"
                  style={{
                    background: days[i] ? C.accent : C.card,
                    color: days[i] ? "#fff" : i === 0 ? C.sun : i === 6 ? C.sat : C.inkSoft,
                    border: `1px solid ${days[i] ? C.accent : C.border}`,
                    fontWeight: 700,
                  }}
                >
                  {w}
                </button>
              ))}
            </div>
            <div className="text-sm mt-3 num" style={{ color: keys.length ? C.ink : C.muted, fontWeight: 700 }}>
              공수 기록이 있는 날 {keys.length}일 선택됨
            </div>
          </div>

          <div style={box}>
            {check(chUnits, setChUnits, "공수 변경")}
            {chUnits && (
              <div>
                <div className="flex gap-2 mb-2">
                  {[
                    [0.5, "#1f9d74"],
                    [1, "#2f80d1"],
                    [1.5, "#e08a12"],
                    [2, "#d8264d"],
                  ].map(([v, color]) => (
                    <button
                      key={v}
                      type="button"
                      onClick={() => setUnits(String(v))}
                      aria-label={`${v}공수`}
                      className="rounded-full num"
                      style={{ width: 44, height: 44, background: color, color: "#fff", fontWeight: 700, opacity: parseFloat(units) === v ? 1 : 0.55 }}
                    >
                      {v.toFixed(1)}
                    </button>
                  ))}
                </div>
                <input type="number" inputMode="decimal" step="0.25" min="0" value={units} onChange={(e) => setUnits(e.target.value)} placeholder="공수 직접 입력 (예: 1.5)" aria-label="바꿀 공수" className="w-full px-3 py-2.5 rounded-lg text-sm num" style={inputStyle} />
              </div>
            )}
          </div>

          <div style={box}>
            {check(chRate, setChRate, "단가 변경")}
            {chRate && (
              <div>
                <input type="number" inputMode="numeric" min="0" value={rate} onChange={(e) => setRate(e.target.value)} placeholder="바꿀 단가 (예: 200000)" aria-label="바꿀 단가" className="w-full px-3 py-2.5 rounded-lg text-sm num" style={inputStyle} />
                <p className="text-[11px] mt-1.5" style={{ color: C.muted }}>
                  0을 넣으면 각 현장의 기본 단가로 되돌려요.
                </p>
              </div>
            )}
          </div>

          <div style={box}>
            {check(chPaid, setChPaid, "수금 처리")}
            {chPaid && (
              <div className="flex gap-2">
                {[
                  [true, "수금 완료"],
                  [false, "미수금으로"],
                ].map(([v, label]) => (
                  <button
                    key={label}
                    type="button"
                    onClick={() => setPaidTo(v)}
                    aria-pressed={paidTo === v}
                    className="flex-1 py-2.5 rounded-lg text-sm"
                    style={{
                      background: paidTo === v ? (v ? C.green : C.sun) : C.card,
                      color: paidTo === v ? "#fff" : C.inkSoft,
                      border: `1px solid ${paidTo === v ? (v ? C.green : C.sun) : C.border}`,
                      fontWeight: 700,
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={box}>
            {check(chSite, setChSite, "현장 변경")}
            {chSite && (
              <div className="flex gap-2 flex-wrap">
                {sites.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() => setSiteId(st.id)}
                    className="px-3 py-2 rounded-lg text-sm"
                    style={{
                      background: siteId === st.id ? tint(st.color, 0.15) : C.card,
                      border: `1.5px solid ${siteId === st.id ? st.color : C.border}`,
                      color: siteId === st.id ? st.color : C.inkSoft,
                      fontWeight: siteId === st.id ? 700 : 500,
                    }}
                  >
                    {st.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {confirm ? (
            <div className="rounded-xl p-3.5" style={{ background: C.accentSoft, border: `1px solid ${C.accent}` }}>
              <div className="text-sm" style={{ fontWeight: 700, color: C.accentDark }}>
                {keys.length}일의 기록을 바꿔요
              </div>
              <p className="text-xs mt-1" style={{ color: C.inkSoft }}>
                {summaryText}. 바꾸기 전 상태는 자동 저장돼서 되돌릴 수 있어요.
              </p>
              <div className="grid grid-cols-2 gap-2 mt-3">
                <button onClick={() => setConfirm(false)} className="py-3 rounded-xl" style={{ background: C.card, border: `1px solid ${C.border}`, fontWeight: 700 }}>
                  취소
                </button>
                <button onClick={run} className="py-3 rounded-xl" style={{ background: C.accent, color: "#fff", fontWeight: 700 }}>
                  적용하기
                </button>
              </div>
            </div>
          ) : (
            <button
              onClick={() => setConfirm(true)}
              disabled={!valid}
              className="w-full py-3.5 rounded-xl"
              style={{ background: valid ? C.accent : C.border, color: "#fff", fontWeight: 700, opacity: valid ? 1 : 0.7 }}
            >
              {valid ? `${keys.length}일 바꾸기` : "바꿀 항목을 선택하세요"}
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
