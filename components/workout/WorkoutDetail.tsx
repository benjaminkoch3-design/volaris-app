// components/workout/WorkoutDetail.tsx
"use client";

import React, { useState, useEffect } from "react";
import { Workout, Plan, WorkoutStep } from "../../types";
import { WORKOUT_TYPES_CONFIG } from "../../constants";
import {
  calculateStepMetrics,
  getStepTypeLabel,
  getZoneMinMax,
  calculatePaceRangeFromVmaTemplates,
  calculateHrRangeValues,
} from "../../utils/calculations";
import { GarminLogo, CorosLogo } from "../common/BrandLogos";
import { WorkoutTelemetryModal } from "./WorkoutTelemetryModal";
import { PaceProfileChart } from "./PaceProfileChart";
import { CustomWorkoutType } from "./WorkoutEditor";

interface WorkoutDetailProps {
  workout: Workout;
  plan?: Plan;
  completedWorkouts?: Record<string, boolean>;
  onClose: () => void;
  onOpenDebrief?: (workout: Workout) => void;
  userRole?: "athlete" | "coach";
  vma?: number | string;
  fcRest?: number | string;
  fcMax?: number | string;
  athleteVmaTemplates?: any[];
  athleteHrTemplates?: any[];
  coachVmaTemplates?: any[];
  coachHrTemplates?: any[];
  customWorkoutTypes?: CustomWorkoutType[];
}

const DEFAULT_WORKOUT_TYPE_COLORS: Record<string, string> = {
  recup: "#38BDF8",
  footing: "#34D399",
  footing_actif: "#059669",
  cotes: "#D97706",
  vma: "#EF4444",
  seuil: "#F97316",
  specifique: "#A855F7",
  sortie_longue: "#EC4899",
  activation: "#2563EB",
  course: "#FBBF24",
  renfo: "#9CA3AF",
  natation: "#1D4ED8",
  velo: "#8B5CF6",
};

const normalizeWorkoutTypeKey = (rawType: unknown): string => {
  const cleaned = String(rawType || "")
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "");

  if (cleaned === "velo" || cleaned === "cyclisme") return "velo";
  if (cleaned === "natation" || cleaned === "swim") return "natation";
  if (cleaned === "renfo" || cleaned === "renforcement" || cleaned === " ppg") return "renfo";
  return cleaned;
};

const getRpeColor = (rpe: number): { text: string; bg: string; border: string } => {
  if (rpe <= 3) {
    return {
      text: "#10b981",
      bg: "rgba(16, 185, 129, 0.12)",
      border: "rgba(16, 185, 129, 0.3)",
    };
  }
  if (rpe <= 5) {
    return {
      text: "#f59e0b",
      bg: "rgba(245, 158, 11, 0.12)",
      border: "rgba(245, 158, 11, 0.3)",
    };
  }
  if (rpe <= 7) {
    return {
      text: "#f97316",
      bg: "rgba(249, 115, 22, 0.12)",
      border: "rgba(249, 115, 22, 0.3)",
    };
  }
  return {
    text: "#ef4444",
    bg: "rgba(239, 68, 68, 0.12)",
    border: "rgba(239, 68, 68, 0.3)",
  };
};

const parseNumericParam = (val: unknown): number => {
  if (typeof val === "number") return Number.isFinite(val) ? val : 0;
  if (typeof val === "string") {
    const parsed = parseFloat(val.replace(",", ".").trim());
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
};

const resolveEffectiveVma = (
  userRole: "athlete" | "coach",
  propVma: unknown,
  workout: Workout
): number => {
  const wAny = workout as any;
  const coachAssignedVma = parseNumericParam(
    wAny?.coachAthleteVma ??
      wAny?.coach_vma ??
      wAny?.coachVma ??
      wAny?.athleteCoachVma
  );
  const athleteProfileVma = parseNumericParam(
    wAny?.athleteProfileVma ??
      wAny?.athlete_vma ??
      wAny?.athleteVma ??
      wAny?.profileVma
  );
  const passedVma = parseNumericParam(propVma);

  const hasCoach = Boolean(
    wAny?.coachId || wAny?.coach_id || wAny?.hasCoach || coachAssignedVma > 0
  );

  if (userRole === "coach") {
    return passedVma || coachAssignedVma || athleteProfileVma || 0;
  }

  if (hasCoach && coachAssignedVma > 0) {
    return coachAssignedVma;
  }

  return passedVma || athleteProfileVma || coachAssignedVma || 0;
};

function loadDefaultColorOverrides(role: "athlete" | "coach"): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = localStorage.getItem(`volaris_default_workout_type_prefs_${role}`);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed?.colors && typeof parsed.colors === "object" ? parsed.colors : {};
  } catch {
    return {};
  }
}

