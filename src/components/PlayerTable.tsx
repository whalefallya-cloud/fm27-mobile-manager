import React, { useEffect, useRef, useState } from 'react';
import { tL, useLang } from '../i18n';

export interface PlayerColumn {
  key: string;
  label: string;
  align?: 'left' | 'center' | 'right';
  sortKey?: string;
  title?: string;
}

interface PlayerTableProps {
  columns: PlayerColumn[];
  sortKey?: string;
  sortDir?: 'asc' | 'desc';
  onSort?: (key: string) => void;
  className?: string;
  children: React.ReactNode;
}

/**
 * Portrait column widths (px), mirrored in index.css portrait block.
 * The table gets an explicit total width from these so WebKit cannot
 * stretch the name column to its longest content and push the club
 * column under the sticky identity columns (wang 2026-12-31).
 */
const PORTRAIT_COL_WIDTHS: Record<string, number> = {
  rank: 36, pos: 52, grade: 50, role: 44, name: 104, status: 54,
  club: 50, number: 36, age: 34, wage: 60, contract: 68,
  apps: 38, goals: 38, assists: 38, rating: 46, value: 62,
  ca: 58, pa: 64, fitness: 54, days: 52, progress: 70,
  maxbid: 78, metric: 72, actions: 98, action: 68
};

/**
 * True fixed-layout table for every player list: column widths live in
 * index.css (.fm-ptable col.fm-col-*), so fields can never drift with
 * name length. Header cells double as sort controls.
 */
export const PlayerTable: React.FC<PlayerTableProps> = ({
  columns,
  sortKey,
  sortDir = 'desc',
  onSort,
  className = '',
  children
}) => {
  const lang = useLang();
  const wrapRef = useRef<HTMLDivElement>(null);
  const [canScrollX, setCanScrollX] = useState(false);

  const portraitWidth = columns.reduce((sum, c) => {
    if (c.key === 'actions' && className.includes('fm-ptable-market')) return sum + 118;
    // Offers: fit kind + name + buyer + fee + actions on 360px portrait phones.
    if (className.includes('fm-ptable-offers')) {
      if (c.key === 'role') return sum + 40;
      if (c.key === 'name') return sum + 86;
      if (c.key === 'club') return sum + 44;
      if (c.key === 'value') return sum + 62;
      if (c.key === 'actions') return sum + 82;
    }
    return sum + (PORTRAIT_COL_WIDTHS[c.key] ?? 64);
  }, 0);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const check = () => setCanScrollX(el.scrollWidth > el.clientWidth + 2);
    check();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(check);
      ro.observe(el);
    }
    window.addEventListener('resize', check);
    return () => {
      ro?.disconnect();
      window.removeEventListener('resize', check);
    };
  }, [portraitWidth, columns.length]);

  return (
  <div className="fm-ptable-shell">
    {canScrollX && (
      <div className="fm-ptable-hint">
        {tL(lang, '← 左右滑动查看更多列 →', '← Swipe horizontally for more columns →')}
      </div>
    )}
    <div ref={wrapRef} className="fm-ptable-wrap">
    <table
      className={`fm-ptable ${className}`}
      style={{ '--fm-ptable-width': `${portraitWidth}px` } as React.CSSProperties}
    >
      <colgroup>
        {columns.map((c, i) => (
          <col key={`${c.key}-${i}`} className={`fm-col-${c.key}`} />
        ))}
      </colgroup>
      <thead>
        <tr>
          {columns.map((c, i) => {
            const active = c.sortKey !== undefined && c.sortKey === sortKey;
            const align = c.align ?? 'left';
            return (
              <th
                key={`${c.key}-${i}`}
                className={`fm-col-${c.key} fm-pt-${align}${active ? ' fm-pt-sorted' : ''}`}
                aria-sort={active ? (sortDir === 'asc' ? 'ascending' : 'descending') : undefined}
                title={c.title ?? c.label}
              >
                {c.sortKey && onSort ? (
                  <button
                    type="button"
                    className="fm-pt-sortbtn"
                    onClick={() => onSort(c.sortKey!)}
                    aria-label={c.label}
                  >
                    <span>{c.label}</span>
                    <span className="fm-pt-arrow" aria-hidden="true">
                      {active ? (sortDir === 'asc' ? '▲' : '▼') : '↕'}
                    </span>
                  </button>
                ) : (
                  c.label
                )}
              </th>
            );
          })}
        </tr>
      </thead>
      <tbody>{children}</tbody>
    </table>
    </div>
  </div>
  );
};
