/**
 * Frontend Performance Optimization Utilities
 * Lightweight utilities for React performance without additional dependencies
 */

/**
 * Debounce function - delays execution until user stops typing
 * Use for search inputs, filters, etc.
 * @param {Function} func - Function to debounce
 * @param {number} wait - Wait time in ms (default: 300ms)
 */
export const debounce = (func, wait = 300) => {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
};

/**
 * Throttle function - limits execution to once per interval
 * Use for scroll handlers, resize handlers, etc.
 * @param {Function} func - Function to throttle
 * @param {number} limit - Minimum time between calls (default: 100ms)
 */
export const throttle = (func, limit = 100) => {
  let inThrottle;
  return function (...args) {
    if (!inThrottle) {
      func.apply(this, args);
      inThrottle = true;
      setTimeout(() => (inThrottle = false), limit);
    }
  };
};

/**
 * Memoize function results - cache expensive computations
 * Use for heavy calculations that repeat with same inputs
 */
export const memoize = (fn) => {
  const cache = new Map();
  return (...args) => {
    const key = JSON.stringify(args);
    if (cache.has(key)) return cache.get(key);
    const result = fn(...args);
    cache.set(key, result);
    // Keep cache from growing indefinitely
    if (cache.size > 100) {
      const firstKey = cache.keys().next().value;
      cache.delete(firstKey);
    }
    return result;
  };
};

/**
 * Chunk array for pagination/batching
 * @param {Array} array - Array to chunk
 * @param {number} size - Chunk size
 */
export const chunkArray = (array, size = 50) => {
  const chunks = [];
  for (let i = 0; i < array.length; i += size) {
    chunks.push(array.slice(i, i + size));
  }
  return chunks;
};

/**
 * Format large numbers with abbreviation
 * 1234567 -> 1.23M
 */
export const formatLargeNumber = (num) => {
  if (num >= 1e7) return (num / 1e7).toFixed(2) + 'Cr';
  if (num >= 1e5) return (num / 1e5).toFixed(2) + 'L';
  if (num >= 1000) return (num / 1000).toFixed(1) + 'K';
  return num.toLocaleString('en-IN');
};

/**
 * Lazy load images - use Intersection Observer
 * Apply to images that are below the fold
 */
export const lazyLoadImage = (imgElement, src) => {
  const observer = new IntersectionObserver((entries) => {
    entries.forEach((entry) => {
      if (entry.isIntersecting) {
        imgElement.src = src;
        observer.unobserve(imgElement);
      }
    });
  });
  observer.observe(imgElement);
};

/**
 * LocalStorage with expiry - for caching API responses client-side
 */
export const storageWithExpiry = {
  set: (key, value, ttlMinutes = 5) => {
    const item = {
      value,
      expiry: Date.now() + ttlMinutes * 60 * 1000,
    };
    localStorage.setItem(key, JSON.stringify(item));
  },
  
  get: (key) => {
    const itemStr = localStorage.getItem(key);
    if (!itemStr) return null;
    
    try {
      const item = JSON.parse(itemStr);
      if (Date.now() > item.expiry) {
        localStorage.removeItem(key);
        return null;
      }
      return item.value;
    } catch {
      return null;
    }
  },
  
  remove: (key) => localStorage.removeItem(key),
  
  clear: () => localStorage.clear(),
};

/**
 * Request deduplication - prevents duplicate API calls
 * Useful when same data is requested multiple times simultaneously
 */
const pendingRequests = new Map();

export const dedupedFetch = async (url, options = {}) => {
  const key = `${options.method || 'GET'}:${url}`;
  
  // If request is already pending, return its promise
  if (pendingRequests.has(key)) {
    return pendingRequests.get(key);
  }
  
  // Create new request
  const promise = fetch(url, options)
    .then(res => res.json())
    .finally(() => pendingRequests.delete(key));
  
  pendingRequests.set(key, promise);
  return promise;
};

/**
 * Pagination helper hook data
 */
export const getPaginationRange = (currentPage, totalPages, siblingCount = 1) => {
  const totalNumbers = siblingCount * 2 + 3; // siblings + first + last + current
  const totalBlocks = totalNumbers + 2; // + 2 for dots

  if (totalPages <= totalBlocks) {
    return Array.from({ length: totalPages }, (_, i) => i + 1);
  }

  const leftSiblingIndex = Math.max(currentPage - siblingCount, 1);
  const rightSiblingIndex = Math.min(currentPage + siblingCount, totalPages);

  const shouldShowLeftDots = leftSiblingIndex > 2;
  const shouldShowRightDots = rightSiblingIndex < totalPages - 1;

  if (!shouldShowLeftDots && shouldShowRightDots) {
    const leftRange = Array.from({ length: 3 + 2 * siblingCount }, (_, i) => i + 1);
    return [...leftRange, '...', totalPages];
  }

  if (shouldShowLeftDots && !shouldShowRightDots) {
    const rightRange = Array.from(
      { length: 3 + 2 * siblingCount },
      (_, i) => totalPages - (3 + 2 * siblingCount) + i + 1
    );
    return [1, '...', ...rightRange];
  }

  if (shouldShowLeftDots && shouldShowRightDots) {
    const middleRange = Array.from(
      { length: rightSiblingIndex - leftSiblingIndex + 1 },
      (_, i) => leftSiblingIndex + i
    );
    return [1, '...', ...middleRange, '...', totalPages];
  }

  return [];
};

/**
 * Virtual scroll helper - for rendering only visible items
 * @param {number} totalItems - Total number of items
 * @param {number} itemHeight - Height of each item in px
 * @param {number} containerHeight - Visible container height
 * @param {number} scrollTop - Current scroll position
 * @param {number} overscan - Extra items to render above/below
 */
export const getVirtualRange = (
  totalItems,
  itemHeight,
  containerHeight,
  scrollTop,
  overscan = 3
) => {
  const startIndex = Math.max(0, Math.floor(scrollTop / itemHeight) - overscan);
  const visibleCount = Math.ceil(containerHeight / itemHeight);
  const endIndex = Math.min(totalItems - 1, startIndex + visibleCount + overscan * 2);

  return {
    startIndex,
    endIndex,
    offsetTop: startIndex * itemHeight,
    totalHeight: totalItems * itemHeight,
  };
};

export default {
  debounce,
  throttle,
  memoize,
  chunkArray,
  formatLargeNumber,
  lazyLoadImage,
  storageWithExpiry,
  dedupedFetch,
  getPaginationRange,
  getVirtualRange,
};
