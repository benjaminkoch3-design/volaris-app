// app/utils/calculations.ts

import {
  WorkoutType,
  WeekType,
  Workout,
  WorkoutStep,
} from "../types";
import {
  WORKOUT_TYPES_CONFIG,
  WEEK_TYPES_CONFIG,
} from "../constants";

// ==========================================
// CONFIGURATION & HELPER LABELS
// ==========================================

export const getWorkoutTypeConfig = (type?: WorkoutType) => {
  return WORKOUT_TYPES_CONFIG[type || "footing"] || WORKOUT_TYPES_CONFIG.footing;
};

export const getWeekTypeLabel = (typeObj?: { type: WeekType; customLabel?: string }) => {
  if (!typeObj) return "Montée en charge";
  if (typeObj.type === "custom" && typeObj.customLabel) {
    return typeObj.customLabel;
  }
  return WEEK_TYPES_CONFIG[typeObj.type]?.label || "Montée en charge";
};

export const getWeekTypeColor = (typeObj?: {
  type: WeekType;
  customLabel?: string;
  color?: string;
}): string => {
  if (typeObj?.color && /^#[0-9A-Fa-f]{6}$/.test(typeObj.color.trim())) {
    return typeObj.color.trim();
  }
  const activeType: WeekType = typeObj?.type || "charge";
  return WEEK_TYPES_CONFIG[activeType]?.defaultColor || "#F97316";
};

