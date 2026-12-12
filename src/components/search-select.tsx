'use client';

import { useEffect, useId, useRef, useState } from 'react';

type Option = { id: string; name: string; email?: string };

export default function SearchSelect({
  label, options, value, onChange, name, required, emptyLabel, className = '',
}: {
  label: string;
  options: Option[];
  value: string;
  onChange: (value: string) => void;
  name?: string;
  required?: boolean;
  emptyLabel?: string;
  className?: string;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState<string | null>(null);
  const [active, setActive] = useState(-1);
  const selected = options.find(option => option.id === value);
  const term = query?.trim().toLowerCase() ?? '';
  const suggestions = term ? options.filter(option =>
    option.name.toLowerCase().includes(term) || option.email?.toLowerCase().includes(term),
  ).slice(0, 8) : [];
  const open = query !== null && term.length > 0;

  useEffect(() => {
    input.current?.setCustomValidity(required && !selected ? 'Choose an option from the search results.' : '');
  }, [required, selected]);

  function choose(option: Option) {
    onChange(option.id);
    setQuery(null);
    setActive(-1);
  }

  return <div className={`relative min-w-0 ${className}`}>
    <input
      ref={input}
      type="text"
      role="combobox"
      aria-label={label}
      aria-autocomplete="list"
      aria-expanded={open}
      aria-controls={open ? id : undefined}
      aria-activedescendant={open && suggestions[active] ? `${id}-${active}` : undefined}
      autoComplete="off"
      className={`field ${value && emptyLabel ? 'pr-8' : ''}`}
      placeholder={emptyLabel || label}
      value={query ?? selected?.name ?? ''}
      required={required}
      onFocus={event => event.currentTarget.select()}
      onChange={event => { setQuery(event.target.value); setActive(0); }}
      onBlur={() => { setQuery(null); setActive(-1); }}
      onKeyDown={event => {
        if (event.key === 'Escape' && query !== null) {
          event.stopPropagation();
          setQuery(null);
          setActive(-1);
        } else if (open && suggestions.length && ['ArrowDown', 'ArrowUp'].includes(event.key)) {
          event.preventDefault();
          const step = event.key === 'ArrowDown' ? 1 : -1;
          setActive(index => (index + step + suggestions.length) % suggestions.length);
        } else if (open && event.key === 'Enter') {
          event.preventDefault();
          if (suggestions[active]) choose(suggestions[active]);
        }
      }}
    />
    {name && <input type="hidden" name={name} value={selected?.id ?? ''} />}
    {value && emptyLabel && <button type="button" aria-label={`Clear ${label.toLowerCase()}`} className="absolute inset-y-0 right-0 px-3 text-slate-500"
      onClick={() => { onChange(''); setQuery(null); input.current?.focus(); }}>×</button>}
    {open && <div className="absolute z-30 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-slate-200 bg-white shadow-lg">
      <ul id={id} role="listbox" aria-label={label}>
        {suggestions.map((option, index) => <li key={option.id} id={`${id}-${index}`} role="option" aria-selected={index === active}
          className={`cursor-pointer px-3 py-2 text-sm ${index === active ? 'bg-slate-100' : ''}`}
          onMouseDown={event => event.preventDefault()} onClick={() => choose(option)}>
          <span className="block font-medium">{option.name}</span>
          {option.email && <span className="block break-all text-xs text-slate-500">{option.email}</span>}
        </li>)}
      </ul>
      {!suggestions.length && <div role="status" className="px-3 py-2 text-sm text-slate-500">No matches</div>}
    </div>}
  </div>;
}
