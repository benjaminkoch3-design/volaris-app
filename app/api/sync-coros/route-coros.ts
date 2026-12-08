// @ts-nocheck
// app/api/sync-coros/route.ts
import { NextResponse } from "next/server";
import crypto from "crypto";
import { getZoneMinMax } from "../../../utils/calculations";

const md5Hash = (str: string) => {
  return crypto.createHash("md5").update(str).digest("hex").toLowerCase();
};

// Mode COROS : 1 = Temps (sec), 2 = Distance (m), 6 = Manuel / Lap
const parseDurationOrDist = (
  val: string,
  endCondition?: string
): { mode: number; value: number } => {
  if (
    endCondition === "lap_button" ||
    (val && val.toLowerCase().includes("lap")) ||
    (val && val.toLowerCase().includes("bip"))
  ) {
    return { mode: 6, value: 0 };
  }

  const clean = (val || "").toLowerCase().trim();

  if (clean.includes("km") || (clean.endsWith("k") && !clean.includes("min"))) {
    const km = parseFloat(clean.replace(",", ".")) || 0;
    return { mode: 2, value: Math.round(km * 1000) };
  }

  if (clean.includes("m") && !clean.includes("min")) {
    const m = parseFloat(clean.replace(",", ".")) || 0;
    return { mode: 2, value: Math.round(m) };
  }

  if (clean.includes("h")) {
    const parts = clean.split("h");
    const hours = parseFloat(parts[0]) || 0;
    const mins = parseFloat(parts[1]) || 0;
    return { mode: 1, value: Math.round(hours * 3600 + mins * 60) };
  }

  if (clean.includes("min") || clean.includes("'")) {
    const mins = parseFloat(clean.replace("'", ".")) || 0;
    return { mode: 1, value: Math.round(mins * 60) };
  }

  if (clean.includes("s") && !clean.includes("min")) {
    const sec = parseFloat(clean) || 0;
    return { mode: 1, value: Math.round(sec) };
  }

  const rawNum = parseFloat(clean) || 0;
  if (rawNum >= 100) {
    return { mode: 2, value: Math.round(rawNum) };
  }
  return { mode: 1, value: Math.round((rawNum || 5) * 60) };
};

const formatSecToPace = (secPerKm: number): string => {
  const safeSec = Math.max(30, Math.round(secPerKm));
  const mins = Math.floor(safeSec / 60);
  const secs = safeSec % 60;
  return `${mins}:${secs < 10 ? "0" : ""}${secs}`;
};

