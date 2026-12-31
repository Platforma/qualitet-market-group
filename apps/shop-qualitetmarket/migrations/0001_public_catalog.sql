CREATE TABLE IF NOT EXISTS stores (
  id TEXT PRIMARY KEY CHECK(length(id)=24 AND id NOT GLOB '*[^0-9a-f]*'),
  domain TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('draft','active','suspended'))
) STRICT;
CREATE TABLE IF NOT EXISTS products (
  id TEXT PRIMARY KEY CHECK(length(id)=24 AND id NOT GLOB '*[^0-9a-f]*'),
  store_id TEXT NOT NULL REFERENCES stores(id),
  name TEXT NOT NULL CHECK(length(name) BETWEEN 1 AND 200),
  description TEXT NOT NULL DEFAULT '' CHECK(length(description) <= 5000),
  name_search TEXT NOT NULL,
  description_search TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL CHECK(status IN ('draft','active','archived')),
  currency TEXT NOT NULL CHECK(length(currency)=3),
  price_grosze INTEGER NOT NULL CHECK(price_grosze BETWEEN 0 AND 100000000)
) STRICT;
CREATE INDEX IF NOT EXISTS products_public_idx ON products(store_id,status,currency,id);
