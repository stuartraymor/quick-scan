// SPDX-License-Identifier: AGPL-3.0-only

interface UnitChoicesProps<Unit extends string> {
  labelId: string
  choices: readonly { id: Unit; label: string }[]
  value: Unit
  onChange: (unit: Unit) => void
}

export function UnitChoices<Unit extends string>({ labelId, choices, value, onChange }: UnitChoicesProps<Unit>) {
  return (
    <div className="keys" role="radiogroup" aria-labelledby={labelId}>
      {choices.map(({ id, label }) => (
        <button
          key={id}
          role="radio"
          aria-checked={value === id}
          className={value === id ? 'on' : undefined}
          data-test={`units-${id}`}
          onClick={() => onChange(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )
}
