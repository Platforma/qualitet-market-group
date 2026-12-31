# QUALITET Shop — MongoDB → D1 sync preparation (no deployment)
Read-only exporter requires an explicitly selected MongoDB database and store ID. It uses a snapshot session, rejects missing/invalid/empty catalogs and never writes to MongoDB. Existing production data is not exported to GitHub. Output files are private, create-only.
Example, with credentials supplied by the operator's secret manager (never commit them):
- node scripts/export-public-catalog.mjs /private/shop-snapshot.json
- node scripts/d1-catalog-sync.mjs /private/shop-snapshot.json /private/shop-plan.json
The second command is a local dry run: it produces parameterized SQL statements and counts, never executes them. The reviewed plan must be applied as one atomic D1 batch, only after the actual target UUID, plan limits, row budget and store identity are approved. Archive old active products only within the selected store. Reject cross-store ID collisions rather than overwriting them. Max 1000 source rows for this candidate; larger catalogs need a staged import design.
Production observations: 2026-12-31 read-only Atlas Cluster0 database qualitet had no stores/products collections. Two listings exist but are not automatically treated as Shop inventory. Remote D1 creation was deferred because the account subscription endpoint denied billing:read. Do not copy synthetic test products into production.
Local SQLite tests verify plan semantics; they are not the live D1 cloud import or actual MongoDB exporter integration.
