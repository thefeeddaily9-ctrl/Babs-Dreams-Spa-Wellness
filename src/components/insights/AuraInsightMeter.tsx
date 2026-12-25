import React, { useId, useMemo, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { ChevronDown } from 'lucide-react';
import { triggerHaptic } from '@/src/utils/haptics';

export interface AuraInsightSegment {
  id: string;
  label: string;
  value: number;
  color: string;
  displayValue?: string;
  detail?: string;
}

export interface AuraInsightMeterProps {
  title: string;
  subtitle?: string;
  segments: AuraInsightSegment[];
  capacity: number | null; // null = not configured (renders honest empty/unconfigured state)
  unit?: string;
  centerLabel?: string;
  remainingLabel?: string;
  unconfiguredMessage?: string;
  emptyMessage?: string;
  expandLabel?: string;
  collapseLabel?: string;
  defaultExpanded?: boolean;
  onSelectSegment?: (segmentId: string | null) => void;
  size?: 'sm' | 'md';
  className?: string;
}

/**
 * ContextMeter-inspired segmented circular usage & health meter for AURA management.
 * Supports smooth Framer Motion transitions, selectable segments, expandable breakdown,
 * reduced-motion respect, keyboard accessibility, and honest unconfigured/empty states.
 */
export const AuraInsightMeter: React.FC<AuraInsightMeterProps> = ({
  title,
  subtitle,
  segments,
  capacity,
  unit = '',
  centerLabel,
  remainingLabel = 'Remaining',
  unconfiguredMessage = 'Capacity not configured.',
  emptyMessage = 'No recorded data yet.',
  expandLabel = 'Breakdown',
  collapseLabel = 'Hide',
  defaultExpanded = false,
  onSelectSegment,
  size = 'md',
  className = '',
}) => {
  const [expanded, setExpanded] = useState(defaultExpanded);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const reduceMotion = useReducedMotion();
  const panelId = useId();
  const titleId = useId();

  const isConfigured = typeof capacity === 'number' && Number.isFinite(capacity) && capacity > 0;
  const totalUsed = useMemo(
    () => segments.reduce((sum, s) => sum + Math.max(0, Number.isFinite(s.value) ? s.value : 0), 0),
    [segments]
  );

  const percent = isConfigured ? Math.min(100, Math.round((totalUsed / capacity) * 100)) : null;
  const remaining = isConfigured ? Math.max(0, capacity - totalUsed) : null;

  const activeSegment = selectedId ? segments.find((s) => s.id === selectedId) ?? null : null;

  // SVG circular geometry
  const dim = size === 'sm' ? 112 : 136;
  const strokeWidth = size === 'sm' ? 10 : 12;
  const radius = (dim - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const gapPx = segments.filter((s) => s.value > 0).length > 1 ? 4 : 0;

  const arcSegments = useMemo(() => {
    if (!isConfigured) return [];
    let offset = 0;
    const denominator = Math.max(capacity, totalUsed, 1);
    return segments
      .filter((s) => s.value > 0)
      .map((s) => {
        const rawLen = (Math.max(0, s.value) / denominator) * circumference;
        const length = Math.max(2, rawLen - gapPx);
        const startOffset = offset;
        offset += rawLen;
        return {
          ...s,
          dashArray: `${length} ${Math.max(0, circumference - length)}`,
          dashOffset: -startOffset,
          pct: Math.round((s.value / denominator) * 100),
        };
      });
  }, [segments, capacity, totalUsed, isConfigured, circumference, gapPx]);

  const handleToggleSelect = (id: string) => {
    triggerHaptic('selection');
    const next = selectedId === id ? null : id;
    setSelectedId(next);
    onSelectSegment?.(next);
  };

  return (
    <section
      aria-labelledby={titleId}
      className={`bg-white/94 backdrop-blur-md border border-[#E8E5DA] rounded-2xl p-5 flex flex-col gap-4 text-start shadow-[0_6px_22px_-16px_rgba(32,61,42,0.14)] ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h3 id={titleId} className="font-serif text-xl font-medium text-[#203D2A] leading-tight">
            {title}
          </h3>
          {subtitle && <p className="mt-0.5 text-xs text-[#777B73]">{subtitle}</p>}
        </div>
        {isConfigured && (
          <button
            type="button"
            aria-expanded={expanded}
            aria-controls={panelId}
            onClick={() => {
              triggerHaptic('light');
              setExpanded((prev) => !prev);
            }}
            className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-[#315B36] bg-[#65A84F]/10 hover:bg-[#65A84F]/18 transition-colors cursor-pointer shrink-0"
          >
            <span>{expanded ? collapseLabel : expandLabel}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-200 ${
                expanded ? 'rotate-180' : ''
              }`}
            />
          </button>
        )}
      </div>

      {!isConfigured ? (
        <div className="flex items-center gap-4 py-2">
          <div
            aria-hidden="true"
            className="shrink-0 rounded-full border-[10px] border-[#E8E5DA]/80 flex items-center justify-center"
            style={{ width: dim, height: dim }}
          >
            <span className="font-mono text-xs text-[#777B73]">—</span>
          </div>
          <div className="space-y-1 min-w-0">
            <p className="text-sm font-medium text-[#203D2A]">{unconfiguredMessage}</p>
            {segments.length > 0 && totalUsed > 0 && (
              <p className="text-xs text-[#777B73] tabular-nums ltr-isolate">
                {totalUsed}
                {unit ? ` ${unit}` : ''}
              </p>
            )}
          </div>
        </div>
      ) : (
        <div className="flex items-center gap-5 flex-wrap sm:flex-nowrap">
          <div
            className="relative shrink-0 flex items-center justify-center"
            style={{ width: dim, height: dim }}
            role="img"
            aria-label={`${title}: ${percent}% (${totalUsed} / ${capacity}${unit ? ` ${unit}` : ''})`}
          >
            <svg width={dim} height={dim} viewBox={`0 0 ${dim} ${dim}`} className="-rotate-90">
              {/* Background track */}
              <circle
                cx={dim / 2}
                cy={dim / 2}
                r={radius}
                fill="none"
                stroke="#E8E5DA"
                strokeWidth={strokeWidth}
              />
              {arcSegments.map((seg) => {
                const isSelected = selectedId === seg.id;
                const dimmed = selectedId !== null && !isSelected;
                return (
                  <motion.circle
                    key={seg.id}
                    cx={dim / 2}
                    cy={dim / 2}
                    r={radius}
                    fill="none"
                    stroke={seg.color}
                    strokeWidth={isSelected ? strokeWidth + 2 : strokeWidth}
                    strokeLinecap="round"
                    strokeDasharray={seg.dashArray}
                    strokeDashoffset={seg.dashOffset}
                    initial={reduceMotion ? false : { opacity: 0, strokeDashoffset: circumference * 0.15 }}
                    animate={{
                      opacity: dimmed ? 0.28 : 1,
                      strokeDashoffset: seg.dashOffset,
                    }}
                    transition={
                      reduceMotion
                        ? { duration: 0 }
                        : { duration: 0.55, ease: [0.16, 1, 0.3, 1] }
                    }
                    className="cursor-pointer focus:outline-none"
                    onClick={() => handleToggleSelect(seg.id)}
                  />
                );
              })}
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center pointer-events-none px-2">
              <span className="num-display text-xl sm:text-[1.35rem] font-semibold text-[#203D2A] leading-none ltr-isolate">
                {activeSegment
                  ? activeSegment.displayValue ?? activeSegment.value
                  : `${percent}%`}
              </span>
              <span className="mt-1 text-[10px] font-medium text-[#777B73] truncate max-w-[82px]">
                {activeSegment
                  ? activeSegment.label
                  : centerLabel ?? `${totalUsed}/${capacity}`}
              </span>
            </div>
          </div>

          <div className="flex-1 min-w-[140px] space-y-2.5">
            {totalUsed === 0 ? (
              <p className="text-xs text-[#777B73]">{emptyMessage}</p>
            ) : (
              <>
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="text-[#777B73]">{remainingLabel}</span>
                  <span className="font-mono font-medium text-[#203D2A] tabular-nums ltr-isolate">
                    {remaining}
                    {unit ? ` ${unit}` : ''}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {segments.map((seg) => {
                    const isSelected = selectedId === seg.id;
                    return (
                      <button
                        key={seg.id}
                        type="button"
                        onClick={() => handleToggleSelect(seg.id)}
                        aria-pressed={isSelected}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-[11px] border transition-colors cursor-pointer ${
                          isSelected
                            ? 'bg-[#203D2A] text-[#F5F1E7] border-[#203D2A]'
                            : 'bg-[#F5F1E7]/70 text-[#292E29] border-[#E8E5DA] hover:border-[#65A84F]/60'
                        }`}
                      >
                        <span
                          className="h-2 w-2 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                          aria-hidden="true"
                        />
                        <span className="truncate max-w-[120px]">{seg.label}</span>
                        <span className="font-mono tabular-nums opacity-80 ltr-isolate">
                          {seg.displayValue ?? seg.value}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </div>
      )}

      <AnimatePresence initial={false}>
        {expanded && isConfigured && (
          <motion.div
            id={panelId}
            initial={reduceMotion ? false : { opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={reduceMotion ? undefined : { opacity: 0, height: 0 }}
            transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="pt-3 border-t border-[#E8E5DA] space-y-2">
              {segments.map((seg) => {
                const segPct = capacity > 0 ? Math.min(100, Math.round((seg.value / capacity) * 100)) : 0;
                const isSelected = selectedId === seg.id;
                return (
                  <button
                    key={seg.id}
                    type="button"
                    onClick={() => handleToggleSelect(seg.id)}
                    className={`w-full text-start rounded-xl px-3 py-2 transition-colors cursor-pointer ${
                      isSelected ? 'bg-[#65A84F]/10' : 'hover:bg-[#F5F1E7]/80'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <span className="inline-flex items-center gap-2 font-medium text-[#203D2A]">
                        <span
                          className="h-2.5 w-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: seg.color }}
                        />
                        {seg.label}
                      </span>
                      <span className="font-mono text-[11px] text-[#777B73] tabular-nums ltr-isolate">
                        {seg.displayValue ?? seg.value}
                        {unit ? ` ${unit}` : ''} · {segPct}%
                      </span>
                    </div>
                    <div className="mt-1.5 h-1.5 w-full rounded-full bg-[#E8E5DA] overflow-hidden">
                      <motion.div
                        className="h-full rounded-full"
                        style={{ backgroundColor: seg.color }}
                        initial={reduceMotion ? false : { width: 0 }}
                        animate={{ width: `${segPct}%` }}
                        transition={reduceMotion ? { duration: 0 } : { duration: 0.45, ease: [0.16, 1, 0.3, 1] }}
                      />
                    </div>
                    {seg.detail && (
                      <p className="mt-1 text-[11px] text-[#777B73]">{seg.detail}</p>
                    )}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
};
