import { ReactNode } from 'react';
import { Check } from 'lucide-react';

interface RichTextBodyProps {
  text: string;
  placeholder?: string;
  onToggleChecklist?: (lineIndex: number) => void;
  onActivateEdit?: () => void;
  className?: string;
}

const CHECKLIST_REGEX = /^(\s*[-*]\s+\[)([ xX])(\]\s*)(.*)$/;
const BULLET_REGEX = /^(\s*)([-*])\s+(.*)$/;
const INLINE_TOKEN_REGEX =
  /(`[^`\n]+`|https?:\/\/[^\s<>]+|\*\*[^*\n]+\*\*|\*[^*\n]+\*)/g;

function renderInlineFormatted(segment: string, keyPrefix = 'seg'): ReactNode[] {
  const nodes: ReactNode[] = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  INLINE_TOKEN_REGEX.lastIndex = 0;

  while ((match = INLINE_TOKEN_REGEX.exec(segment)) !== null) {
    const start = match.index;
    const token = match[0];

    if (start > lastIndex) {
      nodes.push(segment.slice(lastIndex, start));
    }

    if (token.startsWith('`') && token.endsWith('`') && token.length >= 2) {
      nodes.push(
        <code
          key={`${keyPrefix}-code-${start}`}
          className="px-1.5 py-0.5 rounded-[4px] bg-white/[0.06] border border-white/[0.08] font-mono text-[0.86em] text-[#B4BCF9]"
        >
          {token.slice(1, -1)}
        </code>
      );
      lastIndex = start + token.length;
      continue;
    }

    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      nodes.push(
        <strong
          key={`${keyPrefix}-b-${start}`}
          className="font-semibold text-zinc-100"
        >
          {token.slice(2, -2)}
        </strong>
      );
      lastIndex = start + token.length;
      continue;
    }

    if (token.startsWith('*') && token.endsWith('*') && token.length >= 2) {
      nodes.push(
        <em key={`${keyPrefix}-i-${start}`} className="italic text-zinc-200">
          {token.slice(1, -1)}
        </em>
      );
      lastIndex = start + token.length;
      continue;
    }

    let rawUrl = token;
    let trailing = '';
    while (/[.,;:!?)]$/.test(rawUrl)) {
      if (rawUrl.endsWith(')')) {
        const opens = (rawUrl.match(/\(/g) ?? []).length;
        const closes = (rawUrl.match(/\)/g) ?? []).length;
        if (closes <= opens) break;
      }
      trailing = rawUrl.slice(-1) + trailing;
      rawUrl = rawUrl.slice(0, -1);
    }

    if (/^https?:\/\//i.test(rawUrl)) {
      nodes.push(
        <a
          key={`${keyPrefix}-url-${start}`}
          href={rawUrl}
          target="_blank"
          rel="noopener noreferrer"
          onClick={(e) => e.stopPropagation()}
          className="text-[#8A94F0] hover:underline break-all"
        >
          {rawUrl}
        </a>
      );
    } else {
      nodes.push(rawUrl);
    }

    if (trailing) {
      nodes.push(trailing);
    }
    lastIndex = start + token.length;
  }

  if (lastIndex < segment.length) {
    nodes.push(segment.slice(lastIndex));
  }

  return nodes.length > 0 ? nodes : [segment];
}

export function RichTextBody({
  text,
  placeholder,
  onToggleChecklist,
  onActivateEdit,
  className = '',
}: RichTextBodyProps) {
  const trimmed = text.trim();

  if (!trimmed) {
    return (
      <div
        onClick={onActivateEdit}
        className={`min-h-[112px] text-[14px] text-muted leading-relaxed ${
          onActivateEdit ? 'cursor-text' : ''
        } ${className}`}
      >
        {placeholder ?? ''}
      </div>
    );
  }

  const lines = text.split('\n');

  return (
    <div
      onClick={onActivateEdit}
      className={`space-y-1.5 text-[14px] text-zinc-300 leading-relaxed ${
        onActivateEdit ? 'cursor-text min-h-[112px]' : ''
      } ${className}`}
    >
      {lines.map((line, idx) => {
        const checkMatch = line.match(CHECKLIST_REGEX);
        if (checkMatch) {
          const checked = checkMatch[2].toLowerCase() === 'x';
          const content = checkMatch[4];
          return (
            <div key={idx} className="flex items-start gap-2.5 py-0.5">
              <button
                type="button"
                role="checkbox"
                aria-checked={checked}
                aria-label={content || 'Toggle checklist item'}
                onClick={(e) => {
                  e.stopPropagation();
                  onToggleChecklist?.(idx);
                }}
                className={`mt-[3px] w-4 h-4 rounded-[4px] border flex items-center justify-center shrink-0 transition-colors cursor-pointer ${
                  checked
                    ? 'bg-[#5E6AD2] border-[#5E6AD2] text-white'
                    : 'bg-transparent border-white/25 hover:border-white/50'
                }`}
              >
                {checked && <Check className="w-3 h-3 stroke-[2.5]" />}
              </button>
              <span
                className={`flex-1 min-w-0 break-words ${
                  checked ? 'text-muted line-through' : 'text-zinc-200'
                }`}
              >
                {content ? renderInlineFormatted(content, `chk-${idx}`) : '\u00A0'}
              </span>
            </div>
          );
        }

        const bulletMatch = line.match(BULLET_REGEX);
        if (bulletMatch) {
          const indentLevel = Math.min(2, Math.floor(bulletMatch[1].length / 2));
          const content = bulletMatch[3];
          return (
            <div
              key={idx}
              style={{ paddingLeft: indentLevel * 16 }}
              className="flex items-start gap-2.5 py-0.5"
            >
              <span
                className="mt-[9px] w-1.5 h-1.5 rounded-full bg-zinc-500 shrink-0"
                aria-hidden="true"
              />
              <span className="flex-1 min-w-0 break-words text-zinc-300">
                {content ? renderInlineFormatted(content, `bl-${idx}`) : '\u00A0'}
              </span>
            </div>
          );
        }

        if (!line.trim()) {
          return <div key={idx} className="h-2" aria-hidden="true" />;
        }

        return (
          <p key={idx} className="break-words">
            {renderInlineFormatted(line, `p-${idx}`)}
          </p>
        );
      })}
    </div>
  );
}
