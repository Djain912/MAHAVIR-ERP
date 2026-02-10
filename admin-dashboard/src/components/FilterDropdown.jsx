/**
 * FilterDropdown Component
 * Clean black & white filter dropdown
 */

import React from 'react';
import { ChevronDown } from 'lucide-react';

const FilterDropdown = ({
  label,
  value,
  onChange,
  options,
  icon: Icon,
  className = '',
}) => {
  return (
    <div className={`relative inline-block ${className}`}>
      <button
        className="inline-flex items-center gap-2 px-3 py-2 bg-white border border-gray-300 rounded text-sm font-medium text-black hover:bg-gray-50 focus:outline-none focus:ring-1 focus:ring-gray-400 transition-colors duration-100"
        onClick={(e) => {
          const select = e.currentTarget.nextElementSibling;
          if (select) select.click();
        }}
      >
        {Icon && <Icon className="w-4 h-4 text-gray-600" />}
        <span>{value || label}</span>
        <ChevronDown className="w-4 h-4 text-gray-600" />
      </button>
      <select
        value={value}
        onChange={onChange}
        className="absolute inset-0 opacity-0 cursor-pointer"
      >
        <option value="">{label}</option>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </div>
  );
};

export default FilterDropdown;
