import React from 'react';
import { Moon } from 'lucide-react';
import { Field, TextInput, NumberInput, DateInput, TimeInput, DateTimeInput, SelectInput, TextArea } from '@m/components/ui';
import { OptionPicker } from '@m/components/Pickers';
import { nightsBetween } from '@m/shared/logic/services';

// Dibuja un campo del esquema con el teclado/selector adecuado para el celular.
export default function FieldRenderer({ field: f, form, setField, error }) {
  if (f.when && !f.when(form)) return null;
  const value = form[f.key];
  const opts = typeof f.options === 'function' ? f.options(form) : f.options;

  if (f.kind === 'nights') {
    const n = nightsBetween(form[f.from], form[f.to]);
    return (
      <div className="flex items-center gap-2 text-[13px] text-ink-2 -mt-1 px-1">
        <Moon className="w-4 h-4" /> {n ? `${n} noche${n > 1 ? 's' : ''}` : 'Las noches se calculan con las fechas'}
      </div>
    );
  }

  let input;
  switch (f.kind) {
    case 'number':
      input = <NumberInput value={value} onChange={(v) => setField(f.key, v)} error={error} />;
      break;
    case 'int':
      input = <NumberInput decimals={false} value={value} onChange={(v) => setField(f.key, v)} error={error} />;
      break;
    case 'date':
      input = <DateInput value={value} onChange={(v) => setField(f.key, v)} min={f.min ? form[f.min] || undefined : undefined} error={error} />;
      break;
    case 'time':
      input = <TimeInput value={value} onChange={(v) => setField(f.key, v)} error={error} />;
      break;
    case 'datetime':
      input = <DateTimeInput value={value} onChange={(v) => setField(f.key, v)} error={error} />;
      break;
    case 'select':
      input = <SelectInput value={value ?? f.default ?? ''} onChange={(v) => setField(f.key, v)} options={opts || []} error={error} />;
      break;
    case 'picker':
      input = <OptionPicker title={f.label} value={value} onChange={(v) => setField(f.key, v, f.resets)} options={opts || []} error={error} />;
      break;
    case 'textarea':
      input = <TextArea value={value || ''} onChange={(e) => setField(f.key, e.target.value)} error={error} />;
      break;
    default:
      input = (
        <TextInput
          value={value || ''}
          onChange={(e) => setField(f.key, e.target.value)}
          placeholder={f.placeholder}
          autoCapitalize={f.autoCapitalize || 'sentences'}
          enterKeyHint="next"
          error={error}
        />
      );
  }

  return (
    <Field label={f.label} error={error} className={f.half ? '' : 'col-span-2'}>
      {input}
    </Field>
  );
}
