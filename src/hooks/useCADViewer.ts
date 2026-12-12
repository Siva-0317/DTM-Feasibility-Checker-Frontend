import { useCallback, useState } from "react";
import { DTMRuleResult } from "../lib/types";
import { InspectionFeature, extractInspectionFeatures } from "../lib/dtm-features";

export interface DefectCoordinate {
  position: [number, number, number];
  ruleId: string;
  ruleName: string;
}

export function useCADViewer() {
  const [modelUrl, setModelUrl] = useState<string | null>(null);
  const [defectCoordinates, setDefectCoordinates] = useState<DefectCoordinate[]>([]);
  const [features, setFeatures] = useState<InspectionFeature[]>([]);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<"defects" | "all">("defects");
  const [selectedDefect, setSelectedDefect] = useState<number | null>(null);
  const [isModelLoaded, setIsModelLoaded] = useState<boolean>(false);

  const setModel = useCallback((url: string) => {
    setModelUrl(url);
    setIsModelLoaded(false);
    setDefectCoordinates([]);
    setFeatures([]);
    setSelectedDefect(null);
    setSelectedRuleId(null);
  }, []);

  const setDefects = useCallback((rules?: DTMRuleResult[]) => {
    if (!rules || !Array.isArray(rules)) {
      setDefectCoordinates([]);
      setFeatures([]);
      return;
    }

    const extractedFeatures = extractInspectionFeatures(rules);
    setFeatures(extractedFeatures);

    const legacyCoords: DefectCoordinate[] = [];
    extractedFeatures
      .filter((f) => f.isDefect)
      .forEach((f) => {
        legacyCoords.push({
          position: f.position,
          ruleId: f.ruleId,
          ruleName: f.ruleName,
        });
      });

    setDefectCoordinates(legacyCoords);
  }, []);

  const selectDefect = useCallback(
    (index: number) => {
      if (index >= 0 && index < defectCoordinates.length) {
        setSelectedDefect(index);
        setSelectedRuleId(defectCoordinates[index].ruleId);
      } else {
        setSelectedDefect(null);
      }
    },
    [defectCoordinates]
  );

  const clearViewer = useCallback(() => {
    setModelUrl(null);
    setDefectCoordinates([]);
    setFeatures([]);
    setSelectedDefect(null);
    setSelectedRuleId(null);
    setIsModelLoaded(false);
  }, []);

  return {
    modelUrl,
    defectCoordinates,
    features,
    selectedRuleId,
    setSelectedRuleId,
    filterMode,
    setFilterMode,
    selectedDefect,
    isModelLoaded,
    setIsModelLoaded,
    setModel,
    setDefects,
    selectDefect,
    clearViewer,
  };
}
