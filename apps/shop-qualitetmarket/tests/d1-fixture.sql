-- Synthetic local-only fixtures. Never run against production.
INSERT INTO stores(id,domain,status) VALUES
('000000000000000000000360','shop-qualitetmarket.org','active'),
('000000000000000000000361','shop-qualitetmarket.org','active');
INSERT INTO products(id,store_id,name,description,name_search,description_search,status,currency,price_grosze) VALUES
('000000000000000000000001','000000000000000000000360','Zestaw narzędzi TEST','Dane testowe','zestaw narzędzi test','dane testowe','active','PLN',4990),
('000000000000000000000002','000000000000000000000360','Lampa ŻÓŁTA TEST','Dane testowe','lampa żółta test','dane testowe','active','PLN',9999),
('000000000000000000000003','000000000000000000000360','Szkic TEST','','szkic test','','draft','PLN',850),
('000000000000000000000004','000000000000000000000360','Waluta TEST','','waluta test','','active','EUR',900),
('000000000000000000000005','000000000000000000000361','Inny sklep TEST','','inny sklep test','','active','PLN',900);
CREATE TABLE test_orders (id TEXT PRIMARY KEY, total_grosze INTEGER NOT NULL CHECK(total_grosze>=0), payment_status TEXT NOT NULL CHECK(payment_status='NOT_CHARGED')) STRICT;
INSERT INTO test_orders VALUES ('TEST-Q360-01', 19979, 'NOT_CHARGED');
