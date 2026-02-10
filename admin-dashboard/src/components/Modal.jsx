/**
 * Modal Component
 * Modern minimal modal styling
 */

import React from 'react';
import { FaTimes } from 'react-icons/fa';

const Modal = ({ isOpen, onClose, title, children, size = 'md', icon: Icon }) => {
  if (!isOpen) return null;

  const sizeClasses = {
    sm: 'max-w-md',
    md: 'max-w-2xl',
    lg: 'max-w-4xl',
    xl: 'max-w-6xl',
    full: 'max-w-[95vw]',
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto">
      <div className="flex items-center justify-center min-h-screen px-4 pt-4 pb-20 text-center sm:block sm:p-0">
        {/* Overlay */}
        <div
          className="fixed inset-0 bg-black/40"
          onClick={onClose}
        />

        {/* Modal */}
        <div className={`inline-block align-bottom bg-white text-left overflow-hidden transform transition-all sm:my-8 sm:align-middle w-full ${sizeClasses[size]} rounded-lg border border-gray-200 shadow-xl`}>
          {/* Header */}
          <div className="px-5 py-3.5 border-b border-gray-200 flex items-center justify-between bg-gray-50">
            <div className="flex items-center gap-2">
              {Icon && <Icon className="text-gray-400" size={15} />}
              <h3 className="text-sm font-semibold text-gray-900">{title}</h3>
            </div>
            <button
              onClick={onClose}
              className="text-gray-400 hover:text-gray-600 p-1 hover:bg-gray-200 rounded transition-colors"
            >
              <FaTimes size={12} />
            </button>
          </div>

          {/* Content */}
          <div className="px-5 py-4 bg-white text-sm">{children}</div>
        </div>
      </div>
    </div>
  );
};

export default Modal;
