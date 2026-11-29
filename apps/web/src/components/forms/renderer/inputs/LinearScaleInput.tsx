"use client";

import type { LinearScaleConfig } from "@/types/forms";
import type { InstituteTheme } from "@/lib/theme";

interface LinearScaleInputProps {
  config?: LinearScaleConfig;
  value?: number | null;
  onChange: (val: number) => void;
  disabled?: boolean;
  theme?: InstituteTheme;
}

export default function LinearScaleInput({
  config,
  value,
  onChange,
  disabled = false,
  theme,
}: LinearScaleInputProps) {
  const min = config?.min ?? 1;
  const max = config?.max ?? 5;
  const numbers = Array.from({ length: max - min + 1 }, (_, i) => min + i);
  const primaryColor = theme?.colors?.primary || "#3B82F6";

  return (
    <div className="min-w-0 pt-3">
      <div className="flex flex-wrap items-center justify-between gap-2 sm:justify-center sm:gap-4">
        {config?.minLabel && (
          <span className="min-w-0 flex-1 text-xs wrap-anywhere text-slate-600 sm:max-w-28 sm:flex-none sm:text-right dark:text-[#8B92A5]">
            <span className="sm:hidden">{min} · </span>{config.minLabel}
          </span>
        )}

        <div className="order-last flex min-w-0 basis-full flex-wrap items-center gap-2 sm:order-none sm:basis-auto sm:justify-center sm:gap-3">
          {numbers.map((num) => {
            const isSelected = value === num;

            return (
              <button
                key={num}
                type="button"
                aria-pressed={isSelected}
                disabled={disabled}
                onClick={() => onChange(num)}
                className={`size-11 shrink-0 rounded-xl text-sm font-bold flex items-center justify-center transition-all ${
                  isSelected
                    ? "bg-primary text-white shadow-md scale-105"
                    : "bg-slate-100 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 text-slate-700 dark:text-slate-200 border border-slate-200/60 dark:border-white/10"
                }`}
                style={{ backgroundColor: isSelected ? primaryColor : undefined }}
              >
                {num}
              </button>
            );
          })}
        </div>

        {config?.maxLabel && (
          <span className="ml-auto min-w-0 flex-1 text-right text-xs wrap-anywhere text-slate-600 sm:ml-0 sm:max-w-28 sm:flex-none sm:text-left dark:text-[#8B92A5]">
            <span className="sm:hidden">{max} · </span>{config.maxLabel}
          </span>
        )}
      </div>
    </div>
  );
}
