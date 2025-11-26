/**
 * Card Component
 * Reusable card component for displaying content
 */

import React from 'react';

const Card = ({ title, children, className = '', actions, icon: Icon }) => {
  return (
    <div className={`bg-white rounded-xl shadow-card hover:shadow-card-hover transition-all duration-200 ${className}`}>
      {title && (
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between">
          <div className="flex items-center space-x-2">
            {Icon && <Icon className="text-gray-700" size={18} />}
            <h2 className="text-base font-bold text-gray-900">{title}</h2>
          </div>
          {actions && <div className="flex items-center space-x-2">{actions}</div>}
        </div>
      )}
      <div className="p-5">{children}</div>
    </div>
  );
};

export default Card;