const hexToRgba = (hex: string, alpha: number): string => {
  const clean = hex.replace("#", "");
  if (clean.length !== 6) return `rgba(249, 115, 22, ${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
};

export const getWeekTypeBadgeStyle = (typeObj?: {
  type: WeekType;
  customLabel?: string;
  color?: string;
}) => {
  const color = getWeekTypeColor(typeObj);
  return {
    backgroundColor: hexToRgba(color, 0.18),
    color,
    borderColor: hexToRgba(color, 0.45),
  };
};

export const getStepTypeLabel = (type: string) => {
  switch (type) {
    case "echauffement":
      return "Échauffement";
    case "corps":
      return "Course";
    case "recup":
      return "Récupération";
    case "recup_marche":
      return "Récupération marchée";
    case "retour_calme":
      return "Retour au calme";
    case "repeat":
      return "Répétition (boucle)";
    default:
      return "Étape";
  }
};

// ==========================================
// DATE & CALENDAR CALCULATIONS
// ==========================================

export const DAYS_LIST_FR = [
  "Dimanche",
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
];

export const DAYS_ORDER_FR = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
];

export const getDayOrderIndex = (dayName: string): number => {
  const clean = (dayName || "").trim().toLowerCase();
  const idx = DAYS_ORDER_FR.findIndex(
    (d) => d.toLowerCase() === clean
  );
  return idx !== -1 ? idx : 0;
};

export const getDateObjectForWorkout = (
  startDateStr: string,
  weekNumber: number,
  dayIndex: number
): Date => {
  if (!startDateStr) return new Date();
  const [y, m, d] = startDateStr.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  const totalDaysOffset = (weekNumber - 1) * 7 + (dayIndex || 0);
  dateObj.setDate(dateObj.getDate() + totalDaysOffset);
  return dateObj;
};

export const getExactDayName = (
  startDateStr: string,
  weekNumber: number,
  dayIndex: number
): string => {
  const dateObj = getDateObjectForWorkout(startDateStr, weekNumber, dayIndex);
  return DAYS_LIST_FR[dateObj.getDay()] || "Lundi";
};

export const getDayNameFromDate = (dateStr: string): string => {
  if (!dateStr) return "Lundi";
  const [y, m, d] = dateStr.split("-").map(Number);
  const dateObj = new Date(y, m - 1, d);
  const dayIndex = dateObj.getDay();
  return DAYS_LIST_FR[dayIndex] || "Lundi";
};

export const getDateForWorkout = (
  startDateStr: string,
  weekNumber: number,
  dayOffset: number
): string => {
  const dateObj = getDateObjectForWorkout(startDateStr, weekNumber, dayOffset);
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const day = String(dateObj.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

export const getExactDayDate = (
  startDateStr: string,
  weekNumber: number,
  dayIndex: number
): string => {
  const dateObj = getDateObjectForWorkout(startDateStr, weekNumber, dayIndex);
  const day = String(dateObj.getDate()).padStart(2, "0");
  const month = String(dateObj.getMonth() + 1).padStart(2, "0");
  const yearShort = String(dateObj.getFullYear()).substring(2);
  return `${day}/${month}/${yearShort}`;
};

export const getWeekDateRange = (startDateStr: string, weekNum: number): string => {
  if (!startDateStr) return "";
  const start = getDateObjectForWorkout(startDateStr, weekNum, 0);
  const end = getDateObjectForWorkout(startDateStr, weekNum, 6);

  const formatDate = (date: Date) => {
    const day = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const yearShort = String(date.getFullYear()).substring(2);
    return `${day}/${month}/${yearShort}`;
  };

  return `Du ${formatDate(start)} au ${formatDate(end)}`;
};

export const sortWorkoutsByDay = (workouts: Workout[]): Workout[] => {
  return [...workouts].sort((a, b) => {
    if (a.weekNumber !== b.weekNumber) {
      return a.weekNumber - b.weekNumber;
    }
    return (a.dayIndex ?? 0) - (b.dayIndex ?? 0);
  });
};

export const safeFormatDateFr = (dateStr: string): string => {
  if (!dateStr) return "";
  const parts = dateStr.split("-");
  if (parts.length !== 3) return dateStr;
  const yearShort = parts[0].length === 4 ? parts[0].substring(2) : parts[0];
  return `${parts[2]}/${parts[1]}/${yearShort}`;
};

export const calculateWeeks = (startStr: string, eventStr: string): number => {
  if (!startStr || !eventStr) return 4;
  const [y1, m1, d1] = startStr.split("-").map(Number);
  const [y2, m2, d2] = eventStr.split("-").map(Number);
  const start = new Date(y1, m1 - 1, d1);
  const event = new Date(y2, m2 - 1, d2);
  if (isNaN(start.getTime()) || isNaN(event.getTime())) return 4;
  const diffDays = Math.ceil((event.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  const weeks = Math.ceil(diffDays / 7);
  return weeks > 0 ? weeks : 1;
};

export const getCurrentWeekNumber = (startDateStr: string, totalWeeksStr: string): number => {
  if (!startDateStr) return 1;
  const [y, m, d] = startDateStr.split("-").map(Number);
  const start = new Date(y, m - 1, d);
  const now = new Date();
  if (isNaN(start.getTime())) return 1;
  const diffDays = Math.floor((now.getTime() - start.getTime()) / (1000 * 60 * 60 * 24));
  if (diffDays < 0) return 1;
  const weekNum = Math.floor(diffDays / 7) + 1;
  const maxWeeks = parseInt(totalWeeksStr, 10) || 1;
  return weekNum > maxWeeks ? maxWeeks : weekNum;
};

export const getDaysUntilEvent = (eventDateStr: string): number | null => {
  if (!eventDateStr) return null;
  const [y, m, d] = eventDateStr.split("-").map(Number);
  const event = new Date(y, m - 1, d);
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  event.setHours(0, 0, 0, 0);
  if (isNaN(event.getTime())) return null;
  const diffTime = event.getTime() - today.getTime();
  const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
  return diffDays >= 0 ? diffDays : 0;
};

export const parseYMD = (dateStr: string) => {
  if (!dateStr) return { year: 2026, month: 0, day: 1 };
  const parts = dateStr.split("T")[0].split("-").map((p) => parseInt(p, 10));
  return {
    year: parts[0] || 2026,
    month: (parts[1] || 1) - 1,
    day: parts[2] || 1,
  };
};

export const getISOWeekNumberFromParts = (
  year: number,
  month: number,
  day: number
): number => {
  const d = new Date(Date.UTC(year, month, day));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  return Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
};

export const getISOWeeksForMonth = (year: number, monthIndex: number): number[] => {
  const lastDay = new Date(year, monthIndex + 1, 0).getDate();
  const weeksSet = new Set<number>();

  for (let day = 1; day <= lastDay; day++) {
    const w = getISOWeekNumberFromParts(year, monthIndex, day);
    weeksSet.add(w);
  }

  return Array.from(weeksSet).sort((a, b) => a - b);
};

// ==========================================
// PACE, SPEED & TIME PARSING & ZONES UTILS
// ==========================================

export const parseTimeToHours = (str: string): number | null => {
  if (!str) return null;
  const parts = str.trim().split(":").map((p) => parseFloat(p));
  if (parts.some((p) => isNaN(p))) return null;
  if (parts.length === 2) {
    return (parts[0] + parts[1] / 60) / 60;
  } else if (parts.length === 3) {
    return parts[0] + parts[1] / 60 + parts[2] / 3600;
  }
  return null;
};

export const formatPaceFromSpeed = (speedKmH: number): string => {
  if (!speedKmH || speedKmH <= 0) return "-";
  const totalSecondsPerKm = Math.round(3600 / speedKmH);
  const mins = Math.floor(totalSecondsPerKm / 60);
  const secs = totalSecondsPerKm % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
};

export function parsePaceToSeconds(paceStr?: string): number {
  if (!paceStr) return 300;

  const clean = paceStr
    .toString()
    .toLowerCase()
    .replace("min/km", "")
    .replace("/km", "")
    .replace(",", ".")
    .trim();

  const rangeMatch = clean.match(/(\d{1,2})[':](\d{2})\s*(?:-|à|to|\/)\s*(\d{1,2})[':](\d{2})/);
  if (rangeMatch) {
    const s1 = parseInt(rangeMatch[1], 10) * 60 + parseInt(rangeMatch[2], 10);
    const s2 = parseInt(rangeMatch[3], 10) * 60 + parseInt(rangeMatch[4], 10);
    return Math.round((s1 + s2) / 2);
  }

  const singleMatch = clean.match(/(\d{1,2})[':](\d{2})/);
  if (singleMatch) {
    const mins = parseInt(singleMatch[1], 10) || 0;
    const secs = parseInt(singleMatch[2], 10) || 0;
    return mins * 60 + secs;
  }

  const val = parseFloat(clean.replace("'", "."));
  return !isNaN(val) && val > 0 ? Math.round(val * 60) : 300;
}

export const getZoneMinMax = (zone: any) => {
  if (!zone) return { min: 0, max: 0 };
  const rawMin = zone.minVmaPercent ?? zone.percentageMin ?? zone.minPercent ?? zone.min ?? zone.percentage_min ?? zone.min_percent ?? zone.fcMinPercent ?? 0;
  const rawMax = zone.maxVmaPercent ?? zone.percentageMax ?? zone.maxPercent ?? zone.max ?? zone.percentage_max ?? zone.max_percent ?? zone.fcMaxPercent ?? 0;

  let min = parseFloat(String(rawMin).replace(",", ".")) || 0;
  let max = parseFloat(String(rawMax).replace(",", ".")) || 0;

  const textSource = zone.name || zone.label || "";
  if ((min === 0 || max === 0) && textSource) {
    const matches = textSource.match(/(\d+)\s*%\s*-\s*(\d+)\s*%/);
    if (matches && matches[1] && matches[2]) {
      min = parseFloat(matches[1]);
      max = parseFloat(matches[2]);
    }
  }
  return { min, max };
};

export const calculateHrRangeValues = (
  fcRestVal: number | string | undefined,
  fcMaxVal: number | string | undefined,
  minPercent?: number,
  maxPercent?: number
): { minBpm: number; maxBpm: number } | null => {
  const maxToUse =
    typeof fcMaxVal === "string"
      ? parseFloat(fcMaxVal.replace(",", "."))
      : Number(fcMaxVal || 0);
  const restToUse =
    typeof fcRestVal === "string"
      ? parseFloat(fcRestVal.replace(",", "."))
      : Number(fcRestVal || 0);

  if (
    minPercent === undefined ||
    maxPercent === undefined ||
    Number.isNaN(minPercent) ||
    Number.isNaN(maxPercent) ||
    !maxToUse ||
    maxToUse <= 0
  ) {
    return null;
  }

  let minBpm: number;
  let maxBpm: number;

  if (restToUse > 0 && maxToUse > restToUse) {
    const reserve = maxToUse - restToUse;
    minBpm = Math.round(restToUse + reserve * (minPercent / 100));
    maxBpm = Math.round(restToUse + reserve * (maxPercent / 100));
  } else {
    minBpm = Math.round((minPercent / 100) * maxToUse);
    maxBpm = Math.round((maxPercent / 100) * maxToUse);
  }

  return {
    minBpm: Math.min(minBpm, maxBpm),
    maxBpm: Math.max(minBpm, maxBpm),
  };
};

export const calculatePaceRangeFromVmaTemplates = (
  vmaVal: number,
  targetZoneId?: string,
  targetZoneName?: string,
  vmaTemplates?: any[]
): string | null => {
  if (!vmaVal || vmaVal <= 0 || !vmaTemplates || vmaTemplates.length === 0) return null;
  const defaultTemplate = vmaTemplates.find((t: any) => t.isDefault || t.is_default) || vmaTemplates[0];
  if (!defaultTemplate?.zones) return null;

  const zone = defaultTemplate.zones.find((z: any, zIdx: number) =>
    (targetZoneId && String(z.id) === String(targetZoneId)) ||
    (targetZoneId && String(z.name) === String(targetZoneId)) ||
    (targetZoneName && String(z.name) === String(targetZoneName)) ||
    (String(zIdx) === String(targetZoneId))
  );

  if (!zone) return null;
  const { min, max } = getZoneMinMax(zone);
  if (min <= 0 || max <= 0) return null;

  const speedSlow = (vmaVal * min) / 100;
  const speedFast = (vmaVal * max) / 100;
  if (speedSlow <= 0 || speedFast <= 0) return null;

  return `${formatPaceFromSpeed(speedFast)} - ${formatPaceFromSpeed(speedSlow)} /km`;
};

function findZoneInTemplates(
  templates: any[] | undefined,
  targetZoneId?: string,
  targetZoneName?: string
) {
  if (!templates || templates.length === 0 || (!targetZoneId && !targetZoneName)) return null;
  const defaultTemplate = templates.find((t: any) => t.isDefault || t.is_default) || templates[0];
  if (!defaultTemplate?.zones) return null;

  return defaultTemplate.zones.find((z: any, zIdx: number) =>
    (targetZoneId &&
      (String(z.id) === String(targetZoneId) ||
        String(z.name) === String(targetZoneId) ||
        String(zIdx) === String(targetZoneId))) ||
    (targetZoneName && String(z.name) === String(targetZoneName))
  );
}

export function getStepPaceInSeconds(
  step: WorkoutStep,
  vma?: number | string,
  vmaTemplates?: any[],
  userRole?: string,
  coachVmaTemplates?: any[],
  athleteVmaTemplates?: any[],
  fcRest?: number | string,
  fcMax?: number | string,
  hrTemplates?: any[],
  coachHrTemplates?: any[],
  athleteHrTemplates?: any[]
): number {
  const pMin = step.paceMin ? parsePaceToSeconds(step.paceMin) : null;
  const pMax = step.paceMax ? parsePaceToSeconds(step.paceMax) : null;

  if (pMin !== null && pMax !== null) {
    return Math.round((pMin + pMax) / 2);
  }
  if (pMin !== null) return pMin;
  if (pMax !== null) return pMax;
  if (step.targetPace) return parsePaceToSeconds(step.targetPace);
  if (step.goalValue) return parsePaceToSeconds(step.goalValue);

  const isCoach = userRole === "coach";
  const activeTemplates = isCoach
    ? (coachVmaTemplates && coachVmaTemplates.length > 0 ? coachVmaTemplates : vmaTemplates)
    : (vmaTemplates || athleteVmaTemplates || coachVmaTemplates);

  const parsedVma = typeof vma === "string" ? parseFloat(vma.replace(",", ".")) : Number(vma);
  const hasValidVma = !isNaN(parsedVma) && parsedVma > 0;

  if (step.goalType === "vma_zone" && (step.targetZoneId || (step as any).targetZoneName) && activeTemplates && activeTemplates.length > 0) {
    const zone = findZoneInTemplates(activeTemplates, step.targetZoneId, (step as any).targetZoneName);
    if (zone && hasValidVma) {
      const { min, max } = getZoneMinMax(zone);
      const avgPercent = min > 0 && max > 0 ? (min + max) / 2 : (max || min);
      if (avgPercent > 0) {
        const speedKmH = (parsedVma * avgPercent) / 100;
        if (speedKmH > 0) return Math.round(3600 / speedKmH);
      }
    }
  }

  if (step.goalType === "hr_zone" && (step.targetZoneId || (step as any).targetZoneName)) {
    const activeHrTemplates = isCoach
      ? (coachHrTemplates && coachHrTemplates.length > 0 ? coachHrTemplates : hrTemplates)
      : (hrTemplates || athleteHrTemplates || coachHrTemplates);

    const hrZone = findZoneInTemplates(activeHrTemplates, step.targetZoneId, (step as any).targetZoneName);
    if (hrZone) {
      const { min, max } = getZoneMinMax(hrZone);
      const avgPct = min > 0 && max > 0 ? (min + max) / 2 : (max || min || 75);

      const parsedFcRest = typeof fcRest === "string" ? parseFloat(fcRest.replace(",", ".")) : Number(fcRest);
      const parsedFcMax = typeof fcMax === "string" ? parseFloat(fcMax.replace(",", ".")) : Number(fcMax);

      let effectiveIntensityRatio = Math.max(0.5, Math.min(1.05, avgPct / 100));
      if (!isNaN(parsedFcMax) && parsedFcMax > 0 && !isNaN(parsedFcRest) && parsedFcRest > 0 && parsedFcMax > parsedFcRest) {
        const bpm = parsedFcRest + (avgPct / 100) * (parsedFcMax - parsedFcRest);
        const reserveRatio = (bpm - parsedFcRest) / (parsedFcMax - parsedFcRest);
        effectiveIntensityRatio = Math.max(0.5, Math.min(1.05, 0.5 + reserveRatio * 0.55));
      }

      if (hasValidVma) {
        const speedKmH = parsedVma * effectiveIntensityRatio;
        if (speedKmH > 0) return Math.round(3600 / speedKmH);
      }

      return Math.round(390 - ((effectiveIntensityRatio - 0.5) / 0.55) * (390 - 225));
    }
  }

  const isWalking = step.type === "recup_marche" || Boolean((step as any).isWalkingRecovery);
  if (isWalking) return 600;

  const isCorps = step.type === "corps";
  const targetPct = isCorps ? 0.85 : 0.65;

  if (hasValidVma) {
    const speed = targetPct * parsedVma;
    if (speed > 0) return Math.round(3600 / speed);
  }

  return isCorps ? 270 : 360;
}

export function parseStepMetricsValues(
  rawVal: string,
  endCondition?: "distance" | "temps" | "lap_button" | string
): { km: number; seconds: number; hasParsed: boolean } {
  if (
    endCondition === "lap_button" ||
    (rawVal && rawVal.toLowerCase().includes("lap")) ||
    (rawVal && rawVal.toLowerCase().includes("bip"))
  ) {
    return { km: 0, seconds: 120, hasParsed: true };
  }

  if (!rawVal) return { km: 0, seconds: 0, hasParsed: false };

  const str = rawVal.trim().toLowerCase().replace(",", ".");
  const numMatch = str.match(/[\d.]+/);
  const num = numMatch ? parseFloat(numMatch[0]) : 0;

  if (isNaN(num) || num <= 0) return { km: 0, seconds: 0, hasParsed: false };

  const isDist =
    endCondition === "distance" ||
    str.includes("km") ||
    (str.includes("m") && !str.includes("min") && !str.includes("sec") && !str.includes("s"));

  if (isDist) {
    let km = 0;
    if (str.includes("km")) {
      km = num;
    } else {
      km = num >= 50 ? num / 1000 : num;
    }
    return { km, seconds: 0, hasParsed: true };
  } else {
    let seconds = 0;
    if (str.endsWith("s") || str.endsWith("sec")) {
      seconds = num;
    } else if (str.endsWith("h")) {
      seconds = num * 3600;
    } else {
      seconds = num * 60;
    }
    return { km: 0, seconds, hasParsed: true };
  }
}

// ==========================================
// VOLUME & STATS CALCULATIONS
// ==========================================

export function calculateStepMetrics(
  steps?: WorkoutStep[],
  vma?: number | string,
  vmaTemplates?: any[],
  userRole?: string,
  coachVmaTemplates?: any[],
  athleteVmaTemplates?: any[],
  fcRest?: number | string,
  fcMax?: number | string,
  hrTemplates?: any[],
  coachHrTemplates?: any[],
  athleteHrTemplates?: any[]
): { totalKm: number; totalMinutes: number } {
  let totalKm = 0;
  let totalSeconds = 0;

  if (!steps || steps.length === 0) {
    return { totalKm: 0, totalMinutes: 0 };
  }

  const computeSingleStep = (step: WorkoutStep) => {
    const paceSec = getStepPaceInSeconds(
      step,
      vma,
      vmaTemplates,
      userRole,
      coachVmaTemplates,
      athleteVmaTemplates,
      fcRest,
      fcMax,
      hrTemplates,
      coachHrTemplates,
      athleteHrTemplates
    );
    const { km: rawKm, seconds: rawSec, hasParsed } = parseStepMetricsValues(
      step.durationOrDist || "",
      step.endCondition
    );

    let km = rawKm;
    let seconds = rawSec;

    if (step.endCondition === "lap_button" || (!hasParsed && step.endCondition !== "distance" && step.endCondition !== "temps")) {
      seconds = 120;
      km = paceSec > 0 ? seconds / paceSec : 0;
    } else if (km > 0 && seconds === 0 && paceSec > 0) {
      seconds = km * paceSec;
    } else if (seconds > 0 && km === 0 && paceSec > 0) {
      km = seconds / paceSec;
    } else if (!hasParsed) {
      seconds = 60;
      km = paceSec > 0 ? seconds / paceSec : 0;
    }

    totalKm += km;
    totalSeconds += seconds;
  };

  const processStepList = (stepList: WorkoutStep[]) => {
    stepList.forEach((step) => {
      if (step.type === "repeat" && step.nestedSteps && step.nestedSteps.length > 0) {
        const reps = Math.max(1, parseInt(String(step.reps || "1"), 10) || 1);
        const skipLast = Boolean(step.skipLastRecovery);

        for (let r = 0; r < reps; r++) {
          const isLastIteration = r === reps - 1;

          step.nestedSteps.forEach((nested, nIdx) => {
            const isLastSubStep = nIdx === step.nestedSteps!.length - 1;

            if (
              isLastIteration &&
              isLastSubStep &&
              skipLast &&
              (nested.type === "recup" || nested.type === "recup_marche" || nested.type === "retour_calme")
            ) {
              return;
            }

            if (nested.type === "repeat") {
              processStepList([nested]);
            } else {
              computeSingleStep(nested);
            }
          });
        }
      } else if (step.type !== "repeat") {
        computeSingleStep(step);
      }
    });
  };

  processStepList(steps);

  return {
    totalKm: Math.round(totalKm * 10) / 10,
    totalMinutes: Math.round(totalSeconds / 60),
  };
}

export const calculateWeeklyPlannedKm = (
  workouts: Workout[],
  weekNum: number
): number => {
  return workouts
    .filter((w) => Number(w.weekNumber) === Number(weekNum) && !w.isRest)
    .reduce((acc, w) => {
      let kmVal = 0;
      if (w.km !== undefined && w.km !== null && String(w.km).trim() !== "") {
        kmVal = parseFloat(String(w.km).replace(",", "."));
      } else if (w.steps && w.steps.length > 0) {
        kmVal = calculateStepMetrics(w.steps).totalKm;
      }
      return acc + (isNaN(kmVal) ? 0 : kmVal);
    }, 0);
};

export const calculateWeeklyCompletedKm = (
  workouts: Workout[],
  weekNum: number,
  completedMap: Record<string, boolean>
): number => {
  return workouts
    .filter((w) => Number(w.weekNumber) === Number(weekNum) && !w.isRest && (completedMap[w.id] || w.completed))
    .reduce((acc, w) => {
      const kmVal =
        w.completedKm !== undefined && w.completedKm !== null
          ? parseFloat(String(w.completedKm).replace(",", "."))
          : parseFloat(String(w.km || "0").replace(",", "."));
      return acc + (isNaN(kmVal) ? 0 : kmVal);
    }, 0);
};

export const calculateWeeklyCompletedKmDeduplicated = (
  workouts: Workout[],
  weekNum: number,
  completedMap: Record<string, boolean>
): number => {
  const seenActivities = new Set<string>();

  return workouts
    .filter((w) => Number(w.weekNumber) === Number(weekNum) && !w.isRest && (completedMap[w.id] || w.completed))
    .reduce((acc, w) => {
      if (w.importedActivityName) {
        if (seenActivities.has(w.importedActivityName)) {
          return acc;
        }
        seenActivities.add(w.importedActivityName);
      }

      const kmVal =
        w.completedKm !== undefined && w.completedKm !== null
          ? parseFloat(String(w.completedKm).replace(",", "."))
          : parseFloat(String(w.km || "0").replace(",", "."));

      return acc + (isNaN(kmVal) ? 0 : kmVal);
    }, 0);
};

// ==========================================
// PHYSIOLOGICAL THRESHOLDS (LT1 / LT2)
// ==========================================

export const calculateThresholds = (
  vma: string,
  r10kRecord: string,
  rSemiRecord: string
) => {
  const vmaNum = parseFloat(vma.replace(",", "."));
  if (!vmaNum || isNaN(vmaNum) || vmaNum <= 0) return null;

  const t10 = parseTimeToHours(r10kRecord);
  const tSemi = parseTimeToHours(rSemiRecord);

  if (!t10 || !tSemi || t10 <= 0 || tSemi <= 0) {
    const lt2Pct = 90.0;
    const lt1Pct = 78.0;
    const lt2Speed = 0.9 * vmaNum;
    const lt1Speed = 0.78 * vmaNum;

    return {
      isFallback: true,
      ie: null,
      lt2Pct: lt2Pct.toFixed(1),
      lt2Speed: lt2Speed.toFixed(1),
      lt2Pace: formatPaceFromSpeed(lt2Speed),
      lt1Pct: lt1Pct.toFixed(1),
      lt1Speed: lt1Speed.toFixed(1),
      lt1Pace: formatPaceFromSpeed(lt1Speed),
      ecart: (lt2Pct - lt1Pct).toFixed(1),
    };
  }

  const vitesse10 = 10 / t10;
  const vitesseSemi = 21.0975 / tSemi;

  const pctVMA10 = (vitesse10 / vmaNum) * 100;
  const pctVMASemi = (vitesseSemi / vmaNum) * 100;

  const ie = pctVMA10 - pctVMASemi;

  const lt2Pct = 0.7 * pctVMA10 + 0.3 * pctVMASemi;

  let ecart = 11;
  if (ie < 3) {
    ecart = 8;
  } else if (ie < 5) {
    ecart = 9;
  } else if (ie < 7) {
    ecart = 10;
  }

  const lt1Pct = lt2Pct - ecart;

  const lt2Speed = (lt2Pct / 100) * vmaNum;
  const lt1Speed = (lt1Pct / 100) * vmaNum;

  return {
    isFallback: false,
    ie: ie.toFixed(2),
    lt2Pct: lt2Pct.toFixed(1),
    lt2Speed: lt2Speed.toFixed(1),
    lt2Pace: formatPaceFromSpeed(lt2Speed),
    lt1Pct: lt1Pct.toFixed(1),
    lt1Speed: lt1Speed.toFixed(1),
    lt1Pace: formatPaceFromSpeed(lt1Speed),
    ecart,
  };
};

export interface PaceProfilePoint {
  label: string;
  durationSec: number;
  paceSecPerKm: number;
  paceFormatted: string;
  type: string;
}

export function generatePaceProfile(
  steps?: WorkoutStep[],
  vma?: number | string,
  vmaTemplates?: any[],
  userRole?: string,
  coachVmaTemplates?: any[],
  athleteVmaTemplates?: any[],
  fcRest?: number | string,
  fcMax?: number | string,
  hrTemplates?: any[],
  coachHrTemplates?: any[],
  athleteHrTemplates?: any[]
): PaceProfilePoint[] {
  if (!steps || steps.length === 0) return [];

  const profile: PaceProfilePoint[] = [];

  const pushPoint = (step: WorkoutStep) => {
    const paceSec = getStepPaceInSeconds(
      step,
      vma,
      vmaTemplates,
      userRole,
      coachVmaTemplates,
      athleteVmaTemplates,
      fcRest,
      fcMax,
      hrTemplates,
      coachHrTemplates,
      athleteHrTemplates
    );
    const { km: rawKm, seconds: rawSec, hasParsed } = parseStepMetricsValues(
      step.durationOrDist || "",
      step.endCondition
    );

    let durSec = 60;
    let km = rawKm;
    let seconds = rawSec;

    if (step.endCondition === "lap_button" || (!hasParsed)) {
      durSec = 120;
    } else if (km > 0 && seconds === 0 && paceSec > 0) {
      durSec = km * paceSec;
    } else if (seconds > 0 && km === 0) {
      durSec = seconds;
    } else {
      durSec = 60;
    }

    const mins = Math.floor(paceSec / 60);
    const secs = Math.round(paceSec % 60);
    const paceFormatted = `${mins}:${secs < 10 ? "0" : ""}${secs}`;

    const labelText =
      step.endCondition === "lap_button"
        ? "Bouton Lap"
        : step.durationOrDist || getStepTypeLabel(step.type);

    profile.push({
      label: labelText,
      durationSec: durSec > 0 ? Math.round(durSec) : 60,
      paceSecPerKm: paceSec,
      paceFormatted,
      type: step.type,
    });
  };

  const processStepList = (stepList: WorkoutStep[]) => {
    stepList.forEach((step) => {
      if (step.type === "repeat" && step.nestedSteps && step.nestedSteps.length > 0) {
        const reps = Math.max(1, parseInt(String(step.reps || "1"), 10) || 1);
        const skipLast = Boolean(step.skipLastRecovery);

        for (let r = 0; r < reps; r++) {
          const isLastIteration = r === reps - 1;

          step.nestedSteps.forEach((nested, nIdx) => {
            const isLastSubStep = nIdx === step.nestedSteps!.length - 1;

            if (
              isLastIteration &&
              isLastSubStep &&
              skipLast &&
              (nested.type === "recup" || nested.type === "recup_marche" || nested.type === "retour_calme")
            ) {
              return;
            }

            if (nested.type === "repeat") {
              processStepList([nested]);
            } else {
              pushPoint(nested);
            }
          });
        }
      } else if (step.type !== "repeat") {
        pushPoint(step);
      }
    });
  };

  processStepList(steps);

  return profile;
}