import React from 'react';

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
}) => (
  <div className="fm-ptable-wrap">
    <table className={`fm-ptable ${className}`}>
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
);
