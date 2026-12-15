'use client';

import SearchSelect from './search-select';

type Employee = { id: string; name: string; email?: string };

export default function EmployeeMultiSelect({ label, options, selected, onChange }: {
  label: string;
  options: Employee[];
  selected: Employee[];
  onChange: (employees: Employee[]) => void;
}) {
  const available = options.filter(person => !selected.some(employee => employee.id === person.id));

  return <>
    <SearchSelect label={label} options={available} value="" onChange={id => {
      const employee = available.find(person => person.id === id);
      if (employee) onChange([...selected, employee]);
    }} />
    {selected.length > 0 && <ul className="mt-2 flex flex-wrap gap-2" aria-label="Selected employees">
      {selected.map(employee => <li key={employee.id}>
        <button type="button" className="rounded-full bg-slate-100 px-3 py-1 text-sm" aria-label={`Remove ${employee.name}`}
          onClick={() => onChange(selected.filter(person => person.id !== employee.id))}>{employee.name} &times;</button>
      </li>)}
    </ul>}
  </>;
}
