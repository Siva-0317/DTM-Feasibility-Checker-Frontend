"use client";

import { useRef, useState, useEffect, useMemo, Suspense, useCallback } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { TrackballControls, useGLTF, Html } from "@react-three/drei";
import * as THREE from "three";
import type { TrackballControls as TrackballControlsImpl } from "three-stdlib";
import { Loader2, X, ChevronLeft, ChevronRight, MapPin, Gauge, CheckCircle2, XCircle, AlertTriangle } from "lucide-react";
import { MeasurementBadge } from "./MeasurementBadge";
import { ViewerControls } from "./ViewerControls";
import { motion } from "framer-motion";
import { DTMRuleResult } from "@/lib/types";
import { InspectionFeature, extractInspectionFeatures } from "@/lib/dtm-features";
import { cn } from "@/lib/utils";

interface CADViewerProps {
  glbUrl: string | null;
  rules?: DTMRuleResult[];
  defects?: { position: [number, number, number]; ruleId: string; ruleName: string }[];
  onModelLoaded?: () => void;
  focusTarget: [number, number, number] | null;
  selectedRuleId?: string | null;
  onSelectRule?: (ruleId: string | null) => void;
  filterMode?: "defects" | "all";
  onFilterModeChange?: (mode: "defects" | "all") => void;
}

function CADLoader() {
  return (
    <Html center>
      <div className="flex flex-col items-center gap-3 text-zinc-400 bg-zinc-950/90 p-5 rounded-xl border border-zinc-800 backdrop-blur-md shadow-2xl">
        <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
        <span className="text-sm font-medium tracking-wide text-zinc-200">Loading CAD Geometry...</span>
      </div>
    </Html>
  );
}

function DoorProxyMesh({ isWireframe }: { isWireframe: boolean }) {
  const bodyMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: "#64748b",
    metalness: 0.65,
    roughness: 0.35,
    wireframe: isWireframe,
  }), [isWireframe]);

  const glassMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: "#090d16",
    metalness: 0.9,
    roughness: 0.1,
    transparent: true,
    opacity: 0.65,
  }), []);

  return (
    <group>
      {/* Lower Main Door Panel */}
      <mesh position={[0, -140, 0]} material={bodyMaterial} castShadow receiveShadow>
        <boxGeometry args={[1100, 480, 45]} />
      </mesh>
      
      {/* Upper Window Frame / Sash */}
      <mesh position={[80, 220, -5]} material={bodyMaterial} castShadow receiveShadow>
        <boxGeometry args={[840, 280, 35]} />
      </mesh>
      
      {/* Window Glass Insert */}
      <mesh position={[80, 220, -2]} material={glassMaterial}>
        <boxGeometry args={[760, 220, 15]} />
      </mesh>
      
      {/* Front Pillar / Hinge Flange column */}
      <mesh position={[-520, 20, 10]} material={bodyMaterial} castShadow>
        <boxGeometry args={[60, 740, 55]} />
      </mesh>
      
      {/* Rear Pillar / Latch Face column */}
      <mesh position={[520, -80, 5]} material={bodyMaterial} castShadow>
        <boxGeometry args={[50, 560, 45]} />
      </mesh>

      {/* Internal Side Impact Beam */}
      <mesh position={[0, -110, 26]} rotation={[0, 0, -0.06]}>
        <cylinderGeometry args={[14, 14, 1020, 16]} />
        <meshStandardMaterial color="#334155" metalness={0.8} roughness={0.25} />
      </mesh>
    </group>
  );
}

export type SegmentMode = "all" | "hem_flange" | "drain_holes" | "corners" | "front_corner" | "rear_corner" | "xray";

function ruleIdToSegment(ruleId: string | number | null | undefined): SegmentMode {
  if (ruleId == null) return "all";
  const s = String(ruleId);
  if (s === "1" || s === "8" || s === "9" || s === "10") return "hem_flange";
  if (s === "2" || s === "3" || s === "4" || s === "5") return "drain_holes";
  if (s === "6") return "front_corner";
  if (s === "7") return "rear_corner";
  return "all";
}

