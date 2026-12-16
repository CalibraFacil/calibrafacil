## What and why

## How it was tested

## Checklist

- [ ] `pnpm format:check`, `pnpm lint`, `pnpm check:comments`, `pnpm check-types` and `pnpm knip` pass
- [ ] Unit tests of the touched packages pass; the integration specs I touched pass locally (CI runs the rest)
- [ ] No comments, no `useEffect`, no `as` assertions
- [ ] Status changes go through a state machine command; a changed machine ships its regenerated guard migration
- [ ] New statements run in `orgDb(lab).transaction(...)`, or are a reviewed `systemDb` path
- [ ] New migrations are hand-written SQL appended to `drizzle/meta/_journal.json` (and `schema-extras.sql` when needed)
- [ ] Math-engine numeric changes come with a new `ENGINE_VERSION` and dossier
- [ ] UI changes have light and dark screenshots of the demo laboratory; no real customer data, certificates or credentials
