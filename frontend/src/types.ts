export interface User {
  id: string;
  full_name: string;
  email: string;
  phone?: string | null;
  role: 'CUSTOMER' | 'RESTAURANT_OWNER' | 'DELIVERY_PARTNER' | 'SUPPORT' | 'SUPER_ADMIN';
  is_email_verified?: boolean;
  is_phone_verified?: boolean;
  dietary_preference?: string | null;
  created_at?: string;
}

export interface AuthConfig {
  demo_login_enabled: boolean;
  environment: string;
  razorpay_enabled: boolean;
  razorpay_key_id: string | null;
  maps_enabled: boolean;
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

export interface FoodVariant {
  id: string;
  label: string;
  price_delta: number;
  is_default: boolean;
}

export interface Addon {
  id: string;
  name: string;
  price: number;
  is_veg: boolean;
  is_available: boolean;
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
  allergen_info?: string | null;
  rating: number;
  variants?: FoodVariant[];
  addons?: Addon[];
}

export interface RestaurantReview {
  id: string;
  user_name: string;
  rating: number;
  comment: string;
  created_at: string;
}

export interface Restaurant {
  id: string;
  owner_id?: string | null;
  name: string;
  slug: string;
  description: string;
  cuisines: string;
  area: string;
  city: string;
  state?: string;
  pincode?: string;
  address: string;
  lat?: number | null;
  lng?: number | null;
  opening_hours: string;
  cover_image: string;
  logo_url?: string | null;
  rating: number;
  review_count: number;
  delivery_time_min: number;
  delivery_time_max: number;
  delivery_fee: number;
  packaging_fee?: number;
  platform_fee?: number;
  food_gst_rate?: number;
  service_gst_rate?: number;
  cost_for_two: number;
  offer_text?: string | null;
  is_veg_only: boolean;
  is_featured: boolean;
  is_approved: boolean;
  approval_status?: string;
  is_open: boolean;
  commission_rate?: number;
  fssai_license?: string | null;
  fssai_valid_until?: string | null;
  gstin?: string | null;
  distance_km?: number;
  menu_items?: MenuItem[];
  reviews?: RestaurantReview[];
  documents?: { id: string; doc_type: string; doc_number?: string; file_url: string; status: string }[];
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
  per_user_limit?: number;
  valid_until?: string | null;
}

export interface CartItem {
  menuItem: MenuItem;
  quantity: number;
  variant?: FoodVariant | null;
  addons?: Addon[];
  customization?: string;
}

export interface OrderItem {
  id: string;
  menu_item_id?: string;
  name: string;
  quantity: number;
  unit_price: number;
  total_price: number;
  customization?: string;
}

export interface OrderHistoryEvent {
  from_status: string | null;
  to_status: string;
  actor_role: string | null;
  note: string | null;
  created_at: string;
}

export interface Order {
  id: string;
  order_number: string;
  customer_id?: string;
  restaurant_id: string;
  restaurant_name: string;
  restaurant_image: string;
  restaurant_lat?: number | null;
  restaurant_lng?: number | null;
  delivery_partner_id?: string | null;
  status: string;
  delivery_address: string;
  delivery_lat?: number | null;
  delivery_lng?: number | null;
  contact_phone: string;
  payment_method: string;
  payment_status: string;
  coupon_code?: string | null;
  invoice_number?: string | null;
  subtotal: number;
  delivery_fee: number;
  packaging_fee?: number;
  platform_fee: number;
  tip_amount?: number;
  food_gst_amount?: number;
  service_gst_amount?: number;
  tax_amount: number;
  discount_amount: number;
  total_amount: number;
  delivery_otp?: string | null;
  otp_verified_at?: string | null;
  special_instructions?: string | null;
  rejection_reason?: string | null;
  estimated_minutes: number;
  created_at: string;
  updated_at?: string;
  items: OrderItem[];
  history?: OrderHistoryEvent[];
}

export interface Address {
  id: string;
  label: string;
  line1: string;
  landmark?: string | null;
  area: string;
  city: string;
  state: string;
  pincode: string;
  delivery_instructions?: string | null;
  is_default: boolean;
  lat?: number | null;
  lng?: number | null;
}

export interface NotificationItem {
  id: string;
  title: string;
  message: string;
  category: string;
  is_read: boolean;
  created_at: string;
}

export interface PaymentRecord {
  id: string;
  order_id: string;
  order_number: string;
  provider: string;
  provider_payment_id?: string | null;
  amount: number;
  currency: string;
  status: string;
  method?: string | null;
  failure_reason?: string | null;
  created_at: string;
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
  messages?: {
    id: string;
    sender_role: string;
    body: string;
    is_internal: boolean;
    created_at: string;
  }[];
}