const parsePaceToSec = (paceStr?: string): number | null => {
  if (!paceStr) return null;
  const match = paceStr.toString().match(/(\d{1,2})[':](\d{2})/);
  if (!match) return null;
  return parseInt(match[1], 10) * 60 + parseInt(match[2], 10);
};

const extractPaceRangeCoros = (
  step: any,
  vma: number,
  vmaTemplates: any[]
): { paceMinStr: string; paceMaxStr: string; minSpeedMs: number; maxSpeedMs: number } | null => {
  let fastSec: number | null = null;
  let slowSec: number | null = null;

  const explicitFast = step.paceMin || step.targetPaceMin || step.minPace;
  const explicitSlow = step.paceMax || step.targetPaceMax || step.maxPace;

  if (explicitFast && explicitSlow) {
    const s1 = parsePaceToSec(explicitFast);
    const s2 = parsePaceToSec(explicitSlow);
    if (s1 && s2) {
      fastSec = Math.min(s1, s2);
      slowSec = Math.max(s1, s2);
    }
  } else if (explicitFast || explicitSlow) {
    const single = parsePaceToSec(explicitFast || explicitSlow);
    if (single && single >= 120 && single <= 1200) {
      fastSec = Math.max(60, single - 5);
      slowSec = single + 5;
    }
  }

  if ((!fastSec || !slowSec) && step.goalType === "vma_zone" && vma > 0) {
    let minPct: number | undefined;
    let maxPct: number | undefined;

    if (vmaTemplates && vmaTemplates.length > 0 && (step.targetZoneId || step.targetZoneName)) {
      const defaultTemplate =
        vmaTemplates.find((t: any) => t.isDefault || t.is_default) || vmaTemplates[0];
      const zone = defaultTemplate?.zones?.find(
        (z: any, zIdx: number) =>
          (step.targetZoneId &&
            (String(z.id) === String(step.targetZoneId) ||
              String(z.name) === String(step.targetZoneId) ||
              String(zIdx) === String(step.targetZoneId))) ||
          (step.targetZoneName && String(z.name) === String(step.targetZoneName))
      );

      if (zone) {
        const range = getZoneMinMax(zone);
        minPct = range.min;
        maxPct = range.max;
      }
    }

    if (minPct === undefined || maxPct === undefined) {
      const rawMin = step.minPercent ?? step.minVmaPercent;
      const rawMax = step.maxPercent ?? step.maxVmaPercent;
      if (rawMin !== undefined && rawMax !== undefined) {
        minPct = parseFloat(String(rawMin));
        maxPct = parseFloat(String(rawMax));
      }
    }

    if (
      minPct !== undefined &&
      maxPct !== undefined &&
      !Number.isNaN(minPct) &&
      !Number.isNaN(maxPct) &&
      minPct > 0 &&
      maxPct > 0
    ) {
      const speedMinKmh = (vma * Math.min(minPct, maxPct)) / 100;
      const speedMaxKmh = (vma * Math.max(minPct, maxPct)) / 100;

      if (speedMinKmh > 0 && speedMaxKmh > 0) {
        slowSec = Math.round(3600 / speedMinKmh);
        fastSec = Math.round(3600 / speedMaxKmh);
      }
    }
  }

  if (!fastSec || !slowSec) return null;

  return {
    paceMinStr: formatSecToPace(fastSec),
    paceMaxStr: formatSecToPace(slowSec),
    minSpeedMs: Number((1000 / slowSec).toFixed(3)),
    maxSpeedMs: Number((1000 / fastSec).toFixed(3)),
  };
};

const extractHrRangeCoros = (
  step: any,
  hrTemplates: any[],
  fcRest: number,
  fcMax: number
): { minBpm: number; maxBpm: number } | null => {
  if (step.goalType !== "hr_zone" || !fcMax || fcMax <= 0) return null;

  let minPercent: number | undefined;
  let maxPercent: number | undefined;

  if (hrTemplates && hrTemplates.length > 0 && (step.targetZoneId || step.targetZoneName)) {
    const defaultTemplate =
      hrTemplates.find((t: any) => t.isDefault || t.is_default) || hrTemplates[0];
    const zone = defaultTemplate?.zones?.find(
      (z: any, zIdx: number) =>
        (step.targetZoneId &&
          (String(z.id) === String(step.targetZoneId) ||
            String(z.name) === String(step.targetZoneId) ||
            String(zIdx) === String(step.targetZoneId))) ||
        (step.targetZoneName && String(z.name) === String(step.targetZoneName))
    );
    if (zone) {
      const range = getZoneMinMax(zone);
      minPercent = range.min;
      maxPercent = range.max;
    }
  }

  if (minPercent === undefined || maxPercent === undefined) {
    const rawMin = step.minPercent ?? step.fcMinPercent;
    const rawMax = step.maxPercent ?? step.fcMaxPercent;
    if (rawMin !== undefined && rawMax !== undefined) {
      minPercent = parseFloat(String(rawMin));
      maxPercent = parseFloat(String(rawMax));
    }
  }

  if (
    minPercent === undefined ||
    maxPercent === undefined ||
    Number.isNaN(minPercent) ||
    Number.isNaN(maxPercent)
  ) {
    return null;
  }

  let minBpm: number;
  let maxBpm: number;

  if (fcRest > 0 && fcMax > fcRest) {
    const reserve = fcMax - fcRest;
    minBpm = Math.round(fcRest + reserve * (minPercent / 100));
    maxBpm = Math.round(fcRest + reserve * (maxPercent / 100));
  } else {
    minBpm = Math.round((minPercent / 100) * fcMax);
    maxBpm = Math.round((maxPercent / 100) * fcMax);
  }

  return {
    minBpm: Math.min(minBpm, maxBpm),
    maxBpm: Math.max(minBpm, maxBpm),
  };
};

const getCorosStepType = (type: string) => {
  switch (type) {
    case "echauffement":
      return 1;
    case "recup":
    case "recup_marche":
      return 3;
    case "retour_calme":
      return 4;
    default:
      return 2;
  }
};

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const {
      email,
      password,
      workout,
      testOnly,
      athleteVma,
      athleteFcRest,
      athleteFcMax,
      vmaTemplates,
      hrTemplates,
    } = body || {};

    if (!email || !password) {
      return NextResponse.json(
        { error: "Identifiants COROS manquants." },
        { status: 400 }
      );
    }

    const pwdMd5 = md5Hash(password);

    const baseHeaders = {
      "Content-Type": "application/json",
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 COROS/3.4.0",
      Accept: "application/json, text/plain, */*",
      origin: "https://training.coros.com",
      referer: "https://training.coros.com/",
    };

    const loginPayload = JSON.stringify({
      account: email,
      accountType: 2,
      pwd: pwdMd5,
    });

    const candidateHosts = [
      "https://teameuapi.coros.com",
      "https://teamapi.coros.com",
    ];

    let token = null;
    let userId = null;
    let successfulHost = candidateHosts[0];
    let lastError = null;

    // 1. Authentification
    for (const host of candidateHosts) {
      try {
        const res = await fetch(`${host}/account/login`, {
          method: "POST",
          headers: baseHeaders,
          body: loginPayload,
        });
        const data = await res.json();
        if (
          (data?.result === "0000" || data?.code === "0000") &&
          (data?.data?.accessToken || data?.data?.token)
        ) {
          token = data.data.accessToken || data.data.token;
          userId = data.data.userId || data.data.id || data.data.account;
          successfulHost = host;
          break;
        } else if (data?.message) {
          lastError = data.message;
        }
      } catch (e) {
        // Essai sur le host suivant
      }
    }

    if (!token) {
      return NextResponse.json(
        { error: lastError || "Identifiants COROS invalides ou rejetés." },
        { status: 401 }
      );
    }

    if (testOnly || workout?.title === "Test Connexion") {
      return NextResponse.json({ success: true, message: "Connexion COROS validée !" });
    }

    if (!workout) {
      return NextResponse.json({ error: "Aucune séance fournie." }, { status: 400 });
    }

    const numericVma =
      typeof athleteVma === "string"
        ? parseFloat(athleteVma.replace(",", ".")) || 0
        : Number(athleteVma || 0);
    const numericFcRest =
      typeof athleteFcRest === "string"
        ? parseFloat(athleteFcRest.replace(",", ".")) || 0
        : Number(athleteFcRest || 0);
    const numericFcMax =
      typeof athleteFcMax === "string"
        ? parseFloat(athleteFcMax.replace(",", ".")) || 0
        : Number(athleteFcMax || 0);

    const workoutTitle = (workout.title || workout.sessionName || "Séance").substring(0, 30);
    const workoutStepList: any[] = [];

    const buildCorosStep = (step: any) => {
      const parsed = parseDurationOrDist(step.durationOrDist || "", step.endCondition);
      let intensityType = 0;
      let intensityMin = 0;
      let intensityMax = 0;
      const notes: string[] = [];

      if (step.description || step.title) {
        notes.push(step.description || step.title);
      }

      if (step.goalType === "rpe") {
        // RPE uniquement en commentaire : pas de cible d'allure ou de FC
        if (step.targetRpe) {
          notes.push(`RPE cible : ${step.targetRpe}/10`);
        }
      } else if (step.goalType === "hr_zone") {
        const hrRange = extractHrRangeCoros(step, hrTemplates || [], numericFcRest, numericFcMax);
        if (hrRange) {
          intensityType = 1;
          intensityMin = hrRange.minBpm;
          intensityMax = hrRange.maxBpm;
          notes.push(`FC : ${hrRange.minBpm} - ${hrRange.maxBpm} bpm`);
        }
      } else {
        const paceRange = extractPaceRangeCoros(step, numericVma, vmaTemplates || []);
        if (paceRange) {
          intensityType = 2;
          intensityMin = paceRange.minSpeedMs;
          intensityMax = paceRange.maxSpeedMs;
          notes.push(`Allure : ${paceRange.paceMaxStr} - ${paceRange.paceMinStr} /km`);
        } else {
          const fallbackPace = step.paceMin || step.goalValue || step.targetPace || "";
          if (fallbackPace) {
            notes.push(`Allure : ${fallbackPace}`);
          }
        }
      }

      if (step.targetRpe && !notes.join(" ").includes("RPE")) {
        notes.push(`RPE : ${step.targetRpe}/10`);
      }

      return {
        stepType: getCorosStepType(step.type),
        mode: parsed.mode,
        targetValue: parsed.value,
        intensityType,
        intensityMin,
        intensityMax,
        note: notes.join(" - "),
      };
    };

    if (workout.steps && workout.steps.length > 0) {
      workout.steps.forEach((step: any) => {
        if (step.type === "repeat" && step.nestedSteps && step.nestedSteps.length > 0) {
          const reps = parseInt(step.reps || "1", 10) || 1;
          workoutStepList.push({
            stepType: 5,
            repeatCount: reps,
            subStepList: step.nestedSteps.map(buildCorosStep),
          });
        } else {
          workoutStepList.push(buildCorosStep(step));
        }
      });
    } else {
      workoutStepList.push(
        buildCorosStep({
          type: "corps",
          durationOrDist: `${workout.km || 8}km`,
        })
      );
    }

    const authHeaders = {
      ...baseHeaders,
      accesstoken: token,
      accessToken: token,
    };

    const workoutCore = {
      name: workoutTitle,
      sportType: 1,
      workoutType: 1,
      workoutStepList: workoutStepList,
      description: workout.description || "",
      userId: userId ? Number(userId) : undefined,
    };

    const endpointsToTry = [
      {
        url: `${successfulHost}/workout/save`,
        body: workoutCore,
      },
      {
        url: `${successfulHost}/training/save`,
        body: workoutCore,
      },
      {
        url: `${successfulHost}/workout/save`,
        body: { workout: workoutCore },
      },
    ];

    let saveSuccess = false;
    let errorDetails: string[] = [];

    for (const req of endpointsToTry) {
      try {
        const res = await fetch(req.url, {
          method: "POST",
          headers: authHeaders,
          body: JSON.stringify(req.body),
        });

        const status = res.status;
        if (status === 404) continue;

        const text = await res.text();
        let data: any = {};
        try {
          data = JSON.parse(text);
        } catch {
          // Format non JSON
        }

        const isOk =
          status === 200 &&
          (data?.result === "0000" ||
            data?.code === "0000" ||
            data?.message === "OK" ||
            data?.message === "success" ||
            Boolean(data?.data?.workoutId) ||
            Boolean(data?.data?.id) ||
            (data?.data && typeof data?.data !== "object"));

        if (isOk) {
          saveSuccess = true;
          break;
        } else {
          const detail = data?.message || data?.result || data?.code || text.slice(0, 100);
          errorDetails.push(`[${req.url.split("/").pop()} - HTTP ${status}] : ${detail}`);
        }
      } catch (err: any) {
        errorDetails.push(`Erreur réseau : ${err.message}`);
      }
    }

    if (!saveSuccess) {
      throw new Error(errorDetails.join(" | ") || "Rejet de la séance par COROS.");
    }

    return NextResponse.json({
      success: true,
      message: `Séance « ${workoutTitle} » ajoutée à votre bibliothèque d'entraînements COROS !`,
    });
  } catch (error: any) {
    console.error("COROS Sync Error:", error);
    return NextResponse.json(
      { error: error?.message || "Erreur lors de la synchronisation COROS." },
      { status: 400 }
    );
  }
}