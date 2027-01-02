// Body layout: rows contain columns, columns contain blocks stacked
// vertically. Content stays where it always lived (sections, images,
// files, videos); the layout references blocks by stable id, following
// the header-layout precedent.
//
// Older saves and AI replies carry no layout. Migration derives one from
// the legacy flat packing (pageBlocks + packRows): each packed block
// becomes a one-block column, each packed row a layout row, so a migrated
// page renders exactly as it did.
//
// Until the column-creation slice lands, the existing edit operations
// still mutate the flat data (width, breakBefore, order, insert, remove).
// normalizeLayout reconciles a stored layout with that flat data instead
// of letting the two disagree:
// - a layout with no stacked column is re-derived from current packing,
//   keeping row/column ids where the same block still starts them;
// - a layout with a stacked column keeps its membership, purges removed
//   blocks (empty columns dissolve), syncs column spans from block
//   widths, and places newly appeared blocks by their flat-order
//   neighbors without rearranging existing columns.
import { mediaAt, packRows, pageBlocks, toCols, type Block } from './blocks.ts';
import type { BlockKey, LayoutColumn, LayoutRow, PageLayout, PortfolioPageV1 } from './types.ts';

export type { BlockKey, LayoutColumn, LayoutRow, PageLayout };

/** Stable key for one body block: "text:<section id>", "image:<id>", ... */
export function blockKey(p: PortfolioPageV1, b: Block): BlockKey {
  if (b.kind === 'text') return `text:${p.sections[b.sectionIndex]?.id ?? `section-${b.sectionIndex}`}`;
  return `${b.kind}:${mediaAt(p, b)?.id ?? `${b.kind}-${b.kind === 'image' ? b.imageIndex : b.kind === 'file' ? b.fileIndex : b.videoIndex}`}`;
}

interface BlockInfo {
  key: BlockKey;
  block: Block;
}

/** Every body block in flat reading order, keyed. Header blocks and the
 *  intro are excluded by pageBlocks, so they never enter body layout. */
function blockInfos(p: PortfolioPageV1): BlockInfo[] {
  return pageBlocks(p).map((block) => ({ key: blockKey(p, block), block }));
}

const slug = (key: string): string => key.replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '') || 'block';

function uniqueId(base: string, taken: Set<string>): string {
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  taken.add(id);
  return id;
}

/**
 * Derive a layout from legacy flat packing. Ids are deterministic from
 * the first block they hold, so deriving the same page twice gives the
 * same layout; once stored, ids are preserved by normalization.
 */
export function deriveLayout(p: PortfolioPageV1): PageLayout {
  const infos = blockInfos(p);
  const byBlock = new Map(infos.map((i) => [i.block, i]));
  const rowIds = new Set<string>();
  const colIds = new Set<string>();
  const rows: LayoutRow[] = packRows(infos.map((i) => i.block)).map((row) => ({
    id: uniqueId(`row-${slug(byBlock.get(row[0])!.key)}`, rowIds),
    columns: row.map((b) => ({
      id: uniqueId(`col-${slug(byBlock.get(b)!.key)}`, colIds),
      span: b.width,
      blocks: [byBlock.get(b)!.key],
    })),
  }));
  return { version: 1, rows };
}

const KEY_RE = /^(text|image|file|video):.+$/;

/** A stored layout cleaned to well-formed rows/columns holding real,
 *  distinct body blocks. Anything else drops rather than rendering a
 *  guess. Returns null when there is nothing usable stored. */
function cleanStored(p: PortfolioPageV1, valid: Set<BlockKey>): PageLayout | null {
  const raw = p.layout as PageLayout | undefined;
  if (!raw || typeof raw !== 'object' || raw.version !== 1 || !Array.isArray(raw.rows)) return null;
  const seen = new Set<BlockKey>();
  const rowIds = new Set<string>();
  const colIds = new Set<string>();
  const rows: LayoutRow[] = [];
  for (const rawRow of raw.rows) {
    if (!rawRow || typeof rawRow !== 'object' || !Array.isArray(rawRow.columns)) continue;
    const columns: LayoutColumn[] = [];
    for (const rawCol of rawRow.columns) {
      if (!rawCol || typeof rawCol !== 'object' || !Array.isArray(rawCol.blocks)) continue;
      const blocks: BlockKey[] = [];
      for (const key of rawCol.blocks) {
        if (typeof key !== 'string' || !KEY_RE.test(key) || !valid.has(key as BlockKey) || seen.has(key as BlockKey)) continue;
        seen.add(key as BlockKey);
        blocks.push(key as BlockKey);
      }
      if (!blocks.length) continue; // empty columns dissolve
      const id = typeof rawCol.id === 'string' && rawCol.id && !colIds.has(rawCol.id)
        ? rawCol.id : uniqueId(`col-${slug(blocks[0])}`, colIds);
      colIds.add(id);
      columns.push({ id, span: toCols(rawCol.span) ?? 12, blocks });
    }
    if (!columns.length) continue;
    const id = typeof rawRow.id === 'string' && rawRow.id && !rowIds.has(rawRow.id)
      ? rawRow.id : uniqueId(`row-${slug(columns[0].blocks[0])}`, rowIds);
    rowIds.add(id);
    rows.push({ id, columns });
  }
  return rows.length ? { version: 1, rows } : null;
}

/** Re-derive from flat packing, keeping stored row/column ids where the
 *  same block still starts the row/column, so exceptions keyed to those
 *  ids survive ordinary width/break/move edits. */