function DoorModel({ 
  url, 
  onLoaded, 
  isWireframe,
  activeSegment = "all",
  highlightColor = "#0ea5e9",
  onBBoxComputed,
}: { 
  url: string; 
  onLoaded?: () => void; 
  isWireframe: boolean;
  activeSegment?: SegmentMode;
  highlightColor?: string;
  onBBoxComputed?: (center: THREE.Vector3, size: THREE.Vector3) => void;
}) {
  const { scene } = useGLTF(url);
  const meshRef = useRef<THREE.Group>(null);
  
  const baseMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: "#8899aa",
    metalness: 0.65,
    roughness: 0.35,
    wireframe: isWireframe,
    side: THREE.DoubleSide
  }), [isWireframe]);

  const ghostMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: "#475569",
    metalness: 0.3,
    roughness: 0.6,
    transparent: true,
    opacity: activeSegment === "xray" ? 0.22 : 0.13,
    depthWrite: false,
    wireframe: isWireframe,
    side: THREE.DoubleSide
  }), [isWireframe, activeSegment]);

  const highlightMaterial = useMemo(() => new THREE.MeshStandardMaterial({
    color: highlightColor,
    emissive: highlightColor,
    emissiveIntensity: 0.45,
    metalness: 0.45,
    roughness: 0.25,
    wireframe: isWireframe,
    side: THREE.DoubleSide
  }), [highlightColor, isWireframe]);

  useEffect(() => {
    if (!scene) return;
    const box = new THREE.Box3().setFromObject(scene);
    const center = box.getCenter(new THREE.Vector3());
    const size = box.getSize(new THREE.Vector3());
    onBBoxComputed?.(center, size);
    onLoaded?.();
  }, [scene]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!scene) return;
    
    let totalVerts = 0;
    let hasSegments = false;
    scene.traverse((child) => {
      if (child instanceof THREE.Mesh && child.geometry) {
        totalVerts += child.geometry.attributes?.position?.count || 0;
        const n = (child.name || "").toLowerCase();
        if (
          n.includes("hem_flange") ||
          n.includes("drain_sill") ||
          n.includes("bottom_front_corner") ||
          n.includes("bottom_rear_corner")
        ) {
          hasSegments = true;
        }
      }
    });
    const isHeavyMesh = totalVerts > 120000;

    scene.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = !isHeavyMesh;
        child.receiveShadow = !isHeavyMesh;

        if (!hasSegments || activeSegment === "all") {
          child.material = baseMaterial;
          return;
        }

        const n = (child.name || "").toLowerCase();
        const isFlange = n.includes("hem_flange");
        const isDrain = n.includes("drain_sill");
        const isFrontCorner = n.includes("bottom_front_corner");
        const isRearCorner = n.includes("bottom_rear_corner");

        if (activeSegment === "xray") {
          child.material = (isFlange || isDrain || isFrontCorner || isRearCorner) ? baseMaterial : ghostMaterial;
        } else if (activeSegment === "hem_flange") {
          child.material = isFlange ? highlightMaterial : ghostMaterial;
        } else if (activeSegment === "drain_holes") {
          child.material = isDrain ? highlightMaterial : ghostMaterial;
        } else if (activeSegment === "corners") {
          child.material = (isFrontCorner || isRearCorner) ? highlightMaterial : ghostMaterial;
        } else if (activeSegment === "front_corner") {
          child.material = isFrontCorner ? highlightMaterial : ghostMaterial;
        } else if (activeSegment === "rear_corner") {
          child.material = isRearCorner ? highlightMaterial : ghostMaterial;
        } else {
          child.material = baseMaterial;
        }
      }
    });
  }, [scene, baseMaterial, ghostMaterial, highlightMaterial, activeSegment]);

  return (
    <group ref={meshRef}>
      <primitive object={scene} />
    </group>
  );
}

