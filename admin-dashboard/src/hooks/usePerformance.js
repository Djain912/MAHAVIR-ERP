/**
 * Custom Hooks for Performance Optimization
 * These hooks help with common performance patterns in React
 */

import { useState, useEffect, useCallback, useMemo, useRef } from 'react';

/**
 * useDebounce - Debounces a value
 * Use for search inputs to prevent excessive API calls
 * 
 * @param {any} value - The value to debounce
 * @param {number} delay - Delay in ms (default: 300)
 * @returns {any} - Debounced value
 * 
 * @example
 * const [search, setSearch] = useState('');
 * const debouncedSearch = useDebounce(search, 300);
 * 
 * useEffect(() => {
 *   if (debouncedSearch) fetchResults(debouncedSearch);
 * }, [debouncedSearch]);
 */
export const useDebounce = (value, delay = 300) => {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedValue(value);
    }, delay);

    return () => clearTimeout(handler);
  }, [value, delay]);

  return debouncedValue;
};

/**
 * useDebouncedCallback - Debounces a callback function
 * 
 * @param {Function} callback - Function to debounce
 * @param {number} delay - Delay in ms
 * @returns {Function} - Debounced callback
 */
export const useDebouncedCallback = (callback, delay = 300) => {
  const timeoutRef = useRef(null);

  const debouncedCallback = useCallback((...args) => {
    if (timeoutRef.current) {
      clearTimeout(timeoutRef.current);
    }
    timeoutRef.current = setTimeout(() => {
      callback(...args);
    }, delay);
  }, [callback, delay]);

  useEffect(() => {
    return () => {
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
      }
    };
  }, []);

  return debouncedCallback;
};

/**
 * useThrottle - Throttles a value
 * Use for scroll/resize handlers
 * 
 * @param {any} value - Value to throttle
 * @param {number} limit - Minimum time between updates
 */
export const useThrottle = (value, limit = 100) => {
  const [throttledValue, setThrottledValue] = useState(value);
  const lastRan = useRef(Date.now());

  useEffect(() => {
    const handler = setTimeout(() => {
      if (Date.now() - lastRan.current >= limit) {
        setThrottledValue(value);
        lastRan.current = Date.now();
      }
    }, limit - (Date.now() - lastRan.current));

    return () => clearTimeout(handler);
  }, [value, limit]);

  return throttledValue;
};

/**
 * usePagination - Handles pagination state
 * 
 * @param {Object} options - Pagination options
 * @returns {Object} - Pagination state and handlers
 */
export const usePagination = ({ initialPage = 1, initialLimit = 50, total = 0 }) => {
  const [page, setPage] = useState(initialPage);
  const [limit, setLimit] = useState(initialLimit);

  const totalPages = useMemo(() => Math.ceil(total / limit), [total, limit]);
  const hasNext = page < totalPages;
  const hasPrev = page > 1;

  const nextPage = useCallback(() => {
    if (hasNext) setPage(p => p + 1);
  }, [hasNext]);

  const prevPage = useCallback(() => {
    if (hasPrev) setPage(p => p - 1);
  }, [hasPrev]);

  const goToPage = useCallback((pageNum) => {
    const validPage = Math.max(1, Math.min(pageNum, totalPages));
    setPage(validPage);
  }, [totalPages]);

  const reset = useCallback(() => {
    setPage(initialPage);
  }, [initialPage]);

  return {
    page,
    limit,
    totalPages,
    hasNext,
    hasPrev,
    nextPage,
    prevPage,
    goToPage,
    setLimit,
    reset,
    skip: (page - 1) * limit,
  };
};

/**
 * useLocalStorage - Persist state to localStorage
 * 
 * @param {string} key - Storage key
 * @param {any} initialValue - Default value
 */
export const useLocalStorage = (key, initialValue) => {
  const [storedValue, setStoredValue] = useState(() => {
    try {
      const item = window.localStorage.getItem(key);
      return item ? JSON.parse(item) : initialValue;
    } catch (error) {
      console.warn(`Error reading localStorage key "${key}":`, error);
      return initialValue;
    }
  });

  const setValue = useCallback((value) => {
    try {
      const valueToStore = value instanceof Function ? value(storedValue) : value;
      setStoredValue(valueToStore);
      window.localStorage.setItem(key, JSON.stringify(valueToStore));
    } catch (error) {
      console.warn(`Error setting localStorage key "${key}":`, error);
    }
  }, [key, storedValue]);

  return [storedValue, setValue];
};

/**
 * useIntersectionObserver - Detect when element is visible
 * Use for infinite scroll or lazy loading
 */
export const useIntersectionObserver = (options = {}) => {
  const [ref, setRef] = useState(null);
  const [isVisible, setIsVisible] = useState(false);

  useEffect(() => {
    if (!ref) return;

    const observer = new IntersectionObserver(([entry]) => {
      setIsVisible(entry.isIntersecting);
    }, options);

    observer.observe(ref);

    return () => observer.disconnect();
  }, [ref, options]);

  return [setRef, isVisible];
};

/**
 * useWindowSize - Track window dimensions
 * Throttled for performance
 */
export const useWindowSize = () => {
  const [size, setSize] = useState({
    width: window.innerWidth,
    height: window.innerHeight,
  });

  useEffect(() => {
    let timeoutId = null;
    
    const handleResize = () => {
      if (timeoutId) clearTimeout(timeoutId);
      timeoutId = setTimeout(() => {
        setSize({
          width: window.innerWidth,
          height: window.innerHeight,
        });
      }, 100);
    };

    window.addEventListener('resize', handleResize);
    return () => {
      window.removeEventListener('resize', handleResize);
      if (timeoutId) clearTimeout(timeoutId);
    };
  }, []);

  return size;
};

/**
 * usePrevious - Get previous value of a variable
 * Useful for comparison in useEffect
 */
export const usePrevious = (value) => {
  const ref = useRef();
  
  useEffect(() => {
    ref.current = value;
  }, [value]);
  
  return ref.current;
};

/**
 * useAsyncMemo - Memoize async computations
 * 
 * @param {Function} asyncFn - Async function to memoize
 * @param {Array} deps - Dependencies array
 */
export const useAsyncMemo = (asyncFn, deps) => {
  const [value, setValue] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    let mounted = true;
    setLoading(true);

    asyncFn()
      .then((result) => {
        if (mounted) {
          setValue(result);
          setLoading(false);
        }
      })
      .catch((err) => {
        if (mounted) {
          setError(err);
          setLoading(false);
        }
      });

    return () => {
      mounted = false;
    };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  return { value, loading, error };
};

export default {
  useDebounce,
  useDebouncedCallback,
  useThrottle,
  usePagination,
  useLocalStorage,
  useIntersectionObserver,
  useWindowSize,
  usePrevious,
  useAsyncMemo,
};
