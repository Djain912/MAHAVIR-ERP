/**
 * Table Component
 * Clean Excel-style table with minimal styling
 */

import React from 'react';

const Table = ({ children, className = '' }) => {
  return (
    <div className="w-full border border-gray-200 rounded-lg bg-white overflow-hidden">
      <table className={`w-full table-fixed border-collapse ${className}`}>
        {children}
      </table>
    </div>
  );
};

const TableHeader = ({ children, className = '' }) => {
  return (
    <thead className={`bg-gray-50 border-b border-gray-200 ${className}`}>
      {children}
    </thead>
  );
};

const TableBody = ({ children, className = '' }) => {
  return (
    <tbody className={`bg-white divide-y divide-gray-100 ${className}`}>
      {children}
    </tbody>
  );
};

const TableRow = ({ children, className = '', onClick, hover = true }) => {
  return (
    <tr 
      className={`${hover ? 'hover:bg-blue-50/40' : ''} ${onClick ? 'cursor-pointer' : ''} transition-colors duration-75 ${className}`}
      onClick={onClick}
    >
      {children}
    </tr>
  );
};

const TableHead = ({ children, className = '', align = 'left' }) => {
  const alignClasses = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
  };

  return (
    <th className={`px-3 py-2.5 text-xs font-semibold text-gray-500 uppercase tracking-wider border-r border-gray-100 last:border-r-0 ${alignClasses[align]} ${className}`}>
      {children}
    </th>
  );
};

const TableCell = ({ children, className = '', align = 'left' }) => {
  const alignClasses = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right',
  };

  return (
    <td className={`px-3 py-2 text-sm text-gray-900 border-r border-gray-100 last:border-r-0 break-words ${alignClasses[align]} ${className}`}>
      {children}
    </td>
  );
};

// Container with border
const TableContainer = ({ children, className = '' }) => {
  return (
    <div className={`bg-white border border-gray-200 rounded-lg overflow-hidden ${className}`}>
      {children}
    </div>
  );
};

Table.Header = TableHeader;
Table.Body = TableBody;
Table.Row = TableRow;
Table.Head = TableHead;
Table.Cell = TableCell;
Table.Container = TableContainer;

export default Table;
