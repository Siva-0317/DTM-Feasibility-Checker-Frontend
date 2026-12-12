import { DTMRuleResult } from "./types";

export interface InspectionFeature {
  id: string;
  ruleId: string;
  ruleName: string;
  featureName: string;
  conciseLabel: string;
  zone: string;
  status: "PASS" | "FAIL" | "WARN";
  measuredValue: number;
  threshold: number;
  unit: string;
  severity: string;
  description: string;
  position: [number, number, number];
  normal?: [number, number, number];
  isHole?: boolean;
  isDefect: boolean;
}

interface ZoneMetadata {
  zone: string;
  shortName: string;
  isDiameter: boolean;
  nominalPos: [number, number, number];
}

/**
 * Intelligent mapping of Stellantis BIW door rules to automotive CAD zones and nominal positions
 */
export function getZoneMetadata(ruleName: string, ruleId: string): ZoneMetadata {
  const lowerName = ruleName.toLowerCase();
  const idStr = String(ruleId);

  if (lowerName.includes("x position") || lowerName.includes("upper drainage") || idStr === "5") {
    return {
      zone: "Bottom Rear Sill (Section A)",
      shortName: "X Position",
      isDiameter: false,
      nominalPos: [350, -340, 15],
    };
  }

  if (lowerName.includes("50mm") || lowerName.includes("corner-to-first") || idStr === "4") {
    return {
      zone: "Bottom Front Sill (50mm Max)",
      shortName: "50mm Max",
      isDiameter: false,
      nominalPos: [-450, -340, 15],
    };
  }

  if (lowerName.includes("drain") || lowerName.includes("hole") || idStr === "2" || idStr === "3") {
    return {
      zone: "Bottom Inner Panel Sill (Drain Area)",
      shortName: "Drain Hole",
      isDiameter: false,
      nominalPos: [-120, -360, 10],
    };
  }

  if (lowerName.includes("fillet") || lowerName.includes("radius") || lowerName.includes("corner") || idStr === "6" || idStr === "7") {
    return {
      zone: lowerName.includes("rear") ? "Bottom Rear Hem Corner" : "Bottom Front Hem Corner",
      shortName: "Corner Fillet",
      isDiameter: false,
      nominalPos: [320, 260, 15],
    };
  }

  if (lowerName.includes("interface") || lowerName.includes("hem") || lowerName.includes("flange") || idStr === "1" || idStr === "8" || idStr === "9" || idStr === "10") {
    return {
      zone: "Outer/Inner Perimeter Hem Coating",
      shortName: "Hem Flange",
      isDiameter: false,
      nominalPos: [-350, -220, 15],
    };
  }

  // Fallback
  const firstWord = ruleName.split(" ")[0] || "Feature";
  return {
    zone: "Door Panel Zone",
    shortName: firstWord,
    isDiameter: false,
    nominalPos: [-50, -50, 15],
  };
}

/**
 * Extracts and generates rich InspectionFeature items from DTM Rule results.
 * Prioritizes rich inspection_points from backend when available.
 */
export function extractInspectionFeatures(rules?: DTMRuleResult[]): InspectionFeature[] {
  if (!rules || !Array.isArray(rules)) return [];

  const features: InspectionFeature[] = [];

  rules.forEach((rule) => {
    // 1. If backend provided inspection_points with exact localized spots and labels, prioritize them!
    if (rule.inspection_points && rule.inspection_points.length > 0) {
      rule.inspection_points.forEach((ip, idx) => {
        const lowerFeat = (ip.feature_name || "").toLowerCase();
        const isHole =
          (lowerFeat.includes("drain hole") || lowerFeat.includes("mount hole") || lowerFeat.includes("access opening")) &&
          !lowerFeat.includes("missing");
        features.push({
          id: `feat-${rule.rule_id}-${idx}`,
          ruleId: String(rule.rule_id),
          ruleName: rule.rule_name,
          featureName: ip.feature_name,
          conciseLabel: `[${ip.label}]`,
          zone: ip.zone,
          status: ip.status,
          measuredValue: ip.measured_value ?? (rule.measured_value != null ? Number(rule.measured_value) : 0),
          threshold: ip.threshold ?? (rule.threshold != null ? Number(rule.threshold) : 0),
          unit: ip.unit || rule.unit || "mm",
          severity: rule.severity || "LOW",
          description: rule.description || "",
          position: ip.location,
          normal: ip.normal,
          isHole,
          isDefect: ip.status === "FAIL" || ip.status === "WARN",
        });
      });
      return;
    }

    // 2. Legacy fallback
    const meta = getZoneMetadata(rule.rule_name, String(rule.rule_id));
    const statusIcon = rule.status === "PASS" ? "✔" : rule.status === "WARN" ? "⚠️" : "❌";
    const valueNum = rule.measured_value != null ? Number(rule.measured_value) : 0;
    const valueStr = meta.isDiameter ? `Ø ${valueNum.toFixed(1)}${rule.unit}` : `${valueNum.toFixed(1)}${rule.unit}`;

    const coordinates = rule.defect_coordinates && rule.defect_coordinates.length > 0 
      ? rule.defect_coordinates 
      : [meta.nominalPos];

    coordinates.forEach((pos, idx) => {
      const isMulti = coordinates.length > 1;
      const featureSubName = isMulti ? `${meta.shortName} #${idx + 1}` : meta.shortName;
      const conciseLabel = `[${featureSubName}: ${valueStr} ${statusIcon}]`;

      features.push({
        id: `feat-${rule.rule_id}-${idx}`,
        ruleId: String(rule.rule_id),
        ruleName: rule.rule_name,
        featureName: featureSubName,
        conciseLabel,
        zone: meta.zone,
        status: rule.status,
        measuredValue: valueNum,
        threshold: rule.threshold != null ? Number(rule.threshold) : 0,
        unit: rule.unit || "mm",
        severity: rule.severity || "LOW",
        description: rule.description || "",
        position: pos,
        isDefect: rule.status === "FAIL" || rule.status === "WARN",
      });
    });
  });

  return features;
}
