// @ts-nocheck
// app/page.tsx
'use client';

import React, { useState, useEffect } from "react";
import { supabase } from "../lib/supabaseClient";

// Types & Constantes
import {
  UserRole,
  WorkoutStep,
  Workout,
  Plan,
  Race,
  CompletedRun,
  AthleteProfile,
  WeekType,
  CustomWeekType,
  Shoe,
  ChatMessage,
  LibraryWorkout,
  LibraryCategory,
} from "../types";

import { WORKOUT_TYPES_CONFIG } from "../constants";

// Fonctions utilitaires
import {
  calculateWeeks,
  getExactDayDate,
  getCurrentWeekNumber,
  safeFormatDateFr,
  DAYS_LIST_FR,
  calculateWeeklyPlannedKm,
} from "../utils/calculations";

import { parseDistanceTextToMeters, parseTimeToSeconds } from "../utils/vdot";

// Composants Communs
import { Header } from "../components/common/Header";
import { BottomNav, ActiveTab } from "../components/common/BottomNav";
import { DeletePlanModal } from "../components/common/DeletePlanModal";
import { PaceCalculatorsView } from "../components/common/PaceCalculatorsView";

// Auth & Profil
import { LandingScreen } from "../components/auth/LandingScreen";
import { AuthScreen } from "../components/auth/AuthScreen";
import { ProfileWizard } from "../components/profile/ProfileWizard";
import { ProfileView } from "../components/profile/ProfileView";
import { RecordsPageView } from "../components/profile/RecordsPageView";
import { PersonalBestsPageView } from "../components/profile/PersonalBestsPageView";
import { ShoesPageView } from "../components/profile/ShoesPageView";
import { PhysiologyPageView } from "../components/profile/PhysiologyPageView";
import { ArchivedPlansPageView } from "../components/profile/ArchivedPlansPageView";
import { ConnectedDevicesPageView } from "../components/profile/ConnectedDevicesPageView";
import { AthleteWorkoutLibraryView } from "../components/profile/AthleteWorkoutLibraryView";

// Home & Workouts
import { AthleteDashboard } from "../components/home/AthleteDashboard";
import { WorkoutEditor, CustomWorkoutType } from "../components/workout/WorkoutEditor";
import { WorkoutDetail } from "../components/workout/WorkoutDetail";
import { WorkoutDebriefView } from "../components/workout/WorkoutDebriefView";

// Plan & Volume
import { PlanWizard } from "../components/plan/PlanWizard";
import { ActivePlanView } from "../components/plan/ActivePlanView";

// Stats & Coach
import { AnnualStats } from "../components/stats/AnnualStats";
import { ManagedAthletes } from "../components/coach/ManagedAthletes";
import { WorkoutLibraryView } from "../components/coach/WorkoutLibraryView";
import { CoachZoneTemplatesView, ZoneTemplate } from "../components/coach/CoachZoneTemplatesView";
import { CoachHrZoneTemplatesView, HrZoneTemplate } from "../components/coach/CoachHrZoneTemplatesView";
import { CoachDailyWorkoutsView, AthleteDailySession } from "../components/coach/CoachDailyWorkoutsView";
import { CoachCalendarView } from "../components/coach/CoachCalendarView";
import { CoachAthleteProfileView } from "../components/coach/CoachAthleteProfileView";

// Messagerie
import { ChatView } from "../components/chat/ChatView";
import { ConnectCoachView } from "../components/chat/ConnectCoachView";

const getLocalDateString = (): string => {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, "0");
  const day = String(now.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
};

const getRecordKeyFromDistance = (distanceStr: string): string | null => {
  if (!distanceStr) return null;
  const normalized = distanceStr.toLowerCase().trim();
  if (normalized === "semi-marathon" || normalized === "semi" || normalized === "21.1 km") return "rSemi";
  if (normalized === "marathon") return "rMarathon";
  if (normalized === "10 km" || normalized === "10k" || normalized === "10000 m") return "r10k";
  if (normalized === "5 km" || normalized === "5k" || normalized === "5000 m") return "r5k";
  return null;
};

const deriveRecordsFromRaces = (racesList: Race[], existingRecords: Record<string, string> = {}): Record<string, string> => {
  const newRecords = { ...existingRecords };

  racesList.forEach((r) => {
    if (!r.time || (r.category && r.category !== "route" && r.category !== "piste")) return;
    const key = getRecordKeyFromDistance(r.distance);
    if (!key) return;

    const currentBestStr = newRecords[key];
    if (!currentBestStr) {
      newRecords[key] = r.time;
    } else {
      const currentSec = parseTimeToSeconds(currentBestStr);
      const newSec = parseTimeToSeconds(r.time);
      if (newSec > 0 && (currentSec === 0 || newSec < currentSec)) {
        newRecords[key] = r.time;
      }
    }
  });

  return newRecords;
};

