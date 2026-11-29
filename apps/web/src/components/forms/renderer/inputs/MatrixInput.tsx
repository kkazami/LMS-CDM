"use client";

import type { MatrixConfig } from "@/types/forms";
import type { InstituteTheme } from "@/lib/theme";

interface MatrixInputProps {
  config?: MatrixConfig;
  value?: Record<string, string> | null;
  onChange: (matrix: Record<string, string>) => void;
  disabled?: boolean;
  theme?: InstituteTheme;
}

export default function MatrixInput({
  config,
  value = {},
  onChange,
  disabled = false,
  theme,
}: MatrixInputProps) {
  const rows = config?.rows || [];
  const columns = config?.columns || [];
  const matrix = value || {};
  const primaryColor = theme?.colors?.primary || "#3B82F6";

  const handleSelect = (row: string, col: string | undefined) => {
    if (disabled || col === undefined) return;
    onChange({
      ...matrix,
      [row]: col,
    });
  };

  return (
    <div className="min-w-0 overflow-x-auto pt-2">
      <div className="divide-y divide-slate-200 sm:hidden dark:divide-white/10">
        {rows.map((row, rowIndex) => (
          <label key={rowIndex} className="grid min-w-0 gap-1.5 py-3 first:pt-0">
            <span className="text-sm font-medium wrap-anywhere text-slate-800 dark:text-white">{row}</span>
            <select
              value={columns.indexOf(matrix[row])}
              onChange={event => handleSelect(row, columns[Number(event.target.value)])}
              disabled={disabled}
              className="min-h-11 w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 text-base text-slate-800 disabled:opacity-60 dark:border-white/20 dark:bg-slate-900 dark:text-white"
            >
              <option value={-1} disabled>Choose an answer</option>
              {columns.map((column, columnIndex) => <option key={columnIndex} value={columnIndex}>{column}</option>)}
            </select>
          </label>
        ))}
      </div>
      <table className="hidden w-full min-w-[360px] border-collapse text-left text-xs sm:table">
        <thead>
          <tr className="border-b border-slate-200 dark:border-white/10">
            <th className="py-2.5 px-3 font-semibold text-slate-500 uppercase text-[10px]"></th>
            {columns.map((col, idx) => (
              <th
                key={idx}
                className="py-2.5 px-3 font-bold text-center text-slate-700 dark:text-slate-300"
              >
                {col}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-white/5">
          {rows.map((row, rIdx) => (
            <tr key={rIdx} className="hover:bg-slate-50/50 dark:hover:bg-white/[0.02]">
              <th scope="row" className="py-3 px-3 font-medium text-slate-800 dark:text-white">
                {row}
              </th>
              {columns.map((col, cIdx) => {
                const isSelected = matrix[row] === col;

                return (
                  <td key={cIdx} className="py-3 px-3 text-center">
                    <button
                      type="button"
                      aria-label={`${row}: ${col}`}
                      aria-pressed={isSelected}
                      disabled={disabled}
                      onClick={() => handleSelect(row, col)}
                      className={`w-5 h-5 rounded-full border mx-auto flex items-center justify-center transition-all ${
                        isSelected
                          ? "border-primary bg-primary text-white"
                          : "border-slate-300 dark:border-white/30 hover:border-slate-400"
                      }`}
                      style={{
                        backgroundColor: isSelected ? primaryColor : undefined,
                        borderColor: isSelected ? primaryColor : undefined,
                      }}
                    >
                      {isSelected && <div className="w-2 h-2 rounded-full bg-white" />}
                    </button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
