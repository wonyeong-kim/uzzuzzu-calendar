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
} from "lucide-react";
import { computeMonth, computeYear, dayPay, taxOf } from "./calc.js";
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
const isWkExtra = (id, k) => id === `wk-extra-${k}` || id.startsWith(`wk-extra-${k}-`);
const EXTRA_SUGGEST = ["주유비", "택시비", "톨비", "주차비", "물품구입", "잡비"];
const EMPTY_EXTRA = () => [{ label: "", amount: "" }];

const PALETTE = [
  "#b8391d",
  "#2d5f4e",
  "#8b5a2b",
  "#3b5998",
  "#c69a1f",
  "#6b4c7a",
  "#d97556",
  "#4a5568",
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
  bg: "#f4f5f7",
  surface: "#f4f5f7",
  card: "#ffffff",
  ink: "#191f28",
  inkSoft: "#4e5968",
  muted: "#5b6572",
  border: "#e5e8eb",
  borderSoft: "#eef0f2",
  accent: "#b8391d",
  accentSoft: "#fbeae5",
  accentDark: "#8e2a14",
  green: "#2d5f4e",
  greenSoft: "#e0ebe5",
  orange: "#c47533",
  orangeSoft: "#f5e9dc",
  sun: "#c53030",
  sat: "#2b6cb0",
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
  const [draftMeal, setDraftMeal] = useState(""); // 그날 식대
  const [draftExtras, setDraftExtras] = useState(EMPTY_EXTRA); // 그날 추가경비 (여러 건) [{label, amount}]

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
  const [lastBackup, setLastBackup] = useState(0);
  const [snoozeUntil, setSnoozeUntil] = useState(0);

  // Google Fonts
  useEffect(() => {
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href =
      "https://fonts.googleapis.com/css2?family=Noto+Sans+KR:wght@400;500;700;900&display=swap";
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
    setWorkUnits(data.workUnits || {});
    setOffDays(data.offDays || {});
    setExpenses(data.expenses || {});
    setWorkers(data.workers || []);
    setTeamWork(data.teamWork || {});
    setDailyReports(data.dailyReports || {});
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
  useEffect(() => persist("workUnits", workUnits), [workUnits, loaded]);
  useEffect(() => persist("offDays", offDays), [offDays, loaded]);
  useEffect(() => persist("expenses", expenses), [expenses, loaded]);
  useEffect(() => persist("workers", workers), [workers, loaded]);
  useEffect(() => persist("teamWork", teamWork), [teamWork, loaded]);
  useEffect(() => persist("dailyReports", dailyReports), [dailyReports, loaded]);

  // 백업 알림: 기록이 어느 정도 쌓였고, 백업이 없거나 30일이 지났을 때
  const showReminder =
    loaded &&
    loadIssues.length === 0 &&
    Object.keys(workUnits).length >= 5 &&
    Date.now() > snoozeUntil &&
    (lastBackup === 0 || Date.now() - lastBackup >= 30 * 86400000);

  const currentData = () => ({ sites, workUnits, offDays, expenses, workers, teamWork, dailyReports });

  // 백업 파일로 복원: 복원 직전 데이터는 따로 보관해 두었다가 되돌릴 수 있게 한다
  const restoreData = (data) => {
    savePreRestoreSnapshot(buildBackup(currentData()));
    blockedRef.current.clear();
    failedRef.current.clear();
    setSaveFailed(false);
    setLoadIssues([]);
    setSites(data.sites);
    setWorkUnits(data.workUnits);
    setOffDays(data.offDays);
    setExpenses(data.expenses);
    setWorkers(data.workers);
    setTeamWork(data.teamWork);
    setDailyReports(data.dailyReports);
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
      }),
    [workUnits, sites, cursor, expenses, offDays]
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

    // Default tab logic
    if (existing) {
      setModalTab("work");
      setDraftSiteId(existing.siteId);
      setInputValue(String(existing.value));
      setDraftOt(Number(existing.otHours) > 0 ? Number(existing.otHours) : 0);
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
  const syncDayExpenses = (k, siteId, mealStr, extras) => {
    const meal = Math.round(Number(mealStr)) || 0;
    const extraRows = (extras || [])
      .map((e) => ({ label: (e.label || "").trim() || "추가경비", amount: Math.round(Number(e.amount)) || 0 }))
      .filter((e) => e.amount > 0);
    setExpenses((prev) => {
      const next = { ...prev };
      const rest = (next[k] || []).filter((x) => x.id !== wkMealId(k) && !isWkExtra(x.id, k));
      if (meal > 0) {
        rest.push({ id: wkMealId(k), type: "meal", otherLabel: "", amount: meal, memo: "", siteId });
      }
      extraRows.forEach((e, i) => {
        rest.push({ id: wkExtraId(k, i), type: "other", otherLabel: e.label, amount: e.amount, memo: "", siteId });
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
        next[selectedKey] = entry;
      }
      return next;
    });
    // 공수가 있을 때만 식대/추가경비를 같이 저장, 공수를 지우면 같이 지움
    if (Number.isFinite(v) && v > 0) {
      syncDayExpenses(selectedKey, draftSiteId, draftMeal, draftExtras);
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
        if (e.siteId !== siteId) next[k] = e;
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
  };

  const entriesCountForSite = (siteId) =>
    Object.values(workUnits).filter((e) => e.siteId === siteId).length;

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
  const previewPay =
    Number.isFinite(previewValue) && previewValue > 0 && draftSite
      ? dayPay(previewValue, draftSite.rate, draftOt, draftSite.otRate)
      : { base: 0, ot: 0, gross: 0 };
  const previewBase = previewPay.base;
  const previewOtPay = previewPay.ot;
  const previewGross = previewPay.gross;
  const previewTax = taxOf(previewGross);
  const previewNet = previewGross - previewTax;
  const previewMeal = Math.round(Number(draftMeal)) || 0;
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
            <div className="text-xs num" style={{ color: C.muted }}>
              세전 {won(summary.totalGross)}원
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
          {summary.totalExpenses > 0 && (
            <div className="text-xs num mt-0.5" style={{ color: C.muted }}>
              경비 {won(summary.totalExpenses)}원 빼면 순수익 {won(summary.finalProfit)}원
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

              <div className="grid grid-cols-7 mb-1.5">
                {WEEKDAYS.map((w, i) => (
                  <div
                    key={w}
                    className="text-center text-xs py-1 font-medium"
                    style={{ color: i === 0 ? C.sun : i === 6 ? C.sat : C.muted }}
                  >
                    {w}
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-y-0.5">
                {cells.map((d, i) => {
                  if (!d) return <div key={i} className="aspect-square" />;
                  const k = dateKey(d);
                  const entry = workUnits[k];
                  const site = entry ? siteById[entry.siteId] : null;
                  const off = offDays[k];
                  const offType = off ? offTypeById[off.type] : null;
                  const dayExpenses = expenses[k] || [];
                  const expenseTotal = dayExpenses.reduce((sum, e) => sum + (e.amount || 0), 0);

                  const isToday = isSameDay(d, today);
                  const dow = d.getDay();
                  const hasWork = entry && entry.value > 0 && site;
                  const hasOff = !!off && !hasWork;
                  const hasExp = expenseTotal > 0;

                  let cellBg = C.surface;
                  let cellBorder = `1px solid ${C.borderSoft}`;
                  if (hasWork) {
                    cellBg = tint(site.color, 0.12);
                    cellBorder = `1px solid ${tint(site.color, 0.3)}`;
                  } else if (hasOff && offType) {
                    cellBg = tint(offType.color, 0.1);
                    cellBorder = `1px solid ${tint(offType.color, 0.3)}`;
                  }
                  if (isToday) cellBorder = `2px solid ${C.accent}`;

                  const dayColor = hasWork
                    ? C.ink
                    : dow === 0
                    ? C.sun
                    : dow === 6
                    ? C.sat
                    : C.ink;
                  return (
                    <button
                      key={i}
                      onClick={() => openDay(d)}
                      aria-label={`${d.getMonth() + 1}월 ${d.getDate()}일`}
                      className="rounded-xl flex flex-col items-center relative"
                      style={{
                        height: 56,
                        paddingTop: 5,
                        gap: 3,
                        background: "transparent",
                        boxShadow: isToday ? `inset 0 0 0 2px ${C.accent}` : "none",
                        color: C.ink,
                      }}
                    >
                      <span
                        className="num leading-none"
                        style={{
                          fontSize: 13,
                          lineHeight: "18px",
                          fontWeight: isToday ? 900 : 500,
                          color: dayColor,
                        }}
                      >
                        {d.getDate()}
                      </span>
                      {hasWork && (
                        <span
                          className="num whitespace-nowrap"
                          style={{
                            fontSize: 11,
                            lineHeight: "18px",
                            fontWeight: 700,
                            padding: "0 6px",
                            borderRadius: 9,
                            background: tint(site.color, 0.16),
                            color: site.color,
                          }}
                        >
                          {fmtUnits(entry.value)}
                          {Number(entry.otHours) > 0 ? ` +${entry.otHours}h` : ""}
                        </span>
                      )}
                      {hasOff && !hasWork && offType && (
                        <span
                          className="whitespace-nowrap"
                          style={{
                            fontSize: 11,
                            lineHeight: "18px",
                            fontWeight: 700,
                            padding: "0 6px",
                            borderRadius: 9,
                            background: tint(offType.color, 0.14),
                            color: offType.color,
                          }}
                        >
                          {offType.label}
                        </span>
                      )}
                      {hasExp && (
                        <span
                          className="absolute rounded-full"
                          style={{ width: 6, height: 6, background: C.orange, top: 6, right: 8 }}
                          title={`경비 ${won(expenseTotal)}원`}
                        />
                      )}
                    </button>
                  );
                })}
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
                <AmountRow label="세금 (3.3% 예상)" value={summary.totalTax} color={C.muted} minus />
                <AmountRow
                  label="예상 실수령액"
                  value={summary.totalNet}
                  color={C.green}
                  bold
                />
                {summary.totalExpenses > 0 && (
                  <AmountRow
                    label="경비 지출"
                    value={summary.totalExpenses}
                    color={C.orange}
                    minus
                  />
                )}
              </div>

              <div className="rounded-xl p-4" style={{ background: C.greenSoft }}>
                <div
                  className="text-xs mb-1"
                  style={{ color: C.green, fontWeight: 600, letterSpacing: "0.02em" }}
                >
                  {summary.totalExpenses > 0 ? "예상 순수익 (경비 차감)" : "이번 달 예상 실수령액"}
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

                      <div className="flex items-baseline justify-between mb-1">
                        <span className="text-xs num" style={{ color: C.muted }}>
                          {p.workDays}일 · {fmtUnits(p.totalUnits)}공수
                          {p.otHours > 0 ? ` · 야근 ${fmtOt(p.otHours)}` : ""}
                        </span>
                        <span className="text-xs num" style={{ color: C.muted }}>
                          지급 {won(p.gross)}원
                        </span>
                      </div>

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
                          {p.expenses > 0 ? "예상 순수익" : "예상 실수령"}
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
                          {won(p.net - p.expenses)}원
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
            {(summary.entries.length > 0 || summary.expEntries.length > 0 || summary.offEntries.length > 0) && (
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
                                {e.site.abbr}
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
          예상 실수령 = 지급액 − 세금 3.3% (원 미만 반올림, 현장별 계산) · 순수익 = 실수령 − 경비 · 실제 원천징수액과 몇 원 차이 날 수 있어요
        </footer>
      </div>

      {/* 하단 메뉴 */}
      <nav
        aria-label="메뉴"
        className="fixed left-0 right-0 bottom-0 grid grid-cols-4 z-40"
        style={{ height: 68, background: C.card, borderTop: `1px solid ${C.border}` }}
      >
        {[
          ["cal", "달력", CalendarIcon, () => window.scrollTo({ top: 0, behavior: "smooth" })],
          ["sum", "정산", BarChart3, () => document.getElementById("sec-summary")?.scrollIntoView({ behavior: "smooth", block: "start" })],
          ["exp", "경비", Wallet, () => (document.getElementById("sec-expense") || document.getElementById("sec-summary"))?.scrollIntoView({ behavior: "smooth", block: "start" })],
          ["team", "팀", Users, () => setShowTeamModal(true)],
        ].map(([id, label, Icon, fn]) => (
          <button
            key={id}
            onClick={fn}
            className="flex flex-col items-center justify-center gap-1"
            style={{ color: C.muted, fontSize: 11, fontWeight: 500 }}
          >
            <Icon size={22} />
            {label}
          </button>
        ))}
      </nav>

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
                    className="px-4 py-2.5 rounded-lg text-sm font-semibold"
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
                      공수 빠른 선택
                    </label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {QUICK_VALUES.map((v) => {
                        const active = parseFloat(inputValue) === v;
                        return (
                          <button
                            key={v}
                            onClick={() => setInputValue(String(v))}
                            className="py-2.5 rounded-lg text-sm num"
                            style={{
                              background: active ? C.accent : C.surface,
                              color: active ? "#fff" : C.ink,
                              border: `1px solid ${active ? C.accent : C.border}`,
                              fontFamily: FONT_DISPLAY,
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
                            className="py-2.5 rounded-lg num leading-tight"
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
                          className="flex-1 min-w-0 px-3 py-2.5 rounded-lg text-sm num"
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
                            className="px-3 py-2.5 rounded-lg text-sm"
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
                            className="flex-1 min-w-0 px-3 py-2.5 rounded-lg text-sm num"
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

                  {Number.isFinite(previewValue) && previewValue > 0 && draftSite && (
                    <div
                      className="mb-4 p-3 rounded-lg space-y-1.5"
                      style={{
                        background: tint(draftSite.color, 0.08),
                        border: `1px dashed ${tint(draftSite.color, 0.3)}`,
                      }}
                    >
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
                        <span style={{ color: C.muted }}>세금 (3.3% 예상)</span>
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
                      {previewMeal + previewExtra > 0 && (
                        <div className="flex justify-between text-xs">
                          <span style={{ color: C.orange }}>
                            식대·추가경비 (경비로 기록)
                          </span>
                          <span className="num" style={{ color: C.orange }}>
                            {won(previewMeal + previewExtra)}원
                          </span>
                        </div>
                      )}
                    </div>
                  )}

                  <div className="flex gap-2">
                    {selectedEntry && (
                      <button
                        onClick={deleteDay}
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
                      onClick={saveDay}
                      disabled={!draftSiteId}
                      className="flex-1 py-3 rounded-lg text-sm font-semibold"
                      style={{
                        background: draftSiteId ? C.accent : C.border,
                        color: "#fff",
                        opacity: draftSiteId ? 1 : 0.6,
                      }}
                    >
                      저장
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
        </Modal>
      )}

      {editingSite && (
        <SiteEditModal
          site={editingSite === "new" ? null : editingSite}
          onClose={() => setEditingSite(null)}
          onSave={(s) => {
            upsertSite(s);
            setEditingSite(null);
          }}
          existingColors={sites.map((s) => s.color)}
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

// ==================== Site Edit Modal (same as before) ====================
function SiteEditModal({ site, onClose, onSave, existingColors }) {
  const isNew = !site;
  const [name, setName] = useState(site?.name || "");
  const [abbr, setAbbr] = useState(site?.abbr || "");
  const [rate, setRate] = useState(site?.rate ? String(site.rate) : "200000");
  const [otRate, setOtRate] = useState(site?.otRate ? String(site.otRate) : "");
  const [mealDefault, setMealDefault] = useState(
    site?.mealDefault ? String(site.mealDefault) : ""
  );
  const [color, setColor] = useState(
    site?.color ||
      PALETTE.find((c) => !existingColors.includes(c)) ||
      PALETTE[0]
  );
  const [abbrEdited, setAbbrEdited] = useState(!!site?.abbr);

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
      color,
    });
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
        </div>

        <div>
          <label className="text-xs mb-2 block font-medium" style={{ color: C.muted }}>
            색상
          </label>
          <div className="flex gap-2 flex-wrap">
            {PALETTE.map((c) => {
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
            오늘도 우쭈쭈 v1.3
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
