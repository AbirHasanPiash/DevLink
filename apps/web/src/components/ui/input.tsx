'use client';

import {
  forwardRef,
  useId,
  type InputHTMLAttributes,
  type ReactNode,
  type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils/cn';

const fieldStyles = [
  'w-full rounded-lg border border-hairline bg-surface px-3 py-2 text-sm text-ink',
  'placeholder:text-ink-subtle',
  'transition-[border-color,box-shadow] duration-150',
  'hover:border-hairline-strong',
  'focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15',
  'disabled:cursor-not-allowed disabled:opacity-60',
  'aria-[invalid=true]:border-negative aria-[invalid=true]:focus:ring-negative/15',
].join(' ');

interface FieldShellProps {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  required?: boolean;
  id: string;
  children: ReactNode;
  className?: string;
  /** Rendered at the right of the label row — character counts, availability, … */
  aside?: ReactNode;
}

export function Field({
  label,
  hint,
  error,
  required,
  id,
  children,
  className,
  aside,
}: FieldShellProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      {label && (
        <div className="flex items-baseline justify-between gap-3">
          <label htmlFor={id} className="text-[0.8125rem] font-medium text-ink">
            {label}
            {required && (
              <span className="ml-0.5 text-negative" aria-hidden>
                *
              </span>
            )}
          </label>
          {aside}
        </div>
      )}
      {children}
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs font-medium text-negative">
          {error}
        </p>
      ) : hint ? (
        <p id={`${id}-hint`} className="text-xs text-ink-subtle">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  aside?: ReactNode;
  wrapperClassName?: string;
  leadingIcon?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { className, label, hint, error, aside, wrapperClassName, leadingIcon, id, ...props },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  const control = (
    <div className="relative">
      {leadingIcon && (
        <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-ink-subtle">
          {leadingIcon}
        </span>
      )}
      <input
        ref={ref}
        id={fieldId}
        aria-invalid={error ? true : undefined}
        aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
        className={cn(fieldStyles, leadingIcon && 'pl-9', className)}
        {...props}
      />
    </div>
  );

  if (!label && !hint && !error) return control;

  return (
    <Field
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      aside={aside}
      required={props.required}
      className={wrapperClassName}
    >
      {control}
    </Field>
  );
});

export interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  aside?: ReactNode;
  wrapperClassName?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(function Textarea(
  { className, label, hint, error, aside, wrapperClassName, id, ...props },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  const control = (
    <textarea
      ref={ref}
      id={fieldId}
      aria-invalid={error ? true : undefined}
      aria-describedby={error ? `${fieldId}-error` : hint ? `${fieldId}-hint` : undefined}
      className={cn(fieldStyles, 'min-h-24 resize-y leading-relaxed', className)}
      {...props}
    />
  );

  if (!label && !hint && !error) return control;

  return (
    <Field
      id={fieldId}
      label={label}
      hint={hint}
      error={error}
      aside={aside}
      required={props.required}
      className={wrapperClassName}
    >
      {control}
    </Field>
  );
});

export interface SelectProps extends InputHTMLAttributes<HTMLSelectElement> {
  label?: ReactNode;
  hint?: ReactNode;
  error?: string;
  children: ReactNode;
  wrapperClassName?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(function Select(
  { className, label, hint, error, children, wrapperClassName, id, ...props },
  ref,
) {
  const generatedId = useId();
  const fieldId = id ?? generatedId;

  const control = (
    <select
      ref={ref}
      id={fieldId}
      aria-invalid={error ? true : undefined}
      className={cn(fieldStyles, 'cursor-pointer appearance-none bg-no-repeat pr-9', className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundPosition: 'right 0.6rem center',
      }}
      {...props}
    >
      {children}
    </select>
  );

  if (!label && !hint && !error) return control;

  return (
    <Field id={fieldId} label={label} hint={hint} error={error} className={wrapperClassName}>
      {control}
    </Field>
  );
});
