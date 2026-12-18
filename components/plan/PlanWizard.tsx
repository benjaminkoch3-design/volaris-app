// src/components/plan/PlanWizard.tsx

import React, { useState, useEffect } from "react";
import { Workout, WeekType, CustomWeekType } from "../../types";
import { WEEK_TYPES_CONFIG } from "../../constants";
import { CustomWorkoutType } from "../workout/WorkoutEditor";
import {
  calculateWeeks,
  safeFormatDateFr,
  getWeekTypeLabel,
  getWeekTypeColor,
  getWeekTypeBadgeStyle,
  getWeekDateRange,
  getExactDayDate,
  calculateWeeklyPlannedKm,
  getWorkoutTypeConfig,
} from "../../utils/calculations";

// Ordre strict du calendrier européen : Lundi (0) -> Dimanche (6)
const DAYS_ORDER_FR = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
];

const DEFAULT_WEEK_TYPE_KEYS: WeekType[] = [
  "recup",
  "charge",
  "vitesse",
  "endurance",
  "specifique",
  "affutage",
];

type WeekTypeDraftEntry = {
  type: WeekType;
  customLabel?: string;
  color?: string;
};

interface PlanWizardProps {
  planCreationStep: 1 | 2;
  setPlanCreationStep: React.Dispatch<React.SetStateAction<1 | 2>>;
  newPlanForm: {
    name: string;
    raceCategory: "route" | "trail" | "piste" | "nature";
    roadPreset: string;
    trackPreset: string;
    customDistance: string;
    targetTime: string;
    elevationGain: string;
    startDate: string;
    eventDate: string;
  };
  setNewPlanForm: React.Dispatch<React.SetStateAction<any>>;
  draftWeekTypes: Record<number, WeekTypeDraftEntry>;
  draftWorkouts: Workout[];
  openCreationWeeks: Record<number, boolean>;
  toggleCreationWeekAccordion: (wNum: number) => void;
  onStartSetup: (e: React.FormEvent) => void;
  onUpdateWeekType: (
    weekNum: number,
    type: WeekType,
    customLabel?: string,
    color?: string
  ) => void;
  onAddWorkoutToDay: (weekNumber: number, dayIndex: number) => void;
  onDeleteWorkout: (workoutId: string) => void;
  onUpdateDraftWorkout: (id: string, field: keyof Workout, value: any) => void;
  onEditWorkout: (workoutId: string) => void;
  onFinalizePlan: () => void;
  onCancel: () => void;
  onMoveWorkoutToDay?: (
    workoutId: string,
    targetWeekNumber: number,
    targetDayIndex: number
  ) => void;
  isEditingPlan?: boolean;
  onSavePlanInfoOnly?: () => Promise<void> | void;
  customWeekTypes?: CustomWeekType[];
  onAddCustomWeekType?: (label: string, color: string) => void;
  onUpdateCustomWeekTypeColor?: (id: string, color: string) => void;
  onDeleteCustomWeekType?: (id: string) => void;
  hiddenDefaultWeekTypes?: WeekType[];
  onToggleDefaultWeekType?: (weekType: WeekType) => void;
  onResetDefaultWeekTypes?: () => void;
  customWorkoutTypes?: CustomWorkoutType[];
}

const getRpeGradientColor = (rpeStr?: string) => {
  if (!rpeStr) return "#CF9A61";
  const rpe = parseInt(rpeStr, 10);
  if (rpe <= 3) return "#10b981";
  if (rpe <= 5) return "#f59e0b";
  if (rpe <= 7) return "#f97316";
  return "#ef4444";
};

// Fonction utilitaire pour réorganiser l'affichage des jours selon la date de début réelle du plan
const getRotatedDaysOrder = (startDateStr: string, weekNum: number) => {
  if (!startDateStr) {
    return DAYS_ORDER_FR.map((name, idx) => ({
      dayName: name,
      originalIndex: idx,
    }));
  }
  const [y, m, d] = startDateStr.split("-").map(Number);
  const planStart = new Date(y, m - 1, d);

  // Calcule la date exacte du premier jour de la semaine `weekNum`
  const weekStartDate = new Date(planStart);
  weekStartDate.setDate(planStart.getDate() + (weekNum - 1) * 7);

  const jsDay = weekStartDate.getDay(); // 0 = Dimanche, 1 = Lundi, etc.
  const startIdx = jsDay === 0 ? 6 : jsDay - 1; // 0 = Lundi, ..., 6 = Dimanche

  return Array.from({ length: 7 }, (_, i) => {
    const originalIndex = (startIdx + i) % 7;
    return {
      dayName: DAYS_ORDER_FR[originalIndex],
      originalIndex: originalIndex,
    };
  });
};

