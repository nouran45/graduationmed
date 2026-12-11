import { Leaf } from 'lucide-react';
import Link from 'next/link';

// Icon-only mark used by compact navigation shells.
export const LogoIcon = Leaf;

interface LogoProps {
  asLink?: boolean;
  variant?: 'default' | 'dark';
}

export function Logo({ asLink = true, variant = 'default' }: LogoProps) {
  const content = (
    <span className="inline-flex items-center gap-2">
      <Leaf aria-hidden="true" className={`h-6 w-6 ${variant === 'dark' ? 'text-emerald-300' : 'text-primary'}`} />
      <span className={`text-xl font-bold ${variant === 'dark' ? 'text-white' : 'text-secondary'}`}>ShifAI</span>
    </span>
  );
  return asLink ? <Link href="/">{content}</Link> : content;
}
