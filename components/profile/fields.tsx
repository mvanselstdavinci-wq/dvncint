"use client";

import { createContext, useContext, useId } from "react";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import type { FieldErrors } from "@/lib/validation";
import { cn } from "@/lib/utils";

export const FormErrorsContext = createContext<FieldErrors>({});

function useFieldError(name: string) {
  return useContext(FormErrorsContext)[name]?.[0];
}

export function FieldError({ name }: { name: string }) {
  const error = useFieldError(name);
  return error ? <p className="text-destructive text-sm">{error}</p> : null;
}

type BaseProps = { name: string; label: string; hint?: string; required?: boolean; className?: string };

function FieldShell({ name, label, hint, required, className, id, children }: BaseProps & { id: string; children: React.ReactNode }) {
  return (
    <div className={cn("grid gap-1.5", className)}>
      <Label htmlFor={id}>
        {label}
        {required && (
          <span aria-hidden className="text-destructive">
            *
          </span>
        )}
      </Label>
      {children}
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      <FieldError name={name} />
    </div>
  );
}

export function TextField({
  type = "text",
  defaultValue,
  ...props
}: BaseProps & { type?: string; defaultValue?: string | number | null; step?: string; min?: number; max?: number }) {
  const id = useId();
  const invalid = !!useFieldError(props.name);
  return (
    <FieldShell {...props} id={id}>
      <Input
        id={id}
        name={props.name}
        type={type}
        step={props.step}
        min={props.min}
        max={props.max}
        defaultValue={defaultValue ?? ""}
        aria-invalid={invalid}
      />
    </FieldShell>
  );
}

export function TextareaField({
  defaultValue,
  maxLength,
  rows = 3,
  onValueChange,
  ...props
}: BaseProps & { defaultValue?: string | null; maxLength?: number; rows?: number; onValueChange?: (value: string) => void }) {
  const id = useId();
  const invalid = !!useFieldError(props.name);
  return (
    <FieldShell {...props} id={id}>
      <Textarea
        id={id}
        name={props.name}
        rows={rows}
        maxLength={maxLength}
        defaultValue={defaultValue ?? ""}
        onChange={(e) => onValueChange?.(e.target.value)}
        aria-invalid={invalid}
      />
    </FieldShell>
  );
}

export type Option = { value: string; label: string };

const selectClass =
  "border-input bg-transparent dark:bg-input/30 h-8 w-full rounded-lg border px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive";

export function SelectField({
  options,
  defaultValue,
  placeholder,
  onChange,
  disabled,
  ...props
}: BaseProps & {
  options: Option[];
  defaultValue?: string | null;
  placeholder?: string;
  onChange?: (value: string) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const invalid = !!useFieldError(props.name);
  return (
    <FieldShell {...props} id={id}>
      <select
        id={id}
        name={props.name}
        defaultValue={defaultValue ?? ""}
        onChange={(e) => onChange?.(e.target.value)}
        disabled={disabled}
        aria-invalid={invalid}
        className={selectClass}
      >
        {placeholder !== undefined && <option value="">{placeholder}</option>}
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </FieldShell>
  );
}

export function CheckboxField({
  name,
  label,
  defaultChecked,
  onCheckedChange,
}: {
  name: string;
  label: string;
  defaultChecked?: boolean;
  onCheckedChange?: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center gap-2">
        <Checkbox id={id} name={name} defaultChecked={defaultChecked} onCheckedChange={(c) => onCheckedChange?.(c === true)} />
        <Label htmlFor={id} className="font-normal">
          {label}
        </Label>
      </div>
      <FieldError name={name} />
    </div>
  );
}

export function CheckboxGroup({
  name,
  label,
  options,
  defaultValues = [],
  hint,
}: {
  name: string;
  label: string;
  options: Option[];
  defaultValues?: string[];
  hint?: string;
}) {
  const id = useId();
  return (
    <fieldset className="grid gap-1.5">
      <legend className="mb-1.5 text-sm font-medium">{label}</legend>
      {options.length === 0 && <p className="text-muted-foreground text-sm">Geen opties.</p>}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {options.map((o) => (
          <div key={o.value} className="flex items-center gap-2">
            <Checkbox id={`${id}-${o.value}`} name={name} value={o.value} defaultChecked={defaultValues.includes(o.value)} />
            <Label htmlFor={`${id}-${o.value}`} className="font-normal">
              {o.label}
            </Label>
          </div>
        ))}
      </div>
      {hint && <p className="text-muted-foreground text-xs">{hint}</p>}
      <FieldError name={name} />
    </fieldset>
  );
}
