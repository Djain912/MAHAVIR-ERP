/**
 * Table Component
 * Excel-style table with black & white styling
 */

import React from 'react';

const Table = ({ children, className = '' }) => {
  return (
    <div className="w-full border border-black bg-white overflow-hidden">
      <table className={`w-full table-fixed border-collapse ${className}`}>
        {children}
      </table>
    </div>
  );
};

const TableHeader = ({ children, className = '' }) => {
  return (
    <thead className={`bg-gray-100 border-b border-black ${className}`}>
      {children}
    </thead>
  );
};

const TableBody = ({ children, className = '' }) => {
  return (
    <tbody className={`bg-white ${className}`}>
      {children}
    </tbody>
  );
};

const TableRow = ({ children, className = '', onClick, hover = true }) => {
  return (
    <tr 
      className={`${hover ? 'hover:bg-gray-50' : ''} ${onClick ? 'cursor-pointer' : ''} transition-colors duration-75 border-b border-gray-300 last:border-b-0 ${className}`}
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
    <th className={`px-3 py-2 text-xs font-semibold text-black uppercase tracking-wide border-r border-black last:border-r-0 ${alignClasses[align]} ${className}`}>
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
    <td className={`px-3 py-2 text-sm text-black border-r border-gray-200 last:border-r-0 break-words ${alignClasses[align]} ${className}`}>
      {children}
    </td>
  );
};

// Container with border
const TableContainer = ({ children, className = '' }) => {
  return (
    <div className={`bg-white border border-black overflow-hidden ${className}`}>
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
