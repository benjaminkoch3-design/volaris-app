// src/components/profile/PersonalBestsPageView.tsx

import React, { useState, useMemo, useEffect } from "react";
import { Race } from "../../types";
import { parseDistanceTextToMeters, getPerformanceScoreForRecord } from "../../utils/vdot";

interface PersonalBestsPageViewProps {
  races: Race[];
  onBack: () => void;
  onOpenRaceList?: () => void;
}

type DisciplineTab = "route" | "piste" | "trail" | "nature";
type RoadFormat = "5 km" | "10 km" | "Semi-Marathon" | "Marathon";
type TrackFormat = "400 m" | "800 m" | "1500 m" | "3000 m" | "5000 m" | "10000 m";
type DistanceFormat = RoadFormat | TrackFormat;

const DISCIPLINES: { key: DisciplineTab; label: string }[] = [
  { key: "route", label: "Routes" },
  { key: "piste", label: "Pistes" },
  { key: "trail", label: "Trail" },
  { key: "nature", label: "Course nature" },
];

const ROAD_FORMATS: { key: RoadFormat; label: string }[] = [
  { key: "5 km", label: "5 km" },
  { key: "10 km", label: "10 km" },
  { key: "Semi-Marathon", label: "Semi-Marathon" },
  { key: "Marathon", label: "Marathon" },
];

const TRACK_FORMATS: { key: TrackFormat; label: string }[] = [
  { key: "400 m", label: "400 m" },
  { key: "800 m", label: "800 m" },
  { key: "1500 m", label: "1500 m" },
  { key: "3000 m", label: "3000 m" },
  { key: "5000 m", label: "5000 m" },
  { key: "10000 m", label: "10000 m" },
];

const timeToSeconds = (timeStr: string): number => {
  if (!timeStr) return 0;
  const parts = timeStr.split(":").map(Number);
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
};

