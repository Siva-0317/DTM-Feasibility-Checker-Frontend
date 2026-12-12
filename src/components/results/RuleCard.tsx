"use client";

import { DTMRuleResult } from "../../lib/types";
import { Badge } from "../ui/badge";
import { Button } from "../ui/button";
import { ArrowRight, AlertTriangle, CheckCircle2, MapPin, Eye, Radio } from "lucide-react";
import { cn, formatMeasurement, getStatusColor, getSeverityColor } from "../../lib/utils";
import { getZoneMetadata } from "../../lib/dtm-features";
import { motion } from "framer-motion";

interface RuleCardProps {
  rule: DTMRuleResult;
  isSelected?: boolean;
  onSelectRule: (ruleId: string, coords?: [number, number, number][]) => void;
  index: number;
}

export function RuleCard({ rule, isSelected = false, onSelectRule, index }: RuleCardProps) {
  const isFail = rule.status === "FAIL";
  const isWarn = rule.status === "WARN";
  const isPass = rule.status === "PASS";
  const meta = getZoneMetadata(rule.rule_name, rule.rule_id);

  const handleClick = () => {
    onSelectRule(rule.rule_id, rule.defect_coordinates);
  };

  return (
    <motion.div 
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ delay: index * 0.04, duration: 0.35 }}
      role="button"
      tabIndex={0}
      onClick={handleClick}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          handleClick();
        }
      }}
      className={cn(
        "flex flex-col p-4 sm:p-5 rounded-xl border bg-card cursor-pointer transition-all duration-200 select-none text-left relative overflow-hidden group",
        // Default border/bg
        isPass && "border-zinc-800/90 hover:border-emerald-500/50 hover:bg-emerald-950/5",
        isWarn && "border-amber-900/40 bg-amber-950/10 hover:border-amber-500/60 hover:bg-amber-950/20",
        isFail && "border-red-900/40 bg-red-950/10 hover:border-red-500/60 hover:bg-red-950/20",
        // Active selected state
        isSelected && [
          "ring-2 ring-indigo-500 border-indigo-500/80 shadow-[0_0_30px_rgba(99,102,241,0.25)]",
          isFail && "ring-red-500 border-red-500/80 shadow-[0_0_30px_rgba(239,68,68,0.25)]",
          isPass && "ring-emerald-500 border-emerald-500/80 shadow-[0_0_30px_rgba(16,185,129,0.25)]",
          isWarn && "ring-amber-500 border-amber-500/80 shadow-[0_0_30px_rgba(245,158,11,0.25)]",
        ]
      )}
    >
      {/* Top indicator ribbon if selected */}
      {isSelected && (
        <div className="absolute top-0 left-0 right-0 h-1 bg-gradient-to-r from-indigo-500 via-primary to-indigo-500 animate-pulse" />
      )}

      {/* Top Header */}
      <div className="flex items-start justify-between mb-3 gap-3">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-2">
            <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-widest bg-zinc-900 px-2 py-0.5 rounded-full border border-zinc-800">
              Rule {rule.rule_id}
            </span>
            {isSelected && (
              <span className="text-[9px] font-bold text-indigo-400 bg-indigo-950/80 border border-indigo-500/30 px-2 py-0.5 rounded-full flex items-center gap-1">
                <Radio className="w-2.5 h-2.5 animate-pulse text-indigo-400" />
                Active in 3D
              </span>
            )}
          </div>
          <h4 className="text-sm font-semibold text-foreground leading-snug group-hover:text-zinc-100 transition-colors">
            {rule.rule_name}
          </h4>
        </div>
        <Badge className={cn("shrink-0 uppercase font-bold tracking-wider text-[10px] px-2 py-0.5 shadow-sm", getStatusColor(rule.status))}>
          {rule.status}
        </Badge>
      </div>

      {/* Zone indicator */}
      <div className="flex items-center gap-1.5 text-xs text-zinc-400 mb-3 bg-zinc-900/40 p-1.5 px-2.5 rounded-lg border border-zinc-800/60">
        <MapPin className="w-3.5 h-3.5 text-indigo-400 shrink-0" />
        <span className="text-[11px] font-medium text-zinc-300 truncate">{meta.zone}</span>
      </div>

      {/* Measurement comparison readout */}
      <div className="grid grid-cols-2 gap-2.5 mb-4 mt-auto">
        <div className="flex flex-col p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800/80 shadow-inner">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Measured</span>
          <span className="text-sm font-mono font-medium text-zinc-200">
            {meta.isDiameter ? "Ø " : ""}{formatMeasurement(rule.measured_value, rule.unit)}
          </span>
        </div>
        <div className="flex flex-col p-2.5 rounded-lg bg-zinc-900/70 border border-zinc-800/80 shadow-inner">
          <span className="text-[10px] uppercase tracking-wider text-muted-foreground mb-0.5">Limit</span>
          <span className="text-sm font-mono font-medium text-zinc-200">
            {formatMeasurement(rule.threshold, rule.unit)}
          </span>
        </div>
      </div>

      {/* Defect severity warning / description */}
      {isFail && (
        <div className={cn("flex items-start gap-2 p-2.5 rounded-lg text-xs font-medium border mb-3", getSeverityColor(rule.severity))}>
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span className="leading-relaxed">
            <strong className="font-bold">{rule.severity} SEVERITY</strong> &mdash; {rule.description}
          </span>
        </div>
      )}

      {/* Quick Focus Button on card */}
      <div className="mt-auto pt-2 border-t border-zinc-800/60 flex items-center justify-between text-xs font-medium text-zinc-400 group-hover:text-zinc-200 transition-colors">
        <span className="flex items-center gap-1.5">
          <Eye className="w-3.5 h-3.5 text-indigo-400" />
          {isFail ? "Inspect defect in 3D" : "Locate feature in 3D"}
        </span>
        <ArrowRight className={cn(
          "w-3.5 h-3.5 transition-transform duration-200",
          isSelected ? "translate-x-1 text-indigo-400" : "text-zinc-500 group-hover:translate-x-1"
        )} />
      </div>
    </motion.div>
  );
}
