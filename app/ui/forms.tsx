import type { FormEvent, ReactNode } from 'react';
import { count } from './commands';
import type { send, Workspace } from './commands';

export type Run = (action: () => Promise<unknown>) => void;
export type Command = (payload: unknown, guard?: (current: Workspace) => void) => Promise<Awaited<ReturnType<typeof send>>['response']>;
export function Form({ children, label, run, action, disabled = false, after, autosave }: {
  children?: ReactNode; label: string; run: Run; action: (data: FormData) => Promise<unknown>;
  disabled?: boolean; after?: () => void; autosave?: boolean;
}) {
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    run(async () => { await action(data); after?.(); });
  }
  return <form onSubmit={submit} onBlur={autosave ? event => {
    if (disabled || !(event.target instanceof HTMLInputElement) || event.target.defaultValue === event.target.value ||
      event.relatedTarget instanceof HTMLButtonElement) return;
    const field = event.target, value = field.value, data = new FormData(event.currentTarget);
    run(async () => { await action(data); field.defaultValue = value; });
  } : undefined}><fieldset disabled={disabled}>{children}<button className="primary" type="submit">{label}</button></fieldset></form>;
}
export function Field({ name, label, mode, initial, type = 'text', required = true }: {
  name: string; label: string; initial?: string | number; mode?: 'numeric' | 'decimal'; type?: string; required?: boolean;
}) {
  return <label>{label}<input name={name} defaultValue={initial} type={type} required={required} inputMode={mode} autoComplete="off" /></label>;
}
export function Counts({ colors, prefix, required = true }: { colors: Workspace['colors']; prefix: string; required?: boolean }) {
  return <div className="field-grid">{colors.map(color => <Field key={color.colorId} name={prefix + color.colorId} label={color.displayName}
    mode="numeric" required={required} />)}</div>;
}
export function fromCounts(data: FormData, colors: Workspace['colors'], prefix: string, defaultZero = false) {
  return colors.map(({ colorId }) => ({ colorId, quantity: defaultZero && !data.get(prefix + colorId) ? 0 : count(data.get(prefix + colorId)) }));
}
export function Tile({ title, children, className = '', id }: { title: string; children: ReactNode; className?: string; id?: string }) {
  return <section className={'tile ' + className} id={id}><h2>{title}</h2>{children}</section>;
}
