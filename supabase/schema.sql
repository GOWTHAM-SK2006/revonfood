-- REVON Complete PostgreSQL Schema for Supabase (38 tables)
-- Generated directly from SQLAlchemy models (backend/app/models/entities.py)
-- Note: Also run supabase/rls.sql after applying this schema.

CREATE TABLE banners (
	id VARCHAR(36) NOT NULL, 
	eyebrow VARCHAR(80) NOT NULL, 
	title VARCHAR(120) NOT NULL, 
	subtitle VARCHAR(240) NOT NULL, 
	cta_text VARCHAR(40) NOT NULL, 
	cta_link VARCHAR(160) NOT NULL, 
	image_url VARCHAR(500) NOT NULL, 
	position VARCHAR(20) NOT NULL, 
	sort_order INTEGER NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	PRIMARY KEY (id)
);

CREATE TABLE categories (
	id VARCHAR(36) NOT NULL, 
	name VARCHAR(60) NOT NULL, 
	slug VARCHAR(60) NOT NULL, 
	icon_name VARCHAR(40) NOT NULL, 
	sort_order INTEGER NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (name)
);
CREATE UNIQUE INDEX ix_categories_slug ON categories (slug);

CREATE TABLE coupons (
	id VARCHAR(36) NOT NULL, 
	code VARCHAR(40) NOT NULL, 
	title VARCHAR(120) NOT NULL, 
	description VARCHAR(240) NOT NULL, 
	discount_type VARCHAR(20) NOT NULL, 
	discount_value NUMERIC(10, 2) NOT NULL, 
	min_order_amount NUMERIC(10, 2) NOT NULL, 
	max_discount NUMERIC(10, 2), 
	valid_from TIMESTAMP WITH TIME ZONE, 
	valid_until TIMESTAMP WITH TIME ZONE, 
	per_user_limit INTEGER NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	usage_count INTEGER NOT NULL, 
	usage_limit INTEGER NOT NULL, 
	PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_coupons_code ON coupons (code);

CREATE TABLE platform_settings (
	key VARCHAR(80) NOT NULL, 
	value TEXT NOT NULL, 
	description VARCHAR(240) NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (key)
);

CREATE TABLE users (
	id VARCHAR(36) NOT NULL, 
	full_name VARCHAR(120) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	phone VARCHAR(30), 
	password_hash VARCHAR(255) NOT NULL, 
	role VARCHAR(32) NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	is_email_verified BOOLEAN NOT NULL, 
	is_phone_verified BOOLEAN NOT NULL, 
	dietary_preference VARCHAR(32), 
	privacy_consent_at TIMESTAMP WITH TIME ZONE, 
	deleted_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_users_email ON users (email);
CREATE INDEX ix_users_phone ON users (phone);
CREATE INDEX ix_users_role ON users (role);

CREATE TABLE webhook_events (
	id VARCHAR(36) NOT NULL, 
	provider VARCHAR(30) NOT NULL, 
	event_id VARCHAR(120) NOT NULL, 
	event_type VARCHAR(80) NOT NULL, 
	payload JSON, 
	processed_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_webhook_events_event_id ON webhook_events (event_id);

CREATE TABLE addresses (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	label VARCHAR(60) NOT NULL, 
	line1 VARCHAR(255) NOT NULL, 
	landmark VARCHAR(160), 
	area VARCHAR(120) NOT NULL, 
	city VARCHAR(80) NOT NULL, 
	state VARCHAR(80) NOT NULL, 
	pincode VARCHAR(12) NOT NULL, 
	delivery_instructions VARCHAR(240), 
	is_default BOOLEAN NOT NULL, 
	lat NUMERIC(9, 6), 
	lng NUMERIC(9, 6), 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_addresses_user_id ON addresses (user_id);

CREATE TABLE audit_logs (
	id VARCHAR(36) NOT NULL, 
	actor_id VARCHAR(36), 
	actor_role VARCHAR(32), 
	action VARCHAR(80) NOT NULL, 
	entity_type VARCHAR(50) NOT NULL, 
	entity_id VARCHAR(64), 
	details JSON, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(actor_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_audit_logs_action ON audit_logs (action);
CREATE INDEX ix_audit_logs_actor_id ON audit_logs (actor_id);
CREATE INDEX ix_audit_logs_created_at ON audit_logs (created_at);

CREATE TABLE delivery_partners (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	vehicle_type VARCHAR(40) NOT NULL, 
	vehicle_number VARCHAR(30), 
	driving_license_masked VARCHAR(40), 
	id_proof_type VARCHAR(30), 
	id_proof_masked VARCHAR(40), 
	kyc_status VARCHAR(24) NOT NULL, 
	is_online BOOLEAN NOT NULL, 
	current_lat NUMERIC(9, 6), 
	current_lng NUMERIC(9, 6), 
	last_location_at TIMESTAMP WITH TIME ZONE, 
	bank_upi_id VARCHAR(120), 
	cod_cash_in_hand NUMERIC(10, 2) NOT NULL, 
	total_earnings NUMERIC(12, 2) NOT NULL, 
	rating NUMERIC(3, 2) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_delivery_partners_is_online ON delivery_partners (is_online);
CREATE INDEX ix_delivery_partners_kyc_status ON delivery_partners (kyc_status);
CREATE UNIQUE INDEX ix_delivery_partners_user_id ON delivery_partners (user_id);

CREATE TABLE device_tokens (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	token VARCHAR(500) NOT NULL, 
	platform VARCHAR(20) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	UNIQUE (token)
);
CREATE INDEX ix_device_tokens_user_id ON device_tokens (user_id);

CREATE TABLE notifications (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	title VARCHAR(140) NOT NULL, 
	message VARCHAR(300) NOT NULL, 
	channel VARCHAR(20) NOT NULL, 
	category VARCHAR(30) NOT NULL, 
	is_read BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_notifications_is_read ON notifications (is_read);
CREATE INDEX ix_notifications_user_id ON notifications (user_id);

CREATE TABLE otp_records (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36), 
	target VARCHAR(255) NOT NULL, 
	purpose VARCHAR(40) NOT NULL, 
	code_hash VARCHAR(64) NOT NULL, 
	attempts INTEGER NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	consumed_at TIMESTAMP WITH TIME ZONE, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_otp_records_target ON otp_records (target);
CREATE INDEX ix_otp_records_user_id ON otp_records (user_id);

CREATE TABLE payouts (
	id VARCHAR(36) NOT NULL, 
	partner_user_id VARCHAR(36) NOT NULL, 
	amount NUMERIC(12, 2) NOT NULL, 
	status VARCHAR(24) NOT NULL, 
	reference_id VARCHAR(100), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(partner_user_id) REFERENCES users (id)
);
CREATE INDEX ix_payouts_partner_user_id ON payouts (partner_user_id);
CREATE INDEX ix_payouts_status ON payouts (status);

CREATE TABLE refresh_tokens (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	token_hash VARCHAR(64) NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	revoked_at TIMESTAMP WITH TIME ZONE, 
	replaced_by_hash VARCHAR(64), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE UNIQUE INDEX ix_refresh_tokens_token_hash ON refresh_tokens (token_hash);
CREATE INDEX ix_refresh_tokens_user_id ON refresh_tokens (user_id);

CREATE TABLE restaurants (
	id VARCHAR(36) NOT NULL, 
	owner_id VARCHAR(36), 
	name VARCHAR(140) NOT NULL, 
	slug VARCHAR(160) NOT NULL, 
	description TEXT NOT NULL, 
	cuisines VARCHAR(200) NOT NULL, 
	area VARCHAR(120) NOT NULL, 
	city VARCHAR(80) NOT NULL, 
	state VARCHAR(80) NOT NULL, 
	pincode VARCHAR(12) NOT NULL, 
	address VARCHAR(255) NOT NULL, 
	lat NUMERIC(9, 6), 
	lng NUMERIC(9, 6), 
	opening_hours VARCHAR(80) NOT NULL, 
	cover_image VARCHAR(500) NOT NULL, 
	logo_url VARCHAR(500), 
	rating NUMERIC(3, 2) NOT NULL, 
	review_count INTEGER NOT NULL, 
	delivery_time_min INTEGER NOT NULL, 
	delivery_time_max INTEGER NOT NULL, 
	delivery_fee NUMERIC(10, 2) NOT NULL, 
	packaging_fee NUMERIC(10, 2) NOT NULL, 
	cost_for_two NUMERIC(10, 2) NOT NULL, 
	offer_text VARCHAR(100), 
	is_veg_only BOOLEAN NOT NULL, 
	is_featured BOOLEAN NOT NULL, 
	is_approved BOOLEAN NOT NULL, 
	approval_status VARCHAR(24) NOT NULL, 
	is_open BOOLEAN NOT NULL, 
	commission_rate NUMERIC(5, 2) NOT NULL, 
	fssai_license VARCHAR(20), 
	fssai_valid_until TIMESTAMP WITH TIME ZONE, 
	gstin VARCHAR(20), 
	pan_number VARCHAR(16), 
	bank_account_holder VARCHAR(120), 
	bank_account_masked VARCHAR(32), 
	bank_ifsc VARCHAR(16), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(owner_id) REFERENCES users (id)
);
CREATE INDEX ix_restaurants_is_approved ON restaurants (is_approved);
CREATE INDEX ix_restaurants_name ON restaurants (name);
CREATE INDEX ix_restaurants_owner_id ON restaurants (owner_id);
CREATE UNIQUE INDEX ix_restaurants_slug ON restaurants (slug);

CREATE TABLE carts (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36), 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX ix_carts_user_id ON carts (user_id);

CREATE TABLE commission_rules (
	id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36), 
	rate_percent NUMERIC(5, 2) NOT NULL, 
	notes VARCHAR(200) NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	UNIQUE (restaurant_id), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
);

CREATE TABLE favourites (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_user_fav_rest UNIQUE (user_id, restaurant_id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
);
CREATE INDEX ix_favourites_restaurant_id ON favourites (restaurant_id);
CREATE INDEX ix_favourites_user_id ON favourites (user_id);

CREATE TABLE menu_categories (
	id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	sort_order INTEGER NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_rest_menu_cat UNIQUE (restaurant_id, name), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
);
CREATE INDEX ix_menu_categories_restaurant_id ON menu_categories (restaurant_id);

CREATE TABLE menu_items (
	id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	name VARCHAR(140) NOT NULL, 
	description TEXT NOT NULL, 
	category_section VARCHAR(80) NOT NULL, 
	food_category_slug VARCHAR(60) NOT NULL, 
	price NUMERIC(10, 2) NOT NULL, 
	discount_price NUMERIC(10, 2), 
	image_url VARCHAR(500) NOT NULL, 
	is_veg BOOLEAN NOT NULL, 
	is_available BOOLEAN NOT NULL, 
	is_popular BOOLEAN NOT NULL, 
	allergen_info VARCHAR(200), 
	rating NUMERIC(3, 2) NOT NULL, 
	variants JSON, 
	addons JSON, 
	PRIMARY KEY (id), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
);
CREATE INDEX ix_menu_items_food_category_slug ON menu_items (food_category_slug);
CREATE INDEX ix_menu_items_name ON menu_items (name);
CREATE INDEX ix_menu_items_rest_avail ON menu_items (restaurant_id, is_available);
CREATE INDEX ix_menu_items_restaurant_id ON menu_items (restaurant_id);

CREATE TABLE orders (
	id VARCHAR(36) NOT NULL, 
	order_number VARCHAR(32) NOT NULL, 
	idempotency_key VARCHAR(80), 
	customer_id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	delivery_partner_id VARCHAR(36), 
	status VARCHAR(40) NOT NULL, 
	delivery_address VARCHAR(300) NOT NULL, 
	delivery_lat NUMERIC(9, 6), 
	delivery_lng NUMERIC(9, 6), 
	contact_phone VARCHAR(30) NOT NULL, 
	payment_method VARCHAR(30) NOT NULL, 
	payment_status VARCHAR(30) NOT NULL, 
	coupon_code VARCHAR(40), 
	invoice_number VARCHAR(40), 
	subtotal NUMERIC(10, 2) NOT NULL, 
	delivery_fee NUMERIC(10, 2) NOT NULL, 
	packaging_fee NUMERIC(10, 2) NOT NULL, 
	platform_fee NUMERIC(10, 2) NOT NULL, 
	tip_amount NUMERIC(10, 2) NOT NULL, 
	food_gst_amount NUMERIC(10, 2) NOT NULL, 
	service_gst_amount NUMERIC(10, 2) NOT NULL, 
	tax_amount NUMERIC(10, 2) NOT NULL, 
	discount_amount NUMERIC(10, 2) NOT NULL, 
	total_amount NUMERIC(10, 2) NOT NULL, 
	delivery_otp VARCHAR(6) NOT NULL, 
	otp_verified_at TIMESTAMP WITH TIME ZONE, 
	special_instructions TEXT, 
	rejection_reason VARCHAR(240), 
	estimated_minutes INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(customer_id) REFERENCES users (id), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id), 
	FOREIGN KEY(delivery_partner_id) REFERENCES users (id), 
	UNIQUE (invoice_number)
);
CREATE INDEX ix_orders_cust_created ON orders (customer_id, created_at);
CREATE INDEX ix_orders_customer_id ON orders (customer_id);
CREATE INDEX ix_orders_delivery_partner_id ON orders (delivery_partner_id);
CREATE UNIQUE INDEX ix_orders_idempotency_key ON orders (idempotency_key);
CREATE UNIQUE INDEX ix_orders_order_number ON orders (order_number);
CREATE INDEX ix_orders_payment_status ON orders (payment_status);
CREATE INDEX ix_orders_rest_status_created ON orders (restaurant_id, status, created_at);
CREATE INDEX ix_orders_restaurant_id ON orders (restaurant_id);
CREATE INDEX ix_orders_status ON orders (status);

CREATE TABLE restaurant_documents (
	id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	doc_type VARCHAR(40) NOT NULL, 
	doc_number VARCHAR(60), 
	file_url VARCHAR(500) NOT NULL, 
	status VARCHAR(20) NOT NULL, 
	reviewer_notes VARCHAR(250), 
	uploaded_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
);
CREATE INDEX ix_restaurant_documents_restaurant_id ON restaurant_documents (restaurant_id);

CREATE TABLE restaurant_hours (
	id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	day_of_week INTEGER NOT NULL, 
	open_time VARCHAR(8) NOT NULL, 
	close_time VARCHAR(8) NOT NULL, 
	is_closed BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_rest_day UNIQUE (restaurant_id, day_of_week), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
);
CREATE INDEX ix_restaurant_hours_restaurant_id ON restaurant_hours (restaurant_id);

CREATE TABLE settlements (
	id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	period_start TIMESTAMP WITH TIME ZONE NOT NULL, 
	period_end TIMESTAMP WITH TIME ZONE NOT NULL, 
	gross_sales NUMERIC(12, 2) NOT NULL, 
	commission_amount NUMERIC(12, 2) NOT NULL, 
	tax_withheld NUMERIC(12, 2) NOT NULL, 
	net_payable NUMERIC(12, 2) NOT NULL, 
	status VARCHAR(24) NOT NULL, 
	reference_id VARCHAR(100), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id)
);
CREATE INDEX ix_settlements_restaurant_id ON settlements (restaurant_id);
CREATE INDEX ix_settlements_status ON settlements (status);

CREATE TABLE addons (
	id VARCHAR(36) NOT NULL, 
	menu_item_id VARCHAR(36) NOT NULL, 
	name VARCHAR(80) NOT NULL, 
	price NUMERIC(10, 2) NOT NULL, 
	is_veg BOOLEAN NOT NULL, 
	is_available BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(menu_item_id) REFERENCES menu_items (id) ON DELETE CASCADE
);
CREATE INDEX ix_addons_menu_item_id ON addons (menu_item_id);

CREATE TABLE cart_items (
	id VARCHAR(36) NOT NULL, 
	cart_id VARCHAR(36) NOT NULL, 
	menu_item_id VARCHAR(36) NOT NULL, 
	quantity INTEGER NOT NULL, 
	variant_id VARCHAR(36), 
	addon_ids JSON, 
	customization VARCHAR(240), 
	PRIMARY KEY (id), 
	CONSTRAINT ck_cart_item_qty_pos CHECK (quantity >= 1), 
	FOREIGN KEY(cart_id) REFERENCES carts (id) ON DELETE CASCADE, 
	FOREIGN KEY(menu_item_id) REFERENCES menu_items (id) ON DELETE CASCADE
);
CREATE INDEX ix_cart_items_cart_id ON cart_items (cart_id);

CREATE TABLE coupon_redemptions (
	id VARCHAR(36) NOT NULL, 
	coupon_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	discount_amount NUMERIC(10, 2) NOT NULL, 
	redeemed_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(coupon_id) REFERENCES coupons (id) ON DELETE CASCADE, 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE
);
CREATE INDEX ix_coupon_redemptions_coupon_id ON coupon_redemptions (coupon_id);
CREATE INDEX ix_coupon_redemptions_order_id ON coupon_redemptions (order_id);
CREATE INDEX ix_coupon_redemptions_user_id ON coupon_redemptions (user_id);

CREATE TABLE delivery_assignments (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	partner_user_id VARCHAR(36) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	distance_km NUMERIC(6, 2), 
	payout_amount NUMERIC(10, 2) NOT NULL, 
	offered_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	responded_at TIMESTAMP WITH TIME ZONE, 
	picked_up_at TIMESTAMP WITH TIME ZONE, 
	delivered_at TIMESTAMP WITH TIME ZONE, 
	PRIMARY KEY (id), 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	FOREIGN KEY(partner_user_id) REFERENCES users (id)
);
CREATE INDEX ix_deliv_assign_order_status ON delivery_assignments (order_id, status);
CREATE INDEX ix_delivery_assignments_order_id ON delivery_assignments (order_id);
CREATE INDEX ix_delivery_assignments_partner_user_id ON delivery_assignments (partner_user_id);
CREATE INDEX ix_delivery_assignments_status ON delivery_assignments (status);

CREATE TABLE delivery_locations (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36), 
	partner_user_id VARCHAR(36) NOT NULL, 
	lat NUMERIC(9, 6) NOT NULL, 
	lng NUMERIC(9, 6) NOT NULL, 
	heading NUMERIC(6, 2), 
	recorded_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE SET NULL, 
	FOREIGN KEY(partner_user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_delivery_locations_order_id ON delivery_locations (order_id);
CREATE INDEX ix_delivery_locations_partner_user_id ON delivery_locations (partner_user_id);
CREATE INDEX ix_delivery_locations_recorded_at ON delivery_locations (recorded_at);

CREATE TABLE delivery_reviews (
	id VARCHAR(36) NOT NULL, 
	partner_user_id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	rating INTEGER NOT NULL, 
	comment TEXT NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_order_deliv_review UNIQUE (order_id, user_id), 
	FOREIGN KEY(partner_user_id) REFERENCES users (id) ON DELETE CASCADE, 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_delivery_reviews_order_id ON delivery_reviews (order_id);
CREATE INDEX ix_delivery_reviews_partner_user_id ON delivery_reviews (partner_user_id);
CREATE INDEX ix_delivery_reviews_user_id ON delivery_reviews (user_id);

CREATE TABLE financial_ledger (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36), 
	restaurant_id VARCHAR(36), 
	partner_user_id VARCHAR(36), 
	entry_type VARCHAR(40) NOT NULL, 
	debit NUMERIC(12, 2) NOT NULL, 
	credit NUMERIC(12, 2) NOT NULL, 
	description VARCHAR(240) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE SET NULL, 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE SET NULL, 
	FOREIGN KEY(partner_user_id) REFERENCES users (id) ON DELETE SET NULL
);
CREATE INDEX ix_financial_ledger_created_at ON financial_ledger (created_at);
CREATE INDEX ix_financial_ledger_entry_type ON financial_ledger (entry_type);
CREATE INDEX ix_financial_ledger_order_id ON financial_ledger (order_id);
CREATE INDEX ix_financial_ledger_partner_user_id ON financial_ledger (partner_user_id);
CREATE INDEX ix_financial_ledger_restaurant_id ON financial_ledger (restaurant_id);

CREATE TABLE food_variants (
	id VARCHAR(36) NOT NULL, 
	menu_item_id VARCHAR(36) NOT NULL, 
	label VARCHAR(80) NOT NULL, 
	price_delta NUMERIC(10, 2) NOT NULL, 
	is_default BOOLEAN NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(menu_item_id) REFERENCES menu_items (id) ON DELETE CASCADE
);
CREATE INDEX ix_food_variants_menu_item_id ON food_variants (menu_item_id);

CREATE TABLE order_items (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	menu_item_id VARCHAR(36) NOT NULL, 
	name VARCHAR(140) NOT NULL, 
	quantity INTEGER NOT NULL, 
	unit_price NUMERIC(10, 2) NOT NULL, 
	total_price NUMERIC(10, 2) NOT NULL, 
	customization VARCHAR(240), 
	PRIMARY KEY (id), 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE
);
CREATE INDEX ix_order_items_order_id ON order_items (order_id);

CREATE TABLE order_status_history (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	from_status VARCHAR(40), 
	to_status VARCHAR(40) NOT NULL, 
	actor_id VARCHAR(36), 
	actor_role VARCHAR(32), 
	note VARCHAR(240), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	FOREIGN KEY(actor_id) REFERENCES users (id)
);
CREATE INDEX ix_order_status_history_order_id ON order_status_history (order_id);

CREATE TABLE payments (
	id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	provider VARCHAR(30) NOT NULL, 
	provider_order_id VARCHAR(100), 
	provider_payment_id VARCHAR(100), 
	idempotency_key VARCHAR(80), 
	amount NUMERIC(10, 2) NOT NULL, 
	currency VARCHAR(6) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	method VARCHAR(40), 
	failure_reason VARCHAR(240), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	FOREIGN KEY(user_id) REFERENCES users (id), 
	UNIQUE (idempotency_key)
);
CREATE INDEX ix_payments_order_id ON payments (order_id);
CREATE UNIQUE INDEX ix_payments_provider_order_id ON payments (provider_order_id);
CREATE UNIQUE INDEX ix_payments_provider_payment_id ON payments (provider_payment_id);
CREATE INDEX ix_payments_status ON payments (status);
CREATE INDEX ix_payments_user_id ON payments (user_id);

CREATE TABLE restaurant_reviews (
	id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	rating INTEGER NOT NULL, 
	comment TEXT NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	CONSTRAINT uq_order_rest_review UNIQUE (order_id, user_id), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE, 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_restaurant_reviews_order_id ON restaurant_reviews (order_id);
CREATE INDEX ix_restaurant_reviews_restaurant_id ON restaurant_reviews (restaurant_id);
CREATE INDEX ix_restaurant_reviews_user_id ON restaurant_reviews (user_id);

CREATE TABLE support_tickets (
	id VARCHAR(36) NOT NULL, 
	ticket_number VARCHAR(32) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	assigned_to_id VARCHAR(36), 
	order_id VARCHAR(36), 
	subject VARCHAR(160) NOT NULL, 
	category VARCHAR(60) NOT NULL, 
	priority VARCHAR(20) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	description TEXT NOT NULL, 
	internal_notes TEXT NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id), 
	FOREIGN KEY(assigned_to_id) REFERENCES users (id), 
	FOREIGN KEY(order_id) REFERENCES orders (id)
);
CREATE INDEX ix_support_tickets_status ON support_tickets (status);
CREATE UNIQUE INDEX ix_support_tickets_ticket_number ON support_tickets (ticket_number);
CREATE INDEX ix_support_tickets_user_id ON support_tickets (user_id);

CREATE TABLE payment_transactions (
	id VARCHAR(36) NOT NULL, 
	payment_id VARCHAR(36) NOT NULL, 
	event_type VARCHAR(60) NOT NULL, 
	amount NUMERIC(10, 2) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	raw_payload JSON, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(payment_id) REFERENCES payments (id) ON DELETE CASCADE
);
CREATE INDEX ix_payment_transactions_payment_id ON payment_transactions (payment_id);

CREATE TABLE refunds (
	id VARCHAR(36) NOT NULL, 
	payment_id VARCHAR(36) NOT NULL, 
	order_id VARCHAR(36) NOT NULL, 
	provider_refund_id VARCHAR(100), 
	amount NUMERIC(10, 2) NOT NULL, 
	reason VARCHAR(240) NOT NULL, 
	status VARCHAR(30) NOT NULL, 
	initiated_by VARCHAR(36), 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(payment_id) REFERENCES payments (id) ON DELETE CASCADE, 
	FOREIGN KEY(order_id) REFERENCES orders (id) ON DELETE CASCADE, 
	UNIQUE (provider_refund_id), 
	FOREIGN KEY(initiated_by) REFERENCES users (id)
);
CREATE INDEX ix_refunds_order_id ON refunds (order_id);
CREATE INDEX ix_refunds_payment_id ON refunds (payment_id);
CREATE INDEX ix_refunds_status ON refunds (status);

CREATE TABLE ticket_messages (
	id VARCHAR(36) NOT NULL, 
	ticket_id VARCHAR(36) NOT NULL, 
	sender_id VARCHAR(36) NOT NULL, 
	sender_role VARCHAR(32) NOT NULL, 
	body TEXT NOT NULL, 
	is_internal BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(ticket_id) REFERENCES support_tickets (id) ON DELETE CASCADE, 
	FOREIGN KEY(sender_id) REFERENCES users (id)
);
CREATE INDEX ix_ticket_messages_sender_id ON ticket_messages (sender_id);
CREATE INDEX ix_ticket_messages_ticket_id ON ticket_messages (ticket_id);