function CameraController({ 
  focusTarget, 
  focusFeature,
  customPivot,
  controlsRef,
  cadCenter,
  cadSize,
}: { 
  focusTarget: [number, number, number] | null;
  focusFeature: InspectionFeature | null;
  customPivot: { point: THREE.Vector3; seq: number } | null;
  controlsRef: React.RefObject<TrackballControlsImpl | null>;
  cadCenter: THREE.Vector3;
  cadSize: THREE.Vector3;
}) {
  const { camera } = useThree();
  const [activeTarget, setActiveTarget] = useState<THREE.Vector3 | null>(null);
  const [desiredCamPos, setDesiredCamPos] = useState<THREE.Vector3 | null>(null);
  const [desiredUp, setDesiredUp] = useState<THREE.Vector3 | null>(null);

  // Stop automated camera glide immediately if user manually drags/zooms
  useEffect(() => {
    const controls = controlsRef.current;
    if (!controls) return;
    const handleStart = () => {
      setActiveTarget(null);
      setDesiredCamPos(null);
      setDesiredUp(null);
    };
    controls.addEventListener("start", handleStart);
    return () => {
      controls.removeEventListener("start", handleStart);
    };
  }, [controlsRef]);

  // Dynamic mesh double-click pivot: shift orbit center to ANY point on the 3D CAD mesh while keeping view angle
  useEffect(() => {
    if (!customPivot || !controlsRef.current) return;
    const oldTarget = controlsRef.current.target.clone();
    const newTarget = customPivot.point.clone();
    const delta = newTarget.clone().sub(oldTarget);
    setActiveTarget(newTarget);
    setDesiredCamPos(camera.position.clone().add(delta));
    setDesiredUp(null);
  }, [customPivot, camera, controlsRef]);

  useEffect(() => {
    if (focusTarget) {
      if (focusTarget[0] === 0 && focusTarget[1] === 0 && focusTarget[2] === 0) {
        // Reset view centered on whole CAD part with upright orientation
        setActiveTarget(new THREE.Vector3(0, 0, 0));
        const maxDim = Math.max(cadSize.x, cadSize.y, cadSize.z, 800);
        setDesiredCamPos(new THREE.Vector3(0, 0, maxDim * 1.8));
        setDesiredUp(new THREE.Vector3(0, 1, 0));
      } else {
        // Target is relative to centered CAD model: lock directly onto surface badge
        const worldTarget = new THREE.Vector3(
          focusTarget[0] - cadCenter.x,
          focusTarget[1] - cadCenter.y,
          focusTarget[2] - cadCenter.z
        );
        setActiveTarget(worldTarget);

        const isHole = Boolean(focusFeature?.isHole);
        const dist = isHole ? 85 : 190;
        const norm = focusFeature?.normal;
        const hasNorm = norm && (norm[0] ** 2 + norm[1] ** 2 + norm[2] ** 2) > 0.001;

        let offset: THREE.Vector3;
        if (hasNorm) {
          const n = new THREE.Vector3(norm![0], norm![1], norm![2]).normalize();
          const upRef = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
          const tangent = new THREE.Vector3().crossVectors(upRef, n).normalize();
          // Position camera along outward normal (with slight oblique tilt for depth) so hole is unobstructed
          offset = n.multiplyScalar(dist).add(tangent.multiplyScalar(dist * 0.25));
        } else {
          // Preserve user's universal viewing orientation instead of snapping back to a fixed centroid angle
          const curTarget = controlsRef.current?.target ?? new THREE.Vector3(0, 0, 0);
          const curView = camera.position.clone().sub(curTarget);
          if (curView.lengthSq() > 1e-4) {
            offset = curView.normalize().multiplyScalar(dist);
          } else {
            offset = new THREE.Vector3(80, 60, 220).normalize().multiplyScalar(dist);
          }
        }

        const camDir = offset.clone().normalize();
        // Keep user's current Trackball up vector orthogonalized to new view direction (universal free orientation)
        const curUp = camera.up.clone().normalize();
        const projUp = curUp.clone().addScaledVector(camDir, -curUp.dot(camDir));
        let camUp: THREE.Vector3;
        if (projUp.lengthSq() > 1e-4) {
          camUp = projUp.normalize();
        } else {
          const worldRefUp = Math.abs(camDir.y) > 0.9 ? new THREE.Vector3(0, 0, 1) : new THREE.Vector3(0, 1, 0);
          const camRight = new THREE.Vector3().crossVectors(worldRefUp, camDir).normalize();
          camUp = new THREE.Vector3().crossVectors(camDir, camRight).normalize();
        }

        setDesiredCamPos(worldTarget.clone().add(offset));
        setDesiredUp(camUp);
      }
    }
  }, [focusTarget, focusFeature, cadCenter, cadSize]);

  useFrame(() => {
    if (activeTarget && desiredCamPos && controlsRef.current) {
      camera.position.lerp(desiredCamPos, 0.1);
      controlsRef.current.target.lerp(activeTarget, 0.1);
      if (desiredUp) {
        if (camera.up.dot(desiredUp) < -0.999) {
          camera.up.x += 0.02;
          camera.up.normalize();
        }
        camera.up.lerp(desiredUp, 0.1).normalize();
      }
      controlsRef.current.update();
      
      if (
        camera.position.distanceTo(desiredCamPos) < 2 && 
        controlsRef.current.target.distanceTo(activeTarget) < 2
      ) {
        controlsRef.current.target.copy(activeTarget);
        camera.position.copy(desiredCamPos);
        if (desiredUp) {
          camera.up.copy(desiredUp);
        }
        controlsRef.current.update();
        setActiveTarget(null);
        setDesiredCamPos(null);
        setDesiredUp(null);
      }
    }
  });
  
  return null;
}