export const WorkoutDetail: React.FC<WorkoutDetailProps> = ({
  workout,
  completedWorkouts = {},
  onClose,
  onOpenDebrief,
  userRole = "athlete",
  vma,
  fcRest,
  fcMax,
  athleteVmaTemplates = [],
  athleteHrTemplates = [],
  coachVmaTemplates = [],
  coachHrTemplates = [],
  customWorkoutTypes = [],
}) => {
  const isCoach = userRole === "coach";
  const [defaultColorOverrides, setDefaultColorOverrides] = useState<Record<string, string>>({});

  useEffect(() => {
    const syncOverrides = () => {
      setDefaultColorOverrides(loadDefaultColorOverrides(userRole));
    };
    syncOverrides();
    window.addEventListener("storage", syncOverrides);
    return () => window.removeEventListener("storage", syncOverrides);
  }, [userRole]);

  const rawTypeStr = String(workout.type || "");
  const normalizedTypeKey = normalizeWorkoutTypeKey(rawTypeStr);

  const matchedCustomType = customWorkoutTypes.find(
    (t) =>
      `custom:${t.id}` === rawTypeStr ||
      normalizeWorkoutTypeKey(t.label) === normalizedTypeKey
  );
  const typeConfig =
    WORKOUT_TYPES_CONFIG[normalizedTypeKey as keyof typeof WORKOUT_TYPES_CONFIG] ||
    WORKOUT_TYPES_CONFIG.footing;
  const displayTypeLabel = matchedCustomType
    ? matchedCustomType.label
    : normalizedTypeKey === "vma"
    ? "Fractionné"
    : typeConfig.label;
  const displayTypeColor = matchedCustomType
    ? matchedCustomType.color || "#CF9A61"
    : defaultColorOverrides[normalizedTypeKey] ||
      defaultColorOverrides[rawTypeStr] ||
      DEFAULT_WORKOUT_TYPE_COLORS[normalizedTypeKey] ||
      "#CF9A61";

  const effectiveVma = resolveEffectiveVma(userRole, vma, workout);
  const numericVma = effectiveVma;
  const numericFcRest = parseNumericParam(fcRest);
  const numericFcMax = parseNumericParam(fcMax);

  const activeVmaTemplates = isCoach
    ? coachVmaTemplates.length > 0
      ? coachVmaTemplates
      : athleteVmaTemplates
    : coachVmaTemplates.length > 0
    ? coachVmaTemplates
    : athleteVmaTemplates;

  const availableHrTemplates = isCoach
    ? coachHrTemplates.length > 0
      ? coachHrTemplates
      : athleteHrTemplates
    : coachHrTemplates.length > 0
    ? coachHrTemplates
    : athleteHrTemplates;

  const metrics = calculateStepMetrics(
    workout.steps,
    numericVma,
    activeVmaTemplates,
    userRole,
    coachVmaTemplates,
    athleteVmaTemplates,
    numericFcRest,
    numericFcMax,
    availableHrTemplates,
    coachHrTemplates,
    athleteHrTemplates
  );
  const targetRpe = workout.rpe ? Math.min(10, Math.max(1, parseInt(workout.rpe, 10) || 5)) : 5;
  const estimatedLoad = Math.round((metrics.totalMinutes || 0) * targetRpe);
  const rpeTheme = getRpeColor(targetRpe);

  const defaultVmaTemplate =
    activeVmaTemplates.find((t: any) => t.isDefault || t.is_default) || activeVmaTemplates[0];
  const defaultHrTemplate =
    availableHrTemplates.find((t: any) => t.isDefault || t.is_default) || availableHrTemplates[0];

  const hasDebrief =
    (workout.completedRpe !== undefined && workout.completedRpe !== null) ||
    Boolean(workout.athleteComment) ||
    Boolean(workout.completedKm);

  const isDone = Boolean(
    completedWorkouts[workout.id] ||
      workout.completed ||
      workout.completedKm !== undefined ||
      workout.completedRpe !== undefined ||
      hasDebrief
  );

  const [showTelemetryModal, setShowTelemetryModal] = useState(false);
  const [loadingPlatform, setLoadingPlatform] = useState<"garmin" | "coros" | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);

  const handlePushToPlatform = async (platform: "garmin" | "coros") => {
    const workoutName = workout.title || workout.sessionName || "Séance";

    if (platform === "garmin") {
      const savedEmail = localStorage.getItem("volaris_garmin_email");
      const savedPwd = localStorage.getItem("volaris_garmin_pwd");

      if (!savedEmail || !savedPwd) {
        setSyncStatus("⚠️ Veuillez d'abord connecter votre compte Garmin dans l'onglet Profil.");
        return;
      }

      setLoadingPlatform("garmin");
      setSyncStatus(null);

      try {
        const res = await fetch("/api/sync-garmin", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            email: savedEmail,
            password: savedPwd,
            workout,
            athleteVma: numericVma || undefined,
            athleteFcRest: numericFcRest || undefined,
            athleteFcMax: numericFcMax || undefined,
            vmaTemplates: activeVmaTemplates,
            hrTemplates: availableHrTemplates,
          }),
        });

        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Erreur de synchronisation Garmin");

        setSyncStatus(`✅ Séance « ${workoutName} » envoyée sur Garmin Connect !`);
        setTimeout(() => setSyncStatus(null), 3500);
      } catch (err: any) {
        setSyncStatus(`❌ ${err.message}`);
      } finally {
        setLoadingPlatform(null);
      }
      return;
    }

    const savedEmail = localStorage.getItem("volaris_coros_email");
    const savedPwd = localStorage.getItem("volaris_coros_pwd");

    if (!savedEmail || !savedPwd) {
      setSyncStatus("⚠️ Veuillez d'abord connecter votre compte COROS dans l'onglet Profil.");
      return;
    }

    setLoadingPlatform("coros");
    setSyncStatus(null);

    try {
      const res = await fetch("/api/sync-coros", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: savedEmail,
          password: savedPwd,
          workout,
          athleteVma: numericVma || undefined,
          athleteFcRest: numericFcRest || undefined,
          athleteFcMax: numericFcMax || undefined,
          vmaTemplates: activeVmaTemplates,
          hrTemplates: availableHrTemplates,
        }),
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Erreur de synchronisation COROS");

      setSyncStatus(`✅ Séance « ${workoutName} » envoyée sur votre compte COROS !`);
      setTimeout(() => setSyncStatus(null), 3500);
    } catch (err: any) {
      setSyncStatus(`❌ ${err.message}`);
    } finally {
      setLoadingPlatform(null);
    }
  };

  const renderPaceBadge = (step: WorkoutStep) => {
    const stepAny = step as any;

    if (
      step.goalType === "vma_zone" &&
      (step.targetZoneId || stepAny.targetZoneName) &&
      defaultVmaTemplate?.zones
    ) {
      const selectedVmaZone = defaultVmaTemplate.zones.find(
        (z: any, zIdx: number) =>
          (step.targetZoneId && String(z.id) === String(step.targetZoneId)) ||
          (step.targetZoneId && String(z.name) === String(step.targetZoneId)) ||
          (stepAny.targetZoneName && String(z.name) === String(stepAny.targetZoneName)) ||
          String(zIdx) === String(step.targetZoneId)
      );

      if (selectedVmaZone) {
        const { min, max } = getZoneMinMax(selectedVmaZone);
        const computedPace =
          numericVma > 0
            ? calculatePaceRangeFromVmaTemplates(
                numericVma,
                step.targetZoneId,
                stepAny.targetZoneName,
                activeVmaTemplates
              )
            : null;

        return (
          <div className="text-right">
            <span className="text-[9px] text-stone-500 uppercase block font-bold">
              {selectedVmaZone.name || "Zone VMA"}
            </span>
            <span className="font-black text-[#CF9A61] font-mono text-[11px] bg-[#CF9A61]/10 px-2 py-0.5 rounded border border-[#CF9A61]/30">
              {computedPace || `${min}% - ${max}% VMA`}
            </span>
          </div>
        );
      }
    }

    if (
      step.goalType === "hr_zone" &&
      (step.targetZoneId || stepAny.targetZoneName) &&
      defaultHrTemplate?.zones
    ) {
      const selectedHrZone = defaultHrTemplate.zones.find(
        (z: any, zIdx: number) =>
          (step.targetZoneId && String(z.id) === String(step.targetZoneId)) ||
          (step.targetZoneId && String(z.name) === String(step.targetZoneId)) ||
          (stepAny.targetZoneName && String(z.name) === String(stepAny.targetZoneName)) ||
          String(zIdx) === String(step.targetZoneId)
      );

      if (selectedHrZone) {
        const { min, max } = getZoneMinMax(selectedHrZone);
        const bpmRange =
          numericFcMax > 0
            ? calculateHrRangeValues(numericFcRest, numericFcMax, min, max)
            : null;
        const computedBpm = bpmRange
          ? `${bpmRange.minBpm} - ${bpmRange.maxBpm} bpm`
          : `${min}% - ${max}%`;

        return (
          <div className="text-right">
            <span className="text-[9px] text-stone-500 uppercase block font-bold">
              {selectedHrZone.name || "Zone FC"}
            </span>
            <span className="font-black text-rose-400 font-mono text-[11px] bg-rose-500/10 px-2 py-0.5 rounded border border-rose-500/30">
              {computedBpm}
            </span>
          </div>
        );
      }
    }

    if (step.goalType === "rpe" && step.targetRpe) {
      return (
        <div className="text-right">
          <span className="text-[9px] text-stone-500 uppercase block font-bold">RPE Cible</span>
          <span className="font-black text-amber-400 font-mono text-[11px] bg-amber-500/10 px-2 py-0.5 rounded border border-amber-500/30">
            RPE {step.targetRpe}
          </span>
        </div>
      );
    }

    const slowPace = step.paceMax;
    const fastPace = step.paceMin;

    if (slowPace && fastPace) {
      return (
        <div className="text-right">
          <span className="text-[9px] text-stone-500 uppercase block font-bold">Allure Cible</span>
          <span className="font-black text-[#CF9A61] font-mono text-[11px]">
            {slowPace} - {fastPace}
          </span>
        </div>
      );
    }

    if (slowPace || fastPace || step.targetPace) {
      const paceText = step.targetPace || slowPace || fastPace;
      return (
        <div className="text-right">
          <span className="text-[9px] text-stone-500 uppercase block font-bold">Allure Cible</span>
          <span className="font-black text-[#CF9A61] font-mono text-[11px]">{paceText}</span>
        </div>
      );
    }

    if (step.goalValue) {
      return (
        <div className="text-right">
          <span className="text-[9px] text-stone-500 uppercase block font-bold">Cible</span>
          <span className="font-black text-[#CF9A61]">{step.goalValue}</span>
        </div>
      );
    }

    return null;
  };

  const renderStepTree = (steps: WorkoutStep[], parentIndex = "") => (
    <div className="space-y-2">
      {steps.map((step, idx) => {
        const stepNum = parentIndex ? `${parentIndex}.${idx + 1}` : `${idx + 1}`;

        if (step.type === "repeat") {
          return (
            <div
              key={step.id || idx}
              className="bg-stone-900/80 border border-[#CF9A61]/30 rounded-2xl p-3 space-y-2"
            >
              <div className="flex justify-between items-center">
                <span className="text-[10px] font-bold text-[#CF9A61] uppercase tracking-wider">
                  🔁 Répétition • {step.reps || 1}x
                </span>
                <span className="text-[9px] text-stone-500 font-mono">Bloc #{stepNum}</span>
              </div>

              {step.nestedSteps && step.nestedSteps.length > 0 && (
                <div className="pl-3 border-l-2 border-[#CF9A61]/40 space-y-2 pt-1">
                  {renderStepTree(step.nestedSteps, stepNum)}
                </div>
              )}
            </div>
          );
        }

        return (
          <div
            key={step.id || idx}
            className="bg-stone-900/50 border border-stone-800/80 rounded-xl p-2.5 flex items-center justify-between text-xs gap-2"
          >
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-stone-400 uppercase bg-stone-950 px-2 py-0.5 rounded-md border border-stone-800 shrink-0">
                {getStepTypeLabel(step.type)}
              </span>
              <span className="font-semibold text-stone-200">{step.durationOrDist || "-"}</span>
            </div>

            {renderPaceBadge(step)}
          </div>
        );
      })}
    </div>
  );

  return (
    <div className="fixed inset-0 bg-stone-950/90 backdrop-blur-md flex items-center justify-center p-4 z-50 overflow-y-auto font-sans">
      <div className="bg-stone-900 border border-stone-800 rounded-3xl p-5 max-w-lg w-full space-y-4 shadow-2xl animate-fadeIn my-auto max-h-[90vh] overflow-y-auto custom-scrollbar">
        {showTelemetryModal && (
          <WorkoutTelemetryModal workout={workout} onClose={() => setShowTelemetryModal(false)} />
        )}

        <div className="flex justify-between items-start border-b border-stone-800 pb-3">
          <div className="space-y-1">
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-bold text-[#CF9A61] uppercase tracking-wider block">
                Semaine {workout.weekNumber} • {workout.dayName}
              </span>
              <span
                style={{
                  color: displayTypeColor,
                  borderColor: `${displayTypeColor}80`,
                  backgroundColor: `${displayTypeColor}15`,
                }}
                className="text-[9px] font-bold px-2 py-0.5 rounded-full border"
              >
                {displayTypeLabel}
              </span>
            </div>
            <h3 className="text-lg font-black uppercase text-stone-100">
              {workout.title || workout.sessionName || "Séance d'entraînement"}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-stone-400 hover:text-stone-200 text-xs font-bold cursor-pointer p-1"
          >
            ✕
          </button>
        </div>

        <div className="grid grid-cols-4 gap-2 bg-stone-950 p-3 rounded-2xl border border-stone-800 text-center items-center">
          <div>
            <span className="block text-[8px] font-bold text-stone-400 uppercase">Distance</span>
            <span className="text-sm font-black text-[#CF9A61]">
              {workout.km || metrics.totalKm} km
            </span>
          </div>

          <div>
            <span className="block text-[8px] font-bold text-stone-400 uppercase">Durée</span>
            <span className="text-sm font-black text-[#CF9A61]">{metrics.totalMinutes} min</span>
          </div>

          <div
            style={{ backgroundColor: rpeTheme.bg, borderColor: rpeTheme.border }}
            className="border rounded-xl py-1 px-1 transition-all"
          >
            <span
              style={{ color: rpeTheme.text }}
              className="block text-[8px] font-bold uppercase opacity-90"
            >
              RPE Cible
            </span>
            <span style={{ color: rpeTheme.text }} className="text-sm font-black">
              {workout.rpe ? `${workout.rpe}/10` : "5/10"}
            </span>
          </div>

          <div
            style={{ backgroundColor: rpeTheme.bg, borderColor: rpeTheme.border }}
            className="border rounded-xl py-1 px-1 transition-all"
          >
            <span
              style={{ color: rpeTheme.text }}
              className="block text-[8px] font-bold uppercase opacity-90"
            >
              Charge
            </span>
            <span style={{ color: rpeTheme.text }} className="text-sm font-black">
              {estimatedLoad}
            </span>
          </div>
        </div>

        {hasDebrief && (
          <button
            type="button"
            onClick={() => setShowTelemetryModal(true)}
            className="w-full py-3 bg-gradient-to-r from-stone-950 via-stone-900 to-stone-950 hover:border-[#CDCF61] border border-stone-800 rounded-2xl text-xs font-black uppercase text-[#CDCF61] tracking-wider transition cursor-pointer flex items-center justify-center gap-2 shadow-lg"
          >
            <span>📈 Voir les graphiques & splits (Allure, FC, D+)</span>
          </button>
        )}

        {!isCoach && (
          <div className="bg-stone-950 p-3.5 rounded-2xl border border-stone-800 space-y-2.5">
            <div className="flex justify-between items-center">
              <span className="text-[10px] font-black uppercase text-[#CF9A61] tracking-wider block">
                Synchronisation Montre
              </span>
              <span className="text-[9px] text-stone-500 font-bold">Exporter la séance</span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handlePushToPlatform("garmin")}
                disabled={loadingPlatform !== null}
                className="p-2.5 bg-stone-900 hover:bg-[#007CC3]/20 border border-stone-800 hover:border-[#007CC3]/50 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer group disabled:opacity-50"
              >
                <GarminLogo className="w-5 h-5" />
                <span className="text-xs font-bold uppercase text-stone-300">
                  {loadingPlatform === "garmin" ? "Envoi..." : "Garmin"}
                </span>
              </button>

              <button
                type="button"
                onClick={() => handlePushToPlatform("coros")}
                disabled={loadingPlatform !== null}
                className="p-2.5 bg-stone-900 hover:bg-[#F8283B]/20 border border-stone-800 hover:border-[#F8283B]/50 rounded-xl flex items-center justify-center gap-2 transition cursor-pointer group disabled:opacity-50"
              >
                <CorosLogo className="w-5 h-5" />
                <span className="text-xs font-bold uppercase text-stone-300">
                  {loadingPlatform === "coros" ? "Envoi..." : "COROS"}
                </span>
              </button>
            </div>

            {syncStatus && (
              <p
                className={`text-[10px] text-center font-bold animate-fadeIn ${
                  syncStatus.startsWith("✅") ? "text-emerald-400" : "text-rose-400"
                }`}
              >
                {syncStatus}
              </p>
            )}
          </div>
        )}

        <PaceProfileChart
          steps={workout.steps}
          vma={numericVma}
          fcRest={numericFcRest}
          fcMax={numericFcMax}
          userRole={userRole}
          athleteVmaTemplates={athleteVmaTemplates}
          coachVmaTemplates={coachVmaTemplates}
          athleteHrTemplates={athleteHrTemplates}
          coachHrTemplates={coachHrTemplates}
        />

        {workout.description && (
          <div className="bg-stone-950/60 p-3 rounded-2xl border border-stone-800 space-y-1">
            <span className="text-[9px] font-bold uppercase text-stone-400 block">
              Description de la séance
            </span>
            <p className="text-xs text-stone-300 leading-relaxed">{workout.description}</p>
          </div>
        )}

        {workout.remark && (
          <div className="bg-[#CDCF61]/10 border border-[#CDCF61]/30 p-3 rounded-2xl space-y-0.5">
            <span className="text-[9px] font-bold uppercase text-[#CDCF61] block">
              💡 Conseil du Coach
            </span>
            <p className="text-xs text-[#CDCF61]/90">{workout.remark}</p>
          </div>
        )}

        <div className="space-y-2 border-t border-stone-800 pt-3">
          <span className="text-[10px] font-black uppercase text-stone-200 tracking-wider block">
            Structure de la séance ({workout.steps?.length || 0} bloc
            {workout.steps && workout.steps.length > 1 ? "s" : ""})
          </span>

          {!workout.steps || workout.steps.length === 0 ? (
            <p className="text-xs text-stone-500 italic text-center py-2">
              Aucun bloc structuré renseigné.
            </p>
          ) : (
            <div className="max-h-[25vh] overflow-y-auto custom-scrollbar pr-1">
              {renderStepTree(workout.steps)}
            </div>
          )}
        </div>

        <div className="flex gap-2 pt-2 border-t border-stone-800">
          <button
            type="button"
            onClick={onClose}
            className="flex-1 py-3 bg-stone-800 hover:bg-stone-700 text-stone-200 font-bold text-xs uppercase tracking-wider rounded-xl transition cursor-pointer"
          >
            Fermer
          </button>
          {!isCoach && onOpenDebrief && (
            <button
              type="button"
              onClick={() => {
                onOpenDebrief(workout);
                onClose();
              }}
              className="flex-1 py-3 bg-[#CF9A61] hover:bg-[#b88652] text-stone-950 font-black text-xs uppercase tracking-wider rounded-xl transition cursor-pointer shadow-lg"
            >
              🏁 {isDone ? "Modifier le débrief" : "Terminer & Débriefer"}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};