export const PlanWizard: React.FC<PlanWizardProps> = ({
  planCreationStep,
  setPlanCreationStep,
  newPlanForm,
  setNewPlanForm,
  draftWeekTypes,
  draftWorkouts,
  openCreationWeeks,
  toggleCreationWeekAccordion,
  onStartSetup,
  onUpdateWeekType,
  onAddWorkoutToDay,
  onDeleteWorkout,
  onUpdateDraftWorkout,
  onEditWorkout,
  onFinalizePlan,
  onCancel,
  onMoveWorkoutToDay,
  isEditingPlan = false,
  onSavePlanInfoOnly,
  customWeekTypes = [],
  onAddCustomWeekType,
  onUpdateCustomWeekTypeColor,
  onDeleteCustomWeekType,
  hiddenDefaultWeekTypes,
  onToggleDefaultWeekType,
  onResetDefaultWeekTypes,
  customWorkoutTypes = [],
}) => {
  const totalWeeks = calculateWeeks(newPlanForm.startDate, newPlanForm.eventDate);

  // État local pour le Drag and Drop
  const [draggedWorkoutId, setDraggedWorkoutId] = useState<string | null>(null);
  const [dragOverTarget, setDragOverTarget] = useState<string | null>(null);

  // État local pour créer un nouveau type de semaine personnalisé
  const [creatingTypeForWeek, setCreatingTypeForWeek] = useState<number | null>(null);
  const [newCustomTypeName, setNewCustomTypeName] = useState<string>("");
  const [newCustomTypeColor, setNewCustomTypeColor] = useState<string>("#CF9A61");
  const [confirmDeleteTypeId, setConfirmDeleteTypeId] = useState<string | null>(null);
  const [openTypeMenuWeek, setOpenTypeMenuWeek] = useState<number | null>(null);
  const [localHiddenDefaults, setLocalHiddenDefaults] = useState<WeekType[]>([]);
  const [localDefaultColors, setLocalDefaultColors] = useState<
    Partial<Record<WeekType, string>>
  >({});
  const [localCustomColors, setLocalCustomColors] = useState<Record<string, string>>(
    {}
  );

  const hiddenDefaults = hiddenDefaultWeekTypes ?? localHiddenDefaults;

  useEffect(() => {
    if (openTypeMenuWeek === null) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpenTypeMenuWeek(null);
        setConfirmDeleteTypeId(null);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [openTypeMenuWeek]);

  const handleDragStart = (e: React.DragEvent, workoutId: string) => {
    e.dataTransfer.setData("text/plain", workoutId);
    e.dataTransfer.effectAllowed = "move";
    setDraggedWorkoutId(workoutId);
  };

  const handleDragOver = (e: React.DragEvent, targetKey: string) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    if (dragOverTarget !== targetKey) {
      setDragOverTarget(targetKey);
    }
  };

  const handleDragLeave = (_e: React.DragEvent, targetKey: string) => {
    if (dragOverTarget === targetKey) {
      setDragOverTarget(null);
    }
  };

  const handleDrop = (
    e: React.DragEvent,
    targetWeekNum: number,
    targetDayIndex: number
  ) => {
    e.preventDefault();
    setDragOverTarget(null);
    const wId = e.dataTransfer.getData("text/plain") || draggedWorkoutId;
    setDraggedWorkoutId(null);

    if (!wId) return;

    if (onMoveWorkoutToDay) {
      onMoveWorkoutToDay(wId, targetWeekNum, targetDayIndex);
    } else {
      const targetDayName = DAYS_ORDER_FR[targetDayIndex];
      onUpdateDraftWorkout(wId, "weekNumber", targetWeekNum);
      onUpdateDraftWorkout(wId, "dayIndex", targetDayIndex);
      onUpdateDraftWorkout(wId, "dayName", targetDayName);
    }
  };

  const handleCreateAndSelectCustomType = (wNum: number) => {
    const trimmed = newCustomTypeName.trim();
    if (!trimmed) return;

    const chosenColor = newCustomTypeColor || "#CF9A61";
    if (onAddCustomWeekType) {
      onAddCustomWeekType(trimmed, chosenColor);
    }
    onUpdateWeekType(wNum, "custom", trimmed, chosenColor);
    setNewCustomTypeName("");
    setNewCustomTypeColor("#CF9A61");
    setCreatingTypeForWeek(null);
    setOpenTypeMenuWeek(null);
  };

  const handleRequestDeleteCustomWeekType = (cwt: CustomWeekType, wNum: number) => {
    if (!onDeleteCustomWeekType) return;
    const ok = window.confirm(
      `Supprimer le type de semaine « ${cwt.label} » ? Cette action est irréversible.`
    );
    if (!ok) return;

    onDeleteCustomWeekType(cwt.id);
    setConfirmDeleteTypeId(null);

    if (
      draftWeekTypes[wNum]?.type === "custom" &&
      draftWeekTypes[wNum]?.customLabel?.toLowerCase() === cwt.label.toLowerCase()
    ) {
      onUpdateWeekType(
        wNum,
        "charge",
        undefined,
        localDefaultColors.charge || WEEK_TYPES_CONFIG.charge.defaultColor
      );
    }
  };

  const handleRequestHideDefaultWeekType = (weekTypeKey: WeekType, wNum: number) => {
    const label = WEEK_TYPES_CONFIG[weekTypeKey]?.label || weekTypeKey;
    const ok = window.confirm(
      `Masquer le type de semaine par défaut « ${label} » ? Vous pourrez le restaurer plus tard.`
    );
    if (!ok) return;

    if (onToggleDefaultWeekType) {
      onToggleDefaultWeekType(weekTypeKey);
    } else {
      setLocalHiddenDefaults((prev) =>
        prev.includes(weekTypeKey) ? prev : [...prev, weekTypeKey]
      );
    }
    setConfirmDeleteTypeId(null);

    if (draftWeekTypes[wNum]?.type === weekTypeKey) {
      const fallbackDefault = DEFAULT_WEEK_TYPE_KEYS.find(
        (k) => k !== weekTypeKey && !hiddenDefaults.includes(k)
      );
      if (fallbackDefault) {
        onUpdateWeekType(
          wNum,
          fallbackDefault,
          undefined,
          localDefaultColors[fallbackDefault] ||
            WEEK_TYPES_CONFIG[fallbackDefault]?.defaultColor
        );
      } else if (customWeekTypes.length > 0) {
        const firstCustom = customWeekTypes[0];
        const color = localCustomColors[firstCustom.id] || firstCustom.color;
        onUpdateWeekType(wNum, "custom", firstCustom.label, color);
      }
    }
  };

  const handleResetDefaultWeekTypes = () => {
    if (onResetDefaultWeekTypes) {
      onResetDefaultWeekTypes();
    } else {
      setLocalHiddenDefaults([]);
    }
    setConfirmDeleteTypeId(null);
  };

  const handleChangeDefaultTypeColor = (
    weekTypeKey: WeekType,
    color: string,
    wNum: number
  ) => {
    setLocalDefaultColors((prev) => ({ ...prev, [weekTypeKey]: color }));
    const wTypeObj = draftWeekTypes[wNum];
    if (
      (wTypeObj?.type || "charge") === weekTypeKey &&
      !wTypeObj?.customLabel
    ) {
      onUpdateWeekType(wNum, weekTypeKey, undefined, color);
    }
  };

  const handleChangeCustomTypeColor = (
    cwt: CustomWeekType,
    color: string,
    wNum: number
  ) => {
    setLocalCustomColors((prev) => ({ ...prev, [cwt.id]: color }));
    if (onUpdateCustomWeekTypeColor) {
      onUpdateCustomWeekTypeColor(cwt.id, color);
    }
    const wTypeObj = draftWeekTypes[wNum];
    if (
      wTypeObj?.type === "custom" &&
      wTypeObj?.customLabel?.toLowerCase() === cwt.label.toLowerCase()
    ) {
      onUpdateWeekType(wNum, "custom", cwt.label, color);
    }
  };

  return (
    <div className="bg-stone-900/80 border border-stone-800 rounded-3xl p-5 space-y-5 shadow-xl backdrop-blur-md font-sans">
      {/* ÉTAPE 1 : CONFIGURATION GÉNÉRALE DU PLAN */}
      {planCreationStep === 1 && (
        <form onSubmit={onStartSetup} className="space-y-4">
          <div className="flex justify-between items-center border-b border-stone-800/80 pb-3">
            <div>
              <span className="text-[10px] font-bold text-[#CF9A61] uppercase tracking-wider block">
                {isEditingPlan
                  ? "Modification des informations • Séances conservées"
                  : "Étape 1/2 • Configuration de la course"}
              </span>
              <h3 className="text-sm font-black uppercase tracking-wider text-stone-100">
                {isEditingPlan ? "Modifier les infos du plan" : "Nouveau Plan"}
              </h3>
            </div>
            <button
              type="button"
              onClick={onCancel}
              className="text-stone-500 hover:text-stone-300 text-xs font-bold cursor-pointer"
            >
              ✕
            </button>
          </div>

          <div>
            <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
              Nom du plan (ex: Prépa Semi de Paris)
            </label>
            <input
              type="text"
              placeholder="Ex: Objectif Sub 45 min"
              value={newPlanForm.name}
              onChange={(e) =>
                setNewPlanForm({ ...newPlanForm, name: e.target.value })
              }
              className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61]"
            />
          </div>

          <div>
            <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1.5">
              Type de course
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              <button
                type="button"
                onClick={() =>
                  setNewPlanForm({ ...newPlanForm, raceCategory: "route" })
                }
                className={`py-2 px-2 text-[10px] font-bold rounded-xl border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  newPlanForm.raceCategory === "route"
                    ? "bg-[#CF9A61]/20 border-[#CF9A61] text-[#CF9A61]"
                    : "bg-stone-950 border-stone-800 text-stone-400 hover:text-stone-200"
                }`}
              >
                <span>🛣️</span>
                <span>Route</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setNewPlanForm({ ...newPlanForm, raceCategory: "trail" })
                }
                className={`py-2 px-2 text-[10px] font-bold rounded-xl border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  newPlanForm.raceCategory === "trail"
                    ? "bg-[#CF9A61]/20 border-[#CF9A61] text-[#CF9A61]"
                    : "bg-stone-950 border-stone-800 text-stone-400 hover:text-stone-200"
                }`}
              >
                <span>⛰️</span>
                <span>Trail</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setNewPlanForm({ ...newPlanForm, raceCategory: "piste" })
                }
                className={`py-2 px-2 text-[10px] font-bold rounded-xl border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  newPlanForm.raceCategory === "piste"
                    ? "bg-[#CF9A61]/20 border-[#CF9A61] text-[#CF9A61]"
                    : "bg-stone-950 border-stone-800 text-stone-400 hover:text-stone-200"
                }`}
              >
                <span>🏟️</span>
                <span>Piste</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  setNewPlanForm({ ...newPlanForm, raceCategory: "nature" })
                }
                className={`py-2 px-2 text-[10px] font-bold rounded-xl border transition cursor-pointer flex items-center justify-center gap-1.5 ${
                  newPlanForm.raceCategory === "nature"
                    ? "bg-[#CF9A61]/20 border-[#CF9A61] text-[#CF9A61]"
                    : "bg-stone-950 border-stone-800 text-stone-400 hover:text-stone-200"
                }`}
              >
                <span>🌲</span>
                <span>Nature</span>
              </button>
            </div>
          </div>

          {/* SÉLECTION DISTANCE, DÉNIVELÉ & CHRONO CIBLE */}
          <div className="space-y-3 bg-stone-950/60 p-3.5 rounded-2xl border border-stone-800">
            {newPlanForm.raceCategory === "route" && (
              <div>
                <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
                  Distance Cible Route
                </label>
                <select
                  value={newPlanForm.roadPreset}
                  onChange={(e) =>
                    setNewPlanForm({ ...newPlanForm, roadPreset: e.target.value })
                  }
                  className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61] cursor-pointer font-bold"
                >
                  <option value="5 km">5 km</option>
                  <option value="10 km">10 km</option>
                  <option value="Semi-Marathon">Semi-Marathon (21.1 km)</option>
                  <option value="Marathon">Marathon (42.2 km)</option>
                  <option value="custom">Distance personnalisée (km)...</option>
                </select>

                {newPlanForm.roadPreset === "custom" && (
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ex: 15"
                    value={newPlanForm.customDistance}
                    onChange={(e) =>
                      setNewPlanForm({
                        ...newPlanForm,
                        customDistance: e.target.value,
                      })
                    }
                    className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-stone-100 mt-2 focus:outline-none focus:border-[#CF9A61]"
                  />
                )}
              </div>
            )}

            {newPlanForm.raceCategory === "piste" && (
              <div>
                <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
                  Distance Piste
                </label>
                <select
                  value={newPlanForm.trackPreset}
                  onChange={(e) =>
                    setNewPlanForm({ ...newPlanForm, trackPreset: e.target.value })
                  }
                  className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61] cursor-pointer font-bold"
                >
                  <option value="400 m">400 m</option>
                  <option value="800 m">800 m</option>
                  <option value="1 500 m">1 500 m</option>
                  <option value="3 000 m">3 000 m</option>
                  <option value="5 000 m">5 000 m</option>
                  <option value="10 000 m">10 000 m</option>
                  <option value="custom">Distance personnalisée (mètres)...</option>
                </select>

                {newPlanForm.trackPreset === "custom" && (
                  <input
                    type="text"
                    placeholder="Ex: 2000 m"
                    value={newPlanForm.customDistance}
                    onChange={(e) =>
                      setNewPlanForm({
                        ...newPlanForm,
                        customDistance: e.target.value,
                      })
                    }
                    className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-stone-100 mt-2 focus:outline-none focus:border-[#CF9A61]"
                  />
                )}
              </div>
            )}

            {(newPlanForm.raceCategory === "trail" ||
              newPlanForm.raceCategory === "nature") && (
              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
                    Distance (km)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    placeholder="Ex: 35"
                    value={newPlanForm.customDistance}
                    onChange={(e) =>
                      setNewPlanForm({
                        ...newPlanForm,
                        customDistance: e.target.value,
                      })
                    }
                    className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61]"
                  />
                </div>

                <div>
                  <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
                    Dénivelé (m D+)
                  </label>
                  <input
                    type="number"
                    placeholder="Ex: 1500"
                    value={newPlanForm.elevationGain}
                    onChange={(e) =>
                      setNewPlanForm({
                        ...newPlanForm,
                        elevationGain: e.target.value,
                      })
                    }
                    className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61]"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
                Chrono / Temps Cible (optionnel)
              </label>
              <input
                type="text"
                placeholder="Ex: 42:00, 1:28:00, 3:45:00"
                value={newPlanForm.targetTime}
                onChange={(e) =>
                  setNewPlanForm({ ...newPlanForm, targetTime: e.target.value })
                }
                className="w-full bg-stone-900 border border-stone-800 rounded-xl px-3.5 py-2.5 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61]"
              />
            </div>
          </div>

          <div className="space-y-3 bg-stone-950/60 p-3.5 rounded-2xl border border-stone-800">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
                  Début du plan
                </label>
                <input
                  type="date"
                  disabled={Boolean(isEditingPlan)}
                  value={newPlanForm.startDate}
                  onChange={(e) =>
                    setNewPlanForm({ ...newPlanForm, startDate: e.target.value })
                  }
                  className={`w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61] ${
                    isEditingPlan ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                  }`}
                />
              </div>
              <div>
                <label className="block text-[10px] uppercase font-bold text-stone-400 mb-1">
                  Date de l'évènement
                </label>
                <input
                  type="date"
                  disabled={Boolean(isEditingPlan)}
                  value={newPlanForm.eventDate}
                  onChange={(e) =>
                    setNewPlanForm({ ...newPlanForm, eventDate: e.target.value })
                  }
                  className={`w-full bg-stone-900 border border-stone-800 rounded-xl px-3 py-2 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61] ${
                    isEditingPlan ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
                  }`}
                />
              </div>
            </div>

            <div className="bg-[#CF9A61]/10 border border-[#CF9A61]/20 rounded-xl p-2.5 text-[10px] text-[#CF9A61] font-medium flex items-center justify-between">
              <span>
                Du {safeFormatDateFr(newPlanForm.startDate)} au{" "}
                {safeFormatDateFr(newPlanForm.eventDate)} :
              </span>
              <span className="font-bold uppercase">
                {totalWeeks} semaine(s)
              </span>
            </div>
          </div>

          <div className="flex gap-2 pt-2">
            {isEditingPlan ? (
              <>
                <button
                  type="button"
                  onClick={() => setPlanCreationStep(2)}
                  className="py-3 px-4 bg-stone-800 hover:bg-stone-700 text-stone-300 font-bold text-xs uppercase rounded-xl transition cursor-pointer"
                >
                  ← Séances
                </button>
                <button
                  type="button"
                  onClick={onSavePlanInfoOnly}
                  className="flex-1 py-3 bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs uppercase rounded-xl shadow-lg transition cursor-pointer"
                >
                  Enregistrer les infos
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onCancel}
                  className="flex-1 py-3 bg-stone-800 hover:bg-stone-700 text-stone-300 font-bold text-xs uppercase rounded-xl transition cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="submit"
                  className="flex-1 py-3 bg-[#CF9A61] hover:bg-[#b88652] text-stone-950 font-bold text-xs uppercase rounded-xl shadow-lg transition cursor-pointer"
                >
                  Créer les séances ➔
                </button>
              </>
            )}
          </div>
        </form>
      )}

      {/* ÉTAPE 2 : STRUCTURATION DU PROGRAMME */}
      {planCreationStep === 2 && (
        <div className="space-y-4">
          <div className="border-b border-stone-800/80 pb-3 space-y-1">
            <div className="flex justify-between items-center gap-2">
              <span className="text-[10px] font-bold text-[#CF9A61] uppercase tracking-wider">
                {isEditingPlan
                  ? "Édition des séances du plan"
                  : "Étape 2/2 • Structuration du programme"}
              </span>
              <div className="flex items-center gap-3">
                {isEditingPlan ? (
                  <button
                    type="button"
                    onClick={() => setPlanCreationStep(1)}
                    className="text-[10px] font-bold uppercase text-[#CF9A61] bg-[#CF9A61]/10 hover:bg-[#CF9A61]/20 border border-[#CF9A61]/30 px-2.5 py-1 rounded-lg transition cursor-pointer"
                  >
                    ⚙️ Modifier infos du plan
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setPlanCreationStep(1)}
                    className="text-stone-400 hover:text-stone-200 text-xs font-bold cursor-pointer"
                  >
                    ← Retour config
                  </button>
                )}
                <button
                  type="button"
                  onClick={onCancel}
                  className="text-stone-500 hover:text-stone-300 text-xs font-bold cursor-pointer"
                  title="Fermer"
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="flex justify-between items-center flex-wrap gap-2 pt-1">
              <div>
                <h3 className="text-sm font-black uppercase tracking-wider text-stone-100">
                  Semaines du plan ({totalWeeks} sem.)
                </h3>
              </div>
              <span className="text-[10px] text-stone-500 font-medium">
                • Glissez-déposez une séance d'un jour à l'autre
              </span>
            </div>
          </div>

          <div className="space-y-3.5 max-h-[60vh] overflow-y-auto pr-1 custom-scrollbar">
            {Array.from({ length: totalWeeks }, (_, i) => i + 1).map((wNum) => {
              const isOpen = openCreationWeeks[wNum] ?? wNum === 1;
              const wTypeObj = draftWeekTypes[wNum];
              const currentType: WeekType = wTypeObj?.type || "charge";
              const wLabel = getWeekTypeLabel(wTypeObj);
              const badgeStyle = getWeekTypeBadgeStyle(wTypeObj);
              const activeColor = getWeekTypeColor(wTypeObj);
              const isCreatingType = creatingTypeForWeek === wNum;
              const isMenuOpen = openTypeMenuWeek === wNum;

              const visibleDefaultTypes = DEFAULT_WEEK_TYPE_KEYS.filter(
                (key) => !hiddenDefaults.includes(key)
              );

              const weekWorkouts = draftWorkouts.filter(
                (w) => w.weekNumber === wNum
              );
              const nonRestCount = weekWorkouts.filter((w) => !w.isRest).length;
              const weeklyPlannedKm = calculateWeeklyPlannedKm(
                draftWorkouts,
                wNum
              );

              return (
                <div
                  key={wNum}
                  className="rounded-3xl border border-stone-800/80 bg-stone-950/80 overflow-visible shadow-lg"
                >
                  <div
                    onClick={() => toggleCreationWeekAccordion(wNum)}
                    className="p-4 flex items-center justify-between text-left cursor-pointer hover:bg-stone-900/60 transition gap-2 rounded-t-3xl"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-black uppercase text-stone-100">
                          Semaine {wNum}
                        </span>

                        {wTypeObj && (
                          <span
                            style={badgeStyle}
                            className="text-[9px] font-extrabold uppercase px-2 py-0.5 rounded-md border"
                          >
                            {wLabel}
                          </span>
                        )}

                        <span className="text-[9.5px] font-black bg-stone-900 text-stone-100 border border-stone-800 px-2 py-0.5 rounded-md">
                          {weeklyPlannedKm.toFixed(1)} km
                        </span>
                      </div>

                      <p className="text-[11px] font-medium text-stone-400">
                        {getWeekDateRange(newPlanForm.startDate, wNum)} •{" "}
                        {nonRestCount} séance(s)
                      </p>
                    </div>

                    <div
                      className="flex items-center gap-2 flex-wrap justify-end"
                      onClick={(e) => e.stopPropagation()}
                    >
                      {/* Bouton unique fusionné : libellé + flèche + menu complet */}
                      <div className="relative">
                        <button
                          type="button"
                          onClick={() => {
                            setOpenTypeMenuWeek(isMenuOpen ? null : wNum);
                            setConfirmDeleteTypeId(null);
                          }}
                          style={{
                            backgroundColor: badgeStyle.backgroundColor,
                            color: badgeStyle.color,
                            borderColor: badgeStyle.borderColor,
                          }}
                          aria-expanded={isMenuOpen}
                          className="inline-flex items-center gap-2 px-3 py-1.5 text-[11px] font-bold rounded-xl border transition cursor-pointer"
                        >
                          <span>{wLabel}</span>
                          <span className="text-[10px] opacity-80">
                            {isMenuOpen ? "▴" : "▾"}
                          </span>
                        </button>

                        {isMenuOpen && (
                          <div className="absolute right-0 mt-1.5 w-72 bg-stone-950 border border-stone-700 rounded-2xl p-3 shadow-2xl z-40 space-y-2.5 max-h-96 overflow-y-auto">
                            <div className="flex items-center justify-between pb-1.5 border-b border-stone-800">
                              <span className="text-[10px] font-black uppercase tracking-wider text-stone-300">
                                Types de semaine
                              </span>
                              <div className="flex items-center gap-2">
                                {hiddenDefaults.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleResetDefaultWeekTypes}
                                    className="text-[9.5px] font-bold text-[#CF9A61] hover:underline cursor-pointer"
                                  >
                                    Restaurer défaut
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setOpenTypeMenuWeek(null);
                                    setConfirmDeleteTypeId(null);
                                  }}
                                  className="text-xs text-stone-400 hover:text-stone-100 cursor-pointer"
                                  title="Fermer"
                                >
                                  ✕
                                </button>
                              </div>
                            </div>

                            {/* Types par défaut */}
                            <div className="space-y-1">
                              <span className="text-[9px] font-bold uppercase text-stone-500 px-2 block">
                                Par défaut
                              </span>
                              {visibleDefaultTypes.map((key) => {
                                const cfg = WEEK_TYPES_CONFIG[key];
                                const color =
                                  localDefaultColors[key] || cfg?.defaultColor;
                                const confirmKey = `default:${key}`;
                                const isPendingConfirm =
                                  confirmDeleteTypeId === confirmKey;
                                const isSelected =
                                  currentType === key && !wTypeObj?.customLabel;

                                return (
                                  <div
                                    key={key}
                                    onMouseLeave={() => {
                                      if (isPendingConfirm)
                                        setConfirmDeleteTypeId(null);
                                    }}
                                    className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs transition ${
                                      isSelected
                                        ? "bg-stone-900 ring-1 ring-[#CF9A61]/50"
                                        : "hover:bg-stone-900"
                                    }`}
                                  >
                                    <button
                                      type="button"
                                      onClick={() => {
                                        onUpdateWeekType(
                                          wNum,
                                          key,
                                          undefined,
                                          color
                                        );
                                        setOpenTypeMenuWeek(null);
                                      }}
                                      className="truncate cursor-pointer text-left flex-1"
                                    >
                                      <span
                                        style={{ color }}
                                        className="font-bold truncate"
                                      >
                                        {cfg?.label || key}
                                      </span>
                                    </button>

                                    {!isPendingConfirm ? (
                                      <div className="flex items-center gap-1.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                        <label
                                          title={`Changer la couleur de « ${cfg?.label || key} »`}
                                          className="relative flex items-center justify-center cursor-pointer"
                                        >
                                          <span
                                            style={{ backgroundColor: color }}
                                            className="w-3 h-3 rounded-full border border-white/30 inline-block"
                                          />
                                          <input
                                            type="color"
                                            value={color}
                                            onChange={(e) =>
                                              handleChangeDefaultTypeColor(
                                                key,
                                                e.target.value,
                                                wNum
                                              )
                                            }
                                            className="sr-only"
                                          />
                                        </label>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmDeleteTypeId(confirmKey)
                                          }
                                          title={`Masquer « ${cfg?.label || key} »`}
                                          className="text-stone-400 hover:text-red-400 font-black px-0.5 cursor-pointer"
                                        >
                                          ✕
                                        </button>
                                      </div>
                                    ) : (
                                      <div className="flex items-center gap-1 text-[9.5px] shrink-0">
                                        <button
                                          type="button"
                                          onClick={() =>
                                            handleRequestHideDefaultWeekType(
                                              key,
                                              wNum
                                            )
                                          }
                                          className="text-red-400 hover:underline font-black cursor-pointer"
                                        >
                                          Oui
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            setConfirmDeleteTypeId(null)
                                          }
                                          className="text-stone-400 hover:text-stone-200 cursor-pointer"
                                        >
                                          Non
                                        </button>
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            {/* Types personnalisés */}
                            {customWeekTypes.length > 0 && onDeleteCustomWeekType && (
                              <div className="space-y-1 pt-1.5 border-t border-stone-800/80">
                                <span className="text-[9px] font-bold uppercase text-stone-500 px-2 block">
                                  Personnalisés
                                </span>
                                {customWeekTypes.map((cwt) => {
                                  const color =
                                    localCustomColors[cwt.id] || cwt.color;
                                  const isPendingConfirm =
                                    confirmDeleteTypeId === cwt.id;
                                  const isSelected =
                                    currentType === "custom" &&
                                    wTypeObj?.customLabel?.toLowerCase() ===
                                      cwt.label.toLowerCase();

                                  return (
                                    <div
                                      key={cwt.id}
                                      onMouseLeave={() => {
                                        if (isPendingConfirm)
                                          setConfirmDeleteTypeId(null);
                                      }}
                                      className={`group flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl text-xs transition ${
                                        isSelected
                                          ? "bg-stone-900 ring-1 ring-[#CF9A61]/50"
                                          : "hover:bg-stone-900"
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => {
                                          onUpdateWeekType(
                                            wNum,
                                            "custom",
                                            cwt.label,
                                            color
                                          );
                                          setOpenTypeMenuWeek(null);
                                        }}
                                        className="truncate cursor-pointer text-left flex-1"
                                      >
                                        <span
                                          style={{ color }}
                                          className="font-bold truncate"
                                        >
                                          {cwt.label}
                                        </span>
                                      </button>

                                      {!isPendingConfirm ? (
                                        <div className="flex items-center gap-1.5 shrink-0 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity">
                                          <label
                                            title={`Changer la couleur de « ${cwt.label} »`}
                                            className="relative flex items-center justify-center cursor-pointer"
                                          >
                                            <span
                                              style={{ backgroundColor: color }}
                                              className="w-3 h-3 rounded-full border border-white/30 inline-block"
                                            />
                                            <input
                                              type="color"
                                              value={color}
                                              onChange={(e) =>
                                                handleChangeCustomTypeColor(
                                                  cwt,
                                                  e.target.value,
                                                  wNum
                                                )
                                              }
                                              className="sr-only"
                                            />
                                          </label>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setConfirmDeleteTypeId(cwt.id)
                                            }
                                            title={`Supprimer « ${cwt.label} »`}
                                            className="text-stone-400 hover:text-red-400 font-black px-0.5 cursor-pointer"
                                          >
                                            ✕
                                          </button>
                                        </div>
                                      ) : (
                                        <div className="flex items-center gap-1 text-[9.5px] shrink-0">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleRequestDeleteCustomWeekType(
                                                cwt,
                                                wNum
                                              )
                                            }
                                            className="text-red-400 hover:underline font-black cursor-pointer"
                                          >
                                            Oui
                                          </button>
                                          <button
                                            type="button"
                                            onClick={() =>
                                              setConfirmDeleteTypeId(null)
                                            }
                                            className="text-stone-400 hover:text-stone-200 cursor-pointer"
                                          >
                                            Non
                                          </button>
                                        </div>
                                      )}
                                    </div>
                                  );
                                })}
                              </div>
                            )}

                            {/* Création d'un nouveau type */}
                            {onAddCustomWeekType && (
                              <div className="pt-1.5 border-t border-stone-800/80">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCreatingTypeForWeek(wNum);
                                    setNewCustomTypeName("");
                                    setNewCustomTypeColor("#CF9A61");
                                    setOpenTypeMenuWeek(null);
                                  }}
                                  className="w-full text-left px-2.5 py-1.5 rounded-xl text-[11px] font-bold text-[#CF9A61] hover:bg-[#CF9A61]/10 transition cursor-pointer"
                                >
                                  + Créer un type...
                                </button>
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      <button
                        type="button"
                        onClick={() => toggleCreationWeekAccordion(wNum)}
                        className="text-stone-400 text-xs font-bold bg-stone-900 px-2.5 py-1 rounded-xl border border-stone-800 cursor-pointer"
                      >
                        {isOpen ? "▲" : "▼"}
                      </button>
                    </div>
                  </div>

                  {/* Mini-formulaire de création d'un type personnalisé */}
                  {isCreatingType && onAddCustomWeekType && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="px-4 py-3 border-t border-stone-800/70 bg-stone-900/80 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center gap-2">
                        <input
                          type="text"
                          placeholder="Nom du type (ex: Transition, Choc...)"
                          value={newCustomTypeName}
                          onChange={(e) => setNewCustomTypeName(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleCreateAndSelectCustomType(wNum);
                            }
                          }}
                          className="flex-1 min-w-[160px] bg-stone-950 border border-stone-700 rounded-xl px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61]"
                        />
                        <input
                          type="color"
                          value={newCustomTypeColor}
                          onChange={(e) => setNewCustomTypeColor(e.target.value)}
                          className="w-8 h-8 rounded-lg cursor-pointer bg-stone-950 border border-stone-700 p-0.5"
                          title="Choisir la couleur du type"
                        />
                        <button
                          type="button"
                          onClick={() => handleCreateAndSelectCustomType(wNum)}
                          className="text-[10px] font-black uppercase bg-[#CF9A61] text-stone-950 px-3 py-1.5 rounded-xl hover:bg-[#b88652] transition cursor-pointer"
                        >
                          Sauvegarder
                        </button>
                        <button
                          type="button"
                          onClick={() => setCreatingTypeForWeek(null)}
                          className="text-[10px] font-bold text-stone-400 hover:text-stone-200 px-2 py-1 cursor-pointer"
                        >
                          Annuler
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Champ libellé uniquement si le type courant est "custom" */}
                  {currentType === "custom" && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="px-4 py-3 border-t border-stone-800/70 bg-stone-900/70"
                    >
                      <div className="space-y-2">
                        <label className="block text-[9.5px] uppercase font-bold text-stone-400">
                          Nom du type de semaine personnalisé
                        </label>
                        <input
                          type="text"
                          placeholder="Ex: Chocs, Prépa Trail, Transition..."
                          value={wTypeObj?.customLabel || ""}
                          onChange={(e) =>
                            onUpdateWeekType(
                              wNum,
                              "custom",
                              e.target.value,
                              activeColor
                            )
                          }
                          className="w-full bg-stone-950 border border-stone-800 rounded-xl px-3 py-1.5 text-xs text-stone-100 focus:outline-none focus:border-[#CF9A61]"
                        />
                      </div>
                    </div>
                  )}

                  {isOpen && (
                    <div className="p-4 pt-2 space-y-4 border-t border-stone-800/60 bg-stone-900/40 rounded-b-3xl">
                      {getRotatedDaysOrder(newPlanForm.startDate, wNum).map(
                        ({ dayName, originalIndex: dIdx }) => {
                          const targetKey = `w${wNum}_d${dIdx}`;
                          const isDragOverThisDay = dragOverTarget === targetKey;
                          const exactDate = getExactDayDate(
                            newPlanForm.startDate,
                            wNum,
                            dIdx
                          );
                          const dayWorkouts = weekWorkouts.filter(
                            (w) => w.dayIndex === dIdx
                          );

                          return (
                            <div
                              key={dIdx}
                              onDragOver={(e) => handleDragOver(e, targetKey)}
                              onDragLeave={(e) => handleDragLeave(e, targetKey)}
                              onDrop={(e) => handleDrop(e, wNum, dIdx)}
                              className={`space-y-2 pt-2 border-t border-stone-800/80 first:border-0 first:pt-0 p-2.5 rounded-2xl transition-all ${
                                isDragOverThisDay
                                  ? "border-[#CF9A61] bg-[#CF9A61]/10 ring-2 ring-[#CF9A61]/40"
                                  : ""
                              }`}
                            >
                              <div className="flex justify-between items-center">
                                <div className="flex items-center gap-2">
                                  <span className="font-black text-xs text-stone-100 uppercase tracking-wide">
                                    {dayName}
                                  </span>
                                  <span className="text-[10px] text-stone-400 font-medium">
                                    {exactDate}
                                  </span>
                                </div>

                                <button
                                  type="button"
                                  onClick={() => onAddWorkoutToDay(wNum, dIdx)}
                                  className="text-[9px] font-bold bg-[#CF9A61]/10 border border-[#CF9A61]/30 text-[#CF9A61] px-2 py-1 rounded-lg hover:bg-[#CF9A61]/20 transition cursor-pointer flex items-center gap-1"
                                >
                                  <span>➕</span> Entraînement sup.
                                </button>
                              </div>

                              <div className="space-y-2">
                                {dayWorkouts.map((workout, wIdx) => {
                                  const typeConfig = getWorkoutTypeConfig(
                                    workout.type
                                  );
                                  const matchedWorkoutType =
                                    customWorkoutTypes.find(
                                      (t) =>
                                        `custom:${t.id}` === workout.type ||
                                        t.label.toLowerCase() ===
                                          String(
                                            workout.type || ""
                                          ).toLowerCase()
                                    );
                                  const customWorkoutColor =
                                    matchedWorkoutType?.color;
                                  const displayWorkoutTypeLabel =
                                    matchedWorkoutType
                                      ? matchedWorkoutType.label
                                      : typeConfig.label;

                                  const rpeColor = getRpeGradientColor(
                                    workout.rpe
                                  );
                                  const isBeingDragged =
                                    draggedWorkoutId === workout.id;

                                  if (workout.isRest) {
                                    return (
                                      <div
                                        key={workout.id}
                                        className="p-2.5 px-3 bg-stone-950/40 border border-stone-800/60 rounded-2xl flex justify-between items-center"
                                      >
                                        <span className="text-[11px] font-semibold text-stone-500 italic">
                                          Journée de repos
                                        </span>

                                        <button
                                          type="button"
                                          onClick={() => {
                                            onUpdateDraftWorkout(
                                              workout.id,
                                              "isRest",
                                              false
                                            );
                                            onEditWorkout(workout.id);
                                          }}
                                          className="text-[10px] font-bold text-[#CF9A61] bg-[#CF9A61]/10 hover:bg-[#CF9A61]/20 border border-[#CF9A61]/30 px-3 py-1 rounded-xl transition cursor-pointer"
                                        >
                                          ➕ Créer une séance
                                        </button>
                                      </div>
                                    );
                                  }

                                  return (
                                    <div
                                      key={workout.id}
                                      draggable
                                      onDragStart={(e) =>
                                        handleDragStart(e, workout.id)
                                      }
                                      style={
                                        customWorkoutColor
                                          ? { borderLeftColor: customWorkoutColor }
                                          : undefined
                                      }
                                      className={`p-3 rounded-2xl border border-l-4 ${
                                        customWorkoutColor
                                          ? ""
                                          : typeConfig.borderClass
                                      } bg-stone-950/80 border-stone-800 space-y-2 cursor-grab active:cursor-grabbing transition ${
                                        isBeingDragged
                                          ? "opacity-30 border-dashed"
                                          : ""
                                      }`}
                                    >
                                      <div className="flex justify-between items-center">
                                        <div className="flex items-center gap-2">
                                          <span
                                            style={
                                              customWorkoutColor
                                                ? {
                                                    color: customWorkoutColor,
                                                    borderColor: `${customWorkoutColor}80`,
                                                    backgroundColor: `${customWorkoutColor}15`,
                                                  }
                                                : undefined
                                            }
                                            className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-md border ${
                                              customWorkoutColor
                                                ? ""
                                                : typeConfig.badgeClass
                                            }`}
                                          >
                                            {displayWorkoutTypeLabel}
                                          </span>
                                          {dayWorkouts.length > 1 && (
                                            <span className="text-[9px] font-bold text-[#CF9A61] bg-stone-900 px-2 py-0.5 rounded border border-[#CF9A61]/30">
                                              {workout.sessionName ||
                                                `Séance #${wIdx + 1}`}
                                            </span>
                                          )}
                                        </div>

                                        <div className="flex items-center gap-2">
                                          <button
                                            type="button"
                                            onClick={() =>
                                              onEditWorkout(workout.id)
                                            }
                                            className="text-[10px] font-extrabold text-[#CF9A61] bg-[#CF9A61]/10 hover:bg-[#CF9A61]/20 border border-[#CF9A61]/30 px-2.5 py-1 rounded-xl transition cursor-pointer"
                                          >
                                            ✏️ Éditer la séance
                                          </button>

                                          <button
                                            type="button"
                                            onClick={() =>
                                              onDeleteWorkout(workout.id)
                                            }
                                            className="text-stone-500 hover:text-red-400 text-xs px-1.5 py-0.5 font-bold transition cursor-pointer"
                                            title="Supprimer cette séance"
                                          >
                                            ✕
                                          </button>
                                        </div>
                                      </div>

                                      <div className="flex items-center justify-between">
                                        <h5 className="text-xs font-bold text-stone-100">
                                          {workout.title || "Séance sans titre"}
                                        </h5>
                                        <div className="flex items-center gap-1.5 shrink-0">
                                          {workout.km && (
                                            <span className="text-[9px] font-extrabold bg-stone-900 text-stone-100 px-2 py-0.5 rounded border border-stone-800 font-mono">
                                              {workout.km} km
                                            </span>
                                          )}

                                          {workout.rpe && (
                                            <span
                                              style={{
                                                color: rpeColor,
                                                borderColor: `${rpeColor}40`,
                                                backgroundColor: `${rpeColor}15`,
                                              }}
                                              className="text-[9px] font-bold px-2 py-0.5 rounded border"
                                            >
                                              RPE {workout.rpe}/10
                                            </span>
                                          )}
                                        </div>
                                      </div>

                                      {workout.description && (
                                        <p className="text-[10.5px] text-stone-400 line-clamp-1">
                                          {workout.description}
                                        </p>
                                      )}

                                      {workout.steps &&
                                        workout.steps.length > 0 && (
                                          <div className="text-[9.5px] font-medium text-[#CF9A61]/90 pt-1 border-t border-stone-800/60">
                                            {workout.steps.length} bloc(s)
                                          </div>
                                        )}
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <div className="pt-2 border-t border-stone-800">
            <button
              type="button"
              onClick={onFinalizePlan}
              className="w-full py-3.5 bg-emerald-500 hover:bg-emerald-400 text-stone-950 font-bold text-xs uppercase tracking-wider rounded-xl shadow-lg transition cursor-pointer"
            >
              Valider le plan
            </button>
          </div>
        </div>
      )}
    </div>
  );
};