-- REVON Cleanup Script: Remove all seeded DEMO / FAKE data from Supabase PostgreSQL
--
-- SAFETY:
--   1. Take a backup/snapshot before running in production.
--   2. This deletes ONLY the known seeded demo records (demo orders, demo tickets,
--      demo restaurants, demo menus, demo coupons, demo banners, and demo non-admin users).
--   3. admin@revon.app is KEPT so you do not lock yourself out of /admin.
--      Change its password immediately or delete it AFTER creating your real Super Admin!
--   4. Also set on Railway: ENVIRONMENT=production, AUTO_SEED=false, ALLOW_DEMO_LOGIN=false.

BEGIN;

-- Delete demo support tickets & notifications linked to demo users / TKT-5012
DELETE FROM ticket_messages
WHERE ticket_id IN (
  SELECT id FROM support_tickets
  WHERE ticket_number = 'TKT-5012'
     OR user_id IN (
       SELECT id FROM users WHERE email IN ('customer@revon.app', 'restaurant@revon.app', 'delivery@revon.app', 'support@revon.app')
     )
);
DELETE FROM support_tickets
WHERE ticket_number = 'TKT-5012'
   OR user_id IN (
     SELECT id FROM users WHERE email IN ('customer@revon.app', 'restaurant@revon.app', 'delivery@revon.app', 'support@revon.app')
   );
DELETE FROM notifications
WHERE user_id IN (
  SELECT id FROM users WHERE email IN ('customer@revon.app', 'restaurant@revon.app', 'delivery@revon.app', 'support@revon.app')
);

-- Delete demo orders & dependent rows (ledger/payments/refunds/assignments/reviews/history)
DELETE FROM financial_ledger
WHERE order_id IN (SELECT id FROM orders WHERE order_number = 'RVN-100248');
DELETE FROM delivery_locations
WHERE order_id IN (SELECT id FROM orders WHERE order_number = 'RVN-100248');
DELETE FROM delivery_assignments
WHERE order_id IN (SELECT id FROM orders WHERE order_number = 'RVN-100248');
DELETE FROM orders WHERE order_number = 'RVN-100248';

-- Delete seeded demo restaurants (cascades to menu_items, variants, addons, hours, documents)
DELETE FROM restaurants
WHERE slug IN (
  'the-curry-house',
  'urban-bites',
  'spice-garden',
  'royal-biryani',
  'the-food-studio',
  'madras-kitchen'
);

-- Delete seeded demo coupons & banners (adjust if you want to keep any edited items)
DELETE FROM coupons WHERE code IN ('REVON40', 'WELCOME75', 'FEAST20');
DELETE FROM banners WHERE title IN ('Food in Motion', 'Crafted with Care', 'Feast for Less', 'Up to 40% Off');

-- Delete demo user accounts (cascades to addresses, refresh_tokens, delivery_partners, favourites, carts)
-- Keeps admin@revon.app so you can still access /admin until your real admin account is created.
DELETE FROM users
WHERE email IN (
  'customer@revon.app',
  'restaurant@revon.app',
  'delivery@revon.app',
  'support@revon.app'
);

COMMIT;
