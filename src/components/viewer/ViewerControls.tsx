"use client";

import { RotateCcw, Grid3X3, Focus, AlertTriangle, Layers } from "lucide-react";
import { Button } from "../ui/button";
import { cn } from "../../lib/utils";

interface ViewerControlsProps {
  onResetCamera: () => void;
  onToggleWireframe: () => void;
  isWireframe: boolean;
  onFocusDefects?: () => void;
  filterMode?: "defects" | "all";
  onFilterModeChange?: (mode: "defects" | "all") => void;
  defectsCount?: number;
  allFeaturesCount?: number;
}

export function ViewerControls({ 
  onResetCamera, 
  onToggleWireframe, 
  isWireframe, 
  onFocusDefects,
  filterMode = "defects",
  onFilterModeChange,
  defectsCount = 0,
  allFeaturesCount = 0,
}: ViewerControlsProps) {
  return (
    <div className="ml-auto flex items-center gap-2 p-1.5 bg-zinc-950/90 backdrop-blur-md border border-zinc-800/90 rounded-xl shadow-2xl pointer-events-auto flex-wrap justify-end">
      {/* Filter Toggle: Defects Only vs All Features */}
      {onFilterModeChange && (
        <div className="flex items-center bg-zinc-900/90 p-0.5 rounded-lg border border-zinc-800 pointer-events-auto">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFilterModeChange("defects");
            }}
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 cursor-pointer pointer-events-auto",
              filterMode === "defects"
                ? "bg-red-950/90 text-red-200 border border-red-500/50 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
            )}
            title="Show only failed inspection points and defects"
          >
            <AlertTriangle className={cn("w-3.5 h-3.5", filterMode === "defects" ? "text-red-400" : "text-zinc-500")} />
            <span className="hidden sm:inline">Defects Only</span>
            {defectsCount > 0 && (
              <span className={cn(
                "px-1.5 py-0.2 rounded-full text-[10px] font-mono",
                filterMode === "defects" ? "bg-red-900/70 text-red-200" : "bg-zinc-800 text-zinc-400"
              )}>
                {defectsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onFilterModeChange("all");
            }}
            className={cn(
              "flex items-center gap-1.5 px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all duration-200 cursor-pointer pointer-events-auto",
              filterMode === "all"
                ? "bg-emerald-950/90 text-emerald-200 border border-emerald-500/50 shadow-sm"
                : "text-zinc-400 hover:text-zinc-200 hover:bg-zinc-800/60"
            )}
            title="Show all passed and failed feature measurement badges"
          >
            <Layers className={cn("w-3.5 h-3.5", filterMode === "all" ? "text-emerald-400" : "text-zinc-500")} />
            <span className="hidden sm:inline">All Features</span>
            {allFeaturesCount > 0 && (
              <span className={cn(
                "px-1.5 py-0.2 rounded-full text-[10px] font-mono",
                filterMode === "all" ? "bg-emerald-900/70 text-emerald-200" : "bg-zinc-800 text-zinc-400"
              )}>
                {allFeaturesCount}
              </span>
            )}
          </button>
        </div>
      )}

      <div className="w-px h-6 bg-zinc-800 mx-0.5" />

      {/* Action buttons */}
      <Button
        variant="ghost"
        size="icon"
        onClick={(e) => {
          e.stopPropagation();
          onResetCamera();
        }}
        className="w-9 h-9 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors pointer-events-auto cursor-pointer"
        title="Reset Camera (Center View)"
      >
        <RotateCcw className="w-4 h-4" />
      </Button>
      
      {onFocusDefects && (filterMode === "all" ? allFeaturesCount > 0 : defectsCount > 0) && (
        <Button
          variant="ghost"
          size="icon"
          onClick={(e) => {
            e.stopPropagation();
            onFocusDefects();
          }}
          className="w-9 h-9 text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800 transition-colors pointer-events-auto cursor-pointer"
          title={filterMode === "all" ? "Focus Next Feature" : "Focus Next Defect"}
        >
          <Focus className="w-4 h-4" />
        </Button>
      )}

      <Button
        variant="ghost"
        size="icon"
        onClick={(e) => {
          e.stopPropagation();
          onToggleWireframe();
        }}
        className={cn(
          "w-9 h-9 transition-colors pointer-events-auto cursor-pointer",
          isWireframe 
            ? "text-indigo-400 bg-indigo-500/10 hover:bg-indigo-500/20" 
            : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-800"
        )}
        title="Toggle Wireframe Mesh"
      >
        <Grid3X3 className="w-4 h-4" />
      </Button>
    </div>
  );
}
