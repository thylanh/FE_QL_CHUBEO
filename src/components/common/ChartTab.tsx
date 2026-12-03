import React, { useState } from "react";
import type { ReportOverviewPeriod } from "@/type/interface";

type ChartTabProps = {
  value?: ReportOverviewPeriod;
  onChange?: (period: ReportOverviewPeriod) => void;
};

const ChartTab: React.FC<ChartTabProps> = ({ value, onChange }) => {
  const [internalValue, setInternalValue] = useState<ReportOverviewPeriod>("year");
  const selected = value ?? internalValue;

  const handleSelect = (next: ReportOverviewPeriod) => {
    if (onChange) {
      onChange(next);
    } else {
      setInternalValue(next);
    }
  };

  const getButtonClass = (option: ReportOverviewPeriod) =>
    selected === option
      ? "shadow-xs text-amber-700 font-semibold bg-white border border-amber-200/80 dark:bg-gray-800 dark:text-amber-400 dark:border-amber-500/20"
      : "text-gray-500 hover:text-gray-800 dark:text-gray-400";

  return (
    <div className="flex items-center gap-0.5 rounded-lg bg-gray-100 p-0.5 dark:bg-gray-900">
      <button
        type="button"
        onClick={() => handleSelect("month")}
        className={`px-3 py-2 font-medium w-full rounded-md text-theme-sm hover:text-gray-900 dark:hover:text-white ${getButtonClass("month")}`}
      >
        Theo tháng
      </button>

      <button
        type="button"
        onClick={() => handleSelect("quarter")}
        className={`px-3 py-2 font-medium w-full rounded-md text-theme-sm hover:text-gray-900 dark:hover:text-white ${getButtonClass("quarter")}`}
      >
        Theo quý
      </button>

      <button
        type="button"
        onClick={() => handleSelect("year")}
        className={`px-3 py-2 font-medium w-full rounded-md text-theme-sm hover:text-gray-900 dark:hover:text-white ${getButtonClass("year")}`}
      >
        Theo năm
      </button>
    </div>
  );
};

export default ChartTab;
