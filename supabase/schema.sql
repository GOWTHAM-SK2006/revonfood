-- REVON PostgreSQL Schema for Supabase
-- Generated directly from SQLAlchemy models (backend/app/models/entities.py)
-- Note: FastAPI also creates missing tables automatically on startup via create_all().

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
	is_active BOOLEAN NOT NULL, 
	usage_count INTEGER NOT NULL, 
	usage_limit INTEGER NOT NULL, 
	PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_coupons_code ON coupons (code);

CREATE TABLE users (
	id VARCHAR(36) NOT NULL, 
	full_name VARCHAR(120) NOT NULL, 
	email VARCHAR(255) NOT NULL, 
	phone VARCHAR(30), 
	password_hash VARCHAR(255) NOT NULL, 
	role VARCHAR(32) NOT NULL, 
	is_active BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id)
);
CREATE UNIQUE INDEX ix_users_email ON users (email);
CREATE INDEX ix_users_role ON users (role);

CREATE TABLE addresses (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	label VARCHAR(60) NOT NULL, 
	line1 VARCHAR(255) NOT NULL, 
	area VARCHAR(120) NOT NULL, 
	city VARCHAR(80) NOT NULL, 
	pincode VARCHAR(12) NOT NULL, 
	is_default BOOLEAN NOT NULL, 
	lat NUMERIC(9, 6), 
	lng NUMERIC(9, 6), 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_addresses_user_id ON addresses (user_id);

CREATE TABLE notifications (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	title VARCHAR(140) NOT NULL, 
	message VARCHAR(300) NOT NULL, 
	is_read BOOLEAN NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);
CREATE INDEX ix_notifications_user_id ON notifications (user_id);

CREATE TABLE restaurants (
	id VARCHAR(36) NOT NULL, 
	owner_id VARCHAR(36), 
	name VARCHAR(140) NOT NULL, 
	slug VARCHAR(160) NOT NULL, 
	description TEXT NOT NULL, 
	cuisines VARCHAR(200) NOT NULL, 
	area VARCHAR(120) NOT NULL, 
	city VARCHAR(80) NOT NULL, 
	address VARCHAR(255) NOT NULL, 
	opening_hours VARCHAR(80) NOT NULL, 
	cover_image VARCHAR(500) NOT NULL, 
	rating NUMERIC(3, 2) NOT NULL, 
	review_count INTEGER NOT NULL, 
	delivery_time_min INTEGER NOT NULL, 
	delivery_time_max INTEGER NOT NULL, 
	delivery_fee NUMERIC(10, 2) NOT NULL, 
	cost_for_two NUMERIC(10, 2) NOT NULL, 
	offer_text VARCHAR(100), 
	is_veg_only BOOLEAN NOT NULL, 
	is_featured BOOLEAN NOT NULL, 
	is_approved BOOLEAN NOT NULL, 
	is_open BOOLEAN NOT NULL, 
	commission_rate NUMERIC(5, 2) NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(owner_id) REFERENCES users (id)
);
CREATE INDEX ix_restaurants_name ON restaurants (name);
CREATE UNIQUE INDEX ix_restaurants_slug ON restaurants (slug);

CREATE TABLE favourites (
	id VARCHAR(36) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE, 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
);
CREATE INDEX ix_favourites_restaurant_id ON favourites (restaurant_id);
CREATE INDEX ix_favourites_user_id ON favourites (user_id);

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
	rating NUMERIC(3, 2) NOT NULL, 
	variants JSON, 
	addons JSON, 
	PRIMARY KEY (id), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id) ON DELETE CASCADE
);
CREATE INDEX ix_menu_items_food_category_slug ON menu_items (food_category_slug);
CREATE INDEX ix_menu_items_name ON menu_items (name);
CREATE INDEX ix_menu_items_restaurant_id ON menu_items (restaurant_id);

CREATE TABLE orders (
	id VARCHAR(36) NOT NULL, 
	order_number VARCHAR(30) NOT NULL, 
	customer_id VARCHAR(36) NOT NULL, 
	restaurant_id VARCHAR(36) NOT NULL, 
	delivery_partner_id VARCHAR(36), 
	status VARCHAR(40) NOT NULL, 
	delivery_address VARCHAR(300) NOT NULL, 
	contact_phone VARCHAR(30) NOT NULL, 
	payment_method VARCHAR(30) NOT NULL, 
	payment_status VARCHAR(30) NOT NULL, 
	coupon_code VARCHAR(40), 
	subtotal NUMERIC(10, 2) NOT NULL, 
	delivery_fee NUMERIC(10, 2) NOT NULL, 
	platform_fee NUMERIC(10, 2) NOT NULL, 
	tax_amount NUMERIC(10, 2) NOT NULL, 
	discount_amount NUMERIC(10, 2) NOT NULL, 
	total_amount NUMERIC(10, 2) NOT NULL, 
	delivery_otp VARCHAR(6) NOT NULL, 
	special_instructions TEXT, 
	estimated_minutes INTEGER NOT NULL, 
	created_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL, 
	PRIMARY KEY (id), 
	FOREIGN KEY(customer_id) REFERENCES users (id), 
	FOREIGN KEY(restaurant_id) REFERENCES restaurants (id), 
	FOREIGN KEY(delivery_partner_id) REFERENCES users (id)
);
CREATE INDEX ix_orders_customer_id ON orders (customer_id);
CREATE UNIQUE INDEX ix_orders_order_number ON orders (order_number);
CREATE INDEX ix_orders_restaurant_id ON orders (restaurant_id);
CREATE INDEX ix_orders_status ON orders (status);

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

CREATE TABLE support_tickets (
	id VARCHAR(36) NOT NULL, 
	ticket_number VARCHAR(30) NOT NULL, 
	user_id VARCHAR(36) NOT NULL, 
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
	FOREIGN KEY(order_id) REFERENCES orders (id)
);
CREATE INDEX ix_support_tickets_status ON support_tickets (status);
CREATE UNIQUE INDEX ix_support_tickets_ticket_number ON support_tickets (ticket_number);
CREATE INDEX ix_support_tickets_user_id ON support_tickets (user_id);
