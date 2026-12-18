// src/constants/index.ts

import { WorkoutType, WeekType, WeekTypeConfig } from "../types";

export const DAYS_LIST = [
  "Lundi",
  "Mardi",
  "Mercredi",
  "Jeudi",
  "Vendredi",
  "Samedi",
  "Dimanche",
];

export const MONTHS_LIST = [
  "Janvier",
  "Février",
  "Mars",
  "Avril",
  "Mai",
  "Juin",
  "Juillet",
  "Août",
  "Septembre",
  "Octobre",
  "Novembre",
  "Décembre",
];

export const WORKOUT_TYPES_CONFIG: Record<
  WorkoutType,
  { label: string; badgeClass: string; borderClass: string }
> = {
  repos: {
    label: "Repos",
    badgeClass: "bg-stone-800/60 text-stone-400 border-stone-700/50",
    borderClass: "border-l-stone-700",
  },
  recup: {
    label: "Récup",
    badgeClass: "bg-sky-400/20 text-sky-300 border-sky-400/40",
    borderClass: "border-l-sky-300",
  },
  footing: {
    label: "Footing",
    badgeClass: "bg-emerald-400/20 text-emerald-300 border-emerald-400/40",
    borderClass: "border-l-emerald-300",
  },
  footing_actif: {
    label: "Footing actif",
    badgeClass:
      "bg-emerald-950/80 text-emerald-400 border-emerald-700/60 font-semibold",
    borderClass: "border-l-emerald-700",
  },
  cotes: {
    label: "Côtes",
    badgeClass:
      "bg-amber-950/80 text-amber-200 border-amber-800/80 font-semibold",
    borderClass: "border-l-amber-800",
  },
  vma: {
    label: "Fractionné", // Libellé mis à jour : "VMA" -> "Fractionné"
    badgeClass: "bg-red-500/20 text-red-300 border-red-500/40 font-bold",
    borderClass: "border-l-red-500",
  },
  seuil: {
    label: "Seuil",
    badgeClass: "bg-orange-500/20 text-orange-300 border-orange-500/40 font-bold",
    borderClass: "border-l-orange-500",
  },
  specifique: {
    label: "Spécifique",
    badgeClass: "bg-purple-500/20 text-purple-300 border-purple-500/40 font-bold",
    borderClass: "border-l-purple-400",
  },
  sortie_longue: {
    label: "Sortie longue",
    badgeClass: "bg-pink-500/20 text-pink-300 border-pink-500/40 font-bold",
    borderClass: "border-l-pink-400",
  },
  activation: {
    label: "Activation",
    badgeClass:
      "bg-blue-900/60 text-blue-200 border-blue-700/60 font-semibold",
    borderClass: "border-l-blue-800",
  },
  course: {
    label: "Course",
    badgeClass:
      "bg-amber-400/30 text-amber-300 border-amber-400/60 font-black",
    borderClass: "border-l-amber-400",
  },
  renfo: {
    label: "Renfo",
    badgeClass: "bg-stone-700/40 text-stone-300 border-stone-500/50 font-semibold",
    borderClass: "border-l-stone-400",
  },
  natation: {
    label: "Natation",
    badgeClass: "bg-blue-950/80 text-blue-300 border-blue-700/60 font-semibold",
    borderClass: "border-l-blue-700",
  },
  velo: {
    label: "Vélo",
    badgeClass: "bg-violet-500/20 text-violet-300 border-violet-500/40 font-semibold",
    borderClass: "border-l-violet-500",
  },
};

export const WEEK_TYPES_CONFIG: Record<
  WeekType,
  WeekTypeConfig & { badgeClass: string }
> = {
  recup: {
    label: "Récupération",
    defaultColor: "#38BDF8",
    badgeClass: "bg-sky-500/20 text-sky-300 border-sky-500/30",
  },
  charge: {
    label: "Montée en charge",
    defaultColor: "#F97316",
    badgeClass: "bg-orange-500/20 text-orange-300 border-orange-500/30",
  },
  vitesse: {
    label: "Vitesse",
    defaultColor: "#EF4444", // Rouge
    badgeClass: "bg-red-500/20 text-red-300 border-red-500/30",
  },
  endurance: {
    label: "Endurance",
    defaultColor: "#22C55E", // Vert
    badgeClass: "bg-emerald-500/20 text-emerald-300 border-emerald-500/30",
  },
  specifique: {
    label: "Spécifique",
    defaultColor: "#A855F7",
    badgeClass: "bg-purple-500/20 text-purple-300 border-purple-500/30",
  },
  affutage: {
    label: "Affûtage",
    defaultColor: "#EC4899",
    badgeClass: "bg-pink-500/20 text-pink-300 border-pink-500/30",
  },
  custom: {
    label: "Personnalisé",
    defaultColor: "#CF9A61",
    badgeClass: "bg-stone-800 text-stone-200 border-stone-700",
  },
};

export const WEEK_COLOR_PALETTE: { label: string; hex: string }[] = [
  // Rouges & Roses
  { label: "Rouge vif", hex: "#EF4444" },
  { label: "Cramoisi", hex: "#DC2626" },
  { label: "Corail", hex: "#F87171" },
  { label: "Rose", hex: "#EC4899" },
  { label: "Magenta", hex: "#D946EF" },
  { label: "Rose pâle", hex: "#F472B6" },

  // Oranges & Jaunes / Dorés
  { label: "Orange", hex: "#F97316" },
  { label: "Ambre", hex: "#F59E0B" },
  { label: "Doré", hex: "#CF9A61" },
  { label: "Jaune", hex: "#EAB308" },
  { label: "Citron vert", hex: "#84CC16" },

  // Verts
  { label: "Vert", hex: "#22C55E" },
  { label: "Émeraude", hex: "#10B981" },
  { label: "Menthe", hex: "#34D399" },
  { label: "Sarcelle", hex: "#14B8A6" },

  // Bleus & Cyans
  { label: "Cyan", hex: "#38BDF8" },
  { label: "Bleu ciel", hex: "#0EA5E9" },
  { label: "Bleu", hex: "#3B82F6" },
  { label: "Bleu roi", hex: "#2563EB" },
  { label: "Indigo", hex: "#6366F1" },
  { label: "Violet", hex: "#A855F7" },

  // Neutres & Terres
  { label: "Taupe", hex: "#A8A29E" },
  { label: "Ardoise", hex: "#64748B" },
  { label: "Gris pierre", hex: "#78716C" },
];