function rederiveKeepingIds(p: PortfolioPageV1, stored: PageLayout): PageLayout {
  const derived = deriveLayout(p);
  const colIdByKey = new Map<BlockKey, string>();
  const rowIdByKey = new Map<BlockKey, string>();
  for (const row of stored.rows) {
    rowIdByKey.set(row.columns[0].blocks[0], row.id);
    for (const col of row.columns) colIdByKey.set(col.blocks[0], col.id);
  }
  const usedRows = new Set<string>();
  const usedCols = new Set<string>();
  for (const row of derived.rows) {
    const keptRow = rowIdByKey.get(row.columns[0].blocks[0]);
    if (keptRow && !usedRows.has(keptRow)) row.id = keptRow;
    usedRows.add(row.id);
    for (const col of row.columns) {
      const keptCol = colIdByKey.get(col.blocks[0]);
      if (keptCol && !usedCols.has(keptCol)) col.id = keptCol;
      usedCols.add(col.id);
    }
  }
  return derived;
}

/** Column span from its blocks' legacy widths. One block: its width.
 *  A stack: the shared width, or the one width that changed away from
 *  the stored span (the existing width control on any stacked block
 *  resizes its column). Otherwise the stored span wins. */
function syncedSpan(col: LayoutColumn, widths: Map<BlockKey, number>): number {
  const ws = col.blocks.map((k) => widths.get(k) ?? col.span);
  if (ws.every((w) => w === ws[0])) return ws[0];
  const changed = [...new Set(ws.filter((w) => w !== col.span))];
  return changed.length === 1 ? changed[0] : col.span;
}

/**
 * The page's layout, reconciled with its current flat data. Every body
 * block appears exactly once; header blocks and the intro never appear.
 * A page with no body blocks gets no rows.
 */
export function normalizeLayout(p: PortfolioPageV1): PageLayout {
  const infos = blockInfos(p);
  if (!infos.length) return { version: 1, rows: [] };
  const valid = new Set(infos.map((i) => i.key));
  const stored = cleanStored(p, valid);
  if (!stored) return deriveLayout(p);
  const hasStack = stored.rows.some((r) => r.columns.some((c) => c.blocks.length > 1));
  if (!hasStack) return rederiveKeepingIds(p, stored);

  // Stacked structure is the person's: keep membership and order, sync
  // spans from widths, and place blocks the layout does not know yet
  // (inserted by hand, or new from an AI revise) beside their flat-order
  // neighbors without rearranging existing columns.
  const widths = new Map(infos.map((i) => [i.key, i.block.width]));
  const layout: PageLayout = {
    version: 1,
    rows: stored.rows.map((row) => ({
      id: row.id,
      columns: row.columns.map((col) => ({ ...col, span: syncedSpan(col, widths), blocks: [...col.blocks] })),
    })),
  };
  const placed = new Set(layout.rows.flatMap((r) => r.columns.flatMap((c) => c.blocks)));
  const colIds = new Set(layout.rows.flatMap((r) => r.columns.map((c) => c.id)));
  const rowIds = new Set(layout.rows.map((r) => r.id));
  const locate = (key: BlockKey): { row: number; col: number } | null => {
    for (let r = 0; r < layout.rows.length; r++)
      for (let c = 0; c < layout.rows[r].columns.length; c++)
        if (layout.rows[r].columns[c].blocks.includes(key)) return { row: r, col: c };
    return null;
  };
  infos.forEach((info, i) => {
    if (placed.has(info.key)) return;
    const col: LayoutColumn = {
      id: uniqueId(`col-${slug(info.key)}`, colIds),
      span: info.block.width,
      blocks: [info.key],
    };
    const prev = i > 0 ? locate(infos[i - 1].key) : null;
    const next = infos.slice(i + 1).map((x) => locate(x.key)).find(Boolean) ?? null;
    if (info.block.breakBefore && prev) {
      layout.rows.splice(prev.row + 1, 0, { id: uniqueId(`row-${slug(info.key)}`, rowIds), columns: [col] });
    } else if (prev) {
      layout.rows[prev.row].columns.splice(prev.col + 1, 0, col);
    } else if (next) {
      layout.rows.splice(next.row, 0, { id: uniqueId(`row-${slug(info.key)}`, rowIds), columns: [col] });
    } else {
      layout.rows.push({ id: uniqueId(`row-${slug(info.key)}`, rowIds), columns: [col] });
    }
    placed.add(info.key);
  });
  return layout;
}

/**
 * Store the reconciled layout on the page (mutates the passed clone).
 * Block widths mirror their column span in a stack, so legacy readers
 * (prompt, merge paths) see the span the column renders at. A page with
 * no body blocks stores no layout, keeping untouched pages untouched.
 */
export function syncPageLayout(p: PortfolioPageV1): void {
  const layout = normalizeLayout(p);
  if (!layout.rows.length) {
    delete p.layout;
    return;
  }
  p.layout = layout;
  for (const row of layout.rows) {
    for (const col of row.columns) {
      if (col.blocks.length < 2) continue;
      for (const key of col.blocks) {
        const [kind, id] = [key.slice(0, key.indexOf(':')), key.slice(key.indexOf(':') + 1)];
        if (kind === 'text') {
          const s = p.sections.find((x) => x.id === id);
          if (s) s.width = col.span;
        } else {
          const list = kind === 'image' ? p.images : kind === 'file' ? (p.files ?? []) : (p.videos ?? []);
          const b = list.find((x) => x.id === id);
          if (b) b.width = col.span;
        }
      }
    }
  }
}

/** Blocks of a layout in reading order: row by row, column by column,
 *  stack order inside each column. This is also the narrow-screen order. */
export function layoutOrder(layout: PageLayout): BlockKey[] {
  return layout.rows.flatMap((r) => r.columns.flatMap((c) => c.blocks));
}
