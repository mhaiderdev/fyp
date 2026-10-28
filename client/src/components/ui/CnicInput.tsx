import { formatCnic } from '../../utils/cnic';

type CnicInputProps = {
  value: string;
  onChange: (value: string) => void;
  required?: boolean;
  className?: string;
};

export function CnicInput({ value, onChange, required, className }: CnicInputProps) {
  return (
    <input
      className={className || 'mt-1 w-full rounded-md border px-3 py-2'}
      inputMode="numeric"
      autoComplete="off"
      pattern="[0-9]{5}-[0-9]{7}-[0-9]"
      maxLength={15}
      required={required}
      value={value}
      onChange={(e) => onChange(formatCnic(e.target.value))}
    />
  );
}
