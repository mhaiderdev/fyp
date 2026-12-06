import type { ButtonHTMLAttributes } from 'react';
import { cn } from '../../utils/cn';

type Variant = 'primary' | 'secondary' | 'danger' | 'ghost';

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: Variant;
};

const variants: Record<Variant, string> = {
  primary:
    'bg-[var(--color-primary)] text-white shadow-sm hover:bg-[var(--color-primary-dark)]',
  secondary:
    'bg-white text-[var(--color-ink)] border border-[var(--color-border)] shadow-sm hover:border-[var(--color-primary)] hover:bg-[#fffaf5]',
  danger: 'bg-[var(--color-danger)] text-white shadow-sm hover:bg-rose-800',
  ghost: 'bg-transparent text-[var(--color-primary)] hover:bg-white',
};

export function Button({ className, variant = 'primary', type = 'button', ...props }: ButtonProps) {
  return (
    <button
      type={type}
      className={cn(
        'inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50',
        variants[variant],
        className,
      )}
      {...props}
    />
  );
}
