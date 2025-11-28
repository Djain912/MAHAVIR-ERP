/**
 * Card Component
 * Reusable card with consistent theme styling
 */

import React from 'react';

const Card = ({ title, children, className = '', actions, icon: Icon, noPadding = false }) => {
  return (
    <div className={`bg-white rounded-xl shadow-card hover:shadow-card-hover transition-all duration-200 border border-slate-100 ${className}`}>
      {title && (
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-2">
            {Icon && <Icon className="text-slate-600" size={18} />}
            <h2 className="text-base font-bold text-slate-800">{title}</h2>
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </div>
  );
};

export default Card;
