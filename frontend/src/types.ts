export interface User {
  id: string;
  full_name: string;
  email: string;
  phone?: string;
  role: 'CUSTOMER' | 'RESTAURANT_OWNER' | 'DELIVERY_PARTNER' | 'SUPPORT' | 'SUPER_ADMIN';
}

export interface Banner {
  id: string;
  eyebrow: string;
  title: string;
  subtitle: string;
  cta_text: string;
  cta_link: string;
  image_url: string;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
  icon_name: string;
}

export interface MenuItem {
  id: string;
  restaurant_id: string;
  restaurant_name: string;
  name: string;
  description: string;
  category_section: string;
  food_category_slug: string;
  price: number;
  discount_price?: number | null;
  image_url: string;
  is_veg: boolean;
  is_available: boolean;
  is_popular: boolean;
  rating: number;
}

export interface Restaurant {
  id: string;
  name: string;
  slug: string;
  description: string;
  cuisines: string;
  area: string;
  city: string;
  address: string;
  opening_hours: string;
  cover_image: string;
  rating: number;
  review_count: number;
  delivery_time_min: number;
  delivery_time_max: number;
  delivery_fee: number;
  cost_for_two: number;
  offer_text?: string | null;
  is_veg_only: boolean;
  is_featured: boolean;
  is_approved: boolean;
  is_open: boolean;
  menu_items?: MenuItem[];
}

export interface Coupon {
  id: string;
  code: string;
  title: string;
  description: string;
  discount_type: 'PERCENT' | 'FLAT';
  discount_value: number;
  min_order_amount: number;
  max_discount?: number | null;
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
  customization?: string;
}

export interface OrderItem {
  id: string;
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  customization?: string;
}

export interface Order {
  id: string;
  order_number: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_image: string;
  status: string;
  delivery_address: string;
  contact_phone: string;
  payment_method: string;
  payment_status: string;
  coupon_code?: string | null;
  subtotal: number;
  delivery_fee: number;
  platform_fee: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  delivery_otp: string;
  estimated_minutes: number;
  created_at: string;
  items: OrderItem[];
}

export interface SupportTicket {
  id: string;
  ticket_number: string;
  order_id?: string | null;
  subject: string;
  category: string;
  priority: string;
  status: string;
  description: string;
  internal_notes: string;
  created_at: string;
}

