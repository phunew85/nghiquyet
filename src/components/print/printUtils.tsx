import React from 'react';

/**
 * Shared official Vietnamese A4 document utilities (HD 36-HD/VPTW & ND 30/2020/ND-CP).
 * Paper: 210mm x 297mm | Margins: top 20mm, right 15mm, bottom 20mm, left 30mm
 * Usable content box: 165mm x 257mm
 */

export function SheetFrame({
  page,
  total,
  label,
  children,
}: {
  page: number;
  total: number;
  label: string;
  children: React.ReactNode;
}) {
  return (
    <div className="doc-sheet-item">
      <div className="doc-sheet-label no-print">
        <span>{label}</span>
        <span>
          Trang {page} / {total} · Khổ A4
        </span>
      </div>
      <section className="doc-sheet">
        {page > 1 && <div className="doc-page-num">{page}</div>}
        <div className="doc-sheet-body">{children}</div>
      </section>
    </div>
  );
}

/**
 * Vector checkbox immune to inherited text-indent / line-height inside justified <p> tags.
 * Keeps the × mark dead-center on both screen preview and laser/PDF print.
 */
export function CheckboxMark({ checked }: { checked: boolean }) {
  return (
    <span className="doc-checkbox" aria-hidden="true">
      {checked ? (
        <svg
          width="9"
          height="9"
          viewBox="0 0 10 10"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          style={{ display: 'block', flexShrink: 0 }}
        >
          <path
            d="M1.5 1.5L8.5 8.5M8.5 1.5L1.5 8.5"
            stroke="#000000"
            strokeWidth="1.6"
            strokeLinecap="round"
          />
        </svg>
      ) : null}
    </span>
  );
}

/**
 * Safely renders simple Markdown bold (**...**) into React <strong> nodes
 * and strips any unmatched asterisks so official printouts never show raw markup.
 */
export function renderFormattedInline(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*\n]+?\*\*)/g);
  return parts.map((part, i) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return <strong key={i}>{part.slice(2, -2)}</strong>;
    }
    return <span key={i}>{part.replace(/\*\*/g, '')}</span>;
  });
}

export function isLikelySubheading(para: string): boolean {
  const trimmed = para.trim();
  const stripped = trimmed.replace(/\*\*/g, '').trim();
  if (stripped.length === 0 || stripped.length > 140) return false;
  if (/^\*\*[^*]+\*\*[:.]?$/.test(trimmed)) return true;
  if (/^(\d+\.|[IVX]+\.|[a-z]\))\s+/.test(stripped) && !/[.!?]$/.test(stripped)) return true;
  return false;
}

/**
 * Splits a paragraph into clean sentence/clause units (. ! ? ; :) while keeping
 * bold pairs balanced and falling back to whole-word chunks only if a single clause
 * is unusually long.
 */
export function splitIntoSentences(text: string): string[] {
  const raw = text.trim();
  if (!raw) return [];

  const result: string[] = [];
  let cursor = 0;

  // Prefer full sentence ends (. ! ?), then semicolons (;)
  const regex = /([.!?]+|;)\s+/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(raw)) !== null) {
    const end = match.index + match[1].length;
    const chunk = raw.slice(cursor, end).trim();
    // Avoid breaking inside an unclosed **bold** pair
    const boldCount = (chunk.match(/\*\*/g) || []).length;
    if (boldCount % 2 === 0 && chunk.length > 0) {
      result.push(chunk);
      cursor = match.index + match[0].length;
    }
  }
  const rest = raw.slice(cursor).trim();
  if (rest) result.push(rest);

  return result.length > 0 ? result : [raw];
}

/**
 * Measures the exact pixel height of a DOM element with vertical margins included.
 */
export function measureOuterHeight(el: HTMLElement): number {
  const rect = el.getBoundingClientRect();
  const style = window.getComputedStyle(el);
  const mt = parseFloat(style.marginTop) || 0;
  const mb = parseFloat(style.marginBottom) || 0;
  return rect.height + mt + mb;
}

/**
 * Off-screen A4-width (165mm) hidden container used exclusively for exact DOM height
 * measurement with the browser's live Times New Roman font metrics.
 */
export function MeasureHost({
  hostRef,
  children,
}: {
  hostRef: React.RefObject<HTMLDivElement | null>;
  children: React.ReactNode;
}) {
  return (
    <div
      aria-hidden="true"
      className="no-print"
      style={{
        position: 'fixed',
        left: '-10000px',
        top: 0,
        width: '165mm',
        visibility: 'hidden',
        pointerEvents: 'none',
        zIndex: -1,
        fontFamily: '"Times New Roman", "Noto Serif", Georgia, serif',
        fontSize: '12pt',
        lineHeight: 1.38,
        color: '#000000',
        boxSizing: 'border-box',
      }}
    >
      {/* Reference ruler measuring exact 257mm usable A4 height in live browser px */}
      <div data-measure-ruler="true" style={{ height: '257mm', width: '1px', position: 'absolute', top: 0, left: 0 }} />
      <div
        ref={hostRef}
        className="doc-measure-host"
        style={{ width: '165mm', boxSizing: 'border-box', display: 'flow-root' }}
      >
        {children}
      </div>
    </div>
  );
}

/**
 * Ensures any balanced/unbalanced ** markers inside a split fragment don't leak raw asterisks.
 */
export function splitWordsBalanced(text: string): string[] {
  const tokens = text.trim().split(/\s+/).filter(Boolean);
  const units: string[] = [];
  let buf = '';
  let insideBold = false;
  for (const tok of tokens) {
    const markerCount = (tok.match(/\*\*/g) || []).length;
    buf = buf ? `${buf} ${tok}` : tok;
    if (markerCount % 2 === 1) {
      insideBold = !insideBold;
    }
    if (!insideBold) {
      units.push(buf);
      buf = '';
    }
  }
  if (buf) units.push(buf);
  return units;
}
