import { Badge } from './Badge';

interface SectionHeaderProps {
  eyebrow: string;
  title: string;
  description?: string;
  align?: 'left' | 'center';
  tone?: 'violet' | 'cyan';
}

export function SectionHeader({
  eyebrow,
  title,
  description,
  align = 'center',
  tone = 'violet',
}: SectionHeaderProps) {
  const alignment =
    align === 'center' ? 'text-center items-center mx-auto' : 'text-left items-start';

  return (
    <div className={`flex max-w-2xl flex-col gap-3.5 ${alignment}`}>
      <Badge tone={tone}>{eyebrow}</Badge>
      <h2 className="font-display text-2xl font-semibold tracking-tight text-[#F8F2E9] sm:text-3xl lg:text-4xl">
        {title}
      </h2>
      {description && (
        <p className="text-sm leading-relaxed text-[#B3B6BA] sm:text-base">
          {description}
        </p>
      )}
    </div>
  );
}
