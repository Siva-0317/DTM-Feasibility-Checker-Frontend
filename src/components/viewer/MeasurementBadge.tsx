"use client";

import { useRef, useState, useMemo } from "react";
import { useFrame } from "@react-three/fiber";
import { Html, Line } from "@react-three/drei";
import * as THREE from "three";
import { InspectionFeature } from "@/lib/dtm-features";
import { cn } from "@/lib/utils";

interface MeasurementBadgeProps {
  feature: InspectionFeature;
  isSelected: boolean;
  onSelect: (feature: InspectionFeature) => void;
  onDeselect?: () => void;
}

export function MeasurementBadge({ feature, isSelected, onSelect, onDeselect }: MeasurementBadgeProps) {
  const pinRef = useRef<THREE.Mesh>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const [isHovered, setIsHovered] = useState(false);

  // Status color mappings
  const isFail = feature.status === "FAIL";
  const isWarn = feature.status === "WARN";
  const isPass = feature.status === "PASS";

  const statusColorHex = isFail ? "#ef4444" : isWarn ? "#f59e0b" : "#10b981";
  const statusEmissiveHex = isFail ? "#b91c1c" : isWarn ? "#b45309" : "#047857";

  // Pulse animation on the 3D surface pin & beacon ring
  useFrame(({ clock }) => {
    const time = clock.getElapsedTime();

    if (pinRef.current) {
      const pulseSpeed = isSelected ? 4 : 2;
      const baseScale = isSelected ? 1.4 : 1.0;
      const scale = baseScale * (1.0 + 0.18 * Math.sin(time * pulseSpeed * Math.PI));
      pinRef.current.scale.set(scale, scale, scale);
    }

    if (ringRef.current) {
      // Expanding radar ripple wave
      const ringScale = ((time * 1.5) % 1) * 3 + 1;
      const ringOpacity = Math.max(0, 1 - (ringScale - 1) / 3);
      ringRef.current.scale.set(ringScale, ringScale, ringScale);
      if (ringRef.current.material instanceof THREE.MeshBasicMaterial) {
        ringRef.current.material.opacity = (isSelected ? 0.9 : 0.5) * ringOpacity;
      }
    }
  });

  // Short compact pill label for 3D viewport so pills never cover the CAD mesh
  const compactLabel = useMemo(() => {
    const raw = feature.conciseLabel.replace(/^\[/, "").replace(/\]$/, "");
    // Strip verbose parenthetical tolerances & trailing [FAIL]/[PASS] for clean 3D pill
    const short = raw
      .replace(/\s*\(Clearance:[^)]+\)/gi, "")
      .replace(/\s*\(Tol:[^)]+\)/gi, "")
      .replace(/\s*\(Extra Hole[^)]*\)/gi, " (Extra)")
      .replace(/\s*\[(FAIL|PASS|WARN)\]$/i, "")
      .trim();
    return short.length > 34 ? `${short.slice(0, 32)}…` : short;
  }, [feature.conciseLabel]);

  // Align ring/torus and riser line to surface normal so holes remain unobstructed
  const { ringQuaternion, holeRadius, riserStart, riserEnd, htmlPos } = useMemo(() => {
    const hasNorm =
      feature.normal &&
      (feature.normal[0] ** 2 + feature.normal[1] ** 2 + feature.normal[2] ** 2) > 0.001;

    const n = hasNorm
      ? new THREE.Vector3(feature.normal![0], feature.normal![1], feature.normal![2]).normalize()
      : new THREE.Vector3(0, 1, 0);

    const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);

    const radius = feature.isHole
      ? Math.max(3.2, (feature.measuredValue > 0 ? feature.measuredValue / 2 : 3.5) + 0.9)
      : 2.5;

    // Tangent vector perpendicular to surface normal so badge sits slightly aside from hole center
    const upRef = Math.abs(n.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const tangent = new THREE.Vector3().crossVectors(upRef, n).normalize();

    if (feature.isHole) {
      const start = tangent.clone().multiplyScalar(radius + 0.5);
      const end = n.clone().multiplyScalar(8).add(tangent.clone().multiplyScalar(radius + 8));
      const labelPos = n.clone().multiplyScalar(10).add(tangent.clone().multiplyScalar(radius + 10));
      return {
        ringQuaternion: quat,
        holeRadius: radius,
        riserStart: [start.x, start.y, start.z] as [number, number, number],
        riserEnd: [end.x, end.y, end.z] as [number, number, number],
        htmlPos: [labelPos.x, labelPos.y, labelPos.z] as [number, number, number],
      };
    }

    const end = hasNorm ? n.clone().multiplyScalar(12) : new THREE.Vector3(0, 12, 0);
    const labelPos = hasNorm ? n.clone().multiplyScalar(15) : new THREE.Vector3(0, 15, 0);
    return {
      ringQuaternion: quat,
      holeRadius: radius,
      riserStart: [0, 0, 0] as [number, number, number],
      riserEnd: [end.x, end.y, end.z] as [number, number, number],
      htmlPos: [labelPos.x, labelPos.y, labelPos.z] as [number, number, number],
    };
  }, [feature.normal, feature.isHole, feature.measuredValue]);

  return (
    <group position={feature.position}>
      {/* 1. Open Targeting Torus for Holes (leaves physical hole 100% unobstructed) or Surface Pin */}
      {feature.isHole ? (
        <mesh
          quaternion={ringQuaternion}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(feature);
          }}
          onPointerOver={() => setIsHovered(true)}
          onPointerOut={() => setIsHovered(false)}
        >
          <torusGeometry args={[holeRadius, 0.7, 16, 48]} />
          <meshStandardMaterial
            color={statusColorHex}
            emissive={statusEmissiveHex}
            emissiveIntensity={isSelected ? 2.0 : 1.0}
            roughness={0.2}
            metalness={0.6}
          />
        </mesh>
      ) : (
        <mesh
          ref={pinRef}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(feature);
          }}
          onPointerOver={() => setIsHovered(true)}
          onPointerOut={() => setIsHovered(false)}
        >
          <sphereGeometry args={[2.5, 20, 20]} />
          <meshStandardMaterial
            color={statusColorHex}
            emissive={statusEmissiveHex}
            emissiveIntensity={isSelected ? 1.8 : 0.9}
            roughness={0.2}
            metalness={0.8}
          />
        </mesh>
      )}

      {/* 2. Expanding radar pulse ring aligned to surface normal */}
      <mesh ref={ringRef} quaternion={ringQuaternion}>
        <ringGeometry args={feature.isHole ? [holeRadius + 0.8, holeRadius + 2.4, 32] : [3.2, 5.0, 32]} />
        <meshBasicMaterial
          color={statusColorHex}
          transparent
          opacity={0.6}
          side={THREE.DoubleSide}
        />
      </mesh>

      {/* 3. Technical riser line to floating badge */}
      <Line
        points={[riserStart, riserEnd]}
        color={statusColorHex}
        lineWidth={isSelected ? 2.5 : 1.5}
        dashed={!isSelected}
        dashScale={50}
        dashSize={2}
        gapSize={1}
      />

      {/* 4. Drei <Html> floating measurement callout badge (screen-space sizing so zooming never blows up UI) */}
      <Html
        position={htmlPos}
        center
        zIndexRange={[20, 0]}
        style={{ pointerEvents: "auto", userSelect: "none" }}
      >
        <div
          className="relative flex flex-col items-center group cursor-pointer"
          onMouseEnter={() => setIsHovered(true)}
          onMouseLeave={() => setIsHovered(false)}
          onClick={(e) => {
            e.stopPropagation();
            onSelect(feature);
          }}
          onWheel={(e) => {
            const canvas = e.currentTarget.closest("[data-cad-viewer]")?.querySelector("canvas");
            if (canvas) {
              canvas.dispatchEvent(new WheelEvent("wheel", e.nativeEvent));
            }
          }}
        >
          {/* Floating Compact Pill */}
          <div
            className={cn(
              "flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap shadow-lg transition-all duration-150 backdrop-blur-md border",
              // FAIL styling
              isFail && [
                "bg-red-950/90 border-red-500/80 text-red-100",
                "shadow-[0_0_10px_rgba(239,68,68,0.4)] hover:shadow-[0_0_16px_rgba(239,68,68,0.7)]",
                isSelected && "ring-2 ring-red-400 ring-offset-1 ring-offset-zinc-950"
              ],
              // WARN styling
              isWarn && [
                "bg-amber-950/90 border-amber-500/80 text-amber-100",
                "shadow-[0_0_10px_rgba(245,158,11,0.4)] hover:shadow-[0_0_16px_rgba(245,158,11,0.7)]",
                isSelected && "ring-2 ring-amber-400 ring-offset-1 ring-offset-zinc-950"
              ],
              // PASS styling
              isPass && [
                "bg-emerald-950/90 border-emerald-500/80 text-emerald-100",
                "shadow-[0_0_10px_rgba(16,185,129,0.4)] hover:shadow-[0_0_16px_rgba(16,185,129,0.7)]",
                isSelected && "ring-2 ring-emerald-400 ring-offset-1 ring-offset-zinc-950"
              ],
              !isSelected && isHovered && "scale-105"
            )}
          >
            <span className="shrink-0 text-[10px]">
              {isFail ? "❌" : isWarn ? "⚠️" : "✔"}
            </span>
            <span className="font-mono tracking-tight leading-tight">
              {compactLabel}
            </span>
          </div>
        </div>
      </Html>
    </group>
  );
}
