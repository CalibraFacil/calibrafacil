/**
 * The quiet ghost ⋯ trigger of a list row's actions column (spec T4): inside a
 * table row it is hidden until the row is hovered or holds focus, or its menu
 * is open; on touch (no hover) and outside a table (a phone's stacked row) it
 * always shows. Put it on the `MenuTrigger`'s ghost `icon-sm` Button; the
 * column's header is the sr-only "Ações" `DataTable` gives an `id: 'actions'`
 * column. In a row, a negative block margin and top alignment (off the text
 * baseline) keep the 28 px button from growing a 40 px (`default`) row.
 */
export const ROW_ACTIONS_TRIGGER_CLASS =
  'transition-opacity [tr_&]:-my-1 [tr_&]:align-top pointer-fine:[tr_&]:opacity-0 focus-visible:opacity-100 data-popup-open:opacity-100 [tr:focus-within_&]:opacity-100 [tr:hover_&]:opacity-100'