const formatSeconds = (totalSec: number): string => {
  if (!totalSec || totalSec <= 0) return "--:--";
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = Math.floor(totalSec % 60);
  const pad = (n: number) => n.toString().padStart(2, "0");
  return h > 0 ? `${pad(h)}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
};

const normalizeDistToken = (str: string): string => {
  return str.trim().toLowerCase().replace(/\s+/g, " ");
};

const matchesFormatForDiscipline = (
  race: Race,
  discipline: "route" | "piste",
  targetFormat: DistanceFormat
): boolean => {
  if (!race.distance) return false;
  const raceDisc = race.category || "route";
  if (raceDisc !== discipline) return false;

  const norm = normalizeDistToken(race.distance);

  if (discipline === "route") {
    if (targetFormat === "5 km") return norm === "5 km" || norm === "5000 m" || norm === "5k";
    if (targetFormat === "10 km") return norm === "10 km" || norm === "10000 m" || norm === "10k";
    if (targetFormat === "Semi-Marathon") return norm === "semi-marathon" || norm === "semi";
    if (targetFormat === "Marathon") return norm === "marathon";
    return false;
  }

  // Piste
  if (targetFormat === "400 m") return norm === "400 m" || norm === "400m";
  if (targetFormat === "800 m") return norm === "800 m" || norm === "800m";
  if (targetFormat === "1500 m") return norm === "1500 m" || norm === "1500m" || norm === "1 500 m";
  if (targetFormat === "3000 m") return norm === "3000 m" || norm === "3000m" || norm === "3 000 m";
  if (targetFormat === "5000 m") return norm === "5000 m" || norm === "5000m" || norm === "5 000 m" || norm === "5 km";
  if (targetFormat === "10000 m") return norm === "10000 m" || norm === "10000m" || norm === "10 000 m" || norm === "10 km";

  return false;
};

export const PersonalBestsPageView: React.FC<PersonalBestsPageViewProps> = ({
  races,
  onBack,
  onOpenRaceList,
}) => {
  const [selectedDiscipline, setSelectedDiscipline] = useState<DisciplineTab>("route");
  const [selectedRoadFormat, setSelectedRoadFormat] = useState<RoadFormat>("10 km");
  const [selectedTrackFormat, setSelectedTrackFormat] = useState<TrackFormat>("1500 m");

  useEffect(() => {
    if (selectedDiscipline === "route" && !selectedRoadFormat) {
      setSelectedRoadFormat("10 km");
    }
    if (selectedDiscipline === "piste" && !selectedTrackFormat) {
      setSelectedTrackFormat("1500 m");
    }
  }, [selectedDiscipline, selectedRoadFormat, selectedTrackFormat]);

  const activeFormatLabel: string =
    selectedDiscipline === "route" ? selectedRoadFormat : selectedTrackFormat;

  const statsByFormat = useMemo(() => {
    if (selectedDiscipline !== "route" && selectedDiscipline !== "piste") {
      return { absoluteBest: null, yearlyProgression: [] };
    }

    const validRaces = races.filter((r) => {
      const sec = timeToSeconds(r.time);
      return (
        matchesFormatForDiscipline(r, selectedDiscipline, activeFormatLabel as DistanceFormat) &&
        sec > 0 &&
        r.date
      );
    });

    if (validRaces.length === 0) {
      return { absoluteBest: null, yearlyProgression: [] };
    }

    // Regrouper par année en ne retenant que la meilleure course de l'année
    const byYearMap: Record<number, { bestRace: Race; seconds: number }> = {};

    validRaces.forEach((r) => {
      const year = new Date(r.date!).getFullYear();
      const sec = timeToSeconds(r.time);
      if (!byYearMap[year] || sec < byYearMap[year].seconds) {
        byYearMap[year] = { bestRace: r, seconds: sec };
      }
    });

    const yearlyProgression = Object.entries(byYearMap)
      .map(([year, data]) => ({
        year: parseInt(year, 10),
        race: data.bestRace,
        seconds: data.seconds,
      }))
      .sort((a, b) => a.year - b.year);

    // Record absolu (le temps le plus bas de toutes les courses)
    let absoluteBest = validRaces[0];
    let minSec = timeToSeconds(absoluteBest.time);

    validRaces.forEach((r) => {
      const s = timeToSeconds(r.time);
      if (s < minSec) {
        minSec = s;
        absoluteBest = r;
      }
    });

    return { absoluteBest, yearlyProgression };
  }, [races, selectedDiscipline, activeFormatLabel]);

  const { absoluteBest, yearlyProgression } = statsByFormat;

  // Calcul des coordonnées pour le graphe SVG
  const graphData = useMemo(() => {
    if (yearlyProgression.length < 2) return null;

    const times = yearlyProgression.map((d) => d.seconds);
    const minTime = Math.min(...times);
    const maxTime = Math.max(...times);
    const padding = (maxTime - minTime) * 0.15 || 60;
    const yMin = minTime - padding;
    const yMax = maxTime + padding;

    const width = 600;
    const height = 220;
    const margin = { top: 20, right: 30, bottom: 35, left: 55 };
    const innerWidth = width - margin.left - margin.right;
    const innerHeight = height - margin.top - margin.bottom;

    const points = yearlyProgression.map((d, idx) => {
      const x = margin.left + (idx / (yearlyProgression.length - 1)) * innerWidth;
      const y = margin.top + ((d.seconds - yMin) / (yMax - yMin)) * innerHeight;
      return { ...d, x, y };
    });

    const pathD = points.reduce((acc, p, i) => `${acc} ${i === 0 ? "M" : "L"} ${p.x} ${p.y}`, "");

    return { points, pathD, width, height, margin };
  }, [yearlyProgression]);

  const distMeters = absoluteBest ? parseDistanceTextToMeters(absoluteBest.distance) : 0;
  const bestScore =
    absoluteBest && distMeters > 0
      ? getPerformanceScoreForRecord(distMeters, absoluteBest.time)
      : null;

  const isComingSoonDiscipline =
    selectedDiscipline === "trail" || selectedDiscipline === "nature";

  return (
    <div className="space-y-6 w-full font-sans animate-fadeIn pb-12">
      {/* HEADER DE LA PAGE */}
      <div className="bg-stone-900/90 border border-stone-800 rounded-3xl p-5 md:p-6 shadow-xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="text-stone-300 hover:text-white text-xs font-bold bg-stone-950 hover:bg-stone-850 px-3.5 py-2 rounded-xl border border-stone-800 transition cursor-pointer shadow-sm flex items-center gap-1.5 shrink-0"
          >
            <svg className="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M19 12H5M12 19l-7-7 7-7" />
            </svg>
            <span>Retour Profil</span>
          </button>
          <div>
            <span className="text-[10px] font-black uppercase text-[#CF9A61] tracking-widest block">
              Historique des Records
            </span>
            <h2 className="text-xl md:text-2xl font-black uppercase tracking-tight text-stone-100 mt-0.5">
              Records Personnels & Évolution
            </h2>
          </div>
        </div>

        {onOpenRaceList && (
          <button
            type="button"
            onClick={onOpenRaceList}
            className="px-4 py-2 bg-stone-950 border border-stone-800 hover:border-stone-700 text-stone-300 text-xs font-bold uppercase rounded-xl transition cursor-pointer"
          >
            Voir tout le palmarès ➔
          </button>
        )}
      </div>

      {/* CASES DISCIPLINES : ROUTES, PISTES, TRAIL, COURSE NATURE */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {DISCIPLINES.map((disc) => {
          const isSelected = selectedDiscipline === disc.key;
          return (
            <button
              key={disc.key}
              type="button"
              onClick={() => setSelectedDiscipline(disc.key)}
              className={`py-2.5 px-3 rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer border flex items-center justify-center ${
                isSelected
                  ? "bg-stone-100 text-stone-950 border-stone-100 shadow-md"
                  : "bg-stone-950 text-stone-400 border-stone-800 hover:border-stone-700 hover:text-stone-200"
              }`}
            >
              <span>{disc.label}</span>
            </button>
          );
        })}
      </div>

      {/* SÉLECTEUR DE DISTANCE SELON DISCIPLINE */}
      {selectedDiscipline === "route" && (
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {ROAD_FORMATS.map((fmt) => {
            const isSelected = selectedRoadFormat === fmt.key;
            return (
              <button
                key={fmt.key}
                type="button"
                onClick={() => setSelectedRoadFormat(fmt.key)}
                className={`py-3 px-4 rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer border flex items-center justify-center gap-2 ${
                  isSelected
                    ? "bg-[#CF9A61] text-stone-950 border-[#CF9A61] shadow-lg"
                    : "bg-stone-900 text-stone-400 border-stone-800 hover:border-stone-700 hover:text-stone-200"
                }`}
              >
                <span>⚡</span>
                <span>{fmt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {selectedDiscipline === "piste" && (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-2">
          {TRACK_FORMATS.map((fmt) => {
            const isSelected = selectedTrackFormat === fmt.key;
            return (
              <button
                key={fmt.key}
                type="button"
                onClick={() => setSelectedTrackFormat(fmt.key)}
                className={`py-3 px-3 rounded-2xl text-xs font-black uppercase tracking-wider transition cursor-pointer border flex items-center justify-center gap-1.5 ${
                  isSelected
                    ? "bg-[#CF9A61] text-stone-950 border-[#CF9A61] shadow-lg"
                    : "bg-stone-900 text-stone-400 border-stone-800 hover:border-stone-700 hover:text-stone-200"
                }`}
              >
                <span>⚡</span>
                <span>{fmt.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* CONTENU PRINCIPAL */}
      {isComingSoonDiscipline ? (
        <div className="bg-stone-900 border border-stone-800 rounded-3xl p-8 text-center space-y-2 shadow-xl">
          <p className="text-xs font-black uppercase tracking-wider text-[#CF9A61]">
            {selectedDiscipline === "trail" ? "Trail" : "Course nature"}
          </p>
          <p className="text-xs text-stone-400">
            L'évolution dédiée pour cette discipline sera configurée à l'étape suivante.
          </p>
        </div>
      ) : !absoluteBest ? (
        <div className="bg-stone-900 border border-stone-800 rounded-3xl p-8 text-center space-y-3 shadow-xl">
          <div className="w-12 h-12 bg-[#CF9A61]/10 border border-[#CF9A61]/30 rounded-2xl flex items-center justify-center mx-auto text-[#CF9A61] text-xl">
            ⏱️
          </div>
          <p className="text-xs text-stone-400">
            Aucune course enregistrée sur <strong>{activeFormatLabel}</strong> (
            {selectedDiscipline === "route" ? "Route" : "Piste"}).
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* CARTE DU RECORD ABSOLU AVEC ORIGINE DE LA COURSE */}
          <div className="p-6 rounded-3xl border border-stone-800 bg-gradient-to-br from-stone-900 via-stone-900 to-stone-950 shadow-xl space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-stone-800 pb-3">
              <div>
                <span className="text-[10px] font-black uppercase text-[#CF9A61] tracking-widest block">
                  Meilleure marque absolue • {activeFormatLabel}
                </span>
                <div className="text-3xl md:text-4xl font-black text-stone-100 font-mono tracking-tight mt-1">
                  ⏱️ {absoluteBest.time}
                </div>
              </div>

              {bestScore && (
                <div className="flex items-center gap-2 font-mono text-xs">
                  <span className="bg-stone-950 px-3 py-1.5 rounded-xl border border-stone-800 text-stone-300">
                    VDOT <strong className="text-stone-100">{bestScore.vdot}</strong>
                  </span>
                  <span className="bg-[#B34D4D]/20 text-[#B34D4D] px-3 py-1.5 rounded-xl border border-[#B34D4D]/40 font-bold">
                    Score : {bestScore.runningScore}
                  </span>
                </div>
              )}
            </div>

            {/* DÉTAIL DE LA COURSE D'ORIGINE */}
            <div className="bg-stone-950/70 p-4 rounded-2xl border border-stone-800/80 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <span className="text-[9px] font-bold text-stone-500 uppercase tracking-wider block">
                  Course d'origine
                </span>
                <h4 className="text-base font-black text-stone-100 uppercase tracking-tight mt-0.5">
                  {absoluteBest.name}
                </h4>
                <div className="text-xs text-stone-400 font-mono mt-0.5">
                  Le {absoluteBest.date} •{" "}
                  {absoluteBest.category === "piste" ? "Piste" : "Route"}
                </div>
              </div>

              {absoluteBest.rank && (
                <div className="bg-amber-400/10 border border-amber-400/40 text-amber-300 px-3 py-1.5 rounded-xl text-xs font-black uppercase flex items-center gap-1.5 shrink-0">
                  <span>🏁</span>
                  <span>{absoluteBest.rank}</span>
                </div>
              )}
            </div>
          </div>

          {/* GRAPHIQUE D'ÉVOLUTION ANNUELLE */}
          <div className="bg-stone-900/80 border border-stone-800 rounded-3xl p-5 md:p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-sm font-black uppercase text-stone-100 tracking-wider">
                  📈 Évolution du Record par Année
                </h3>
                <p className="text-[10.5px] text-stone-400 mt-0.5">
                  Meilleure course retenue pour chaque année civile
                </p>
              </div>
              <span className="text-[10px] font-mono text-stone-500">
                {yearlyProgression.length} année(s) comparée(s)
              </span>
            </div>

            {graphData ? (
              <div className="w-full overflow-x-auto custom-scrollbar">
                <svg
                  viewBox={`0 0 ${graphData.width} ${graphData.height}`}
                  className="w-full h-56 select-none"
                >
                  <path
                    d={graphData.pathD}
                    fill="none"
                    stroke="#CF9A61"
                    strokeWidth="3.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />

                  {graphData.points.map((p) => (
                    <g key={p.year}>
                      <line
                        x1={p.x}
                        y1={p.y}
                        x2={p.x}
                        y2={graphData.height - graphData.margin.bottom}
                        stroke="#292524"
                        strokeDasharray="3 3"
                        strokeWidth="1"
                      />

                      <circle
                        cx={p.x}
                        cy={p.y}
                        r="6"
                        fill="#CF9A61"
                        stroke="#0c0a09"
                        strokeWidth="3"
                      />

                      <text
                        x={p.x}
                        y={p.y - 12}
                        textAnchor="middle"
                        fill="#f5f5f4"
                        fontSize="11"
                        fontFamily="monospace"
                        fontWeight="bold"
                      >
                        {formatSeconds(p.seconds)}
                      </text>

                      <text
                        x={p.x}
                        y={graphData.height - 12}
                        textAnchor="middle"
                        fill="#a8a29e"
                        fontSize="11"
                        fontWeight="bold"
                      >
                        {p.year}
                      </text>
                    </g>
                  ))}
                </svg>
              </div>
            ) : (
              <div className="py-6 text-center text-xs text-stone-500 italic bg-stone-950/50 rounded-2xl border border-stone-800">
                Il faut au moins 2 années différentes de courses sur {activeFormatLabel} pour tracer le graphique d'évolution.
              </div>
            )}
          </div>

          {/* HISTORIQUE DÉTAILLÉ ANNÉE PAR ANNÉE */}
          <div className="space-y-3">
            <h3 className="text-sm font-black uppercase text-stone-200 tracking-wider px-1">
              Détail Année par Année
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {yearlyProgression.map((item, idx) => {
                const prev = idx > 0 ? yearlyProgression[idx - 1] : null;
                const diffSec = prev ? prev.seconds - item.seconds : 0;

                return (
                  <div
                    key={item.year}
                    className="p-4 rounded-2xl border border-stone-800 bg-stone-900/60 shadow-md space-y-2 flex flex-col justify-between"
                  >
                    <div className="flex justify-between items-start gap-2">
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-black text-[#CF9A61] font-mono">
                            {item.year}
                          </span>
                          <span className="text-[11px] font-bold text-stone-200 uppercase truncate max-w-[200px]">
                            {item.race.name}
                          </span>
                        </div>
                        <span className="text-[10px] text-stone-500 font-mono block mt-0.5">
                          {item.race.date}
                        </span>
                      </div>

                      <div className="text-right shrink-0">
                        <span className="text-sm font-black text-stone-100 font-mono block">
                          {item.race.time}
                        </span>
                        {prev && diffSec !== 0 && (
                          <span
                            className={`text-[9.5px] font-bold font-mono ${
                              diffSec > 0 ? "text-[#4DB380]" : "text-[#B34D4D]"
                            }`}
                          >
                            {diffSec > 0 ? `- ${formatSeconds(diffSec)}` : `+ ${formatSeconds(Math.abs(diffSec))}`}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};