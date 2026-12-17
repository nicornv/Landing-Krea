import { useEffect, useRef, useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface ActionSwapCascadeButtonProps {
  valueToCopy: string;
  idleLabel?: string;
  copiedLabel?: string;
  resetDelayMs?: number;
  className?: string;
}

export function ActionSwapCascadeButton({
  valueToCopy,
  idleLabel,
  copiedLabel = 'Mail copiado',
  resetDelayMs = 2200,
  className,
}: ActionSwapCascadeButtonProps) {
  const [copied, setCopied] = useState(false);
  const [hasInteracted, setHasInteracted] = useState(false);
  const timerRef = useRef<number | null>(null);

  const label = idleLabel ?? valueToCopy;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
    };
  }, []);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(valueToCopy);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = valueToCopy;
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }

    setHasInteracted(true);
    setCopied(true);

    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setCopied(false);
      timerRef.current = null;
    }, resetDelayMs);
  };

  const activeText = copied ? copiedLabel : label;
  const characters = Array.from(activeText);

  return (
    <button
      type="button"
      onClick={handleCopy}
      aria-live="polite"
      aria-label={copied ? `${copiedLabel}: ${valueToCopy}` : `Copiar ${valueToCopy}`}
      className={cn(
        'group relative inline-grid h-12 place-items-center overflow-hidden rounded-lg border px-5 text-[14px] font-light transition-colors duration-200 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-krea-accent',
        copied
          ? 'border-krea-accent/35 bg-krea-accent/[0.06] text-krea-tinta'
          : 'border-krea-tinta/14 bg-white text-krea-tinta hover:border-krea-tinta/35 hover:bg-krea-light-surface',
        className
      )}
    >
      {/* Invisible sizer keeps exact button width stable during cascade swap */}
      <span
        aria-hidden="true"
        className="invisible col-start-1 row-start-1 inline-flex items-center gap-2 whitespace-nowrap"
      >
        <Copy className="h-4 w-4 shrink-0" />
        <span>{label}</span>
      </span>

      {/* Animated icon + cascaded characters */}
      <span
        key={copied ? 'copied' : 'idle'}
        className="col-start-1 row-start-1 inline-flex items-center justify-center gap-2 whitespace-nowrap"
      >
        <span
          className={cn(
            'inline-flex shrink-0 items-center',
            hasInteracted && 'animate-action-swap-in'
          )}
          style={hasInteracted ? { animationDelay: '0ms' } : undefined}
        >
          {copied ? (
            <Check className="h-4 w-4 text-krea-accent" aria-hidden="true" />
          ) : (
            <Copy
              className="h-4 w-4 text-krea-suave transition-colors duration-200 group-hover:text-krea-tinta"
              aria-hidden="true"
            />
          )}
        </span>

        <span className="inline-flex items-center">
          {characters.map((char, idx) => (
            <span
              key={`${copied ? 'c' : 'i'}-${idx}`}
              className={cn(
                'inline-block',
                copied && 'font-normal text-krea-tinta',
                hasInteracted && 'animate-action-swap-in'
              )}
              style={
                hasInteracted
                  ? { animationDelay: `${Math.min(idx * 14, 210) + 25}ms` }
                  : undefined
              }
            >
              {char === ' ' ? '\u00A0' : char}
            </span>
          ))}
        </span>
      </span>
    </button>
  );
}
