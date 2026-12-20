# QUALITET - local catalog verification

Run from the shop application directory:

    node scripts/test-public-catalog.cjs
    npm.cmd run typecheck

The test substitutes the database interface in memory. It does not connect to MongoDB, insert products or process payments.

The real catalog requires:
- MONGODB_URI: authorized connection to an isolated test MongoDB instance.
- MONGODB_DATABASE: explicit isolated test database name.
- PUBLIC_STORE_ID: existing 24-hex ObjectId of an active test store with domain shop-qualitetmarket.org.
- Products with the matching string storeId, active status, PLN currency and valid prices.

Use separate test credentials and a separate test database. Do not copy production data or commit credentials. Missing configuration, unavailable database or inactive store must return 503; an available empty catalog returns 200 with an empty products array.

The browser cart remains informational. These tests do not establish live checkout readiness.
