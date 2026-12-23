import React from 'react';
import { Clock } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatTime24, generateTimeSlots24, pad2, toTime24String } from '@/src/utils/timeFormat';
import { triggerHaptic } from '@/src/utils/haptics';

interface TimePicker24hProps {
  value: string;
  onChange: (nextTime24: string) => void;
  id?: string;
  label?: string;
  minuteStep?: 15 | 30 | 5;
  className?: string;
}

/**
 * Reusable strict 24-hour time picker (00:00–23:59).
 * Locked to LTR numerals so times always read cleanly in Arabic RTL.
 */
export const TimePicker24h: React.FC<TimePicker24hProps> = ({
  value,
  onChange,
  id,
  label,
  minuteStep = 15,
  className = '',
}) => {
  const { t } = useTranslation();
  const normalized = toTime24String(value);
  const [hourStr, minStr] = normalized.split(':');
  const currentH = Number(hourStr);
  const currentM = Number(minStr);

  const hours = Array.from({ length: 24 }, (_, i) => i);
  const minutes: number[] = [];
  for (let m = 0; m < 60; m += minuteStep) {
    minutes.push(m);
  }
  if (!minutes.includes(currentM)) {
    minutes.push(currentM);
    minutes.sort((a, b) => a - b);
  }

  return (
    <div className={`flex flex-col gap-1.5 text-start ${className}`}>
      {label && (
        <label htmlFor={id} className="text-xs font-medium text-[#292E29]">
          {label} <span className="text-[#777B73] font-normal">({t('common.time24Badge')})</span>
        </label>
      )}
      <div
        dir="ltr"
        className="inline-flex items-center gap-2 rounded-xl bg-white/88 backdrop-blur-md border border-[#E8E5DA] px-3 py-2 focus-within:border-[#65A84F] focus-within:ring-2 focus-within:ring-[#65A84F]/15"
      >
        <Clock className="h-4 w-4 text-[#A8794F] shrink-0" />
        <select
          id={id}
          aria-label="Hour (24-hour format)"
          value={currentH}
          onChange={(e) => {
            triggerHaptic('selection');
            onChange(formatTime24(Number(e.target.value), currentM));
          }}
          className="bg-transparent font-mono text-sm text-[#203D2A] tabular-nums focus:outline-none cursor-pointer"
        >
          {hours.map((h) => (
            <option key={h} value={h}>
              {pad2(h)}
            </option>
          ))}
        </select>
        <span className="font-mono text-sm text-[#777B73]">:</span>
        <select
          aria-label="Minutes"
          value={currentM}
          onChange={(e) => {
            triggerHaptic('selection');
            onChange(formatTime24(currentH, Number(e.target.value)));
          }}
          className="bg-transparent font-mono text-sm text-[#203D2A] tabular-nums focus:outline-none cursor-pointer"
        >
          {minutes.map((m) => (
            <option key={m} value={m}>
              {pad2(m)}
            </option>
          ))}
        </select>
        <span className="ms-auto text-[11px] font-mono text-[#777B73]">24H</span>
      </div>
    </div>
  );
};

interface TimeSlotSelectorProps {
  value: string;
  onChange: (slot: string) => void;
  startHour?: number;
  endHour?: number;
  stepMinutes?: number;
  unavailableSlots?: string[];
  className?: string;
}

export const TimeSlotSelector: React.FC<TimeSlotSelectorProps> = ({
  value,
  onChange,
  startHour = 8,
  endHour = 21,
  stepMinutes = 60,
  unavailableSlots = [],
  className = '',
}) => {
  const slots = generateTimeSlots24(startHour, endHour, stepMinutes);

  return (
    <div dir="ltr" className={`grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-2.5 ${className}`}>
      {slots.map((slot) => {
        const disabled = unavailableSlots.includes(slot);
        const active = value === slot;
        return (
          <button
            key={slot}
            type="button"
            disabled={disabled}
            onClick={() => {
              triggerHaptic('selection');
              onChange(slot);
            }}
            className={`rounded-xl border px-3 py-2.5 font-mono text-sm tabular-nums transition-all cursor-pointer tactile-press ${
              active
                ? 'bg-[#65A84F] text-white border-[#65A84F] shadow-[0_8px_20px_-10px_rgba(49,91,54,0.6)]'
                : disabled
                ? 'bg-[#EAE8E1]/65 text-[#777B73]/50 border-[#E8E5DA] cursor-not-allowed line-through'
                : 'bg-white/80 text-[#292E29] border-[#E8E5DA] hover:border-[#65A84F]/60 hover:bg-white'
            }`}
          >
            {slot}
          </button>
        );
      })}
    </div>
  );
};