export default function Home() {
  const [session, setSession] = useState<any>(null);
  const [loadingAuth, setLoadingAuth] = useState<boolean>(true);

  const [screen, setScreen] = useState<"landing" | "auth" | "profile_creation" | "app">("landing");
  const [authMode, setAuthMode] = useState<"login" | "signup">("login");
  const [userRole, setUserRole] = useState<UserRole>("athlete");

  const [activeTab, setActiveTab] = useState<ActiveTab>("accueil");
  const [statsSubTab, setStatsSubTab] = useState<"plan" | "annual">("annual");

  const [assignedCoachId, setAssignedCoachId] = useState<string | null>(null);
  const [assignedCoachName, setAssignedCoachName] = useState<string>("Coach");
  const [assignedCoachAvatar, setAssignedCoachAvatar] = useState<string | undefined>(undefined);
  const [coachCode, setCoachCode] = useState<string>("");
  const [customAthleteNamesMap, setCustomAthleteNamesMap] = useState<Record<string, string>>({});

  const [hasBothAccounts, setHasBothAccounts] = useState<boolean>(false);

  const [selectedCalendarDate, setSelectedCalendarDate] = useState<string>(
    getLocalDateString()
  );
  const [allCoachAthletesPlans, setAllCoachAthletesPlans] = useState<Plan[]>([]);
  const [allCoachAthletesWorkouts, setAllCoachAthletesWorkouts] = useState<Workout[]>([]);

  const [showCalculatorsView, setShowCalculatorsView] = useState<boolean>(false);

  const [showZoneTemplatesView, setShowZoneTemplatesView] = useState<boolean>(false);
  const [coachZoneTemplates, setCoachZoneTemplates] = useState<ZoneTemplate[]>([]);

  const [showHrZoneTemplatesView, setShowHrZoneTemplatesView] = useState<boolean>(false);
  const [coachHrZoneTemplates, setCoachHrZoneTemplates] = useState<HrZoneTemplate[]>([]);

  const [athleteVmaTemplates, setAthleteVmaTemplates] = useState<any[]>([]);
  const [athleteHrTemplates, setAthleteHrTemplates] = useState<any[]>([]);

  const [editingPlanId, setEditingPlanId] = useState<string | null>(null);

  const handleSaveCoachZoneTemplate = async (template: ZoneTemplate) => {
    if (!session?.user) return;

    setCoachZoneTemplates((prev) => {
      const exists = prev.some((t) => t.id === template.id);
      if (exists) {
        return prev.map((t) => (t.id === template.id ? template : t));
      }
      return [template, ...prev];
    });

    const { error } = await supabase.from("coach_zone_templates").upsert({
      id: template.id,
      user_id: session.user.id,
      name: template.name,
      description: template.description || null,
      is_default: template.isDefault || false,
      zones: template.zones,
    });

    if (error) {
      console.error("Erreur sauvegarde modèle de zones :", error.message);
      alert(`Erreur de sauvegarde : ${error.message}`);
    }
  };

  const handleToggleCoachZoneDefault = async (templateId: string) => {
    if (!session?.user) return;

    const updatedTemplates = coachZoneTemplates.map((t) => ({
      ...t,
      isDefault: t.id === templateId,
    }));

    setCoachZoneTemplates(updatedTemplates);

    for (const t of updatedTemplates) {
      await supabase
        .from("coach_zone_templates")
        .update({ is_default: t.isDefault })
        .eq("id", t.id);
    }
  };

  const handleDeleteCoachZoneTemplate = async (templateId: string) => {
    if (!session?.user) return;

    setCoachZoneTemplates((prev) => prev.filter((t) => t.id !== templateId));

    const { error } = await supabase
      .from("coach_zone_templates")
      .delete()
      .eq("id", templateId);

    if (error) {
      console.error("Erreur suppression modèle de zones :", error.message);
    }
  };

  const handleSaveCoachHrZoneTemplate = async (template: HrZoneTemplate) => {
    if (!session?.user) return;

    setCoachHrZoneTemplates((prev) => {
      const exists = prev.some((t) => t.id === template.id);
      if (exists) {
        return prev.map((t) => (t.id === template.id ? template : t));
      }
      return [template, ...prev];
    });

    const { error } = await supabase.from("coach_hr_zone_templates").upsert({
      id: template.id,
      user_id: session.user.id,
      name: template.name,
      description: template.description || null,
      is_default: template.isDefault || false,
      zones: template.zones,
    });

    if (error) {
      console.error("Erreur sauvegarde modèle FC :", error.message);
      alert(`Erreur de sauvegarde : ${error.message}`);
    }
  };

  const handleToggleCoachHrZoneDefault = async (templateId: string) => {
    if (!session?.user) return;

    const updatedTemplates = coachHrZoneTemplates.map((t) => ({
      ...t,
      isDefault: t.id === templateId,
    }));

    setCoachHrZoneTemplates(updatedTemplates);

    for (const t of updatedTemplates) {
      await supabase
        .from("coach_hr_zone_templates")
        .update({ is_default: t.isDefault })
        .eq("id", t.id);
    }
  };

  const handleDeleteCoachHrZoneTemplate = async (templateId: string) => {
    if (!session?.user) return;

    setCoachHrZoneTemplates((prev) => prev.filter((t) => t.id !== templateId));

    const { error } = await supabase
      .from("coach_hr_zone_templates")
      .delete()
      .eq("id", templateId);

    if (error) {
      console.error("Erreur suppression modèle FC :", error.message);
    }
  };

  const handleSaveAthleteZoneTemplate = async (template: any, forcedType?: 'vma' | 'hr') => {
    if (!session?.user) return;
    const targetUserId = isCoachInspecting ? inspectingAthleteId : session.user.id;
    if (!targetUserId) return;

    const zoneType = forcedType || template.type || 'vma';
    const existingList = zoneType === 'vma' ? athleteVmaTemplates : athleteHrTemplates;
    const templateId = (template.id && !template.id.startsWith('def_')) ? template.id : (existingList.length > 0 ? existingList[0].id : undefined);

    const templatePayload: any = {
      user_id: targetUserId,
      type: zoneType,
      name: template.name || (zoneType === 'vma' ? 'Modèle VMA' : 'Modèle FC'),
      is_default: true,
      zones: template.zones || [],
    };

    if (templateId) {
      templatePayload.id = templateId;
    }

    const { data, error } = await supabase
      .from("athlete_zone_templates")
      .upsert(templatePayload)
      .select()
      .single();

    if (error) {
      console.error("Erreur sauvegarde modèle athlète :", error.message);
      alert(`Erreur de sauvegarde : ${error.message}`);
      return;
    }

    if (data) {
      if (zoneType === 'vma') {
        setAthleteVmaTemplates([data]);
      } else {
        setAthleteHrTemplates([data]);
      }
    }
  };

  const handleDeleteAthleteZoneTemplate = async (templateId: string) => {
    if (!session?.user) return;
    setAthleteVmaTemplates((prev) => prev.filter((t) => t.id !== templateId));
    setAthleteHrTemplates((prev) => prev.filter((t) => t.id !== templateId));

    await supabase.from("athlete_zone_templates").delete().eq("id", templateId);
  };

  const navigateToPlanStats = () => {
    setStatsSubTab("plan");
    changeActiveTab("stats");
  };

  const changeActiveTab = (newTab: ActiveTab) => {
    setActiveTab(newTab);
    setShowCalculatorsView(false);
    setShowZoneTemplatesView(false);
    setShowHrZoneTemplatesView(false);

    if (newTab === "today") {
      setSelectedCalendarDate(getLocalDateString());
    }

    if (typeof window !== "undefined") {
      localStorage.setItem("volaris_active_tab", newTab);
    }
  };

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      if (session) {
        const roleFromMeta = (session.user?.user_metadata?.role as UserRole) || "athlete";
        setUserRole(roleFromMeta);

        const savedTab = localStorage.getItem("volaris_active_tab") as ActiveTab | null;
        if (savedTab) {
          setActiveTab(savedTab);
        } else {
          const defaultTab = roleFromMeta === "coach" ? "today" : "accueil";
          setActiveTab(defaultTab);
          localStorage.setItem("volaris_active_tab", defaultTab);
        }
        setScreen("app");
      }
      setLoadingAuth(false);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (session) {
        const roleFromMeta = (session.user?.user_metadata?.role as UserRole) || "athlete";
        setUserRole(roleFromMeta);

        if (event === "SIGNED_IN") {
          const savedTab = localStorage.getItem("volaris_active_tab") as ActiveTab | null;
          if (savedTab) {
            setActiveTab(savedTab);
          } else {
            const defaultTab = roleFromMeta === "coach" ? "today" : "accueil";
            setActiveTab(defaultTab);
            localStorage.setItem("volaris_active_tab", defaultTab);
          }
        }
        setScreen("app");
      } else {
        setScreen("landing");
        localStorage.removeItem("volaris_active_tab");
      }
      setLoadingAuth(false);
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session?.user?.email) {
      setHasBothAccounts(false);
      return;
    }

    const checkBothProfiles = async () => {
      const currentEmail = session.user.email;
      const baseEmail = currentEmail.replace("+coach@", "@");
      const coachEmail = currentEmail.includes("+coach@")
        ? currentEmail
        : currentEmail.replace("@", "+coach@");

      const { data } = await supabase
        .from("profiles")
        .select("role")
        .in("email", [baseEmail, coachEmail]);

      if (data) {
        const hasAthlete = data.some((p: any) => p.role === "athlete");
        const hasCoach = data.some((p: any) => p.role === "coach");
        setHasBothAccounts(hasAthlete && hasCoach);
      }
    };

    checkBothProfiles();
  }, [session, userRole]);

  const handleSwitchRole = async () => {
    if (!session?.user?.email) return;

    const currentEmail = session.user.email;
    const isCurrentlyCoach = userRole === "coach";
    const targetEmail = isCurrentlyCoach
      ? currentEmail.replace("+coach@", "@")
      : currentEmail.includes("+coach@")
      ? currentEmail
      : currentEmail.replace("@", "+coach@");

    const cachedPwd = localStorage.getItem("volaris_user_pwd") || password || "Volaris2026!";
    const newRole: UserRole = isCurrentlyCoach ? "athlete" : "coach";

    setLoadingAuth(true);

    const { data: signInData, error: signInError } = await supabase.auth.signInWithPassword({
      email: targetEmail,
      password: cachedPwd,
    });

    if (!signInError && signInData.session) {
      setUserRole(newRole);
      changeActiveTab(newRole === "coach" ? "today" : "accueil");
      setInspectingAthleteId(null);
      setActivePlan(null);
      setLoadingAuth(false);
      return;
    }

    const { data: signUpData, error: signUpError } = await supabase.auth.signUp({
      email: targetEmail,
      password: cachedPwd,
      options: {
        data: {
          full_name: athleteName || (newRole === "coach" ? "Coach" : "Athlète"),
          role: newRole,
        },
      },
    });

    if (signUpError) {
      alert(`Impossible de basculer : ${signUpError.message}`);
      setLoadingAuth(false);
      return;
    }

    if (signUpData.session) {
      setUserRole(newRole);
      changeActiveTab(newRole === "coach" ? "today" : "accueil");
      setInspectingAthleteId(null);
      setActivePlan(null);
    }

    setLoadingAuth(false);
  };

  const [showAthleteLibrary, setShowAthleteLibrary] = useState(false);
  const [showPhysiologyPage, setShowPhysiologyPage] = useState(false);
  const [showPersonalBestsPage, setShowPersonalBestsPage] = useState(false);
  const [showRecordsPage, setShowRecordsPage] = useState(false);
  const [showShoesPage, setShowShoesPage] = useState(false);
  const [showArchivedPlansPage, setShowArchivedPlansPage] = useState(false);
  const [showConnectedDevicesPage, setShowConnectedDevicesPage] = useState(false);

  const [inspectingAthleteId, setInspectingAthleteId] = useState<string | null>(null);
  const [managedAthletes, setManagedAthletes] = useState<AthleteProfile[]>([]);
  const isCoachInspecting = userRole === "coach" && inspectingAthleteId !== null;

  const [profileStep, setProfileStep] = useState<1 | 2 | 3>(1);

  const [showDeletePlanModal, setShowDeletePlanModal] = useState(false);
  const [editingWorkoutId, setEditingWorkoutId] = useState<string | null>(null);
  const [debriefWorkout, setDebriefWorkout] = useState<Workout | null>(null);
  const [editingLibraryId, setEditingLibraryId] = useState<string | null>(null);
  const [selectedWorkoutDetail, setSelectedWorkoutDetail] = useState<Workout | null>(null);
  const [draggedStepPath, setDraggedStepPath] = useState<string[] | null>(null);

  const [athleteName, setAthleteName] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string>("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [height, setHeight] = useState("");
  const [weight, setWeight] = useState("");
  const [vma, setVma] = useState("");
  const [unknownVma, setUnknownVma] = useState(false);
  const [fcRest, setFcRest] = useState("");
  const [fcMax, setFcMax] = useState("");

  const [records, setRecords] = useState<Record<string, string>>({});
  const [races, setRaces] = useState<Race[]>([]);
  const [shoes, setShoes] = useState<Shoe[]>([]);

  const [newRace, setNewRace] = useState<{
    name: string;
    distance: string;
    time: string;
    category?: "route" | "piste" | "trail" | "nature";
    elevationGain?: string;
    utmbIndex?: string;
    date?: string;
    rank?: string;
  }>({
    name: "",
    distance: "10 km",
    time: "",
    category: "route",
    elevationGain: "",
    utmbIndex: "",
    date: new Date().toISOString().split("T")[0],
    rank: "",
  });

  const [connectedDevices, setConnectedDevices] = useState<Record<string, boolean>>({
    garmin: false,
    coros: false,
    strava: true,
    apple: false,
    polar: false,
  });

  const toggleDeviceConnection = (key: string) => {
    if (isCoachInspecting) return;
    setConnectedDevices((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const [customCategories, setCustomCategories] = useState<LibraryCategory[]>([]);
  const [libraryWorkouts, setLibraryWorkouts] = useState<LibraryWorkout[]>([]);

  const [customWeekTypes, setCustomWeekTypes] = useState<CustomWeekType[]>([]);

  const handleAddCustomWeekType = async (label: string, color: string) => {
    if (!session?.user || !label.trim()) return;
    const newId = `cwt_${Date.now()}`;
    const newItem: CustomWeekType = {
      id: newId,
      label: label.trim(),
      color: color || "#CF9A61",
    };

    setCustomWeekTypes((prev) => [...prev, newItem]);

    const { error } = await supabase.from("custom_week_types").insert([
      {
        id: newId,
        user_id: session.user.id,
        label: newItem.label,
        color: newItem.color,
      },
    ]);

    if (error) {
      console.error("Erreur ajout type de semaine :", error.message);
    }
  };

  const handleDeleteCustomWeekType = async (id: string) => {
    if (!session?.user) return;
    setCustomWeekTypes((prev) => prev.filter((t) => t.id !== id));

    const { error } = await supabase
      .from("custom_week_types")
      .delete()
      .eq("id", id);

    if (error) {
      console.error("Erreur suppression type de semaine :", error.message);
    }
  };

  const [customWorkoutTypes, setCustomWorkoutTypes] = useState<CustomWorkoutType[]>([]);

  const getCustomWorkoutTypesStorageKey = () => {
    const uid = session?.user?.id || "guest";
    return `volaris_custom_workout_types_${uid}_${userRole}`;
  };

  const persistCustomWorkoutTypesLocal = (items: CustomWorkoutType[]) => {
    if (typeof window === "undefined") return;
    try {
      localStorage.setItem(getCustomWorkoutTypesStorageKey(), JSON.stringify(items));
    } catch (e) {
      console.warn("Erreur stockage local types de séance :", e);
    }
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    try {
      const raw = localStorage.getItem(getCustomWorkoutTypesStorageKey());
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setCustomWorkoutTypes((prev) => (prev.length > 0 ? prev : parsed));
        }
      }
    } catch (e) {
      console.warn("Erreur lecture locale types de séance :", e);
    }
  }, [session?.user?.id, userRole]);

  const handleAddCustomWorkoutType = async (label: string, color: string) => {
    const trimmed = label.trim();
    if (!trimmed) return;
    const resolvedColor = color || "#CF9A61";

    const existing = customWorkoutTypes.find(
      (t) => t.label.trim().toLowerCase() === trimmed.toLowerCase()
    );

    if (existing) {
      const updated = customWorkoutTypes.map((t) =>
        t.id === existing.id ? { ...t, color: resolvedColor } : t
      );
      setCustomWorkoutTypes(updated);
      persistCustomWorkoutTypesLocal(updated);

      if (session?.user) {
        const { error } = await supabase
          .from("custom_workout_types")
          .update({ color: resolvedColor })
          .eq("id", existing.id);
        if (error) {
          console.error("Erreur mise à jour type de séance :", error.message);
        }
      }
      return;
    }

    const newId = `cwt_type_${Date.now()}`;
    const newItem: CustomWorkoutType = {
      id: newId,
      label: trimmed,
      color: resolvedColor,
    };

    const updated = [...customWorkoutTypes, newItem];
    setCustomWorkoutTypes(updated);
    persistCustomWorkoutTypesLocal(updated);

    if (session?.user) {
      const { error } = await supabase.from("custom_workout_types").insert([
        {
          id: newId,
          user_id: session.user.id,
          label: newItem.label,
          color: newItem.color,
        },
      ]);
      if (error) {
        console.error("Erreur ajout type de séance :", error.message);
      }
    }
  };

  const handleDeleteCustomWorkoutType = async (id: string) => {
    const updated = customWorkoutTypes.filter((t) => t.id !== id);
    setCustomWorkoutTypes(updated);
    persistCustomWorkoutTypesLocal(updated);

    if (session?.user) {
      const { error } = await supabase
        .from("custom_workout_types")
        .delete()
        .eq("id", id);
      if (error) {
        console.error("Erreur suppression type de séance :", error.message);
      }
    }
  };

  const handleAddCategory = async (label: string, color?: string) => {
    if (!session?.user) return;
    const catId = `cat_${Date.now()}`;
    const newCat: LibraryCategory = { id: catId, label, color: color || "#CF9A61" };
    setCustomCategories((prev) => [...prev, newCat]);
    const { error } = await supabase.from("library_categories").insert([
      { id: catId, user_id: session.user.id, label, color: newCat.color }
    ]);
    if (error) {
      console.error("Erreur ajout catégorie :", error.message);
    }
  };

  const handleDeleteCategory = async (catId: string) => {
    if (!session?.user) return;
    setCustomCategories((prev) => prev.filter((c) => c.id !== catId));
    setLibraryWorkouts((prev) => prev.filter((w) => w.categoryId !== catId));
    await supabase.from("library_categories").delete().eq("id", catId);
    await supabase.from("library_workouts").delete().eq("category_id", catId);
  };

  const handleRenameCategory = async (catId: string, newLabel: string) => {
    if (!session?.user) return;
    setCustomCategories((prev) =>
      prev.map((c) => (c.id === catId ? { ...c, label: newLabel } : c))
    );
    const { error } = await supabase.from("library_categories").update({ label: newLabel }).eq("id", catId);
    if (error) {
      console.error("Erreur renommage catégorie :", error.message);
    }
  };

  const handleUpdateCategoryColor = async (catId: string, newColor: string) => {
    setCustomCategories((prev) =>
      prev.map((c) => (c.id === catId ? { ...c, color: newColor } : c))
    );

    if (session?.user) {
      const { error } = await supabase
        .from("library_categories")
        .update({ color: newColor })
        .eq("id", catId);

      if (error) {
        console.error("Erreur sauvegarde couleur catégorie :", error.message);
      }
    }
  };

  const handleMoveCategory = async (catId: string, direction: "left" | "right") => {
    const index = customCategories.findIndex((c) => c.id === catId);
    if (index === -1) return;
    const targetIndex = direction === "left" ? index - 1 : index + 1;
    if (targetIndex < 0 || targetIndex >= customCategories.length) return;

    const updated = [...customCategories];
    const [movedItem] = updated.splice(index, 1);
    updated.splice(targetIndex, 0, movedItem);

    setCustomCategories(updated);

    if (session?.user) {
      const baseTime = Date.now();
      const updates = updated.map((cat, i) =>
        supabase
          .from("library_categories")
          .update({ created_at: new Date(baseTime + i * 1000).toISOString() })
          .eq("id", cat.id)
      );
      await Promise.all(updates);
    }
  };

  const handleMoveWorkout = async (workoutId: string, direction: "up" | "down") => {
    const workout = libraryWorkouts.find((w) => w.id === workoutId);
    if (!workout) return;

    const catWorkouts = libraryWorkouts.filter((w) => w.categoryId === workout.categoryId);
    const indexInCat = catWorkouts.findIndex((w) => w.id === workoutId);
    const targetIndexInCat = direction === "up" ? indexInCat - 1 : indexInCat + 1;
    if (targetIndexInCat < 0 || targetIndexInCat >= catWorkouts.length) return;

    const targetWorkout = catWorkouts[targetIndexInCat];
    const originalIndex = libraryWorkouts.findIndex((w) => w.id === workoutId);
    const originalTargetIndex = libraryWorkouts.findIndex((w) => w.id === targetWorkout.id);

    const updated = [...libraryWorkouts];
    updated[originalIndex] = targetWorkout;
    updated[originalTargetIndex] = workout;

    setLibraryWorkouts(updated);

    if (session?.user) {
      const updatedCatWorkouts = updated.filter((w) => w.categoryId === workout.categoryId);
      const baseTime = Date.now();
      const total = updatedCatWorkouts.length;
      const updates = updatedCatWorkouts.map((w, i) =>
        supabase
          .from("library_workouts")
          .update({ created_at: new Date(baseTime + (total - i) * 1000).toISOString() })
          .eq("id", w.id)
      );
      await Promise.all(updates);
    }
  };

  const handleCreateNewTemplate = async (categoryId: string) => {
    if (!session?.user) return;
    const newTemplateId = `lib_${Date.now()}`;
    const selectedCategory = categoryId || customCategories[0]?.id || "default";

    const initialType = (WORKOUT_TYPES_CONFIG as any)[selectedCategory] ? selectedCategory : "footing";

    const newTemplate: LibraryWorkout = {
      id: newTemplateId,
      categoryId: selectedCategory,
      type: initialType,
      title: "",
      description: "",
      km: "",
      rpe: "5",
      steps: [],
      createdAt: new Date().toISOString(),
    };

    setLibraryWorkouts((prev) => [newTemplate, ...prev]);
    setEditingLibraryId(newTemplateId);

    const payload: any = {
      id: newTemplateId,
      user_id: session.user.id,
      category_id: selectedCategory,
      type: initialType,
      title: newTemplate.title,
      description: newTemplate.description,
      km: newTemplate.km,
      rpe: newTemplate.rpe,
      steps: newTemplate.steps,
      created_at: newTemplate.createdAt,
    };

    await supabase.from("library_workouts").insert([payload]);
  };

  const handleDeleteTemplate = async (id: string) => {
    if (!session?.user) return;
    setLibraryWorkouts((prev) => prev.filter((w) => w.id !== id));
    await supabase.from("library_workouts").delete().eq("id", id);
  };

  const handleSaveLibraryWorkoutToSupabase = async (updatedLib: LibraryWorkout) => {
    if (!session?.user) return;

    const workoutType = (updatedLib as any).type || "footing";

    const payload: any = {
      id: updatedLib.id,
      user_id: session.user.id,
      category_id: updatedLib.categoryId,
      type: workoutType,
      title: updatedLib.title,
      description: updatedLib.description,
      km: updatedLib.km,
      rpe: updatedLib.rpe,
      steps: updatedLib.steps,
    };

    const { error } = await supabase.from("library_workouts").upsert(payload);

    if (error) {
      console.error("Erreur sauvegarde modèle bibliothèque :", error.message);
    }
  };

  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const selectedAthlete = managedAthletes.find((a) => a.id === inspectingAthleteId);

  const currentAthleteVma = isCoachInspecting
    ? selectedAthlete?.vma ? selectedAthlete.vma.replace(" km/h", "").replace("N/A", "").trim() : ""
    : vma;

  const parseFcValue = (val: any): number => {
    if (val === null || val === undefined) return 0;
    const cleaned = String(val).replace(/[^0-9.]/g, "");
    return parseFloat(cleaned) || 0;
  };

  const currentAthleteFcRest = isCoachInspecting
    ? parseFcValue(selectedAthlete?.fcRest) || parseFcValue(fcRest)
    : parseFcValue(fcRest);

  const currentAthleteFcMax = isCoachInspecting
    ? parseFcValue(selectedAthlete?.fcMax) || parseFcValue(fcMax)
    : parseFcValue(fcMax);

  const handleSendMessage = async (text: string, targetAthleteId?: string) => {
    if (!session?.user) return;

    const activeAthleteId = userRole === "coach"
      ? (targetAthleteId || inspectingAthleteId || managedAthletes[0]?.id)
      : session.user.id;

    const activeCoachId = userRole === "coach"
      ? session.user.id
      : assignedCoachId;

    if (!activeAthleteId || !activeCoachId) return;

    const timeStr = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const senderName = userRole === "coach"
      ? (session?.user?.user_metadata?.full_name || athleteName || "Coach")
      : (athleteName || "Athlète");

    const validUuid = typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID()
      : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
          const r = (Math.random() * 16) | 0;
          const v = c === 'x' ? r : (r & 0x3) | 0x8;
          return v.toString(16);
        });

    const newMsg: ChatMessage = {
      id: validUuid,
      senderRole: userRole,
      senderName,
      senderId: session.user.id,
      senderAvatar: avatarUrl,
      athleteId: activeAthleteId,
      coachId: activeCoachId,
      text,
      timestamp: timeStr,
    };

    setMessages((prev) => [...prev, newMsg]);

    try {
      const { error } = await supabase.from("messages").insert([
        {
          id: validUuid,
          athlete_id: activeAthleteId,
          coach_id: activeCoachId,
          sender_id: session.user.id,
          sender_role: userRole,
          sender_name: senderName,
          text,
          timestamp: timeStr,
        },
      ]);

      if (error) {
        console.error("Erreur insertion message :", error.message);
      }
    } catch (err: any) {
      console.error("Exception message :", err);
    }
  };

  const handleDeleteMessage = async (messageId: string) => {
    setMessages((prev) => prev.filter((m) => m.id !== messageId));
    if (session?.user) {
      try {
        await supabase.from("messages").delete().eq("id", messageId);
      } catch (err) {
        console.error("Erreur suppression message :", err);
      }
    }
  };

  useEffect(() => {
    if (!session?.user) return;

    const messagesChannel = supabase
      .channel("realtime_messages_channel")
      .on(
        "postgres_changes",
        { event: "INSERT", schema: "public", table: "messages" },
        (payload) => {
          const newRow = payload.new as any;
          if (!newRow) return;

          const incomingMsg: ChatMessage = {
            id: String(newRow.id),
            senderRole: newRow.sender_role,
            senderName: newRow.sender_name,
            senderId: newRow.sender_id,
            athleteId: newRow.athlete_id,
            coachId: newRow.coach_id,
            text: newRow.text,
            timestamp: newRow.timestamp,
          };

          if (userRole === "athlete" && incomingMsg.coachId !== assignedCoachId) {
            return;
          }
          if (userRole === "coach" && incomingMsg.coachId !== session.user.id) {
            return;
          }

          setMessages((prev) => {
            if (prev.some((m) => m.id === incomingMsg.id)) return prev;
            return [...prev, incomingMsg];
          });
        }
      )
      .on(
        "postgres_changes",
        { event: "DELETE", schema: "public", table: "messages" },
        (payload) => {
          const oldRow = payload.old as any;
          if (oldRow?.id) {
            setMessages((prev) => prev.filter((m) => m.id !== String(oldRow.id)));
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(messagesChannel);
    };
  }, [session, assignedCoachId, userRole]);

  const handleUpdateAvatar = async (newAvatarUrl: string) => {
    if (!session?.user) return;
    const targetUserId = isCoachInspecting ? inspectingAthleteId : session.user.id;
    if (!targetUserId) return;

    setAvatarUrl(newAvatarUrl);

    try {
      const { error } = await supabase
        .from("profiles")
        .update({ avatar_url: newAvatarUrl || null })
        .eq("id", targetUserId);

      if (error) {
        console.error("Erreur mise à jour avatar Supabase :", error.message);
        alert(`Erreur photo : ${error.message}`);
      }
    } catch (err: any) {
      console.error("Exception avatar :", err);
    }
  };

  const handleConnectCoachByCode = async (coachId: string, coachNameStr: string) => {
    if (!session?.user) return;

    setAssignedCoachId(coachId);
    setAssignedCoachName(coachNameStr);

    try {
      const { data: coachData } = await supabase
        .from("profiles")
        .select("avatar_url, full_name")
        .eq("id", coachId)
        .maybeSingle();

      if (coachData?.avatar_url) {
        setAssignedCoachAvatar(coachData.avatar_url);
      }

      await supabase
        .from("profiles")
        .update({ coach_id: coachId, custom_coach_name: coachNameStr })
        .eq("id", session.user.id);

      const { data: msgsData } = await supabase
        .from("messages")
        .select("*")
        .eq("athlete_id", session.user.id)
        .eq("coach_id", coachId)
        .order("created_at", { ascending: true });

      if (msgsData) {
        setMessages(msgsData.map((m: any) => ({
          id: String(m.id),
          senderRole: m.sender_role,
          senderName: m.sender_name,
          senderId: m.sender_id,
          senderAvatar: m.sender_avatar || undefined,
          athleteId: m.athlete_id,
          coachId: m.coach_id,
          text: m.text,
          timestamp: m.timestamp,
        })));
      } else {
        setMessages([]);
      }
    } catch (err) {
      console.error("Erreur coach_id :", err);
    }
  };

  const handleRenameCoachByAthlete = async (customName: string) => {
    if (!session?.user || userRole !== "athlete") return;
    setAssignedCoachName(customName);
    await supabase.from("profiles").update({ custom_coach_name: customName }).eq("id", session.user.id);
  };

  const handleRenameAthleteByCoach = async (athleteId: string, customName: string) => {
    if (!session?.user || userRole !== "coach") return;

    const updatedMap = { ...customAthleteNamesMap, [athleteId]: customName };
    setCustomAthleteNamesMap(updatedMap);

    setManagedAthletes((prev) =>
      prev.map((a) => (a.id === athleteId ? { ...a, name: customName } : a))
    );

    await supabase.from("profiles").update({ custom_athlete_names: updatedMap }).eq("id", session.user.id);
  };

  const handleUpdateCoachOwnName = async (newName: string) => {
    if (!session?.user || userRole !== "coach") return;
    setAthleteName(newName);
    await supabase.from("profiles").update({ full_name: newName }).eq("id", session.user.id);
    await supabase.auth.updateUser({ data: { full_name: newName } });
  };

  const handleDisconnectCoachByAthlete = async () => {
    if (!session?.user || userRole !== "athlete") return;

    setAssignedCoachId(null);
    setAssignedCoachName("Coach");
    setAssignedCoachAvatar(undefined);
    setMessages([]);

    await supabase
      .from("profiles")
      .update({ coach_id: null, custom_coach_name: null })
      .eq("id", session.user.id);

    alert("Votre entraîneur a été dissocié. Votre plan d'entraînement reste actif.");
  };

  const handleRemoveAthleteByCoach = async (athleteId: string) => {
    if (!session?.user || userRole !== "coach") return;

    setManagedAthletes((prev) => prev.filter((a) => a.id !== athleteId));
    if (inspectingAthleteId === athleteId) {
      setInspectingAthleteId(null);
      setActivePlan(null);
    }

    await supabase.from("profiles").update({ coach_id: null }).eq("id", athleteId);
  };

  const [completedRuns, setCompletedRuns] = useState<CompletedRun[]>([]);
  const [goal, setGoal] = useState("10 km");
  const [activePlan, setActivePlan] = useState<Plan | null>(null);
  const [activePlansList, setActivePlansList] = useState<Plan[]>([]);
  const [archivedPlans, setArchivedPlans] = useState<Plan[]>([]);
  const [isCreatingPlan, setIsCreatingPlan] = useState(false);
  const [planCreationStep, setPlanCreationStep] = useState<1 | 2>(1);
  const [selectedPlanWeek, setSelectedPlanWeek] = useState<number>(1);
  const [completedWorkouts, setCompletedWorkouts] = useState<Record<string, boolean>>({});

  const handleSwitchActivePlan = async (targetPlan: Plan) => {
    const targetUserId = isCoachInspecting ? inspectingAthleteId : session?.user?.id;
    if (!targetUserId) return;

    const { data: targetWorkouts } = await supabase
      .from("workouts")
      .select("*")
      .eq("plan_id", targetPlan.id);

    const formattedWorkouts: Workout[] = (targetWorkouts || []).map((w: any) => ({
      id: w.id,
      planId: w.plan_id,
      userId: w.user_id,
      weekNumber: Number(w.week_number ?? 1),
      dayIndex: Number(w.day_index ?? 0),
      dayName: w.day_name,
      sessionName: w.session_name,
      isRest: Boolean(w.is_rest),
      type: w.type,
      title: w.title,
      description: w.description || "",
      km: w.km || "",
      rpe: w.rpe || "",
      remark: w.remark || "",
      steps: Array.isArray(w.steps) ? w.steps : [],
      completed: Boolean(w.completed_rpe !== null || w.completed_km !== null || w.imported_activity_name),
      completedRpe: w.completed_rpe,
      athleteComment: w.athlete_comment,
      shoeId: w.shoe_id,
      completedKm: w.completed_km,
      completedTimeMinutes: w.completed_time_minutes,
      completedElevationGain: w.completed_elevation_gain,
      importedActivityName: w.imported_activity_name,
      activityTelemetry: w.activity_telemetry || null,
    })).sort((a, b) => {
      if (a.weekNumber !== b.weekNumber) return a.weekNumber - b.weekNumber;
      return a.dayIndex - b.dayIndex;
    });

    const newlySelectedPlan: Plan = {
      ...targetPlan,
      workouts: formattedWorkouts,
      isActive: true,
      isArchived: false,
    };

    await supabase
      .from("plans")
      .update({ is_active: false })
      .eq("user_id", targetUserId);

    await supabase
      .from("plans")
      .update({ is_active: true })
      .eq("id", targetPlan.id);

    setActivePlan(newlySelectedPlan);
    setGoal(newlySelectedPlan.targetDistance);

    const currentWNum = getCurrentWeekNumber(
      newlySelectedPlan.startDate,
      newlySelectedPlan.durationWeeks || "12"
    );
    setSelectedPlanWeek(currentWNum);
    setOpenWeeks({ [currentWNum]: true });
    changeActiveTab("plan");
  };

  const handleDeleteSpecificPlan = async (planId: string) => {
    const targetUserId = isCoachInspecting ? inspectingAthleteId : session?.user?.id;
    if (!targetUserId) return;

    await supabase.from("plans").delete().eq("id", planId);

    setArchivedPlans((prev) => prev.filter((p) => p.id !== planId));
    setActivePlansList((prev) => prev.filter((p) => p.id !== planId));
    if (activePlan?.id === planId) {
      const remaining = activePlansList.filter((p) => p.id !== planId);
      setActivePlan(remaining.length > 0 ? remaining[0] : null);
    }

    if (userRole === "coach") {
      setAllCoachAthletesPlans((prev) => prev.filter((p) => p.id !== planId));
      setAllCoachAthletesWorkouts((prev) =>
        prev.filter((w) => (w.planId || (w as any).plan_id) !== planId)
      );
    }
  };

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "instant" });
  }, [
    activeTab,
    inspectingAthleteId,
    showAthleteLibrary,
    showPhysiologyPage,
    showPersonalBestsPage,
    showRecordsPage,
    showShoesPage,
    showArchivedPlansPage,
    showConnectedDevicesPage,
    showCalculatorsView,
    showZoneTemplatesView,
    showHrZoneTemplatesView,
    isCreatingPlan,
    editingWorkoutId,
    editingLibraryId,
    selectedWorkoutDetail,
    debriefWorkout,
  ]);

  useEffect(() => {
    if (!session?.user || userRole !== "coach") return;

    const fetchAthletes = async () => {
      const { data: myProfile } = await supabase
        .from("profiles")
        .select("coach_code, full_name, custom_athlete_names, avatar_url")
        .eq("id", session.user.id)
        .maybeSingle();

      if (myProfile?.full_name) setAthleteName(myProfile.full_name);
      if (myProfile?.avatar_url) setAvatarUrl(myProfile.avatar_url);

      if (myProfile?.custom_athlete_names && typeof myProfile.custom_athlete_names === "object") {
        setCustomAthleteNamesMap(myProfile.custom_athlete_names);
      }

      if (myProfile?.coach_code) {
        setCoachCode(myProfile.coach_code);
      } else {
        const generatedCode = `COACH-${Math.floor(1000 + Math.random() * 9000)}`;
        setCoachCode(generatedCode);
        await supabase.from("profiles").update({ coach_code: generatedCode }).eq("id", session.user.id);
      }

      const { data: athletesData } = await supabase
        .from("profiles")
        .select("*")
        .eq("coach_id", session.user.id)
        .eq("role", "athlete");

      if (athletesData && athletesData.length > 0) {
        const athleteIds = athletesData.map((a: any) => a.id);

        const { data: activePlansData } = await supabase
          .from("plans")
          .select("*")
          .in("user_id", athleteIds);

        const { data: workoutsData } = await supabase
          .from("workouts")
          .select("*")
          .in("user_id", athleteIds);

        const { data: coachAthSettings } = await supabase
          .from("coach_athlete_settings")
          .select("*")
          .eq("coach_id", session.user.id)
          .in("athlete_id", athleteIds);

        const { data: coachMsgsData } = await supabase
          .from("messages")
          .select("*")
          .in("athlete_id", athleteIds)
          .eq("coach_id", session.user.id)
          .order("created_at", { ascending: true });

        if (coachMsgsData) {
          setMessages(coachMsgsData.map((m: any) => ({
            id: String(m.id),
            senderRole: m.sender_role,
            senderName: m.sender_name,
            senderId: m.sender_id,
            senderAvatar: m.sender_avatar || undefined,
            athleteId: m.athlete_id,
            coachId: m.coach_id,
            text: m.text,
            timestamp: m.timestamp,
          })));
        }

        if (activePlansData) {
          setAllCoachAthletesPlans(
            activePlansData.map((p: any) => ({
              id: p.id,
              userId: p.user_id,
              name: p.name,
              targetDistance: p.target_distance,
              targetTime: p.target_time,
              raceCategory: p.race_category,
              elevationGain: p.elevation_gain,
              startDate: p.start_date,
              eventDate: p.event_date,
              durationWeeks: p.duration_weeks,
              weekTypes: p.week_types || {},
              isActive: p.is_active,
              isArchived: p.is_archived,
              workouts: [],
            } as any))
          );
        }

        if (workoutsData) {
          setAllCoachAthletesWorkouts(
            workoutsData.map((w: any) => ({
              id: w.id,
              planId: w.plan_id,
              userId: w.user_id,
              weekNumber: w.week_number,
              dayIndex: w.day_index,
              dayName: w.day_name,
              sessionName: w.session_name,
              isRest: Boolean(w.is_rest),
              type: w.type,
              title: w.title,
              description: w.description || "",
              km: w.km || "",
              rpe: w.rpe || "",
              remark: w.remark || "",
              steps: Array.isArray(w.steps) ? w.steps : [],
              completed: Boolean(w.completed_rpe !== null || w.completed_km !== null || w.imported_activity_name),
              completedRpe: w.completed_rpe,
              athleteComment: w.athlete_comment,
              shoeId: w.shoe_id,
              completedKm: w.completed_km,
              completedTimeMinutes: w.completed_time_minutes,
              completedElevationGain: w.completed_elevation_gain,
              importedActivityName: w.imported_activity_name,
              activityTelemetry: w.activity_telemetry || null,
            } as any))
          );
        }

        const customMap = myProfile?.custom_athlete_names || {};

        setManagedAthletes(
          athletesData.map((a: any) => {
            const activePlanForAthlete = activePlansData?.find((p: any) => p.user_id === a.id && !p.is_archived);
            const athleteWorkouts = workoutsData?.filter((w: any) => w.user_id === a.id) || [];
            const settingsForAth = coachAthSettings?.find((s: any) => s.athlete_id === a.id);

            let upcomingRace = "Aucune";
            let targetGoal = "En cours de définition";
            let targetDate = "-";
            let targetTime = "-";
            let weeklyVolume = "0 km";

            if (activePlanForAthlete) {
              const formattedDate = safeFormatDateFr(activePlanForAthlete.event_date);
              upcomingRace = `${activePlanForAthlete.target_distance || "Course"} (${formattedDate})`;
              targetGoal = activePlanForAthlete.target_distance || "Course";
              targetDate = formattedDate;
              targetTime = activePlanForAthlete.target_time || "-";

              const currWNum = getCurrentWeekNumber(
                activePlanForAthlete.start_date,
                activePlanForAthlete.duration_weeks || "12"
              );
              const plannedKm = calculateWeeklyPlannedKm(athleteWorkouts, currWNum);
              weeklyVolume = `${plannedKm.toFixed(1)} km`;
            }

            const displayName = customMap[a.id] || a.full_name || a.email || "Athlète";

            const resolvedVma = settingsForAth?.custom_vma ?? a.vma;
            const resolvedFcRest = settingsForAth?.custom_fc_min ?? a.fc_rest;
            const resolvedFcMax = settingsForAth?.custom_fc_max ?? a.fc_max;

            return {
              id: a.id,
              name: displayName,
              email: a.email || "",
              avatarUrl: a.avatar_url || undefined,
              avatar_url: a.avatar_url || undefined,
              vma: resolvedVma ? `${resolvedVma} km/h` : "N/A",
              activePlanName: activePlanForAthlete?.name || "Plan en cours",
              weeklyVolume,
              upcomingRace,
              weeksToRace: 0,
              targetGoal,
              targetDate,
              targetTime,
              hasUnreadMessage: false,
              joinedDate: a.created_at ? a.created_at.split("T")[0] : "",
              height: a.height ? `${a.height} cm` : "N/A",
              weight: a.weight ? `${a.weight} kg` : "N/A",
              fcRest: resolvedFcRest ? `${resolvedFcRest} bpm` : "N/A",
              fcMax: resolvedFcMax ? `${resolvedFcMax} bpm` : "N/A",
              records: a.records || {},
            };
          })
        );
      } else {
        setManagedAthletes([]);
      }
    };

    fetchAthletes();

    const workoutsChannel = supabase
      .channel("realtime_coach_workouts_sync")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "workouts" },
        (payload) => {
          const updatedWorkout = payload.new as any;
          if (!updatedWorkout) return;

          setAllCoachAthletesWorkouts((prev) =>
            prev.map((w) =>
              w.id === updatedWorkout.id
                ? {
                    ...w,
                    weekNumber: updatedWorkout.week_number ?? w.weekNumber,
                    dayIndex: updatedWorkout.day_index ?? w.dayIndex,
                    dayName: updatedWorkout.day_name ?? w.dayName,
                    km: updatedWorkout.km ?? w.km,
                    title: updatedWorkout.title ?? w.title,
                    type: updatedWorkout.type ?? w.type,
                    description: updatedWorkout.description ?? w.description,
                    steps: Array.isArray(updatedWorkout.steps) ? updatedWorkout.steps : w.steps,
                    completedRpe: updatedWorkout.completed_rpe,
                    athleteComment: updatedWorkout.athlete_comment,
                    shoeId: updatedWorkout.shoe_id,
                    completedKm: updatedWorkout.completed_km,
                    completedTimeMinutes: updatedWorkout.completed_time_minutes,
                    completedElevationGain: updatedWorkout.completed_elevation_gain,
                    importedActivityName: updatedWorkout.imported_activity_name,
                    activityTelemetry: updatedWorkout.activity_telemetry || null,
                    completed: Boolean(
                      updatedWorkout.completed_rpe !== null ||
                      updatedWorkout.completed_km !== null ||
                      updatedWorkout.imported_activity_name !== null
                    ),
                  }
                : w
            )
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(workoutsChannel);
    };
  }, [session, userRole]);

  useEffect(() => {
    if (!session?.user) return;

    const targetUserId = isCoachInspecting ? inspectingAthleteId : session.user.id;
    if (!targetUserId) {
      if (userRole === "coach" && !inspectingAthleteId) {
        setActivePlan(null);
        setActivePlansList([]);
      }
      return;
    }

    const fetchUserData = async () => {
      const { data: profile } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", targetUserId)
        .maybeSingle();

      const coachIdForTemplates = isCoachInspecting ? session.user.id : profile?.coach_id;

      let coachSettings = null;
      if (coachIdForTemplates) {
        const { data: settingsData } = await supabase
          .from("coach_athlete_settings")
          .select("*")
          .eq("coach_id", coachIdForTemplates)
          .eq("athlete_id", targetUserId)
          .maybeSingle();
        coachSettings = settingsData;
      }

      const { data: racesData } = await supabase
        .from("races")
        .select("*")
        .eq("user_id", targetUserId)
        .order("created_at", { ascending: false });

      let loadedRaces: Race[] = [];
      if (racesData) {
        loadedRaces = racesData.map((r: any) => ({
          id: r.id,
          name: r.name,
          distance: r.distance,
          time: r.time,
          category: r.category,
          elevationGain: r.elevation_gain,
          utmbIndex: r.utmb_index,
          date: r.date || undefined,
          rank: r.rank || undefined,
        }));
        setRaces(loadedRaces);
      }

      if (profile) {
        if (!isCoachInspecting) {
          if (profile.full_name) setAthleteName(profile.full_name);
          if (profile.avatar_url) setAvatarUrl(profile.avatar_url);
          if (profile.coach_id) {
            setAssignedCoachId(profile.coach_id);
            let cName = profile.custom_coach_name || "Votre Entraîneur";
            const { data: coachData } = await supabase
              .from("profiles")
              .select("full_name, avatar_url")
              .eq("id", profile.coach_id)
              .maybeSingle();

            if (coachData) {
              if (!profile.custom_coach_name && coachData.full_name) {
                cName = coachData.full_name;
              }
              if (coachData.avatar_url) {
                setAssignedCoachAvatar(coachData.avatar_url);
              }
            }
            setAssignedCoachName(cName);
          } else {
            setAssignedCoachId(null);
            setAssignedCoachName("Coach");
            setAssignedCoachAvatar(undefined);
          }
        }
        if (profile.height !== null && profile.height !== undefined) setHeight(profile.height.toString());
        if (profile.weight !== null && profile.weight !== undefined) setWeight(profile.weight.toString());

        const coachVma = coachSettings?.custom_vma != null ? coachSettings.custom_vma.toString() : "";
        const coachFcRest = coachSettings?.custom_fc_min != null ? coachSettings.custom_fc_min.toString() : "";
        const coachFcMax = coachSettings?.custom_fc_max != null ? coachSettings.custom_fc_max.toString() : "";

        const profileVma = profile.vma != null ? profile.vma.toString() : "";
        const profileFcRest = profile.fc_rest != null ? profile.fc_rest.toString() : "";
        const profileFcMax = profile.fc_max != null ? profile.fc_max.toString() : "";

        const finalVma = coachVma !== "" ? coachVma : profileVma;
        setVma(finalVma);
        setUnknownVma(finalVma === "");
        setFcRest(coachFcRest !== "" ? coachFcRest : profileFcRest);
        setFcMax(coachFcMax !== "" ? coachFcMax : profileFcMax);

        const initialRecords = profile.records && typeof profile.records === 'object' ? profile.records : {};
        const synchronizedRecords = deriveRecordsFromRaces(loadedRaces, initialRecords);
        setRecords(synchronizedRecords);
      }

      const { data: runs } = await supabase
        .from("completed_runs")
        .select("*")
        .eq("user_id", targetUserId)
        .order("date", { ascending: false });

      if (runs) {
        setCompletedRuns(runs.map((r: any) => ({
          id: r.id,
          date: r.date,
          km: Number(r.km),
          durationHours: Number(r.duration_hours),
          elevation: Number(r.elevation),
          raceNotes: r.race_notes,
        })));
      } else {
        setCompletedRuns([]);
      }

      if (userRole === "athlete") {
        if (!profile?.coach_id) {
          setMessages([]);
        } else {
          const { data: msgsData } = await supabase
            .from("messages")
            .select("*")
            .eq("athlete_id", targetUserId)
            .eq("coach_id", profile.coach_id)
            .order("created_at", { ascending: true });

          if (msgsData) {
            setMessages(msgsData.map((m: any) => ({
              id: String(m.id),
              senderRole: m.sender_role,
              senderName: m.sender_name,
              senderId: m.sender_id,
              senderAvatar: m.sender_avatar || undefined,
              athleteId: m.athlete_id,
              coachId: m.coach_id,
              text: m.text,
              timestamp: m.timestamp,
            })));
          }
        }
      }

      const { data: shoesData } = await supabase
        .from("shoes")
        .select("*")
        .eq("user_id", targetUserId)
        .order("created_at", { ascending: false });

      if (shoesData) {
        setShoes(shoesData.map((s: any) => ({
          id: s.id,
          brand: s.brand,
          name: s.name,
          currentKm: Number(s.current_km),
          maxKm: Number(s.max_km),
          isActive: s.is_active,
        })));
      }

      const { data: catsData } = await supabase
        .from("library_categories")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: true });

      if (catsData) {
        setCustomCategories(
          catsData.map((c: any) => ({
            id: c.id,
            label: c.label,
            color: c.color || "#CF9A61",
          }))
        );
      }

      const { data: cwtData } = await supabase
        .from("custom_week_types")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: true });

      if (cwtData) {
        setCustomWeekTypes(
          cwtData.map((c: any) => ({
            id: c.id,
            label: c.label,
            color: c.color || "#CF9A61",
          }))
        );
      }

      const { data: cwtTypesData, error: cwtTypesError } = await supabase
        .from("custom_workout_types")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: true });

      if (!cwtTypesError && cwtTypesData) {
        const dbTypes: CustomWorkoutType[] = cwtTypesData.map((c: any) => ({
          id: c.id,
          label: c.label,
          color: c.color || "#CF9A61",
        }));
        setCustomWorkoutTypes(dbTypes);
        persistCustomWorkoutTypesLocal(dbTypes);
      }

      const { data: libraryData } = await supabase
        .from("library_workouts")
        .select("*")
        .eq("user_id", session.user.id)
        .order("created_at", { ascending: false });

      if (libraryData) {
        setLibraryWorkouts(libraryData.map((l: any) => ({
          id: l.id,
          categoryId: l.category_id,
          type: l.type || (WORKOUT_TYPES_CONFIG[l.category_id] ? l.category_id : "footing"),
          title: l.title || "",
          description: l.description || "",
          km: l.km || "",
          rpe: l.rpe || "5",
          steps: l.steps || [],
          createdAt: l.created_at || "",
        })));
      }

      const { data: athTemplatesData } = await supabase
        .from("athlete_zone_templates")
        .select("*")
        .eq("user_id", targetUserId);

      const personalVmaTmpls = (athTemplatesData || []).filter((t: any) => t.type === "vma");
      const personalHrTmpls = (athTemplatesData || []).filter((t: any) => t.type === "hr");

      if (coachIdForTemplates) {
        const assignedVmaTmplId = coachSettings?.vma_zone_template_id;
        const assignedHrTmplId = coachSettings?.hr_zone_template_id;

        const { data: coachVmaTmpls } = await supabase
          .from("coach_zone_templates")
          .select("*")
          .eq("user_id", coachIdForTemplates);

        const { data: coachHrTmpls } = await supabase
          .from("coach_hr_zone_templates")
          .select("*")
          .eq("user_id", coachIdForTemplates);

        if (coachVmaTmpls && coachVmaTmpls.length > 0) {
          const matched = coachVmaTmpls.filter((t: any) =>
            assignedVmaTmplId ? String(t.id) === String(assignedVmaTmplId) : t.is_default
          );
          if (matched.length > 0) {
            setAthleteVmaTemplates(matched);
          } else if (isCoachInspecting) {
            setAthleteVmaTemplates(coachVmaTmpls);
          } else {
            setAthleteVmaTemplates(personalVmaTmpls.length > 0 ? personalVmaTmpls : coachVmaTmpls);
          }
        } else {
          setAthleteVmaTemplates(personalVmaTmpls);
        }

        if (coachHrTmpls && coachHrTmpls.length > 0) {
          const matched = coachHrTmpls.filter((t: any) =>
            assignedHrTmplId ? String(t.id) === String(assignedHrTmplId) : t.is_default
          );
          if (matched.length > 0) {
            setAthleteHrTemplates(matched);
          } else if (isCoachInspecting) {
            setAthleteHrTemplates(coachHrTmpls);
          } else {
            setAthleteHrTemplates(personalHrTmpls.length > 0 ? personalHrTmpls : coachHrTmpls);
          }
        } else {
          setAthleteHrTemplates(personalHrTmpls);
        }
      } else {
        setAthleteVmaTemplates(personalVmaTmpls);
        setAthleteHrTemplates(personalHrTmpls);
      }

      if (userRole === "coach") {
        const { data: zoneTemplatesData } = await supabase
          .from("coach_zone_templates")
          .select("*")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false });

        if (zoneTemplatesData) {
          setCoachZoneTemplates(
            zoneTemplatesData.map((z: any) => ({
              id: z.id,
              name: z.name,
              description: z.description || "",
              isDefault: Boolean(z.is_default),
              zones: z.zones || [],
            }))
          );
        }

        const { data: hrTemplatesData } = await supabase
          .from("coach_hr_zone_templates")
          .select("*")
          .eq("user_id", session.user.id)
          .order("created_at", { ascending: false });

        if (hrTemplatesData) {
          setCoachHrZoneTemplates(
            hrTemplatesData.map((z: any) => ({
              id: z.id,
              name: z.name,
              description: z.description || "",
              isDefault: Boolean(z.is_default),
              zones: z.zones || [],
            }))
          );
        }
      }

      const { data: plansData } = await supabase
        .from("plans")
        .select("*")
        .eq("user_id", targetUserId)
        .order("created_at", { ascending: false });

      const { data: workoutsData } = await supabase
        .from("workouts")
        .select("*")
        .eq("user_id", targetUserId);

      const completedMap: Record<string, boolean> = {};

      const formatWorkoutsList = (wData: any[]): Workout[] => {
        return (wData || [])
          .map((w: any) => {
            const isCompleted = Boolean(
              w.completed_rpe !== null ||
              w.completed_km !== null ||
              w.imported_activity_name !== null
            );
            if (isCompleted) {
              completedMap[w.id] = true;
            }
            return {
              id: w.id,
              planId: w.plan_id,
              userId: w.user_id,
              weekNumber: Number(w.week_number ?? w.weekNumber ?? 1),
              dayIndex: Number(w.day_index ?? w.dayIndex ?? 0),
              dayName: w.day_name,
              sessionName: w.session_name,
              isRest: Boolean(w.is_rest),
              type: w.type,
              title: w.title,
              description: w.description || "",
              km: w.km || "",
              rpe: w.rpe || "",
              remark: w.remark || "",
              steps: Array.isArray(w.steps) ? w.steps : [],
              completed: isCompleted,
              completedRpe: w.completed_rpe,
              athleteComment: w.athleteComment ?? w.athlete_comment,
              shoeId: w.shoe_id ?? w.shoeId,
              completedKm: w.completedKm ?? w.completed_km,
              completedTimeMinutes: w.completedTimeMinutes ?? w.completed_time_minutes,
              completedElevationGain: w.completedElevationGain ?? w.completed_elevation_gain,
              importedActivityName: w.importedActivityName ?? w.imported_activity_name,
              activityTelemetry: w.activityTelemetry ?? w.activity_telemetry ?? null,
            };
          })
          .sort((a, b) => {
            if (a.weekNumber !== b.weekNumber) return a.weekNumber - b.weekNumber;
            return a.dayIndex - b.dayIndex;
          });
      };

      if (plansData && plansData.length > 0) {
        const nonArchivedPlansDb = plansData.filter((p: any) => !p.is_archived);
        const archivedPlansDb = plansData.filter((p: any) => p.is_archived);

        const formattedActivePlans: Plan[] = nonArchivedPlansDb.map((p: any) => ({
          id: p.id,
          name: p.name,
          targetDistance: p.target_distance,
          targetTime: p.target_time,
          raceCategory: p.race_category,
          elevationGain: p.elevation_gain,
          startDate: p.start_date,
          eventDate: p.event_date,
          durationWeeks: p.duration_weeks,
          weekTypes: p.week_types || {},
          workouts: formatWorkoutsList(
            (workoutsData || []).filter((w: any) => w.plan_id === p.id)
          ),
          isActive: p.is_active,
          isArchived: p.is_archived,
        }));

        setActivePlansList(formattedActivePlans);

        const currentActiveDb = formattedActivePlans.find((p: any) => p.isActive) || formattedActivePlans[0];

        if (currentActiveDb) {
          setActivePlan(currentActiveDb);
          setGoal(currentActiveDb.targetDistance);
        } else {
          setActivePlan(null);
        }

        if (archivedPlansDb.length > 0) {
          setArchivedPlans(
            archivedPlansDb.map((p: any) => ({
              id: p.id,
              name: p.name,
              targetDistance: p.target_distance,
              targetTime: p.target_time,
              raceCategory: p.race_category,
              elevationGain: p.elevation_gain,
              startDate: p.start_date,
              eventDate: p.event_date,
              durationWeeks: p.duration_weeks,
              weekTypes: p.week_types || {},
              workouts: formatWorkoutsList(
                (workoutsData || []).filter((w: any) => w.plan_id === p.id)
              ),
              isActive: p.is_active,
              isArchived: p.is_archived,
            } as any))
          );
        } else {
          setArchivedPlans([]);
        }

        (workoutsData || []).forEach((w: any) => {
          if (w.completed_rpe !== null || w.completed_km !== null || w.imported_activity_name !== null) {
            completedMap[w.id] = true;
          }
        });
        setCompletedWorkouts(completedMap);
      } else {
        setActivePlan(null);
        setActivePlansList([]);
        setArchivedPlans([]);
        (workoutsData || []).forEach((w: any) => {
          if (w.completed_rpe !== null || w.completed_km !== null || w.imported_activity_name !== null) {
            completedMap[w.id] = true;
          }
        });
        setCompletedWorkouts(completedMap);
      }
    };

    fetchUserData();
  }, [session, inspectingAthleteId, isCoachInspecting, userRole]);

  useEffect(() => {
    if (!session?.user || userRole !== "athlete" || isCoachInspecting) return;

    const athleteId = session.user.id;

    const refreshAthleteZonesAndPhysio = async () => {
      const { data: profileData } = await supabase
        .from("profiles")
        .select("vma, fc_rest, fc_max, coach_id")
        .eq("id", athleteId)
        .maybeSingle();

      const coachId = profileData?.coach_id || assignedCoachId;

      let settingsRow: any = null;
      if (coachId) {
        const { data: settingsData } = await supabase
          .from("coach_athlete_settings")
          .select("*")
          .eq("coach_id", coachId)
          .eq("athlete_id", athleteId)
          .maybeSingle();
        settingsRow = settingsData;
      }

      const coachVma = settingsRow?.custom_vma != null ? String(settingsRow.custom_vma) : "";
      const coachFcRest = settingsRow?.custom_fc_min != null ? String(settingsRow.custom_fc_min) : "";
      const coachFcMax = settingsRow?.custom_fc_max != null ? String(settingsRow.custom_fc_max) : "";

      const profileVma = profileData?.vma != null ? String(profileData.vma) : "";
      const profileFcRest = profileData?.fc_rest != null ? String(profileData.fc_rest) : "";
      const profileFcMax = profileData?.fc_max != null ? String(profileData.fc_max) : "";

      const resolvedVma = coachVma !== "" ? coachVma : profileVma;
      setVma(resolvedVma);
      setUnknownVma(resolvedVma === "");
      setFcRest(coachFcRest !== "" ? coachFcRest : profileFcRest);
      setFcMax(coachFcMax !== "" ? coachFcMax : profileFcMax);

      const { data: athTemplatesData } = await supabase
        .from("athlete_zone_templates")
        .select("*")
        .eq("user_id", athleteId);

      const personalVmaTmpls = (athTemplatesData || []).filter((t: any) => t.type === "vma");
      const personalHrTmpls = (athTemplatesData || []).filter((t: any) => t.type === "hr");

      if (coachId) {
        const assignedVmaTmplId = settingsRow?.vma_zone_template_id;
        const assignedHrTmplId = settingsRow?.hr_zone_template_id;

        const { data: coachVmaTmpls } = await supabase
          .from("coach_zone_templates")
          .select("*")
          .eq("user_id", coachId);

        const { data: coachHrTmpls } = await supabase
          .from("coach_hr_zone_templates")
          .select("*")
          .eq("user_id", coachId);

        if (coachVmaTmpls && coachVmaTmpls.length > 0) {
          const matchedVma = coachVmaTmpls.filter((t: any) =>
            assignedVmaTmplId ? String(t.id) === String(assignedVmaTmplId) : t.is_default
          );
          if (matchedVma.length > 0) {
            setAthleteVmaTemplates(matchedVma);
          } else {
            setAthleteVmaTemplates(personalVmaTmpls.length > 0 ? personalVmaTmpls : coachVmaTmpls);
          }
        } else {
          setAthleteVmaTemplates(personalVmaTmpls);
        }

        if (coachHrTmpls && coachHrTmpls.length > 0) {
          const matchedHr = coachHrTmpls.filter((t: any) =>
            assignedHrTmplId ? String(t.id) === String(assignedHrTmplId) : t.is_default
          );
          if (matchedHr.length > 0) {
            setAthleteHrTemplates(matchedHr);
          } else {
            setAthleteHrTemplates(personalHrTmpls.length > 0 ? personalHrTmpls : coachHrTmpls);
          }
        } else {
          setAthleteHrTemplates(personalHrTmpls);
        }
      } else {
        setAthleteVmaTemplates(personalVmaTmpls);
        setAthleteHrTemplates(personalHrTmpls);
      }
    };

    const athleteZonesSyncChannel = supabase
      .channel(`realtime_athlete_zones_sync_${athleteId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "coach_athlete_settings",
          filter: `athlete_id=eq.${athleteId}`,
        },
        () => {
          refreshAthleteZonesAndPhysio();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "profiles",
          filter: `id=eq.${athleteId}`,
        },
        () => {
          refreshAthleteZonesAndPhysio();
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "coach_zone_templates",
        },
        (payload) => {
          const row = (payload.new || payload.old) as any;
          if (assignedCoachId && row?.user_id === assignedCoachId) {
            refreshAthleteZonesAndPhysio();
          }
        }
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "coach_hr_zone_templates",
        },
        (payload) => {
          const row = (payload.new || payload.old) as any;
          if (assignedCoachId && row?.user_id === assignedCoachId) {
            refreshAthleteZonesAndPhysio();
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(athleteZonesSyncChannel);
    };
  }, [session, userRole, isCoachInspecting, assignedCoachId]);

  useEffect(() => {
    if (!session?.user || !activePlan) return;

    const planWorkoutsChannel = supabase
      .channel(`realtime_plan_workouts_${activePlan.id}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "workouts",
          filter: `plan_id=eq.${activePlan.id}`,
        },
        (payload) => {
          if (payload.eventType === "UPDATE") {
            const updated = payload.new as any;
            setActivePlan((prevPlan) => {
              if (!prevPlan) return prevPlan;
              return {
                ...prevPlan,
                workouts: prevPlan.workouts
                  .map((w) =>
                    w.id === updated.id
                      ? {
                          ...w,
                          weekNumber: Number(updated.week_number ?? w.weekNumber),
                          dayIndex: Number(updated.day_index ?? w.dayIndex),
                          dayName: updated.day_name ?? w.dayName,
                          title: updated.title ?? w.title,
                          km: updated.km ?? w.km,
                          type: updated.type ?? w.type,
                          description: updated.description ?? w.description,
                          rpe: updated.rpe ?? w.rpe,
                          steps: Array.isArray(updated.steps) ? updated.steps : w.steps,
                        }
                      : w
                  )
                  .sort((a, b) => {
                    if (a.weekNumber !== b.weekNumber) return a.weekNumber - b.weekNumber;
                    return a.dayIndex - b.dayIndex;
                  }),
              };
            });
          }
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(planWorkoutsChannel);
    };
  }, [session, activePlan?.id]);

  const getCoachDailySessionsForDate = (dateStr: string): AthleteDailySession[] => {
    const sessions: AthleteDailySession[] = [];
    if (!managedAthletes || managedAthletes.length === 0) return sessions;

    managedAthletes.forEach((athlete) => {
      const athletePlans = allCoachAthletesPlans.filter((p: any) => {
        const planUserId = p.userId || p.user_id;
        return planUserId === athlete.id;
      });

      if (athletePlans.length === 0) return;

      const athleteWorkouts = allCoachAthletesWorkouts.filter((w: any) => {
        const wUserId = w.userId || w.user_id;
        return wUserId === athlete.id;
      });

      athleteWorkouts.forEach((w: any) => {
        try {
          const wPlanId = w.planId || w.plan_id;
          const plan = athletePlans.find((p: any) => p.id === wPlanId);
          if (!plan) return;

          const planStart = plan.startDate || (plan as any).start_date;
          if (!planStart || typeof planStart !== "string") return;

          const [sY, sM, sD] = planStart.split("-").map(Number);
          if (!sY || !sM || !sD) return;

          const wDate = new Date(sY, sM - 1, sD);
          const wNum = Number(w.weekNumber ?? w.week_number ?? 1);
          const dIdx = Number(w.dayIndex ?? w.day_index ?? 0);

          wDate.setDate(wDate.getDate() + ((wNum - 1) * 7 + dIdx));

          const y = wDate.getFullYear();
          const m = String(wDate.getMonth() + 1).padStart(2, "0");
          const d = String(wDate.getDate()).padStart(2, "0");
          const matchDate = `${y}-${m}-${d}`;

          if (matchDate === dateStr) {
            if (!sessions.some((s) => s.workout.id === w.id)) {
              sessions.push({
                athlete,
                plan,
                workout: w,
              });
            }
          }
        } catch (e) {
          console.warn("Erreur calcul date séance coach :", e);
        }
      });
    });

    return sessions;
  };

  const saveProfileToSupabase = async (updatedFields: {
    fullName?: string;
    avatarUrlVal?: string;
    heightVal?: string;
    weightVal?: string;
    vmaVal?: string;
    fcRestVal?: string;
    fcMaxVal?: string;
    recordsMap?: Record<string, string>;
  }) => {
    if (!session?.user) return;

    try {
      if (isCoachInspecting && inspectingAthleteId) {
        const payload: any = {
          coach_id: session.user.id,
          athlete_id: inspectingAthleteId,
        };

        if (updatedFields.vmaVal !== undefined) payload.custom_vma = updatedFields.vmaVal !== "" ? parseFloat(updatedFields.vmaVal) : null;
        if (updatedFields.fcRestVal !== undefined) payload.custom_fc_min = updatedFields.fcRestVal !== "" ? parseFloat(updatedFields.fcRestVal) : null;
        if (updatedFields.fcMaxVal !== undefined) payload.custom_fc_max = updatedFields.fcMaxVal !== "" ? parseFloat(updatedFields.fcMaxVal) : null;

        const { error } = await supabase
          .from("coach_athlete_settings")
          .upsert(payload, { onConflict: "coach_id,athlete_id" });

        if (error) {
          console.error("Erreur sauvegarde paramètres coach :", error.message);
          alert(`Erreur de sauvegarde : ${error.message}`);
        }
        return;
      }

      const targetUserId = session.user.id;
      const payload: any = {};

      if (updatedFields.fullName !== undefined) payload.full_name = updatedFields.fullName;
      if (updatedFields.avatarUrlVal !== undefined) payload.avatar_url = updatedFields.avatarUrlVal || null;
      if (updatedFields.heightVal !== undefined) payload.height = updatedFields.heightVal !== "" ? parseFloat(updatedFields.heightVal) : null;
      if (updatedFields.weightVal !== undefined) payload.weight = updatedFields.weightVal !== "" ? parseFloat(updatedFields.weightVal) : null;
      if (updatedFields.vmaVal !== undefined) payload.vma = updatedFields.vmaVal !== "" ? parseFloat(updatedFields.vmaVal) : null;
      if (updatedFields.fcRestVal !== undefined) payload.fc_rest = updatedFields.fcRestVal !== "" ? parseFloat(updatedFields.fcRestVal) : null;
      if (updatedFields.fcMaxVal !== undefined) payload.fc_max = updatedFields.fcMaxVal !== "" ? parseFloat(updatedFields.fcMaxVal) : null;
      if (updatedFields.recordsMap !== undefined) payload.records = updatedFields.recordsMap;

      const { error } = await supabase
        .from("profiles")
        .update(payload)
        .eq("id", targetUserId);

      if (updatedFields.fullName !== undefined) {
        await supabase.auth.updateUser({
          data: { full_name: updatedFields.fullName },
        });
      }

      if (error) {
        console.error("Erreur sauvegarde profil :", error.message);
        alert(`Erreur de sauvegarde : ${error.message}`);
      }
    } catch (err) {
      console.error("Erreur réseau profil :", err);
    }
  };

  const handleAddRace = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isCoachInspecting || !session?.user) return;

    const tempRace = (window as any).__volaris_temp_race;
    const raceToInsert = tempRace || newRace;

    if (!raceToInsert.name || !raceToInsert.time) return;

    const elevationVal = raceToInsert.elevationGain && String(raceToInsert.elevationGain).trim() !== ""
      ? parseFloat(String(raceToInsert.elevationGain).replace(",", "."))
      : null;

    const utmbVal = raceToInsert.utmbIndex && String(raceToInsert.utmbIndex).trim() !== ""
      ? parseFloat(String(raceToInsert.utmbIndex).replace(",", "."))
      : null;

    const racePayload = {
      user_id: session.user.id,
      name: raceToInsert.name,
      distance: raceToInsert.distance || "10 km",
      time: raceToInsert.time,
      category: raceToInsert.category || "route",
      elevation_gain: elevationVal,
      utmb_index: utmbVal,
      date: raceToInsert.date || new Date().toISOString().split("T")[0],
      rank: raceToInsert.rank ? raceToInsert.rank.trim() : null,
    };

    const { data, error } = await supabase.from("races").insert([racePayload]).select().single();

    if (error) {
      console.error("Erreur Supabase lors de l'ajout de la course :", error);
      alert(`Erreur d'enregistrement : ${error.message}`);
      return;
    }

    if (data) {
      const newRacesList: Race[] = [{
        id: data.id,
        name: data.name,
        distance: data.distance,
        time: data.time,
        category: data.category,
        elevationGain: data.elevation_gain,
        utmbIndex: data.utmb_index,
        date: data.date,
        rank: data.rank,
      }, ...races];

      setRaces(newRacesList);

      const updatedRecords = deriveRecordsFromRaces(newRacesList, records);
      setRecords(updatedRecords);
      await saveProfileToSupabase({ recordsMap: updatedRecords });

      delete (window as any).__volaris_temp_race;

      setNewRace({
        name: "",
        distance: "10 km",
        time: "",
        category: "route",
        elevationGain: "",
        utmbIndex: "",
        date: new Date().toISOString().split("T")[0],
        rank: "",
      });
    }
  };

  const handleUpdateRace = async (id: string, updatedData: Partial<Race>) => {
    if (isCoachInspecting || !session?.user) return;

    const elevationVal = updatedData.elevationGain !== undefined && updatedData.elevationGain !== null && String(updatedData.elevationGain).trim() !== ""
      ? parseFloat(String(updatedData.elevationGain).replace(",", "."))
      : null;

    const utmbVal = updatedData.utmbIndex !== undefined && updatedData.utmbIndex !== null && String(updatedData.utmbIndex).trim() !== ""
      ? parseFloat(String(updatedData.utmbIndex).replace(",", "."))
      : null;

    const payload: any = {};
    if (updatedData.name !== undefined) payload.name = updatedData.name;
    if (updatedData.distance !== undefined) payload.distance = updatedData.distance;
    if (updatedData.time !== undefined) payload.time = updatedData.time;
    if (updatedData.category !== undefined) payload.category = updatedData.category;
    if (updatedData.elevationGain !== undefined) payload.elevation_gain = elevationVal;
    if (updatedData.utmbIndex !== undefined) payload.utmb_index = utmbVal;
    if (updatedData.date !== undefined) payload.date = updatedData.date || null;
    if (updatedData.rank !== undefined) payload.rank = updatedData.rank ? String(updatedData.rank).trim() : null;

    const updatedRacesList = races.map((r) => (r.id === id ? { ...r, ...updatedData, elevationGain: elevationVal ?? undefined, rank: payload.rank ?? undefined } : r));
    setRaces(updatedRacesList);

    const updatedRecords = deriveRecordsFromRaces(updatedRacesList, records);
    setRecords(updatedRecords);
    await saveProfileToSupabase({ recordsMap: updatedRecords });

    const { error } = await supabase.from("races").update(payload).eq("id", id);
    if (error) {
      console.error("Erreur mise à jour course Supabase :", error.message);
    }
  };

  const handleDeleteRace = async (id: string) => {
    if (isCoachInspecting || !session?.user) return;
    const updatedRacesList = races.filter((r) => r.id !== id);
    setRaces(updatedRacesList);

    const updatedRecords = deriveRecordsFromRaces(updatedRacesList, {});
    setRecords(updatedRecords);
    await saveProfileToSupabase({ recordsMap: updatedRecords });

    await supabase.from("races").delete().eq("id", id);
  };

  const handleAddShoe = async (newShoe: Shoe) => {
    if (isCoachInspecting || !session?.user) return;

    const { data, error } = await supabase.from("shoes").insert([{
      user_id: session.user.id,
      brand: newShoe.brand,
      name: newShoe.name,
      current_km: newShoe.currentKm,
      max_km: newShoe.maxKm,
      is_active: true,
    }]).select().single();

    if (!error && data) {
      setShoes([{
        id: data.id,
        brand: data.brand,
        name: data.name,
        currentKm: Number(data.current_km),
        maxKm: Number(data.max_km),
        isActive: data.is_active,
      }, ...shoes]);
    }
  };

  const handleDeleteShoe = async (id: string) => {
    if (isCoachInspecting || !session?.user) return;
    setShoes((prev) => prev.filter((s) => s.id !== id));
    await supabase.from("shoes").delete().eq("id", id);
  };

  const handleToggleActiveShoe = async (id: string) => {
    if (isCoachInspecting || !session?.user) return;
    const target = shoes.find((s) => s.id === id);
    if (!target) return;

    const nextState = !target.isActive;
    setShoes((prev) => prev.map((s) => (s.id === id ? { ...s, isActive: nextState } : s)));
    await supabase.from("shoes").update({ is_active: nextState }).eq("id", id);
  };

  const handleAddCompletedRun = async (run: CompletedRun) => {
    if (isCoachInspecting || !session?.user) return;

    const runId = run.id || `run_${Date.now()}`;
    const newRunObj = { ...run, id: runId };

    setCompletedRuns((prev) => [newRunObj, ...prev]);
    setShoes((prevShoes) =>
      prevShoes.map((shoe) =>
        shoe.isActive ? { ...shoe, currentKm: shoe.currentKm + run.km } : shoe
      )
    );

    try {
      await supabase.from("completed_runs").insert([
        {
          id: runId,
          user_id: session.user.id,
          date: run.date,
          km: run.km,
          duration_hours: run.durationHours,
          elevation: run.elevation || 0,
          race_notes: run.raceNotes || null,
        },
      ]);
    } catch (err) {
      console.error("Erreur réseau Supabase :", err);
    }
  };

  const [openWeeks, setOpenWeeks] = useState<Record<number, boolean>>({});
  const [openCreationWeeks, setOpenCreationWeeks] = useState<Record<number, boolean>>({});

  const toggleWeekAccordion = (wNum: number) => {
    setOpenWeeks((prev) => ({ ...prev, [wNum]: !prev[wNum] }));
  };

  const toggleCreationWeekAccordion = (wNum: number) => {
    setOpenCreationWeeks((prev) => ({ ...prev, [wNum]: !prev[wNum] }));
  };

  const [draftWeekTypes, setDraftWeekTypes] = useState<
    Record<number, { type: WeekType; customLabel?: string; color?: string }>
  >({});
  const [draftWorkouts, setDraftWorkouts] = useState<Workout[]>([]);

  const [newPlanForm, setNewPlanForm] = useState<{
    name: string;
    raceCategory: "route" | "piste" | "trail" | "nature";
    roadPreset: string;
    trackPreset: string;
    customDistance: string;
    targetTime: string;
    elevationGain: string;
    startDate: string;
    eventDate: string;
  }>({
    name: "",
    raceCategory: "route",
    roadPreset: "10 km",
    trackPreset: "5 000 m",
    customDistance: "",
    targetTime: "",
    elevationGain: "",
    startDate: new Date().toISOString().split("T")[0],
    eventDate: new Date(Date.now() + 28 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
  });

  const formatTargetDistanceFromForm = (form: typeof newPlanForm): string => {
    if (form.raceCategory === "route") {
      return form.roadPreset === "custom"
        ? form.customDistance
          ? `${form.customDistance} km`
          : "Route"
        : form.roadPreset;
    }
    if (form.raceCategory === "piste") {
      return form.trackPreset === "custom"
        ? form.customDistance || "Piste"
        : form.trackPreset;
    }
    const catLabel = form.raceCategory === "trail" ? "Trail" : "Course Nature";
    return form.customDistance ? `${form.customDistance} km` : catLabel;
  };

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const formattedEmail = userRole === "coach"
      ? email.replace("@", "+coach@")
      : email;

    if (typeof window !== "undefined") {
      localStorage.setItem("volaris_user_pwd", password);
    }

    try {
      if (authMode === "signup") {
        const { error } = await supabase.auth.signUp({
          email: formattedEmail,
          password,
          options: {
            data: {
              full_name: athleteName,
              role: userRole,
            },
          },
        });
        if (error) throw error;

        if (userRole === "coach") {
          changeActiveTab("today");
          setScreen("app");
        } else {
          setProfileStep(1);
          setScreen("profile_creation");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: formattedEmail,
          password,
        });
        if (error) throw error;

        changeActiveTab(userRole === "coach" ? "today" : "accueil");
        setScreen("app");
      }
    } catch (err: any) {
      alert(err.message || "Erreur lors de l'authentification.");
    }
  };

  const handleSocialAuth = async () => {
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: "google",
      });
      if (error) throw error;
    } catch (err: any) {
      alert(err.message || "Erreur lors de la connexion Google.");
    }
  };

  const handleLogout = async () => {
    await supabase.auth.signOut();
    setSession(null);
    setScreen("landing");
  };

  const handleArchiveActivePlan = async () => {
    const targetUserId = isCoachInspecting ? inspectingAthleteId : session?.user?.id;
    if (activePlan && targetUserId) {
      const archived = { ...activePlan, isActive: false, isArchived: true };
      setArchivedPlans([archived, ...archivedPlans]);

      const remainingActive = activePlansList.filter((p) => p.id !== activePlan.id);
      setActivePlansList(remainingActive);
      setActivePlan(remainingActive.length > 0 ? remainingActive[0] : null);

      await supabase.from("plans").update({
        is_active: false,
        is_archived: true,
      }).eq("id", activePlan.id);
    }
    setShowDeletePlanModal(false);
  };

  const handleDeleteActivePlan = async () => {
    const targetUserId = isCoachInspecting ? inspectingAthleteId : session?.user?.id;
    if (activePlan && targetUserId) {
      await supabase.from("plans").delete().eq("id", activePlan.id);
      const remaining = activePlansList.filter((p) => p.id !== activePlan.id);
      setActivePlansList(remaining);
      setActivePlan(remaining.length > 0 ? remaining[0] : null);
    }
    setShowDeletePlanModal(false);
  };

  const handleStartEmptyWorkoutSetup = (e: React.FormEvent) => {
    e.preventDefault();
    const weeks = calculateWeeks(newPlanForm.startDate, newPlanForm.eventDate);

    const initialWeekTypes: Record<number, { type: WeekType; customLabel?: string; color?: string }> = {};
    for (let w = 1; w <= weeks; w++) {
      if (w === weeks) initialWeekTypes[w] = { type: "affutage" };
      else if (w % 4 === 0) initialWeekTypes[w] = { type: "recup" };
      else if (w % 2 === 0) initialWeekTypes[w] = { type: "specifique" };
      else initialWeekTypes[w] = { type: "charge" };
    }
    setDraftWeekTypes(initialWeekTypes);

    const [startYear, startMonth, startDay] = newPlanForm.startDate.split("-").map(Number);
    const planStartDate = new Date(startYear, startMonth - 1, startDay);

    const jsDay = planStartDate.getDay();
    const startDayIndex = jsDay === 0 ? 6 : jsDay - 1;

    const initialWorkouts: Workout[] = [];
    const totalDaysCount = weeks * 7;

    for (let i = 0; i < totalDaysCount; i++) {
      const currentDayDate = new Date(planStartDate);
      currentDayDate.setDate(planStartDate.getDate() + i);

      const absoluteDayIndex = startDayIndex + i;
      const w = Math.floor(absoluteDayIndex / 7) + 1;
      const dayOffset = absoluteDayIndex % 7;

      if (w > weeks) break;

      const exactDayName = DAYS_LIST_FR[dayOffset];
      const workoutId = `w${w}_d${dayOffset}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

      initialWorkouts.push({
        id: workoutId,
        weekNumber: w,
        dayIndex: dayOffset,
        dayName: exactDayName,
        sessionName: "",
        isRest: true,
        type: "repos",
        title: "Repos",
        description: "",
        km: "",
        rpe: "1",
        remark: "",
        steps: [],
      });
    }

    setDraftWorkouts(initialWorkouts);
    setOpenCreationWeeks({ 1: true });
    setPlanCreationStep(2);
  };

  const handleEditActivePlan = () => {
    if (!activePlan) return;

    const category = activePlan.raceCategory || "route";
    const roadPresets = ["5 km", "10 km", "Semi-Marathon", "Marathon"];
    const trackPresets = ["400 m", "800 m", "1 500 m", "3 000 m", "5 000 m", "10 000 m"];

    const isKnownRoad = category === "route" && roadPresets.includes(activePlan.targetDistance || "");
    const isKnownTrack = category === "piste" && trackPresets.includes(activePlan.targetDistance || "");

    const extractedCustomDistance =
      category === "trail" || category === "nature"
        ? (activePlan.targetDistance || "").replace(/\s*km$/i, "").trim()
        : !isKnownRoad && !isKnownTrack
        ? (activePlan.targetDistance || "").replace(/\s*km$/i, "").trim()
        : "";

    setEditingPlanId(activePlan.id);
    setDraftWorkouts([...activePlan.workouts]);
    setDraftWeekTypes(activePlan.weekTypes ? { ...activePlan.weekTypes } : {});
    setNewPlanForm({
      name: activePlan.name,
      raceCategory: category,
      roadPreset: isKnownRoad ? activePlan.targetDistance : "custom",
      trackPreset: isKnownTrack ? activePlan.targetDistance : "custom",
      customDistance: extractedCustomDistance,
      targetTime: activePlan.targetTime || "",
      elevationGain: activePlan.elevationGain != null ? activePlan.elevationGain.toString() : "",
      startDate: activePlan.startDate,
      eventDate: activePlan.eventDate,
    });
    setIsCreatingPlan(true);
    setPlanCreationStep(2);
  };

  const handleSavePlanInfoOnly = async () => {
    if (!session?.user || !editingPlanId) return;

    const targetUserId = isCoachInspecting ? inspectingAthleteId : session.user.id;
    if (!targetUserId) return;

    const formattedDistance = formatTargetDistanceFromForm(newPlanForm);
    const updatedName = newPlanForm.name.trim() || `Plan ${formattedDistance}`;
    const updatedTargetTime = newPlanForm.targetTime.trim() || undefined;
    const updatedElevationGain =
      newPlanForm.elevationGain !== "" && !Number.isNaN(parseFloat(newPlanForm.elevationGain))
        ? parseFloat(newPlanForm.elevationGain)
        : undefined;

    const { error } = await supabase
      .from("plans")
      .update({
        name: updatedName,
        race_category: newPlanForm.raceCategory,
        target_distance: formattedDistance,
        target_time: updatedTargetTime || null,
        elevation_gain: updatedElevationGain ?? null,
      })
      .eq("id", editingPlanId);

    if (error) {
      console.error("Erreur mise à jour des infos du plan :", error.message);
      alert(`Erreur lors de l'enregistrement : ${error.message}`);
      return;
    }

    const applyPlanMetaUpdate = (p: Plan): Plan =>
      p.id === editingPlanId
        ? {
            ...p,
            name: updatedName,
            raceCategory: newPlanForm.raceCategory,
            targetDistance: formattedDistance,
            targetTime: updatedTargetTime,
            elevationGain: updatedElevationGain,
          }
        : p;

    setActivePlan((prev) => (prev ? applyPlanMetaUpdate(prev) : prev));
    setActivePlansList((prev) => prev.map(applyPlanMetaUpdate));
    setAllCoachAthletesPlans((prev) => prev.map(applyPlanMetaUpdate));

    if (activePlan?.id === editingPlanId) {
      setGoal(formattedDistance);
    }

    setIsCreatingPlan(false);
    setPlanCreationStep(1);
    setEditingPlanId(null);
  };

  const handleUpdateWeekType = (
    weekNum: number,
    type: WeekType,
    customLabel?: string,
    color?: string
  ) => {
    setDraftWeekTypes((prev) => ({
      ...prev,
      [weekNum]: {
        ...prev[weekNum],
        type,
        customLabel:
          customLabel !== undefined ? customLabel : prev[weekNum]?.customLabel,
        color: color !== undefined ? color : prev[weekNum]?.color,
      },
    }));
  };

  const handleAddWorkoutToDay = (weekNumber: number, dayIndex: number) => {
    const dayName = DAYS_LIST_FR[dayIndex];
    const existingForDay = draftWorkouts.filter(
      (w) => w.weekNumber === weekNumber && w.dayIndex === dayIndex
    );
    const sessionNum = existingForDay.length + 1;
    const newId = `w${weekNumber}_d${dayIndex}_${Date.now()}_${Math.floor(Math.random() * 10000)}`;

    const newWorkout: Workout = {
      id: newId,
      weekNumber,
      dayIndex,
      dayName,
      sessionName: `Séance ${sessionNum}`,
      isRest: false,
      type: "footing",
      title: "",
      description: "",
      km: "",
      rpe: "5",
      remark: "",
      steps: [],
    };

    setDraftWorkouts((prev) => [...prev, newWorkout]);
    setEditingWorkoutId(newId);
  };

  const handleDeleteWorkout = async (workoutId: string) => {
    setDraftWorkouts((prev) =>
      prev.map((w) => {
        if (w.id === workoutId) {
          return {
            ...w,
            isRest: true,
            type: "repos",
            title: "Repos",
            description: "",
            km: "0",
            rpe: "1",
            remark: "",
            steps: [],
          };
        }
        return w;
      })
    );

    if (session?.user) {
      await supabase.from("workouts").update({
        is_rest: true,
        type: "repos",
        title: "Repos",
        description: "",
        km: "0",
        rpe: "1",
        remark: "",
        steps: [],
        completed_rpe: null,
        athlete_comment: null,
        shoe_id: null,
        completed_km: null,
        completed_time_minutes: null,
        completed_elevation_gain: null,
        imported_activity_name: null,
        activity_telemetry: null,
      }).eq("id", workoutId);
    }
  };

  const handleUpdateDraftWorkout = (id: string, field: keyof Workout, value: any) => {
    setDraftWorkouts((prev) =>
      prev.map((w) => {
        if (w.id === id) {
          if (field === "isRest" && value === true) {
            return {
              ...w,
              isRest: true,
              type: "repos",
              title: "Repos",
              description: "",
              km: "0",
              rpe: "1",
              steps: [],
            };
          }
          if (field === "isRest" && value === false) {
            return {
              ...w,
              isRest: false,
              type: "footing",
              title: "",
              description: "",
              km: "",
              rpe: "5",
              steps: [],
            };
          }
          return { ...w, [field]: value };
        }
        return w;
      })
    );
  };

  const handleMoveWorkoutToDay = async (
    workoutId: string,
    targetWeekNumber: number,
    targetDayIndex: number
  ) => {
    if (!activePlan) return;

    const targetDayName = DAYS_LIST_FR[targetDayIndex];

    const updatedWorkouts = activePlan.workouts
      .map((w) => {
        if (w.id === workoutId) {
          return {
            ...w,
            weekNumber: targetWeekNumber,
            dayIndex: targetDayIndex,
            dayName: targetDayName,
          };
        }
        return w;
      })
      .sort((a, b) => {
        if (a.weekNumber !== b.weekNumber) return a.weekNumber - b.weekNumber;
        return a.dayIndex - b.dayIndex;
      });

    setActivePlan({
      ...activePlan,
      workouts: updatedWorkouts,
    });

    setAllCoachAthletesWorkouts((prev) =>
      prev.map((w) =>
        w.id === workoutId
          ? {
              ...w,
              weekNumber: targetWeekNumber,
              dayIndex: targetDayIndex,
              dayName: targetDayName,
            }
          : w
      )
    );

    try {
      const { error } = await supabase
        .from("workouts")
        .update({
          week_number: targetWeekNumber,
          day_index: targetDayIndex,
          day_name: targetDayName,
        })
        .eq("id", workoutId);

      if (error) {
        console.error("Erreur déplacement séance :", error.message);
      }
    } catch (err) {
      console.error("Exception déplacement séance :", err);
    }
  };

  const updateNestedStepsRecursive = (
    stepList: WorkoutStep[],
    targetPath: string[],
    action: "add" | "update" | "delete",
    payload?: { field?: keyof WorkoutStep; value?: any; newStep?: WorkoutStep }
  ): WorkoutStep[] => {
    if (targetPath.length === 0) {
      if (action === "add" && payload?.newStep) return [...stepList, payload.newStep];
      return stepList;
    }

    const [currentIndexStr, ...remainingPath] = targetPath;
    const currentIndex = parseInt(currentIndexStr, 10);

    return stepList
      .map((step, idx) => {
        if (idx !== currentIndex) return step;

        if (remainingPath.length === 0) {
          if (action === "delete") return null as any;
          if (action === "update" && payload?.field) {
            return { ...step, [payload.field]: payload.value };
          }
          if (action === "add" && payload?.newStep) {
            return {
              ...step,
              nestedSteps: [...(step.nestedSteps || []), payload.newStep],
            };
          }
        } else if (step.type === "repeat") {
          return {
            ...step,
            nestedSteps: updateNestedStepsRecursive(
              step.nestedSteps || [],
              remainingPath,
              action,
              payload
            ),
          };
        }
        return step;
      })
      .filter(Boolean);
  };

  const handleAddStepToWorkout = (workoutId: string, parentPath: string[] = []) => {
    const newStep: WorkoutStep = {
      id: `step_${Date.now()}_${Math.random()}`,
      type: "corps",
      durationOrDist: "",
      endCondition: "distance",
      goalType: "allure",
      paceMin: "",
      paceMax: "",
      goalValue: "",
      reps: 1,
      nestedSteps: [],
    };

    if (editingLibraryId) {
      setLibraryWorkouts((prev) =>
        prev.map((lib) => {
          if (lib.id === editingLibraryId) {
            const updatedSteps = updateNestedStepsRecursive(lib.steps, parentPath, "add", { newStep });
            const updatedLib = { ...lib, steps: updatedSteps };
            handleSaveLibraryWorkoutToSupabase(updatedLib);
            return updatedLib;
          }
          return lib;
        })
      );
    } else {
      setDraftWorkouts((prev) =>
        prev.map((w) => {
          if (w.id === workoutId) {
            return {
              ...w,
              steps: updateNestedStepsRecursive(w.steps, parentPath, "add", { newStep }),
            };
          }
          return w;
        })
      );
    }
  };

  const handleUpdateStepInWorkout = (
    workoutId: string,
    stepPath: string[],
    field: keyof WorkoutStep,
    value: any
  ) => {
    if (editingLibraryId) {
      setLibraryWorkouts((prev) =>
        prev.map((lib) => {
          if (lib.id === editingLibraryId) {
            const updatedSteps = updateNestedStepsRecursive(lib.steps, stepPath, "update", { field, value });
            const updatedLib = { ...lib, steps: updatedSteps };
            handleSaveLibraryWorkoutToSupabase(updatedLib);
            return updatedLib;
          }
          return lib;
        })
      );
    } else {
      setDraftWorkouts((prev) =>
        prev.map((w) => {
          if (w.id === workoutId) {
            return {
              ...w,
              steps: updateNestedStepsRecursive(w.steps, stepPath, "update", { field, value }),
            };
          }
          return w;
        })
      );
    }
  };

  const handleDeleteStepInWorkout = (workoutId: string, stepPath: string[]) => {
    if (editingLibraryId) {
      setLibraryWorkouts((prev) =>
        prev.map((lib) => {
          if (lib.id === editingLibraryId) {
            const updatedSteps = updateNestedStepsRecursive(lib.steps, stepPath, "delete");
            const updatedLib = { ...lib, steps: updatedSteps };
            handleSaveLibraryWorkoutToSupabase(updatedLib);
            return updatedLib;
          }
          return lib;
        })
      );
    } else {
      setDraftWorkouts((prev) =>
        prev.map((w) => {
          if (w.id === workoutId) {
            return {
              ...w,
              steps: updateNestedStepsRecursive(w.steps, stepPath, "delete"),
            };
          }
          return w;
        })
      );
    }
  };

  const handleMoveStepInWorkout = (
    workoutId: string,
    stepPath: string[],
    direction: "up" | "down"
  ) => {
    const applyMove = (list: WorkoutStep[]) => {
      const parentPath = stepPath.slice(0, -1);
      const currentIndex = parseInt(stepPath[stepPath.length - 1], 10);
      const targetIndex = direction === "up" ? currentIndex - 1 : currentIndex + 1;

      const reorderList = (steps: WorkoutStep[]): WorkoutStep[] => {
        if (targetIndex < 0 || targetIndex >= steps.length) return steps;
        const updated = [...steps];
        const [movedItem] = updated.splice(currentIndex, 1);
        updated.splice(targetIndex, 0, movedItem);
        return updated;
      };

      const updateRecursive = (steps: WorkoutStep[], pPath: string[]): WorkoutStep[] => {
        if (pPath.length === 0) return reorderList(steps);
        const [head, ...tail] = pPath;
        const idx = parseInt(head, 10);
        return steps.map((item, i) => {
          if (i !== idx) return item;
          return {
            ...item,
            nestedSteps: updateRecursive(item.nestedSteps || [], tail),
          };
        });
      };

      return updateRecursive(list, parentPath);
    };

    if (editingLibraryId) {
      setLibraryWorkouts((prev) =>
        prev.map((lib) => {
          if (lib.id === editingLibraryId) {
            const updatedLib = { ...lib, steps: applyMove(lib.steps) };
            handleSaveLibraryWorkoutToSupabase(updatedLib);
            return updatedLib;
          }
          return lib;
        })
      );
    } else {
      setDraftWorkouts((prev) =>
        prev.map((w) => (w.id === workoutId ? { ...w, steps: applyMove(w.steps) } : w))
      );
    }
  };

  const handleDropStepInWorkout = (workoutId: string, targetPath: string[]) => {
    if (!draggedStepPath) return;

    const sourceParent = draggedStepPath.slice(0, -1).join("-");
    const targetParent = targetPath.slice(0, -1).join("-");

    if (sourceParent !== targetParent) {
      setDraggedStepPath(null);
      return;
    }

    const fromIdx = parseInt(draggedStepPath[draggedStepPath.length - 1], 10);
    const toIdx = parseInt(targetPath[targetPath.length - 1], 10);

    if (fromIdx === toIdx) {
      setDraggedStepPath(null);
      return;
    }

    const applyDrop = (list: WorkoutStep[]) => {
      const parentPath = draggedStepPath.slice(0, -1);

      const swapList = (steps: WorkoutStep[]): WorkoutStep[] => {
        const updated = [...steps];
        const [movedItem] = updated.splice(fromIdx, 1);
        updated.splice(toIdx, 0, movedItem);
        return updated;
      };

      const updateRecursive = (steps: WorkoutStep[], pPath: string[]): WorkoutStep[] => {
        if (pPath.length === 0) return swapList(steps);
        const [head, ...tail] = pPath;
        const idx = parseInt(head, 10);
        return steps.map((item, i) => {
          if (i !== idx) return item;
          return {
            ...item,
            nestedSteps: updateRecursive(item.nestedSteps || [], tail),
          };
        });
      };

      return updateRecursive(list, parentPath);
    };

    if (editingLibraryId) {
      setLibraryWorkouts((prev) =>
        prev.map((lib) => {
          if (lib.id === editingLibraryId) {
            const updatedLib = { ...lib, steps: applyDrop(lib.steps) };
            handleSaveLibraryWorkoutToSupabase(updatedLib);
            return updatedLib;
          }
          return lib;
        })
      );
    } else {
      setDraftWorkouts((prev) =>
        prev.map((w) => (w.id === workoutId ? { ...w, steps: applyDrop(w.steps) } : w))
      );
    }

    setDraggedStepPath(null);
  };

  const handleFinalizePlan = async () => {
    if (!session?.user) return;

    const targetUserId = isCoachInspecting ? inspectingAthleteId : session.user.id;
    if (!targetUserId) return;

    const calculatedWeeks = calculateWeeks(newPlanForm.startDate, newPlanForm.eventDate);
    const formattedDistance = formatTargetDistanceFromForm(newPlanForm);

    const isEditingExisting = Boolean(editingPlanId);
    const targetPlanId = isEditingExisting ? editingPlanId! : `plan_${Date.now()}`;

    const { error: planError } = await supabase.from("plans").upsert({
      id: targetPlanId,
      user_id: targetUserId,
      name: newPlanForm.name || `Plan ${formattedDistance}`,
      target_distance: formattedDistance,
      target_time: newPlanForm.targetTime || null,
      race_category: newPlanForm.raceCategory,
      elevation_gain: newPlanForm.elevationGain ? parseFloat(newPlanForm.elevationGain) : null,
      start_date: newPlanForm.startDate,
      event_date: newPlanForm.eventDate,
      duration_weeks: calculatedWeeks.toString(),
      week_types: draftWeekTypes,
      is_active: true,
      is_archived: false,
    });

    if (planError) {
      console.error("Erreur sauvegarde plan :", planError.message);
      alert(`Erreur de sauvegarde du plan : ${planError.message}`);
      return;
    }

    const workoutsPayload = draftWorkouts.map((w, idx) => ({
      id: w.id && !w.id.includes("temp") ? w.id : `w_${targetPlanId}_${w.weekNumber}_${w.dayIndex}_${idx}_${Date.now()}`,
      plan_id: targetPlanId,
      user_id: targetUserId,
      week_number: w.weekNumber,
      day_index: w.dayIndex,
      day_name: w.dayName,
      session_name: w.sessionName || null,
      is_rest: Boolean(w.isRest),
      type: w.type,
      title: w.title,
      description: w.description || "",
      km: w.km || null,
      rpe: w.rpe || null,
      remark: w.remark || null,
      steps: w.steps || [],
      completed_rpe: w.completedRpe || null,
      athlete_comment: w.athleteComment || null,
      shoe_id: (w as any).shoeId ?? (w as any).shoe_id ?? null,
      completed_km: w.completedKm || null,
      completed_time_minutes: w.completedTimeMinutes || null,
      completed_elevation_gain: (w as any).completedElevationGain ?? (w as any).completed_elevation_gain ?? null,
      imported_activity_name: (w as any).importedActivityName ?? (w as any).imported_activity_name ?? null,
      activity_telemetry: (w as any).activityTelemetry ?? (w as any).activity_telemetry ?? null,
    }));

    const { error: workoutsError } = await supabase
      .from("workouts")
      .upsert(workoutsPayload, { onConflict: "id" });

    if (workoutsError) {
      console.error("Erreur sauvegarde séances :", workoutsError.message);
      alert(`Erreur de sauvegarde des séances : ${workoutsError.message}`);
      return;
    }

    const createdPlan: Plan = {
      id: targetPlanId,
      name: newPlanForm.name || `Plan ${formattedDistance}`,
      targetDistance: formattedDistance,
      targetTime: newPlanForm.targetTime || undefined,
      raceCategory: newPlanForm.raceCategory,
      elevationGain: newPlanForm.elevationGain ? parseFloat(newPlanForm.elevationGain) : undefined,
      startDate: newPlanForm.startDate,
      eventDate: newPlanForm.eventDate,
      durationWeeks: calculatedWeeks.toString(),
      weekTypes: draftWeekTypes,
      workouts: draftWorkouts,
      isActive: true,
      isArchived: false,
    } as any;

    setActivePlansList((prev) => {
      const exists = prev.some((p) => p.id === targetPlanId);
      if (exists) {
        return prev.map((p) => (p.id === targetPlanId ? createdPlan : p));
      }
      return [createdPlan, ...prev];
    });

    if (userRole === "coach") {
      setAllCoachAthletesWorkouts((prev) => [
        ...prev.filter((w) => (w.planId || (w as any).plan_id) !== targetPlanId),
        ...draftWorkouts.map((w) => ({
          ...w,
          planId: targetPlanId,
          userId: targetUserId,
        })),
      ]);

      setAllCoachAthletesPlans((prev) => {
        const exists = prev.some((p) => p.id === targetPlanId);
        if (exists) {
          return prev.map((p) => (p.id === targetPlanId ? createdPlan : p));
        }
        return [createdPlan, ...prev];
      });
    }

    const currentWeekNum = getCurrentWeekNumber(
      newPlanForm.startDate,
      calculatedWeeks.toString()
    );

    setActivePlan(createdPlan);
    setGoal(formattedDistance);
    setIsCreatingPlan(false);
    setPlanCreationStep(1);
    setEditingPlanId(null);
    setSelectedPlanWeek(currentWeekNum);
    setOpenWeeks({ [currentWeekNum]: true });
    changeActiveTab("plan");
  };

  const toggleWorkout = (id: string) => {
    if (isCoachInspecting) return;
    setCompletedWorkouts((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const handleDeleteWorkoutImport = async (workoutId: string) => {
    const targetWorkout = activePlan?.workouts.find((w) => w.id === workoutId);
    const assignedShoeId = (targetWorkout as any)?.shoeId ?? (targetWorkout as any)?.shoe_id;
    const recordedKm = Number(targetWorkout?.completedKm || 0);

    if (session?.user && assignedShoeId && recordedKm > 0) {
      const targetShoe = shoes.find((s) => s.id === assignedShoeId);
      if (targetShoe) {
        const updatedKm = Math.max(0, Number(targetShoe.currentKm) - recordedKm);
        setShoes((prev) =>
          prev.map((s) => (s.id === assignedShoeId ? { ...s, currentKm: updatedKm } : s))
        );
        await supabase.from("shoes").update({ current_km: updatedKm }).eq("id", assignedShoeId);
      }
    }

    if (activePlan) {
      const updatedWorkouts = activePlan.workouts.map((w) => {
        if (w.id === workoutId) {
          return {
            ...w,
            completed: false,
            completedRpe: undefined,
            athleteComment: "",
            completedKm: undefined,
            completedTimeMinutes: undefined,
            completedElevationGain: undefined,
            importedActivityName: undefined,
            shoeId: undefined,
            activityTelemetry: null,
          };
        }
        return w;
      });
      setActivePlan({ ...activePlan, workouts: updatedWorkouts });
    }

    setCompletedWorkouts((prev) => {
      const next = { ...prev };
      delete next[workoutId];
      return next;
    });

    setCompletedRuns((prev) => prev.filter((r) => !r.id.includes(workoutId)));

    if (session?.user) {
      await supabase.from("workouts").update({
        completed_rpe: null,
        athlete_comment: null,
        shoe_id: null,
        completed_km: null,
        completed_time_minutes: null,
        completed_elevation_gain: null,
        imported_activity_name: null,
        activity_telemetry: null,
      }).eq("id", workoutId);

      await supabase.from("completed_runs")
        .delete()
        .eq("user_id", session.user.id)
        .like("id", `%${workoutId}%`);
    }

    setDebriefWorkout(null);
  };

  const handleSaveDebrief = async ({
    workoutId,
    completedRpe,
    comment,
    shoeId,
    completedKm,
    completedTimeMinutes,
    completedElevationGain,
    importedActivityName,
    activityTelemetry,
  }: any) => {
    const kmNumber = Number(completedKm) || 0;

    const prevWorkout = activePlan?.workouts.find((w) => w.id === workoutId);
    const prevShoeId = (prevWorkout as any)?.shoeId ?? (prevWorkout as any)?.shoe_id;
    const prevKm = Number(prevWorkout?.completedKm || 0);

    if (session?.user) {
      if (shoeId && prevShoeId === shoeId) {
        const deltaKm = kmNumber - prevKm;
        if (deltaKm !== 0) {
          const currentShoe = shoes.find((s) => s.id === shoeId);
          if (currentShoe) {
            const nextKm = Math.max(0, Number(currentShoe.currentKm) + deltaKm);
            setShoes((prev) =>
              prev.map((s) => (s.id === shoeId ? { ...s, currentKm: nextKm } : s))
            );
            await supabase.from("shoes").update({ current_km: nextKm }).eq("id", shoeId);
          }
        }
      } else {
        if (prevShoeId && prevKm > 0) {
          const oldShoe = shoes.find((s) => s.id === prevShoeId);
          if (oldShoe) {
            const nextOldKm = Math.max(0, Number(oldShoe.currentKm) - prevKm);
            setShoes((prev) =>
              prev.map((s) => (s.id === prevShoeId ? { ...s, currentKm: nextOldKm } : s))
            );
            await supabase.from("shoes").update({ current_km: nextOldKm }).eq("id", prevShoeId);
          }
        }

        if (shoeId && kmNumber > 0) {
          const newShoe = shoes.find((s) => s.id === shoeId);
          if (newShoe) {
            const nextNewKm = Number(newShoe.currentKm) + kmNumber;
            setShoes((prev) =>
              prev.map((s) => (s.id === shoeId ? { ...s, currentKm: nextNewKm } : s))
            );
            await supabase.from("shoes").update({ current_km: nextNewKm }).eq("id", shoeId);
          }
        }
      }
    }

    if (activePlan) {
      const updatedWorkouts = activePlan.workouts.map((w) => {
        if (w.id === workoutId) {
          return {
            ...w,
            completed: true,
            completedRpe,
            athleteComment: comment,
            shoeId,
            completedKm: kmNumber,
            completedTimeMinutes,
            completedElevationGain,
            importedActivityName,
            activityTelemetry,
          };
        }
        return w;
      });
      setActivePlan({ ...activePlan, workouts: updatedWorkouts });
    }

    setCompletedRuns((prev) => prev.filter((r) => !r.id.includes(workoutId)));

    if (session?.user) {
      await supabase.from("completed_runs")
        .delete()
        .eq("user_id", session.user.id)
        .like("id", `%${workoutId}%`);

      await supabase.from("workouts").update({
        completed_rpe: completedRpe,
        athlete_comment: comment,
        shoe_id: shoeId || null,
        completed_km: kmNumber,
        completed_time_minutes: completedTimeMinutes,
        completed_elevation_gain: completedElevationGain,
        imported_activity_name: importedActivityName || null,
        activity_telemetry: activityTelemetry || null,
      }).eq("id", workoutId);

      if (kmNumber > 0) {
        const runDate = new Date().toISOString().split("T")[0];
        const durationHours = (Number(completedTimeMinutes) || 0) / 60;
        const runId = `debrief_${workoutId}`;

        const newRunObj: CompletedRun = {
          id: runId,
          date: runDate,
          km: kmNumber,
          durationHours,
          elevation: completedElevationGain,
        };

        setCompletedRuns((prev) => [newRunObj, ...prev]);

        try {
          await supabase.from("completed_runs").insert([
            {
              id: runId,
              user_id: session.user.id,
              date: runDate,
              km: kmNumber,
              duration_hours: durationHours,
              elevation: completedElevationGain || 0,
              race_notes: comment || null,
            },
          ]);
        } catch (err) {
          console.error("Erreur sauvegarde débriefing Supabase :", err);
        }
      }
    }

    setCompletedWorkouts((prev) => ({ ...prev, [workoutId]: true }));
    setDebriefWorkout(null);
  };

  const getTodayWorkouts = (plan: Plan | null) => {
    if (!plan || !plan.startDate || !plan.eventDate) return [];

    const now = new Date();
    now.setHours(0, 0, 0, 0);

    const [sY, sM, sD] = plan.startDate.split("-").map(Number);
    const [eY, eM, eD] = plan.eventDate.split("-").map(Number);
    const startDateObj = new Date(sY, sM - 1, sD);
    startDateObj.setHours(0, 0, 0, 0);
    const eventDateObj = new Date(eY, eM - 1, eD);
    eventDateObj.setHours(0, 0, 0, 0);

    if (now < startDateObj || now > eventDateObj) {
      return [];
    }

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");
    const todayStr = safeFormatDateFr(`${year}-${month}-${day}`);

    const exactMatches = plan.workouts.filter(
      (w) => getExactDayDate(plan.startDate, w.weekNumber, w.dayIndex) === todayStr
    );

    return exactMatches;
  };

  if (loadingAuth) {
    return (
      <div className="min-h-screen bg-stone-950 flex items-center justify-center text-stone-400 text-xs font-bold uppercase tracking-widest">
        Chargement de Volaris...
      </div>
    );
  }

  if (screen === "landing") {
    return <LandingScreen onNavigateToAuth={() => setScreen("auth")} />;
  }

  if (screen === "auth") {
    return (
      <AuthScreen
        userRole={userRole}
        setUserRole={setUserRole}
        authMode={authMode}
        setAuthMode={setAuthMode}
        athleteName={athleteName}
        setAthleteName={setAthleteName}
        email={email}
        setEmail={setEmail}
        password={password}
        setPassword={setPassword}
        onBack={() => setScreen("landing")}
        onSubmit={handleAuthSubmit}
        onSocialAuth={handleSocialAuth}
      />
    );
  }

  if (screen === "profile_creation") {
    return (
      <ProfileWizard
        profileStep={profileStep}
        setProfileStep={setProfileStep}
        athleteName={athleteName}
        setAthleteName={setAthleteName}
        height={height}
        setHeight={setHeight}
        weight={weight}
        setWeight={setWeight}
        vma={vma}
        setVma={setVma}
        unknownVma={unknownVma}
        setUnknownVma={setUnknownVma}
        fcRest={fcRest}
        setFcRest={setFcRest}
        fcMax={fcMax}
        setFcMax={setFcMax}
        records={records}
        setRecords={setRecords}
        onFinishWizard={async () => {
          await saveProfileToSupabase({
            fullName: athleteName,
            heightVal: height,
            weightVal: weight,
            vmaVal: unknownVma ? "" : vma,
            fcRestVal: fcRest,
            fcMaxVal: fcMax,
            recordsMap: records,
          });
          setScreen("app");
        }}
        onBackToAuth={() => setScreen("auth")}
      />
    );
  }

  if (editingLibraryId) {
    const libTemplate = libraryWorkouts.find((l) => l.id === editingLibraryId);
    if (!libTemplate) {
      setEditingLibraryId(null);
      return null;
    }

    const templateType = (libTemplate as any).type || "footing";

    const mockWorkout: Workout = {
      id: libTemplate.id,
      weekNumber: 1,
      dayIndex: 0,
      dayName: "Modèle",
      sessionName: libTemplate.title,
      isRest: false,
      type: templateType,
      title: libTemplate.title,
      description: libTemplate.description,
      km: libTemplate.km,
      rpe: libTemplate.rpe,
      steps: libTemplate.steps,
    };

    const isCoachLibraryMode = userRole === "coach" && !isCoachInspecting;

    return (
      <WorkoutEditor
        workout={mockWorkout}
        startDate={newPlanForm.startDate}
        isLibraryEditing={isCoachLibraryMode}
        onClose={() => setEditingLibraryId(null)}
        onUpdateWorkout={(id, field, value) => {
          setLibraryWorkouts((prev) =>
            prev.map((lib) => {
              if (lib.id === id) {
                const fieldKey = field === "sessionName" ? "title" : field;

                const updatedLib = {
                  ...lib,
                  [fieldKey]: value,
                  type: field === "type" ? value : ((lib as any).type || "footing"),
                };

                handleSaveLibraryWorkoutToSupabase(updatedLib);
                return updatedLib;
              }
              return lib;
            })
          );
        }}
        onAddStep={handleAddStepToWorkout}
        onUpdateStep={handleUpdateStepInWorkout}
        onDeleteStep={handleDeleteStepInWorkout}
        onMoveStep={handleMoveStepInWorkout}
        onDropStep={handleDropStepInWorkout}
        draggedStepPath={draggedStepPath}
        setDraggedStepPath={setDraggedStepPath}
        libraryWorkouts={libraryWorkouts}
        categories={customCategories}
        userRole={userRole}
        vma={currentAthleteVma}
        fcRest={currentAthleteFcRest}
        fcMax={currentAthleteFcMax}
        athleteVmaTemplates={athleteVmaTemplates}
        athleteHrTemplates={athleteHrTemplates}
        coachVmaTemplates={coachZoneTemplates}
        coachHrTemplates={coachHrZoneTemplates}
        customWorkoutTypes={customWorkoutTypes}
        onAddCustomWorkoutType={handleAddCustomWorkoutType}
        onDeleteCustomWorkoutType={handleDeleteCustomWorkoutType}
      />
    );
  }

  if (editingWorkoutId) {
    const workout = draftWorkouts.find((w) => w.id === editingWorkoutId);
    if (!workout) {
      setEditingWorkoutId(null);
      return null;
    }

    return (
      <WorkoutEditor
        workout={workout}
        startDate={newPlanForm.startDate}
        isLibraryEditing={false}
        onClose={() => setEditingWorkoutId(null)}
        onUpdateWorkout={handleUpdateDraftWorkout}
        onAddStep={handleAddStepToWorkout}
        onUpdateStep={handleUpdateStepInWorkout}
        onDeleteStep={handleDeleteStepInWorkout}
        onMoveStep={handleMoveStepInWorkout}
        onDropStep={handleDropStepInWorkout}
        draggedStepPath={draggedStepPath}
        setDraggedStepPath={setDraggedStepPath}
        libraryWorkouts={libraryWorkouts}
        categories={customCategories}
        userRole={userRole}
        vma={currentAthleteVma}
        fcRest={currentAthleteFcRest}
        fcMax={currentAthleteFcMax}
        athleteVmaTemplates={athleteVmaTemplates}
        athleteHrTemplates={athleteHrTemplates}
        coachVmaTemplates={coachZoneTemplates}
        coachHrTemplates={coachHrZoneTemplates}
        customWorkoutTypes={customWorkoutTypes}
        onAddCustomWorkoutType={handleAddCustomWorkoutType}
        onDeleteCustomWorkoutType={handleDeleteCustomWorkoutType}
      />
    );
  }

  if (selectedWorkoutDetail && activePlan) {
    return (
      <WorkoutDetail
        workout={selectedWorkoutDetail}
        plan={activePlan}
        completedWorkouts={completedWorkouts}
        onClose={() => setSelectedWorkoutDetail(null)}
        onOpenDebrief={(workout) => setDebriefWorkout(workout)}
        userRole={userRole}
        vma={currentAthleteVma}
        fcRest={currentAthleteFcRest}
        fcMax={currentAthleteFcMax}
        athleteVmaTemplates={athleteVmaTemplates}
        athleteHrTemplates={athleteHrTemplates}
        coachVmaTemplates={coachZoneTemplates}
        coachHrTemplates={coachHrZoneTemplates}
        customWorkoutTypes={customWorkoutTypes}
      />
    );
  }

  return (
    <main className="min-h-screen bg-stone-950 text-stone-100 flex flex-col font-sans pb-20 md:pb-8 md:pl-64 transition-all">
      <Header
        userRole={userRole}
        athleteName={session?.user?.user_metadata?.full_name || athleteName || (userRole === "coach" ? "Coach" : "Athlète")}
        hasBothAccounts={hasBothAccounts}
        onToggleRole={handleSwitchRole}
        onLogout={handleLogout}
      />

      <DeletePlanModal
        isOpen={showDeletePlanModal}
        onClose={() => setShowDeletePlanModal(false)}
        onArchive={handleArchiveActivePlan}
        onDelete={handleDeleteActivePlan}
      />

      {debriefWorkout && (
        <WorkoutDebriefView
          workout={debriefWorkout}
          shoes={shoes}
          onClose={() => setDebriefWorkout(null)}
          onSaveDebrief={handleSaveDebrief}
          onDeleteImport={handleDeleteWorkoutImport}
        />
      )}

      <div className="flex-1 p-4 md:p-6 lg:p-8 max-w-7xl mx-auto w-full space-y-6">
        {userRole === "coach" && !inspectingAthleteId && activeTab === "today" && (
          <CoachDailyWorkoutsView
            selectedDateStr={selectedCalendarDate}
            dailySessions={getCoachDailySessionsForDate(selectedCalendarDate)}
            completedWorkouts={completedWorkouts}
            onSelectWorkoutDetail={(workout, plan) => {
              setSelectedWorkoutDetail(workout);
              if (plan) setActivePlan(plan);
            }}
            onBackToCalendar={() => changeActiveTab("calendar")}
          />
        )}

        {userRole === "coach" && !inspectingAthleteId && activeTab === "calendar" && (
          <CoachCalendarView
            managedAthletes={managedAthletes}
            allPlans={allCoachAthletesPlans}
            allWorkouts={allCoachAthletesWorkouts}
            onSelectWorkoutDetail={(workout, plan) => {
              setSelectedWorkoutDetail(workout);
              if (plan) setActivePlan(plan);
            }}
          />
        )}

        {userRole === "coach" && !inspectingAthleteId && activeTab === "athletes" && (
          <div className="space-y-4">
            {coachCode && (
              <div className="bg-stone-900 border border-stone-800 rounded-2xl p-3.5 flex items-center justify-between shadow-md">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-stone-400">Votre Code Coach Unique :</p>
                  <p className="text-sm font-black text-[#CDCF61] font-mono tracking-widest mt-0.5">{coachCode}</p>
                </div>
                <button
                  onClick={() => {
                    navigator.clipboard.writeText(coachCode);
                    alert("Code Coach copié dans le presse-papier !");
                  }}
                  className="text-[10px] font-black uppercase text-stone-200 bg-stone-950 px-3 py-1.5 rounded-xl border border-stone-800 hover:border-stone-700 transition cursor-pointer"
                >
                  📋 Copier
                </button>
              </div>
            )}

            <ManagedAthletes
              managedAthletes={managedAthletes}
              coachName={athleteName || "Coach"}
              onUpdateCoachName={handleUpdateCoachOwnName}
              onRenameAthlete={handleRenameAthleteByCoach}
              onRemoveAthlete={handleRemoveAthleteByCoach}
              onSelectAthlete={async (id) => {
                setInspectingAthleteId(id);

                const { data: runsData } = await supabase
                  .from("completed_runs")
                  .select("*")
                  .eq("user_id", id)
                  .order("date", { ascending: false });

                if (runsData) {
                  setCompletedRuns(runsData.map((r: any) => ({
                    id: r.id,
                    date: r.date,
                    km: Number(r.km),
                    durationHours: Number(r.duration_hours),
                    elevation: Number(r.elevation),
                    raceNotes: r.race_notes,
                  })));
                } else {
                  setCompletedRuns([]);
                }

                const { data: planData } = await supabase
                  .from("plans")
                  .select("*")
                  .eq("user_id", id)
                  .eq("is_archived", false)
                  .maybeSingle();

                const { data: allUserWorkouts } = await supabase
                  .from("workouts")
                  .select("*")
                  .eq("user_id", id);

                const completedMap: Record<string, boolean> = {};

                (allUserWorkouts || []).forEach((w: any) => {
                  if (w.completed_rpe !== null || w.completed_km !== null || w.imported_activity_name !== null) {
                    completedMap[w.id] = true;
                  }
                });

                setCompletedWorkouts(completedMap);

                if (planData) {
                  const planSpecificWorkouts = (allUserWorkouts || [])
                    .filter((w: any) => w.plan_id === planData.id)
                    .sort((a: any, b: any) => {
                      const wA = Number(a.week_number ?? a.weekNumber ?? 1);
                      const wB = Number(b.week_number ?? b.weekNumber ?? 1);
                      if (wA !== wB) return wA - wB;
                      const dA = Number(a.day_index ?? a.dayIndex ?? 0);
                      const dB = Number(b.day_index ?? b.dayIndex ?? 0);
                      return dA - dB;
                    });

                  const freshWorkouts: Workout[] = planSpecificWorkouts.map((w: any) => ({
                    id: w.id,
                    planId: w.plan_id,
                    userId: w.user_id,
                    weekNumber: Number(w.week_number ?? w.weekNumber ?? 1),
                    dayIndex: Number(w.day_index ?? w.dayIndex ?? 0),
                    dayName: w.day_name,
                    sessionName: w.session_name,
                    isRest: Boolean(w.is_rest),
                    type: w.type,
                    title: w.title,
                    description: w.description || "",
                    km: w.km || "",
                    rpe: w.rpe || "",
                    remark: w.remark || "",
                    steps: Array.isArray(w.steps) ? w.steps : [],
                    completed: Boolean(w.completed_rpe !== null || w.completed_km !== null || w.imported_activity_name),
                    completedRpe: w.completed_rpe,
                    athleteComment: w.athlete_comment,
                    shoeId: w.shoe_id,
                    completedKm: w.completed_km,
                    completedTimeMinutes: w.completed_time_minutes,
                    completedElevationGain: w.completed_elevation_gain,
                    importedActivityName: w.imported_activity_name,
                    activityTelemetry: w.activity_telemetry || null,
                  }));

                  setActivePlan({
                    id: planData.id,
                    name: planData.name,
                    targetDistance: planData.target_distance,
                    targetTime: planData.target_time,
                    raceCategory: planData.race_category,
                    elevationGain: planData.elevation_gain,
                    startDate: planData.start_date,
                    eventDate: planData.event_date,
                    durationWeeks: planData.duration_weeks,
                    weekTypes: planData.week_types || {},
                    workouts: freshWorkouts,
                  } as any);

                  setAllCoachAthletesWorkouts((prev) => [
                    ...prev.filter((w) => (w.planId || (w as any).plan_id) !== planData.id),
                    ...freshWorkouts,
                  ]);

                  setGoal(planData.target_distance || "10 km");
                } else {
                  setActivePlan(null);
                }

                changeActiveTab("plan");
              }}
              onInviteAthlete={() =>
                alert(`Transmettez votre Code Coach (${coachCode}) à votre athlète pour qu'il le renseigne dans l'onglet Messages !`)
              }
            />
          </div>
        )}

        {userRole === "coach" && !inspectingAthleteId && showZoneTemplatesView && (
          <CoachZoneTemplatesView
            templates={coachZoneTemplates}
            onSaveTemplate={handleSaveCoachZoneTemplate}
            onDeleteTemplate={handleDeleteCoachZoneTemplate}
            onToggleDefaultTemplate={handleToggleCoachZoneDefault}
            onBack={() => setShowZoneTemplatesView(false)}
          />
        )}

        {userRole === "coach" && !inspectingAthleteId && showHrZoneTemplatesView && (
          <CoachHrZoneTemplatesView
            templates={coachHrZoneTemplates}
            onSaveTemplate={handleSaveCoachHrZoneTemplate}
            onDeleteTemplate={handleDeleteCoachHrZoneTemplate}
            onToggleDefaultTemplate={handleToggleCoachHrZoneDefault}
            onBack={() => setShowHrZoneTemplatesView(false)}
          />
        )}

        {userRole === "coach" && !inspectingAthleteId && !showZoneTemplatesView && !showHrZoneTemplatesView && !showCalculatorsView && activeTab === "library" && (
          <WorkoutLibraryView
            libraryWorkouts={libraryWorkouts}
            categories={customCategories}
            onAddCategory={handleAddCategory}
            onDeleteCategory={handleDeleteCategory}
            onRenameCategory={handleRenameCategory}
            onUpdateCategoryColor={handleUpdateCategoryColor}
            onMoveCategory={handleMoveCategory}
            onMoveWorkout={handleMoveWorkout}
            onCreateNewTemplate={handleCreateNewTemplate}
            onEditTemplate={(id) => setEditingLibraryId(id)}
            onDeleteTemplate={handleDeleteTemplate}
            onOpenCalculators={() => setShowCalculatorsView(true)}
            onOpenZoneTemplates={() => setShowZoneTemplatesView(true)}
            onOpenHrZoneTemplates={() => setShowHrZoneTemplatesView(true)}
          />
        )}

        {isCoachInspecting && (
          <div className="bg-[#CDCF61]/20 border border-[#CDCF61]/40 p-3 rounded-2xl flex items-center justify-between text-xs shadow-lg">
            <div className="flex items-center gap-2">
              <span className="text-[#CDCF61] font-black">👁️ Consultation :</span>
              <span className="font-extrabold text-stone-100">{selectedAthlete?.name}</span>
            </div>
            <button
              onClick={() => {
                setInspectingAthleteId(null);
                setActivePlan(null);
                changeActiveTab("athletes");
              }}
              className="text-[10px] font-black uppercase text-[#CDCF61] hover:underline bg-stone-950 px-2.5 py-1 rounded-xl border border-stone-850 transition cursor-pointer"
            >
              ← Retour liste
            </button>
          </div>
        )}

        {(userRole === "athlete" || isCoachInspecting || activeTab === "messages") && (
          <>
            {userRole === "athlete" && activeTab === "accueil" && (
              <AthleteDashboard
                activePlan={activePlan}
                completedWorkouts={completedWorkouts}
                todayWorkouts={getTodayWorkouts(activePlan)}
                onSelectWorkoutDetail={setSelectedWorkoutDetail}
                onToggleWorkout={toggleWorkout}
                onOpenDebrief={(workout) => setDebriefWorkout(workout)}
                onCreatePlanRequest={() => {
                  setEditingPlanId(null);
                  changeActiveTab("plan");
                  setIsCreatingPlan(true);
                  setPlanCreationStep(1);
                }}
                onNavigateToVolumeChart={navigateToPlanStats}
                vma={currentAthleteVma}
                fcRest={currentAthleteFcRest}
                fcMax={currentAthleteFcMax}
                athleteVmaTemplates={athleteVmaTemplates}
                athleteHrTemplates={athleteHrTemplates}
                coachVmaTemplates={coachZoneTemplates}
                coachHrTemplates={coachHrZoneTemplates}
                userRole={userRole}
              />
            )}

            {activeTab === "plan" && (
              <div className="space-y-6 animate-fadeIn">
                <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3 bg-stone-900/60 p-3.5 rounded-2xl border border-stone-800">
                  <div className="flex items-center gap-2 flex-wrap">
                    {(activePlansList.length > 0 || archivedPlans.length > 0) && (
                      <div className="flex items-center gap-2 bg-stone-950 border border-stone-800 px-3 py-1.5 rounded-xl shadow-md">
                        <span className="text-[10px] font-bold uppercase text-[#CDCF61]">Plans actifs :</span>
                        <select
                          value={activePlan?.id || ""}
                          onChange={(e) => {
                            const selectedId = e.target.value;
                            if (selectedId === activePlan?.id) return;
                            const target = activePlansList.find((p) => p.id === selectedId);
                            if (target) handleSwitchActivePlan(target);
                          }}
                          className="bg-stone-900 text-stone-100 text-xs font-black rounded-lg px-2 py-1 border border-stone-700 focus:outline-none focus:border-[#CDCF61] cursor-pointer"
                        >
                          {activePlansList.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} {p.id === activePlan?.id ? "(Actif)" : ""}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {activePlan && !isCreatingPlan && (
                      <button
                        onClick={navigateToPlanStats}
                        className="text-[10px] font-black text-stone-100 hover:text-white bg-stone-900 border border-stone-700 hover:border-stone-500 px-3 py-2 rounded-xl uppercase transition cursor-pointer flex items-center gap-1.5 shadow-md"
                      >
                        <span>📊 Volume</span>
                      </button>
                    )}
                  </div>

                  {!isCreatingPlan && (
                    <div className="flex items-center gap-2 flex-wrap">
                      {activePlan && (
                        <button
                          onClick={() => setShowDeletePlanModal(true)}
                          className="text-[10px] font-bold text-stone-300 hover:text-stone-100 bg-stone-900 hover:bg-stone-850 border border-stone-700 px-3 py-2 rounded-xl uppercase transition cursor-pointer shadow-sm"
                        >
                          ⚙️ Gérer le plan
                        </button>
                      )}

                      <button
                        onClick={() => {
                          setEditingPlanId(null);
                          setDraftWorkouts([]);
                          setDraftWeekTypes({});
                          setNewPlanForm({
                            name: "",
                            raceCategory: "route",
                            roadPreset: "10 km",
                            trackPreset: "5 000 m",
                            customDistance: "",
                            targetTime: "",
                            elevationGain: "",
                            startDate: new Date().toISOString().split("T")[0],
                            eventDate: new Date(Date.now() + 28 * 24 * 60 * 60 * 1000).toISOString().split("T")[0],
                          });
                          setIsCreatingPlan(true);
                          setPlanCreationStep(1);
                        }}
                        className="text-[10px] font-black uppercase tracking-wider text-stone-950 bg-[#CDCF61] hover:bg-[#b8bb52] px-3.5 py-2 rounded-xl transition cursor-pointer shadow-md"
                      >
                        ➕ Créer en parallèle
                      </button>
                    </div>
                  )}
                </div>

                {!activePlan && !isCreatingPlan && (
                  <div className="bg-stone-900/60 border border-stone-800 rounded-3xl p-6 text-center space-y-4 shadow-xl">
                    <div className="w-16 h-16 bg-[#CDCF61]/10 border border-[#CDCF61]/30 rounded-2xl flex items-center justify-center mx-auto text-[#CDCF61] text-2xl">
                      📋
                    </div>
                    <div>
                      <h3 className="text-lg font-black uppercase text-stone-100">
                        Aucun plan en cours
                      </h3>
                      <p className="text-xs text-stone-400 mt-1 leading-relaxed">
                        {archivedPlans.length > 0
                          ? "Sélectionnez un plan dans le menu déroulant ci-dessus ou lancez la création d'un nouveau plan."
                          : userRole === "coach"
                          ? `Créez le programme personnalisé pour ${selectedAthlete?.name || "votre athlète"}.`
                          : "Créez votre programme personnalisé étape par étape pour atteindre votre objectif."}
                      </p>
                    </div>

                    <button
                      onClick={() => {
                        setEditingPlanId(null);
                        setIsCreatingPlan(true);
                        setPlanCreationStep(1);
                      }}
                      className="w-full py-3.5 bg-[#CDCF61] hover:bg-[#b8bb52] text-stone-950 font-bold text-xs uppercase tracking-wider rounded-xl shadow-lg transition cursor-pointer"
                    >
                      ➕ Créer un nouveau plan
                    </button>
                  </div>
                )}

                {isCreatingPlan && (
                  <PlanWizard
                    planCreationStep={planCreationStep}
                    setPlanCreationStep={setPlanCreationStep}
                    newPlanForm={newPlanForm}
                    setNewPlanForm={setNewPlanForm}
                    draftWeekTypes={draftWeekTypes}
                    draftWorkouts={draftWorkouts}
                    openCreationWeeks={openCreationWeeks}
                    toggleCreationWeekAccordion={toggleCreationWeekAccordion}
                    onStartSetup={handleStartEmptyWorkoutSetup}
                    onUpdateWeekType={handleUpdateWeekType}
                    onAddWorkoutToDay={handleAddWorkoutToDay}
                    onDeleteWorkout={handleDeleteWorkout}
                    onUpdateDraftWorkout={handleUpdateDraftWorkout}
                    onEditWorkout={setEditingWorkoutId}
                    onFinalizePlan={handleFinalizePlan}
                    onCancel={() => {
                      setIsCreatingPlan(false);
                      setPlanCreationStep(1);
                      setEditingPlanId(null);
                    }}
                    isEditingPlan={Boolean(editingPlanId)}
                    onSavePlanInfoOnly={handleSavePlanInfoOnly}
                    customWeekTypes={customWeekTypes}
                    onAddCustomWeekType={handleAddCustomWeekType}
                    onDeleteCustomWeekType={handleDeleteCustomWeekType}
                    customWorkoutTypes={customWorkoutTypes}
                  />
                )}

                {!isCreatingPlan && activePlan && (
                  <ActivePlanView
                    activePlan={activePlan}
                    completedWorkouts={completedWorkouts}
                    openWeeks={openWeeks}
                    toggleWeekAccordion={toggleWeekAccordion}
                    onEditActivePlan={handleEditActivePlan}
                    onChangePlanRequest={() => setShowDeletePlanModal(true)}
                    onSelectWorkoutDetail={setSelectedWorkoutDetail}
                    onToggleWorkout={(id) => {
                      const targetWorkout = activePlan.workouts.find((w) => w.id === id);
                      if (targetWorkout) {
                        setDebriefWorkout(targetWorkout);
                      } else {
                        toggleWorkout(id);
                      }
                    }}
                    onNavigateToVolumeChart={navigateToPlanStats}
                    onMoveWorkoutToDay={handleMoveWorkoutToDay}
                    isReadOnly={false}
                  />
                )}
              </div>
            )}

            {activeTab === "messages" && (
              userRole === "athlete" && !assignedCoachId ? (
                <ConnectCoachView
                  onCoachConnected={handleConnectCoachByCode}
                />
              ) : (
                <ChatView
                  userRole={userRole}
                  currentAthleteName={userRole === "coach" ? (selectedAthlete?.name || "") : assignedCoachName}
                  athleteId={userRole === "coach" ? (selectedAthlete?.id || "") : (session?.user?.id || "")}
                  messages={messages}
                  onSendMessage={(text, targetId) => handleSendMessage(text, targetId)}
                  onDeleteMessage={handleDeleteMessage}
                  managedAthletes={managedAthletes}
                  myAvatarUrl={avatarUrl}
                  contactAvatarUrl={userRole === "coach" ? (selectedAthlete?.avatarUrl || (selectedAthlete as any)?.avatar_url) : assignedCoachAvatar}
                  onRenameContact={userRole === "athlete" ? handleRenameCoachByAthlete : undefined}
                  onDisconnectCoach={userRole === "athlete" ? handleDisconnectCoachByAthlete : undefined}
                />
              )
            )}

            {activeTab === "stats" && (
              <AnnualStats
                completedRuns={completedRuns}
                activePlan={activePlan}
                completedWorkouts={completedWorkouts}
                onAddRun={handleAddCompletedRun}
                draftWorkouts={draftWorkouts}
                newPlanForm={newPlanForm}
                draftWeekTypes={draftWeekTypes}
                goal={goal}
                initialSubTab={statsSubTab}
                onBackToDashboard={() => changeActiveTab("accueil")}
                isReadOnly={isCoachInspecting}
                vma={currentAthleteVma}
              />
            )}

            {activeTab === "profil" && (
              isCoachInspecting && selectedAthlete ? (
                <CoachAthleteProfileView
                  athlete={selectedAthlete}
                  coachId={session?.user?.id || ""}
                  races={races}
                  onBack={() => {
                    setInspectingAthleteId(null);
                    setActivePlan(null);
                    changeActiveTab("athletes");
                  }}
                />
              ) : showZoneTemplatesView ? (
                <CoachZoneTemplatesView
                  templates={
                    athleteVmaTemplates.length > 0
                      ? athleteVmaTemplates
                      : [{ name: "Modèle VMA Personnel", description: `Basé sur votre VMA de ${vma || 12} km/h`, zones: [] }]
                  }
                  onSaveTemplate={(tmpl) => handleSaveAthleteZoneTemplate(tmpl, 'vma')}
                  onDeleteTemplate={(id) => handleDeleteAthleteZoneTemplate(id)}
                  onBack={() => setShowZoneTemplatesView(false)}
                />
              ) : showHrZoneTemplatesView ? (
                <CoachHrZoneTemplatesView
                  templates={
                    athleteHrTemplates.length > 0
                      ? athleteHrTemplates
                      : [{ name: "Modèle FC Personnel", description: `Repos: ${fcRest || 50} bpm / Max: ${fcMax || 190} bpm`, zones: [] }]
                  }
                  onSaveTemplate={(tmpl) => handleSaveAthleteZoneTemplate(tmpl, 'hr')}
                  onDeleteTemplate={(id) => handleDeleteAthleteZoneTemplate(id)}
                  onBack={() => setShowHrZoneTemplatesView(false)}
                />
              ) : showAthleteLibrary ? (
                <AthleteWorkoutLibraryView
                  libraryWorkouts={libraryWorkouts}
                  categories={customCategories}
                  athleteId={session?.user?.id}
                  athleteVma={parseFloat(vma)}
                  athleteFcRest={parseFloat(fcRest)}
                  athleteFcMax={parseFloat(fcMax)}
                  athleteVmaTemplates={athleteVmaTemplates}
                  athleteHrTemplates={athleteHrTemplates}
                  onSaveAthleteZoneTemplate={handleSaveAthleteZoneTemplate}
                  onDeleteAthleteZoneTemplate={handleDeleteAthleteZoneTemplate}
                  onAddCategory={handleAddCategory}
                  onDeleteCategory={handleDeleteCategory}
                  onRenameCategory={handleRenameCategory}
                  onUpdateCategoryColor={handleUpdateCategoryColor}
                  onMoveCategory={handleMoveCategory}
                  onMoveWorkout={handleMoveWorkout}
                  onCreateNewTemplate={handleCreateNewTemplate}
                  onEditTemplate={(id) => setEditingLibraryId(id)}
                  onDeleteTemplate={handleDeleteTemplate}
                  onOpenZoneTemplates={() => setShowZoneTemplatesView(true)}
                  onOpenHrZoneTemplates={() => setShowHrZoneTemplatesView(true)}
                  onBackToProfile={() => setShowAthleteLibrary(false)}
                />
              ) : showPhysiologyPage ? (
                <PhysiologyPageView
                  vma={vma}
                  unknownVma={unknownVma}
                  fcRest={fcRest}
                  fcMax={fcMax}
                  records={records}
                  onBack={() => setShowPhysiologyPage(false)}
                />
              ) : showPersonalBestsPage ? (
                <PersonalBestsPageView
                  races={races}
                  onBack={() => setShowPersonalBestsPage(false)}
                  onOpenRaceList={() => {
                    setShowPersonalBestsPage(false);
                    setShowRecordsPage(true);
                  }}
                />
              ) : showRecordsPage ? (
                <RecordsPageView
                  races={races}
                  onBack={() => setShowRecordsPage(false)}
                  onAddRace={handleAddRace}
                  onUpdateRace={handleUpdateRace}
                  onDeleteRace={handleDeleteRace}
                  isReadOnly={false}
                />
              ) : showShoesPage ? (
                <ShoesPageView
                  shoes={shoes}
                  onBack={() => setShowShoesPage(false)}
                  onAddShoe={handleAddShoe}
                  onDeleteShoe={handleDeleteShoe}
                  onToggleActiveShoe={handleToggleActiveShoe}
                  isReadOnly={false}
                />
              ) : showArchivedPlansPage ? (
                <ArchivedPlansPageView
                  archivedPlans={archivedPlans}
                  onBack={() => setShowArchivedPlansPage(false)}
                  onActivatePlan={handleSwitchActivePlan}
                  onDeletePlan={handleDeleteSpecificPlan}
                  onSelectWorkoutDetail={setSelectedWorkoutDetail}
                />
              ) : showConnectedDevicesPage ? (
                <ConnectedDevicesPageView
                  connectedDevices={connectedDevices}
                  toggleDeviceConnection={toggleDeviceConnection}
                  onBack={() => setShowConnectedDevicesPage(false)}
                  isReadOnly={false}
                />
              ) : showCalculatorsView ? (
                <PaceCalculatorsView
                  userRole={userRole}
                  initialVma={currentAthleteVma}
                  onBack={() => setShowCalculatorsView(false)}
                />
              ) : (
                <ProfileView
                  athleteName={session?.user?.user_metadata?.full_name || athleteName}
                  setAthleteName={async (newName) => {
                    setAthleteName(newName);
                    await saveProfileToSupabase({ fullName: newName });
                  }}
                  avatarUrl={avatarUrl}
                  onUpdateAvatar={handleUpdateAvatar}
                  height={height}
                  setHeight={async (newHeight) => {
                    setHeight(newHeight);
                    await saveProfileToSupabase({ heightVal: newHeight });
                  }}
                  weight={weight}
                  setWeight={async (newWeight) => {
                    setWeight(newWeight);
                    await saveProfileToSupabase({ weightVal: newWeight });
                  }}
                  vma={vma}
                  setVma={async (newVma) => {
                    setVma(newVma);
                    await saveProfileToSupabase({ vmaVal: newVma });
                  }}
                  unknownVma={unknownVma}
                  setUnknownVma={setUnknownVma}
                  fcRest={fcRest}
                  setFcRest={async (newFcRest) => {
                    setFcRest(newFcRest);
                    await saveProfileToSupabase({ fcRestVal: newFcRest });
                  }}
                  fcMax={fcMax}
                  setFcMax={async (newFcMax) => {
                    setFcMax(newFcMax);
                    await saveProfileToSupabase({ fcMaxVal: newFcMax });
                  }}
                  records={records}
                  setRecords={async (actionOrValue) => {
                    const nextRecords = typeof actionOrValue === "function" ? actionOrValue(records) : actionOrValue;
                    setRecords(nextRecords);
                    await saveProfileToSupabase({ recordsMap: nextRecords });
                  }}
                  onSaveFullProfile={async (data) => {
                    setAthleteName(data.name);
                    setHeight(data.height);
                    setWeight(data.weight);
                    setVma(data.unknownVma ? "" : data.vma);
                    setUnknownVma(data.unknownVma);
                    setFcRest(data.fcRest);
                    setFcMax(data.fcMax);
                    if (data.records) setRecords(data.records);

                    await saveProfileToSupabase({
                      fullName: data.name,
                      heightVal: data.height,
                      weightVal: data.weight,
                      vmaVal: data.unknownVma ? "" : data.vma,
                      fcRestVal: data.fcRest,
                      fcMaxVal: data.fcMax,
                      recordsMap: data.records || records,
                    });
                  }}
                  races={races}
                  connectedDevices={connectedDevices}
                  toggleDeviceConnection={toggleDeviceConnection}
                  archivedPlans={archivedPlans}
                  shoes={shoes}
                  onOpenAthleteLibrary={() => setShowAthleteLibrary(true)}
                  onOpenPhysiologyPage={() => setShowPhysiologyPage(true)}
                  onOpenPersonalBestsPage={() => setShowPersonalBestsPage(true)}
                  onOpenRecordsPage={() => setShowRecordsPage(true)}
                  onOpenShoesPage={() => setShowShoesPage(true)}
                  onOpenArchivedPlansPage={() => setShowArchivedPlansPage(true)}
                  onOpenConnectedDevicesPage={() => setShowConnectedDevicesPage(true)}
                  onOpenCalculators={() => setShowCalculatorsView(true)}
                  isReadOnly={false}
                />
              )
            )}
          </>
        )}
      </div>

      <BottomNav
        userRole={userRole}
        activeTab={activeTab}
        screen={screen}
        inspectingAthleteId={inspectingAthleteId}
        onSelectTab={(tab) => {
          setScreen("app");
          changeActiveTab(tab);
          setShowAthleteLibrary(false);
          setShowPhysiologyPage(false);
          setShowPersonalBestsPage(false);
          setShowRecordsPage(false);
          setShowShoesPage(false);
          setShowArchivedPlansPage(false);
          setShowConnectedDevicesPage(false);
          setShowCalculatorsView(false);
          setShowZoneTemplatesView(false);
          setShowHrZoneTemplatesView(false);
        }}
      />
    </main>
  );
}