export function CADViewer({ 
  glbUrl, 
  rules, 
  defects, 
  onModelLoaded, 
  focusTarget,
  selectedRuleId,
  onSelectRule,
  filterMode = "defects",
  onFilterModeChange,
}: CADViewerProps) {
  const [isWireframe, setIsWireframe] = useState(false);
  const [internalFilterMode, setInternalFilterMode] = useState<"defects" | "all">(filterMode || "defects");
  const [cadCenter, setCadCenter] = useState<THREE.Vector3>(new THREE.Vector3(0, 0, 0));
  const [cadSize, setCadSize] = useState<THREE.Vector3>(new THREE.Vector3(1100, 760, 100));
  const [localFocusTarget, setLocalFocusTarget] = useState<[number, number, number] | null>(focusTarget);
  const [focusFeature, setFocusFeature] = useState<InspectionFeature | null>(null);
  const [selectedFeatureId, setSelectedFeatureId] = useState<string | null>(null);
  const [manualSegment, setManualSegment] = useState<SegmentMode | null>(null);
  const [customPivot, setCustomPivot] = useState<{ point: THREE.Vector3; seq: number } | null>(null);
  const [showPivotHint, setShowPivotHint] = useState(false);

  const controlsRef = useRef<TrackballControlsImpl>(null);
  const skipRuleSyncRef = useRef(false);

  useEffect(() => {
    if (!customPivot) return;
    setShowPivotHint(true);
    const t = setTimeout(() => setShowPivotHint(false), 1800);
    return () => clearTimeout(t);
  }, [customPivot]);

  useEffect(() => {
    if (filterMode) {
      setInternalFilterMode(filterMode);
    }
  }, [filterMode]);

  const currentFilterMode = filterMode || internalFilterMode;

  const handleFilterChange = (mode: "defects" | "all") => {
    setInternalFilterMode(mode);
    onFilterModeChange?.(mode);
  };

  const handleBBoxComputed = useCallback((center: THREE.Vector3, size: THREE.Vector3) => {
    setCadCenter(center.clone());
    setCadSize(size.clone());
  }, []);

  // Reset cadCenter if glbUrl becomes null
  useEffect(() => {
    if (!glbUrl) {
      setCadCenter(new THREE.Vector3(0, 0, 0));
      setCadSize(new THREE.Vector3(1100, 760, 100));
    }
  }, [glbUrl]);

  // Convert rules into rich inspection features
  const allFeatures: InspectionFeature[] = useMemo(() => {
    if (rules && rules.length > 0) {
      return extractInspectionFeatures(rules);
    }
    if (defects && defects.length > 0) {
      return defects.map((d, idx) => ({
        id: `legacy-${idx}`,
        ruleId: d.ruleId,
        ruleName: d.ruleName,
        featureName: d.ruleName,
        conciseLabel: `[${d.ruleName}: Defect ❌]`,
        zone: "Defect Zone",
        status: "FAIL" as const,
        measuredValue: 0,
        threshold: 0,
        unit: "mm",
        severity: "HIGH",
        description: `Defect identified on ${d.ruleName}`,
        position: d.position,
        isDefect: true,
      }));
    }
    return [];
  }, [rules, defects]);

  const visibleFeatures = useMemo(() => {
    if (selectedRuleId != null) {
      const ruleIdStr = String(selectedRuleId);
      const ruleFeatures = allFeatures.filter((f) => String(f.ruleId) === ruleIdStr);
      if (currentFilterMode === "defects") {
        const ruleDefects = ruleFeatures.filter((f) => f.isDefect);
        return ruleDefects.length > 0 ? ruleDefects : ruleFeatures;
      }
      return ruleFeatures;
    }
    if (currentFilterMode === "all") {
      return allFeatures;
    }
    return allFeatures.filter((f) => f.isDefect);
  }, [allFeatures, currentFilterMode, selectedRuleId]);

  const activeFeature = useMemo(() => {
    if (selectedFeatureId) {
      return allFeatures.find((f) => f.id === selectedFeatureId) || focusFeature;
    }
    return null;
  }, [allFeatures, selectedFeatureId, focusFeature]);

  const activeSegment: SegmentMode = useMemo(() => {
    if (manualSegment !== null) return manualSegment;
    return ruleIdToSegment(selectedRuleId);
  }, [manualSegment, selectedRuleId]);

  const highlightColor = useMemo(() => {
    if (manualSegment !== null) return "#38bdf8";
    if (activeFeature?.status === "FAIL") return "#ef4444";
    if (activeFeature?.status === "WARN") return "#f59e0b";
    if (activeFeature?.status === "PASS") return "#10b981";
    return "#38bdf8";
  }, [manualSegment, activeFeature?.status]);

  const activeRuleSiblings = useMemo(() => {
    if (!activeFeature) return [];
    const ruleFeats = visibleFeatures.filter((f) => String(f.ruleId) === String(activeFeature.ruleId));
    return ruleFeats.length > 0 ? ruleFeats : [activeFeature];
  }, [activeFeature, visibleFeatures]);

  const handleCycleRuleFeature = (dir: -1 | 1) => {
    if (activeRuleSiblings.length <= 1 || !activeFeature) return;
    const idx = activeRuleSiblings.findIndex((f) => f.id === activeFeature.id);
    const nextIdx = (idx + dir + activeRuleSiblings.length) % activeRuleSiblings.length;
    handleSelectFeature(activeRuleSiblings[nextIdx]);
  };

  const defectCount = useMemo(() => allFeatures.filter((f) => f.isDefect).length, [allFeatures]);

  useEffect(() => {
    if (focusTarget) {
      setLocalFocusTarget(focusTarget);
      const posMatch = (f: InspectionFeature) =>
        Math.abs(f.position[0] - focusTarget[0]) < 0.01 &&
        Math.abs(f.position[1] - focusTarget[1]) < 0.01 &&
        Math.abs(f.position[2] - focusTarget[2]) < 0.01;
      const matched =
        (selectedRuleId != null
          ? allFeatures.find((f) => String(f.ruleId) === String(selectedRuleId) && posMatch(f))
          : undefined) || allFeatures.find(posMatch);
      if (matched) {
        setFocusFeature(matched);
      }
    }
  }, [focusTarget, allFeatures, selectedRuleId]);

  useEffect(() => {
    if (selectedRuleId != null) {
      if (skipRuleSyncRef.current) {
        skipRuleSyncRef.current = false;
        return;
      }
      setManualSegment(null);
      const ruleIdStr = String(selectedRuleId);
      const targetFeature =
        (currentFilterMode === "defects"
          ? allFeatures.find((f) => String(f.ruleId) === ruleIdStr && f.isDefect)
          : undefined) ||
        allFeatures.find((f) => String(f.ruleId) === ruleIdStr);
      if (targetFeature) {
        setSelectedFeatureId(targetFeature.id);
        setFocusFeature(targetFeature);
        setLocalFocusTarget(targetFeature.position);
      }
    } else {
      skipRuleSyncRef.current = false;
      setSelectedFeatureId(null);
      setFocusFeature(null);
    }
  }, [selectedRuleId, allFeatures, currentFilterMode]);

  const handleSelectFeature = useCallback((feature: InspectionFeature) => {
    skipRuleSyncRef.current = true;
    setManualSegment(null);
    setSelectedFeatureId(feature.id);
    setFocusFeature(feature);
    setLocalFocusTarget(feature.position);
    onSelectRule?.(feature.ruleId);
  }, [onSelectRule]);

  const handleDeselect = useCallback(() => {
    setManualSegment(null);
    setSelectedFeatureId(null);
    setFocusFeature(null);
    onSelectRule?.(null);
  }, [onSelectRule]);

  const handleResetCamera = () => {
    setManualSegment(null);
    setLocalFocusTarget([0, 0, 0]);
    setFocusFeature(null);
    setSelectedFeatureId(null);
    onSelectRule?.(null);
  };

  const handleFocusNextFeature = () => {
    const focusPool =
      currentFilterMode === "all"
        ? allFeatures
        : allFeatures.filter((f) => f.isDefect);
    if (focusPool.length === 0) return;

    const currentIdx = focusPool.findIndex((f) => f.id === selectedFeatureId);
    const nextIdx = (currentIdx + 1) % focusPool.length;
    const nextFeature = focusPool[nextIdx];

    handleSelectFeature(nextFeature);
  };

  return (
    <motion.div 
      data-cad-viewer="true"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.8 }}
      className="relative w-full h-full bg-[#0d0d14] rounded-xl overflow-hidden border border-zinc-800 shadow-xl select-none"
    >
      {/* Top HUD Status Banner */}
      <div className="absolute top-4 left-4 z-20 flex flex-col gap-1 pointer-events-none">
        <div className="flex items-center gap-2.5 p-2 px-3 bg-zinc-950/85 backdrop-blur-md border border-zinc-800/80 rounded-xl shadow-lg pointer-events-auto w-fit">
          <div className={cn(
            "w-2.5 h-2.5 rounded-full animate-pulse pointer-events-none",
            defectCount > 0 ? "bg-red-500 shadow-[0_0_8px_rgba(239,68,68,0.8)]" : "bg-emerald-500 shadow-[0_0_8px_rgba(16,185,129,0.8)]"
          )} />
          <span className="text-xs font-semibold text-zinc-200 pointer-events-none">
            {selectedRuleId != null
              ? `Inspecting Rule ${selectedRuleId} (${visibleFeatures.length} point${visibleFeatures.length === 1 ? "" : "s"})`
              : currentFilterMode === "defects"
                ? `${defectCount} Defect${defectCount === 1 ? "" : "s"} Visible`
                : `${visibleFeatures.length} Feature Inspection Badges`}
          </span>
          {selectedRuleId != null ? (
            <button
              type="button"
              onClick={handleDeselect}
              className="text-[10px] font-semibold text-indigo-300 hover:text-white bg-indigo-500/20 hover:bg-indigo-500/35 border border-indigo-500/30 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
            >
              Show All
            </button>
          ) : (
            <span className="text-[10px] uppercase font-bold tracking-widest text-zinc-500 border-l border-zinc-800 pl-2 pointer-events-none">
              3D DTM View
            </span>
          )}
        </div>
        <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-zinc-950/70 border border-zinc-800/60 text-[10px] text-zinc-400 w-fit">
          <span>360° Free Orbit</span>
          <span className="text-zinc-600">•</span>
          <span>Right-Drag Pan</span>
          <span className="text-zinc-600">•</span>
          <span>Wheel Cursor Zoom</span>
          <span className="text-zinc-600">•</span>
          <span>Dbl-Click Surface Pivot</span>
        </div>
      </div>

      {/* Top-Right Non-Blocking Defect Inspector HUD Card */}
      {activeFeature && (
        <div className="absolute top-4 right-4 z-30 w-72 p-3.5 rounded-xl border border-zinc-700/80 bg-zinc-950/90 backdrop-blur-xl shadow-2xl text-zinc-100 pointer-events-auto">
          <div className="flex items-start justify-between gap-2 pb-2 border-b border-zinc-800">
            <div className="flex flex-col min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap">
                <span className="text-[10px] font-bold uppercase tracking-wider text-zinc-300 bg-zinc-900 px-2 py-0.5 rounded border border-zinc-800">
                  Rule {activeFeature.ruleId}
                </span>
                <span
                  className={cn(
                    "text-[10px] font-bold uppercase px-2 py-0.5 rounded flex items-center gap-1",
                    activeFeature.status === "FAIL" && "bg-red-500/20 text-red-400 border border-red-500/30",
                    activeFeature.status === "WARN" && "bg-amber-500/20 text-amber-400 border border-amber-500/30",
                    activeFeature.status === "PASS" && "bg-emerald-500/20 text-emerald-400 border border-emerald-500/30"
                  )}
                >
                  {activeFeature.status === "FAIL" && <XCircle className="w-3 h-3" />}
                  {activeFeature.status === "WARN" && <AlertTriangle className="w-3 h-3" />}
                  {activeFeature.status === "PASS" && <CheckCircle2 className="w-3 h-3" />}
                  {activeFeature.status}
                </span>
              </div>
              <h4 className="text-xs font-semibold text-zinc-100 mt-1.5 leading-snug truncate" title={activeFeature.featureName}>
                {activeFeature.featureName}
              </h4>
            </div>
            <button
              type="button"
              onClick={handleDeselect}
              className="p-1 text-zinc-400 hover:text-zinc-100 rounded-md hover:bg-zinc-800 transition-colors cursor-pointer shrink-0"
              title="Close Inspector"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex items-center gap-1.5 py-2 text-[11px] text-zinc-300">
            <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
            <span className="text-zinc-400">Zone:</span>
            <span className="font-semibold text-zinc-200 truncate">{activeFeature.zone}</span>
          </div>

          <div className="grid grid-cols-2 gap-2 p-2 rounded-lg bg-zinc-900/80 border border-zinc-800/90 text-xs">
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-wider text-zinc-400 flex items-center gap-1">
                <Gauge className="w-3 h-3 text-zinc-400" /> Measured
              </span>
              <span className="font-mono font-bold text-sm text-zinc-100 mt-0.5">
                {activeFeature.measuredValue.toFixed(2)} {activeFeature.unit}
              </span>
            </div>
            <div className="flex flex-col">
              <span className="text-[10px] uppercase tracking-wider text-zinc-400">Limit</span>
              <span className="font-mono font-bold text-sm text-zinc-300 mt-0.5">
                {activeFeature.threshold.toFixed(2)} {activeFeature.unit}
              </span>
            </div>
            <div className="col-span-2 pt-1 border-t border-zinc-800/60 flex items-center justify-between text-[11px]">
              <span className="text-zinc-400">Deviation:</span>
              <span
                className={cn(
                  "font-mono font-semibold",
                  activeFeature.status === "FAIL" ? "text-red-400" : activeFeature.status === "WARN" ? "text-amber-400" : "text-emerald-400"
                )}
              >
                {(() => {
                  const d = activeFeature.measuredValue - activeFeature.threshold;
                  return `${d > 0 ? `+${d.toFixed(2)}` : d.toFixed(2)} ${activeFeature.unit}`;
                })()}
              </span>
            </div>
          </div>

          {activeFeature.description && (
            <p className="mt-2 text-[11px] text-zinc-400 leading-relaxed line-clamp-3">
              {activeFeature.description}
            </p>
          )}

          {activeRuleSiblings.length > 1 && (
            <div className="mt-2.5 pt-2 border-t border-zinc-800 flex items-center justify-between text-[11px]">
              <span className="text-zinc-400 font-mono">
                Point {activeRuleSiblings.findIndex((f) => f.id === activeFeature.id) + 1} of {activeRuleSiblings.length}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handleCycleRuleFeature(-1)}
                  className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-300 cursor-pointer"
                  title="Previous Feature"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => handleCycleRuleFeature(1)}
                  className="p-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-700/80 text-zinc-300 cursor-pointer"
                  title="Next Feature"
                >
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <Canvas
        camera={{ position: [0, 0, 2000], far: 10000, fov: 45 }}
        gl={{ antialias: true }}
        dpr={[1, 2]}
      >
        <color attach="background" args={["#0d0d14"]} />
        
        <ambientLight intensity={0.65} />
        <directionalLight position={[150, 250, 150]} intensity={1.3} castShadow />
        <directionalLight position={[-150, -100, -100]} intensity={0.65} />
        <directionalLight position={[0, -250, -300]} intensity={0.85} />

        <gridHelper args={[2400, 24, "#1a1a2e", "#131322"]} position={[0, -500, 0]} />
        
        {/* Unified CAD Container: Both the 3D model and measurement badges share the EXACT same centered frame */}
        <group
          position={[-cadCenter.x, -cadCenter.y, -cadCenter.z]}
          onDoubleClick={(e) => {
            e.stopPropagation();
            setCustomPivot({ point: e.point.clone(), seq: Date.now() });
          }}
        >
          <Suspense fallback={<CADLoader />}>
            {glbUrl ? (
              <DoorModel 
                url={glbUrl} 
                onLoaded={onModelLoaded} 
                isWireframe={isWireframe} 
                activeSegment={activeSegment}
                highlightColor={highlightColor}
                onBBoxComputed={handleBBoxComputed}
              />
            ) : (
              <DoorProxyMesh isWireframe={isWireframe} />
            )}
          </Suspense>

          {/* Floating Measurement Badges: Locked directly to the 3D surface vertices */}
          {visibleFeatures.map((feature) => (
            <MeasurementBadge
              key={feature.id}
              feature={feature}
              isSelected={selectedFeatureId === feature.id}
              onSelect={handleSelectFeature}
              onDeselect={handleDeselect}
            />
          ))}
        </group>

        {/* Visual feedback marker when user double-clicks anywhere on the mesh to set a custom orbit pivot */}
        {showPivotHint && customPivot && (
          <mesh position={customPivot.point}>
            <sphereGeometry args={[Math.max(cadSize.length() * 0.004, 3), 16, 16]} />
            <meshBasicMaterial color="#38bdf8" transparent opacity={0.85} depthTest={false} />
          </mesh>
        )}

        <TrackballControls
          ref={controlsRef}
          makeDefault
          noPan={false}
          noZoom={false}
          noRotate={false}
          rotateSpeed={3.0}
          zoomSpeed={1.2}
          panSpeed={0.85}
          staticMoving={false}
          dynamicDampingFactor={0.14}
          cursorZoom={true}
          maxDistance={7000}
          minDistance={15}
        />
        
        <CameraController 
          focusTarget={localFocusTarget} 
          focusFeature={focusFeature}
          customPivot={customPivot}
          controlsRef={controlsRef} 
          cadCenter={cadCenter}
          cadSize={cadSize}
        />
      </Canvas>

      {/* Unified Non-Overlapping Bottom HUD Dock */}
      <div className="absolute inset-x-4 bottom-4 z-30 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {/* Siemens-Style CAD Section Segmentation Toolbar */}
        <div className="flex items-center gap-1 p-1 bg-zinc-950/90 backdrop-blur-md border border-zinc-800/90 rounded-xl shadow-2xl pointer-events-auto flex-wrap">
          {[
            { id: "all" as SegmentMode, label: "Full CAD" },
            { id: "hem_flange" as SegmentMode, label: "Hem Flange" },
            { id: "drain_holes" as SegmentMode, label: "Drain Holes" },
            { id: "corners" as SegmentMode, label: "Corners" },
            { id: "xray" as SegmentMode, label: "X-Ray" },
          ].map((seg) => {
            const isSegActive =
              activeSegment === seg.id ||
              (seg.id === "corners" && (activeSegment === "front_corner" || activeSegment === "rear_corner"));
            return (
              <button
                key={seg.id}
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setManualSegment(seg.id);
                }}
                className={cn(
                  "px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition-all duration-150 cursor-pointer",
                  isSegActive
                    ? "bg-sky-500/20 text-sky-300 border border-sky-400/50 shadow-sm"
                    : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/70 border border-transparent"
                )}
                title={`Isolate & highlight ${seg.label}`}
              >
                {seg.label}
              </button>
            );
          })}
        </div>

        <ViewerControls 
          isWireframe={isWireframe}
          onToggleWireframe={() => setIsWireframe(!isWireframe)}
          onResetCamera={handleResetCamera}
          onFocusDefects={
            (currentFilterMode === "all" ? allFeatures.length > 0 : defectCount > 0)
              ? handleFocusNextFeature
              : undefined
          }
          filterMode={currentFilterMode}
          onFilterModeChange={handleFilterChange}
          defectsCount={defectCount}
          allFeaturesCount={allFeatures.length}
        />
      </div>
    </motion.div>
  );
}
