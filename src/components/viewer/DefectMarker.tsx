"use client";

import { MeasurementBadge } from "./MeasurementBadge";
import { InspectionFeature, getZoneMetadata } from "@/lib/dtm-features";

interface DefectMarkerProps {
  position: [number, number, number];
  ruleId: string;
  ruleName: string;
  isSelected: boolean;
  onClick: () => void;
}

export function DefectMarker({ position, ruleId, ruleName, isSelected, onClick }: DefectMarkerProps) {
  const meta = getZoneMetadata(ruleName, ruleId);
  const feature: InspectionFeature = {
    id: `defect-${ruleId}`,
    ruleId,
    ruleName,
    featureName: meta.shortName,
    conciseLabel: `[${meta.shortName}: Defect ❌]`,
    zone: meta.zone,
    status: "FAIL",
    measuredValue: 0,
    threshold: 0,
    unit: "mm",
    severity: "HIGH",
    description: `Defect identified on ${ruleName}`,
    position,
    isDefect: true,
  };

  return (
    <MeasurementBadge
      feature={feature}
      isSelected={isSelected}
      onSelect={() => onClick()}
    />
  );
}

export { MeasurementBadge };
