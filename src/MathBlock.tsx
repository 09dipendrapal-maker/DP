import { useMemo, useState } from 'react';
import katex from 'katex';
import { ChevronDown, ChevronRight } from 'lucide-react';

interface MathProps {
  tex: string;
  className?: string;
}

export function InlineMath({ tex, className = '' }: MathProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        throwOnError: false,
        displayMode: false,
        strict: false,
      });
    } catch {
      return tex;
    }
  }, [tex]);

  return (
    <span
      className={`inline-block align-middle ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export function BlockMath({ tex, className = '' }: MathProps) {
  const html = useMemo(() => {
    try {
      return katex.renderToString(tex, {
        throwOnError: false,
        displayMode: true,
        strict: false,
      });
    } catch {
      return tex;
    }
  }, [tex]);

  return (
    <div
      className={`overflow-x-auto py-1 ${className}`}
      dangerouslySetInnerHTML={{ __html: html }}
    />
  );
}

export interface DerivationStep {
  title: string;
  explanation: string;
  equation: string;
}

export interface DerivationItem {
  id: string;
  title: string;
  steps: DerivationStep[];
}

interface DerivationAccordionProps {
  derivations: DerivationItem[];
}

export function DerivationAccordion({ derivations }: DerivationAccordionProps) {
  const [openIds, setOpenIds] = useState<Record<string, boolean>>(() => {
    const first = derivations[0]?.id;
    return first ? { [first]: true } : {};
  });

  const toggle = (id: string) => {
    setOpenIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-3">
      {derivations.map((item, idx) => {
        const isOpen = Boolean(openIds[item.id]);
        return (
          <div
            key={item.id}
            className="rounded border border-slate-700/60 bg-slate-900/55 overflow-hidden"
          >
            <button
              type="button"
              onClick={() => toggle(item.id)}
              aria-expanded={isOpen}
              className="w-full flex items-center justify-between gap-3 px-4 py-3 text-left hover:bg-slate-800/55 transition-colors cursor-pointer"
            >
              <span className="font-display text-sm font-semibold text-slate-100">
                {idx + 1}. {item.title}
              </span>
              {isOpen ? (
                <ChevronDown className="w-4 h-4 text-cyan-400 shrink-0" />
              ) : (
                <ChevronRight className="w-4 h-4 text-slate-400 shrink-0" />
              )}
            </button>
            {isOpen && (
              <div className="px-4 pb-4 pt-2 border-t border-slate-800/80 space-y-4">
                {item.steps.map((step, sIdx) => (
                  <div key={sIdx} className="space-y-1.5">
                    <div className="flex items-baseline gap-2">
                      <span className="font-mono text-xs text-cyan-400 tabular-nums shrink-0">
                        Step {sIdx + 1}
                      </span>
                      <span className="text-sm font-medium text-slate-200">
                        {step.title}
                      </span>
                    </div>
                    <p className="text-xs leading-relaxed text-slate-300">
                      {step.explanation}
                    </p>
                    <div className="rounded bg-[#050811] border border-slate-800/90 px-3 py-2">
                      <BlockMath tex={step.equation} />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
