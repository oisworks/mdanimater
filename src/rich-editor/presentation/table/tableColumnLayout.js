import { MapMode, StateEffect, StateField } from "@codemirror/state";
import { findTableBlocks } from "../../domain/markdownBlocks.js";

export const setTableColumnWidths = StateEffect.define();

export const tableColumnLayout = StateField.define({
  create: () => new Map(),
  update(layouts, transaction) {
    const changes = transaction.effects.filter(effect => effect.is(setTableColumnWidths));
    if (changes.length === 0 && (!transaction.docChanged || layouts.size === 0)) {
      return layouts;
    }

    const tables = findTableBlocks(transaction.newDoc);
    const tablesByPosition = new Map(tables.map(table => [table.from, table]));
    const replacements = new Map();
    transaction.changes.iterChangedRanges((from, to, nextFrom, nextTo) => {
      if (from < to && nextFrom < nextTo) replacements.set(from, nextFrom);
    });

    const widthsByPosition = new Map();
    for (const { from, header, widths } of layouts.values()) {
      const position = transaction.changes.mapPos(from, 1, MapMode.TrackAfter);
      if (position !== null) {
        widthsByPosition.set(position, widths);
      } else {
        // A table can be replaced as one text edit. Use the matching header at
        // the replacement start to avoid assigning widths to a deleted table's neighbor.
        const replacement = tablesByPosition.get(replacements.get(from));
        if (replacement?.rows[0].line.text === header) {
          widthsByPosition.set(replacement.from, widths);
        }
      }
    }
    for (const { value: { from, widths } } of changes) {
      widthsByPosition.set(from, widths);
    }

    const next = new Map();
    for (const table of tables) {
      const widths = widthsByPosition.get(table.from);
      if (widths?.length !== table.columnCount) continue;
      const header = table.rows[0].line.text;
      const previous = layouts.get(table.from);
      next.set(table.from, previous?.widths === widths && previous.header === header
        ? previous
        : { from: table.from, header, widths });
    }
    return next.size === layouts.size && [...next.values()].every(layout => layouts.get(layout.from) === layout)
      ? layouts
      : next;
  },
});

export function restoreTableColumnLayout(state, savedLayouts) {
  const layouts = new Map();
  if (!Array.isArray(savedLayouts) || savedLayouts.length === 0) return layouts;

  const tables = new Map(findTableBlocks(state.doc).map(table => [table.from, table]));
  for (const layout of savedLayouts) {
    const table = tables.get(layout?.from);
    if (table && table.rows[0].line.text === layout.header &&
        Array.isArray(layout.widths) && layout.widths.length === table.columnCount &&
        layout.widths.every(width => width === null || (Number.isFinite(width) && width > 0))) {
      layouts.set(table.from, layout);
    }
  }
  return layouts;
}
