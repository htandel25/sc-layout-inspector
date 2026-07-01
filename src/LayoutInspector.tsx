'use client';

import { useState } from 'react';
import { useSitecore } from '@sitecore-content-sdk/nextjs';

export interface LayoutInspectorProps {
  /** Auto-hide when NODE_ENV === 'production'. Default: true. */
  hideInProduction?: boolean;
}

const C = {
  panel: '#161b22',
  border: '#30363d',
  text: '#c9d1d9',
  dim: '#8b949e',
  accent: '#5C5CE0',
  comp: '#7ee787',
  key: '#79c0ff',
  string: '#a5d6ff',
  number: '#f0b429',
  bool: '#ff7b72',
  null: '#8b949e',
};

const summaryStyle: React.CSSProperties = { cursor: 'pointer', padding: '1px 0', userSelect: 'none' };

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return (
    v !== null &&
    typeof v === 'object' &&
    !Array.isArray(v) &&
    !(v instanceof Map) &&
    !(v instanceof Set)
  );
}

function entriesOf(v: unknown): [string, unknown][] {
  if (Array.isArray(v)) return v.map((x, i) => [String(i), x] as [string, unknown]);
  if (isPlainObject(v)) return Object.entries(v);
  return [];
}

function primitiveColor(v: unknown): string {
  if (typeof v === 'string') return C.string;
  if (typeof v === 'number') return C.number;
  if (typeof v === 'boolean') return C.bool;
  return C.null;
}

function primitiveText(v: unknown): string {
  if (typeof v === 'string') return `"${v}"`;
  if (v === undefined) return 'undefined';
  return String(v);
}

// A node (and its subtree) matches the query if the key, a primitive value, or
// any descendant matches. Drives the search filter.
function nodeMatches(key: string, value: unknown, q: string): boolean {
  if (key.toLowerCase().includes(q)) return true;
  if (value === null || typeof value !== 'object') {
    return String(value).toLowerCase().includes(q);
  }
  if (value instanceof Map || value instanceof Set || typeof value === 'function') return false;
  return entriesOf(value).some(([k, v]) => nodeMatches(k, v, q));
}

function TreeNode({ name, value, depth, q }: { name: string; value: unknown; depth: number; q: string }) {
  if (typeof value === 'function') return null; // skip functions (componentMap getters etc.)
  if (q && !nodeMatches(name, value, q)) return null;

  const expandable = Array.isArray(value) || isPlainObject(value);

  // Leaf: primitive, Map, or Set
  if (!expandable) {
    let display = primitiveText(value);
    let color = primitiveColor(value);
    if (value instanceof Map) { display = `Map(${value.size})`; color = C.dim; }
    else if (value instanceof Set) { display = `Set(${value.size})`; color = C.dim; }
    return (
      <div>
        <span style={{ color: C.key }}>{name}</span>
        <span style={{ color: C.dim }}>: </span>
        <span style={{ color, wordBreak: 'break-all' }}>{display}</span>
      </div>
    );
  }

  const entries = entriesOf(value);
  // A "component" node = a rendering object with a componentName. Label it by
  // that name (not its array index) so the path identifies the component.
  const isComponent = isPlainObject(value) && typeof (value as Record<string, unknown>).componentName === 'string';
  const compName = isComponent ? String((value as Record<string, unknown>).componentName) : '';
  const icon = isComponent ? '🧩' : '📁';
  const labelName = isComponent ? compName : name;
  const indexHint = isComponent && /^\d+$/.test(name) ? ` #${name}` : '';
  const count = Array.isArray(value) ? `Array(${entries.length})` : `{…} ${entries.length}`;

  return (
    <details open={q ? true : depth < 2}>
      <summary style={summaryStyle}>
        {icon}{' '}
        <span style={{ color: isComponent ? C.comp : C.key, fontWeight: isComponent ? 700 : 400 }}>
          {labelName}
        </span>
        {indexHint ? <span style={{ color: C.dim }}>{indexHint}</span> : null}
        <span style={{ color: C.dim }}> {count}</span>
      </summary>
      <div style={{ marginLeft: 10, borderLeft: `1px solid ${C.border}`, paddingLeft: 8 }}>
        {entries.map(([k, v]) => (
          <TreeNode key={k} name={k} value={v} depth={depth + 1} q={q} />
        ))}
      </div>
    </details>
  );
}

/**
 * Dev-only floating panel that explores the Sitecore Content SDK page object
 * (layout, route, placeholders, components, fields, params, context…) as a
 * searchable tree — for App Router apps where __NEXT_DATA__ isn't available.
 * Mount inside the SitecoreProvider (e.g. in Providers.tsx).
 */
export function LayoutInspector({ hideInProduction = true }: LayoutInspectorProps = {}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { page } = useSitecore();

  if (hideInProduction && process.env.NODE_ENV === 'production') return null;

  const root = (page ?? {}) as Record<string, unknown>;
  const q = query.trim().toLowerCase();

  const copy = () => {
    try {
      navigator.clipboard?.writeText(
        JSON.stringify((page as { layout?: { sitecore?: unknown } })?.layout?.sitecore ?? {}, null, 2),
      );
    } catch {
      /* clipboard unavailable */
    }
  };

  return (
    <div
      style={{
        position: 'fixed',
        bottom: 16,
        right: 16,
        zIndex: 2147483647,
        fontFamily: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      }}
    >
      <button
        onClick={() => setOpen((o) => !o)}
        style={{
          background: C.accent,
          color: '#fff',
          border: 'none',
          borderRadius: 999,
          padding: '8px 14px',
          fontSize: 12,
          fontWeight: 700,
          cursor: 'pointer',
          boxShadow: '0 4px 12px rgba(0,0,0,.4)',
        }}
      >
        🌲 Layout
      </button>

      {open && (
        <div
          style={{
            position: 'absolute',
            bottom: 44,
            right: 0,
            width: 420,
            maxHeight: '75vh',
            overflow: 'auto',
            background: C.panel,
            color: C.text,
            border: `1px solid ${C.border}`,
            borderRadius: 10,
            padding: 12,
            fontSize: 12,
            lineHeight: 1.5,
            boxShadow: '0 8px 28px rgba(0,0,0,.5)',
          }}
        >
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginBottom: 8 }}>
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="filter keys / values…"
              style={{
                flex: 1,
                background: '#0d1117',
                color: C.text,
                border: `1px solid ${C.border}`,
                borderRadius: 6,
                padding: '5px 8px',
                fontSize: 12,
                outline: 'none',
                fontFamily: 'inherit',
              }}
            />
            <button
              onClick={copy}
              title="Copy layout JSON"
              style={{
                background: 'transparent',
                color: C.dim,
                border: `1px solid ${C.border}`,
                borderRadius: 6,
                padding: '5px 8px',
                fontSize: 11,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              copy JSON
            </button>
          </div>

          {entriesOf(root).length === 0 ? (
            <div style={{ color: C.dim }}>No page data available.</div>
          ) : (
            entriesOf(root).map(([k, v]) => (
              <TreeNode key={k} name={k} value={v} depth={0} q={q} />
            ))
          )}
        </div>
      )}
    </div>
  );
}

export default LayoutInspector;
