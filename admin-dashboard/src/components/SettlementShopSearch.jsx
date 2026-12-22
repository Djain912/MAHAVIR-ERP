import React, { useEffect, useId, useRef, useState } from 'react';
import { searchSettlementShops } from '../services/cashCollectionService';

export default function SettlementShopSearch({ value, selectedId, onChange, onSelect, onKeyDown, placeholder, className }) {
  const listId = useId();
  const root = useRef(null);
  const selectedOption = useRef(null);
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState(-1);
  const [result, setResult] = useState(null);
  const query = (value || '').trim();
  const expanded = open && !selectedId && Boolean(query);
  const current = result?.query === query ? result : null;
  const shops = current?.shops || [];

  useEffect(() => {
    if (!expanded) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const shops = await searchSettlementShops(query, controller.signal);
        if (!controller.signal.aborted) setResult({ query, shops });
      } catch {
        if (!controller.signal.aborted) setResult({ query, error: true });
      }
    }, 180);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [expanded, query]);

  useEffect(() => {
    selectedOption.current?.scrollIntoView({ block: 'nearest' });
  }, [highlighted]);

  const choose = shop => {
    setOpen(false);
    setHighlighted(-1);
    onSelect(shop);
  };

  const handleKeyDown = event => {
    if (expanded) {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        setOpen(false);
        return;
      }
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        if (shops.length) setHighlighted(index => Math.min(shops.length - 1, Math.max(0, index + step)));
        return;
      }
      if (event.key === 'Enter' && (!current || shops.length)) {
        event.preventDefault();
        if (shops.length) choose(shops[Math.max(0, highlighted)]);
        return;
      }
    }
    onKeyDown?.(event);
  };

  return (
    <div ref={root} className="relative" onBlur={event => {
      if (!root.current?.contains(event.relatedTarget)) setOpen(false);
    }}>
      <input
        type="text"
        role="combobox"
        aria-label="Shop Name"
        aria-autocomplete="list"
        aria-expanded={expanded}
        aria-controls={expanded ? listId : undefined}
        aria-activedescendant={expanded && shops[highlighted] ? `${listId}-${highlighted}` : undefined}
        autoComplete="off"
        value={value || ''}
        placeholder={placeholder}
        className={className}
        onFocus={() => setOpen(true)}
        onChange={event => {
          setHighlighted(-1);
          setOpen(true);
          onChange(event.target.value);
        }}
        onKeyDown={handleKeyDown}
      />
      {expanded && (
        <div className="absolute z-30 mt-1 max-h-48 w-full min-w-56 overflow-y-auto rounded border border-slate-300 bg-white shadow-lg">
          <ul id={listId} role="listbox" aria-label="Matching shops">
            {shops.map((shop, index) => {
              const name = shop.shopName || shop.businessName || shop.name;
              return (
                <li
                  key={`${shop.type}-${shop._id}`}
                  id={`${listId}-${index}`}
                  ref={index === highlighted ? selectedOption : null}
                  role="option"
                  aria-selected={index === highlighted}
                  className={`cursor-pointer border-b border-slate-200 px-2 py-1.5 text-xs ${index === highlighted ? 'bg-indigo-50' : 'hover:bg-indigo-50'}`}
                  onMouseDown={event => event.preventDefault()}
                  onClick={() => choose(shop)}
                >
                  <div className="font-medium">{name}</div>
                  {shop.name && shop.name !== name && <div className="text-slate-600">{shop.name}</div>}
                  <div className="text-slate-500">
                    {[shop.type, shop.phone, !shop.phone && shop.address, shop.isPremium && 'Premium'].filter(Boolean).join(' · ')}
                  </div>
                </li>
              );
            })}
          </ul>
          {!shops.length && (
            <div role="status" className="px-2 py-1.5 text-xs text-slate-600">
              {!current ? 'Searching shops…' : current.error ? 'Could not search shops. Change the search or focus the field to retry.' : 'No matching shops'}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
