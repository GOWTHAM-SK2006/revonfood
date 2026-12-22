from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import hash_password
from app.models.entities import (
    Address,
    Banner,
    Category,
    Coupon,
    MenuItem,
    Notification,
    Order,
    OrderItem,
    Restaurant,
    SupportTicket,
    User,
)


def seed_database(db: Session) -> None:
    if db.query(Category).first():
        return

    # Demo Users for every role
    customer = User(
        full_name="Aarav Kumar",
        email="customer@revon.app",
        phone="+91 98765 43210",
        password_hash=hash_password("revon123"),
        role="CUSTOMER",
    )
    owner = User(
        full_name="Meera Krishnan",
        email="restaurant@revon.app",
        phone="+91 98765 43211",
        password_hash=hash_password("revon123"),
        role="RESTAURANT_OWNER",
    )
    rider = User(
        full_name="Karthik Raja",
        email="delivery@revon.app",
        phone="+91 98765 43212",
        password_hash=hash_password("revon123"),
        role="DELIVERY_PARTNER",
    )
    support = User(
        full_name="Priya Nair",
        email="support@revon.app",
        phone="+91 98765 43213",
        password_hash=hash_password("revon123"),
        role="SUPPORT",
    )
    admin = User(
        full_name="REVON Admin",
        email="admin@revon.app",
        phone="+91 98765 43214",
        password_hash=hash_password("revon123"),
        role="SUPER_ADMIN",
    )
    db.add_all([customer, owner, rider, support, admin])
    db.flush()

    db.add_all([
        Address(
            user_id=customer.id,
            label="Home",
            line1="42, Grand Southern Trunk Rd, East Tambaram",
            area="Tambaram",
            city="Chennai",
            pincode="600045",
            is_default=True,
        ),
        Address(
            user_id=customer.id,
            label="Work",
            line1="18, Velachery Main Road, Guindy",
            area="Guindy",
            city="Chennai",
            pincode="600032",
            is_default=False,
        ),
    ])

    # Banners
    db.add_all([
        Banner(
            eyebrow="Discover Great Food",
            title="Food in Motion",
            subtitle="From your favourite restaurants to your doorstep.",
            cta_text="Order Now",
            cta_link="/discover",
            image_url="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=85",
            position="HERO",
            sort_order=1,
        ),
        Banner(
            eyebrow="Fresh Meals Delivered",
            title="Crafted with Care",
            subtitle="Warm artisanal dishes prepared fresh by top local chefs.",
            cta_text="Explore Menu",
            cta_link="/discover",
            image_url="https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=900&q=85",
            position="HERO",
            sort_order=2,
        ),
        Banner(
            eyebrow="Exclusive Restaurant Offers",
            title="Feast for Less",
            subtitle="Handpicked gourmet specials with instant savings.",
            cta_text="View Offers",
            cta_link="/offers",
            image_url="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=900&q=85",
            position="HERO",
            sort_order=3,
        ),
        Banner(
            eyebrow="Weekend Special",
            title="Up to 40% Off",
            subtitle="On Selected Restaurants",
            cta_text="Order Now",
            cta_link="/offers",
            image_url="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=900&q=85",
            position="PROMO",
            sort_order=1,
        ),
    ])

    # Categories
    categories_data = [
        ("All", "all", "utensils", 0),
        ("Pizza", "pizza", "pizza", 1),
        ("Burgers", "burgers", "beef", 2),
        ("Biryani", "biryani", "flame", 3),
        ("South Indian", "south-indian", "soup", 4),
        ("North Indian", "north-indian", "chef-hat", 5),
        ("Chinese", "chinese", "salad", 6),
        ("Desserts", "desserts", "cake-slice", 7),
        ("Beverages", "beverages", "cup-soda", 8),
        ("Healthy", "healthy", "leaf", 9),
    ]
    for name, slug, icon, order in categories_data:
        db.add(Category(name=name, slug=slug, icon_name=icon, sort_order=order))

    # Restaurants
    restaurants = [
        Restaurant(
            owner_id=owner.id,
            name="The Curry House",
            slug="the-curry-house",
            description="Authentic Chettinad and South Indian culinary heritage crafted with hand-roasted spices.",
            cuisines="South Indian • Chettinad",
            area="Tambaram",
            city="Chennai",
            address="14, Selaiyur High Rd, East Tambaram, Chennai",
            cover_image="https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?auto=format&fit=crop&w=900&q=85",
            rating=Decimal("4.80"),
            review_count=482,
            delivery_time_min=25,
            delivery_time_max=30,
            delivery_fee=Decimal("25.00"),
            cost_for_two=Decimal("550.00"),
            offer_text="30% OFF up to ₹120",
            is_featured=True,
        ),
        Restaurant(
            owner_id=owner.id,
            name="Urban Bites",
            slug="urban-bites",
            description="Gourmet brioche burgers, wood-fired sourdough pizzas, and crisp hand-cut fries.",
            cuisines="Burgers • Pizza • Fast Food",
            area="Tambaram",
            city="Chennai",
            address="29, Camp Road Junction, Tambaram, Chennai",
            cover_image="https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=900&q=85",
            rating=Decimal("4.70"),
            review_count=365,
            delivery_time_min=30,
            delivery_time_max=35,
            delivery_fee=Decimal("29.00"),
            cost_for_two=Decimal("600.00"),
            offer_text="40% OFF Weekend Special",
            is_featured=True,
        ),
        Restaurant(
            owner_id=owner.id,
            name="Royal Biryani",
            slug="royal-biryani",
            description="Slow-cooked dum biryanis sealed in brass handis with saffron basmati rice.",
            cuisines="Biryani • Mughlai • Kebabs",
            area="Chromepet",
            city="Chennai",
            address="88, GST Road, Chromepet, Chennai",
            cover_image="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=900&q=85",
            rating=Decimal("4.90"),
            review_count=910,
            delivery_time_min=22,
            delivery_time_max=28,
            delivery_fee=Decimal("19.00"),
            cost_for_two=Decimal("500.00"),
            offer_text="FREE Delivery above ₹299",
            is_featured=True,
        ),
        Restaurant(
            owner_id=owner.id,
            name="Spice Garden",
            slug="spice-garden",
            description="Warm contemporary North Indian kitchen featuring smoky tandoor classics and rich gravies.",
            cuisines="North Indian • Tandoor • Breads",
            area="Velachery",
            city="Chennai",
            address="52, 100 Feet Bypass Rd, Velachery, Chennai",
            cover_image="https://images.unsplash.com/photo-1552566626-52f8b828add9?auto=format&fit=crop&w=900&q=85",
            rating=Decimal("4.60"),
            review_count=274,
            delivery_time_min=32,
            delivery_time_max=40,
            delivery_fee=Decimal("35.00"),
            cost_for_two=Decimal("700.00"),
            offer_text="20% OFF on orders ₹499+",
            is_featured=False,
        ),
        Restaurant(
            owner_id=owner.id,
            name="The Food Studio",
            slug="the-food-studio",
            description="Artisan desserts, specialty coffee, healthy grain bowls, and patisserie classics.",
            cuisines="Desserts • Beverages • Healthy",
            area="Adyar",
            city="Chennai",
            address="12, Sardar Patel Rd, Adyar, Chennai",
            cover_image="https://images.unsplash.com/photo-1559339352-11d035aa65de?auto=format&fit=crop&w=900&q=85",
            rating=Decimal("4.80"),
            review_count=198,
            delivery_time_min=20,
            delivery_time_max=28,
            delivery_fee=Decimal("25.00"),
            cost_for_two=Decimal("480.00"),
            offer_text="Flat ₹75 OFF",
            is_veg_only=True,
            is_featured=True,
        ),
        Restaurant(
            owner_id=owner.id,
            name="Madras Kitchen",
            slug="madras-kitchen",
            description="Homestyle tiffin favourites, crispy ghee roasts, and filter coffee served fresh.",
            cuisines="South Indian • Chinese • Tiffin",
            area="Tambaram",
            city="Chennai",
            address="7, Mudichur Road, West Tambaram, Chennai",
            cover_image="https://images.unsplash.com/photo-1514933651103-005eec06c04b?auto=format&fit=crop&w=900&q=85",
            rating=Decimal("4.70"),
            review_count=512,
            delivery_time_min=18,
            delivery_time_max=25,
            delivery_fee=Decimal("19.00"),
            cost_for_two=Decimal("320.00"),
            offer_text="15% OFF First Order",
            is_veg_only=True,
            is_featured=False,
        ),
    ]
    db.add_all(restaurants)
    db.flush()

    r_curry, r_urban, r_royal, r_spice, r_studio, r_madras = restaurants

    # Menu items
    menu_items = [
        # The Curry House
        MenuItem(
            restaurant_id=r_curry.id,
            name="Chettinad Chicken Biryani",
            description="Aromatic seeraga samba rice slow-cooked with peppery Chettinad masala and tender chicken.",
            category_section="Rice & Biryani",
            food_category_slug="biryani",
            price=Decimal("320.00"),
            discount_price=Decimal("289.00"),
            image_url="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80",
            is_veg=False,
            is_popular=True,
            rating=Decimal("4.90"),
        ),
        MenuItem(
            restaurant_id=r_curry.id,
            name="Paneer Butter Masala",
            description="Velvety tomato cashew gravy with soft char-grilled cottage cheese cubes.",
            category_section="Main Course",
            food_category_slug="north-indian",
            price=Decimal("260.00"),
            image_url="https://images.unsplash.com/photo-1631452180519-c014fe946bc7?auto=format&fit=crop&w=600&q=80",
            is_veg=True,
            is_popular=True,
            rating=Decimal("4.70"),
        ),
        MenuItem(
            restaurant_id=r_curry.id,
            name="Ghee Roast Masala Dosa",
            description="Golden crisp rice crepe drizzled with cultured ghee and spiced potato filling.",
            category_section="Recommended",
            food_category_slug="south-indian",
            price=Decimal("160.00"),
            image_url="https://images.unsplash.com/photo-1668236543090-82eba5ee5976?auto=format&fit=crop&w=600&q=80",
            is_veg=True,
            is_popular=True,
            rating=Decimal("4.80"),
        ),
        # Urban Bites
        MenuItem(
            restaurant_id=r_urban.id,
            name="Signature Amber Smash Burger",
            description="Double-seared patty, aged cheddar, caramelized onions, crisp lettuce on toasted brioche.",
            category_section="Recommended",
            food_category_slug="burgers",
            price=Decimal("299.00"),
            discount_price=Decimal("249.00"),
            image_url="https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=600&q=80",
            is_veg=False,
            is_popular=True,
            rating=Decimal("4.80"),
        ),
        MenuItem(
            restaurant_id=r_urban.id,
            name="Wood-Fired Margherita Pizza",
            description="San Marzano tomato sauce, fresh buffalo mozzarella, and sweet basil leaves.",
            category_section="Main Course",
            food_category_slug="pizza",
            price=Decimal("349.00"),
            image_url="https://images.unsplash.com/photo-1565299624946-b28f40a0ae38?auto=format&fit=crop&w=600&q=80",
            is_veg=True,
            is_popular=True,
            rating=Decimal("4.70"),
        ),
        # Royal Biryani
        MenuItem(
            restaurant_id=r_royal.id,
            name="Royal Hyderabadi Dum Biryani",
            description="Fragrant aged basmati layered with saffron, caramelized shallots, and tender chicken.",
            category_section="Rice & Biryani",
            food_category_slug="biryani",
            price=Decimal("340.00"),
            discount_price=Decimal("299.00"),
            image_url="https://images.unsplash.com/photo-1589302168068-964664d93dc0?auto=format&fit=crop&w=600&q=80",
            is_veg=False,
            is_popular=True,
            rating=Decimal("4.90"),
        ),
        MenuItem(
            restaurant_id=r_royal.id,
            name="Awadhi Veg Subz Biryani",
            description="Seasonal vegetables and saffron paneer steamed in a delicate spiced handi.",
            category_section="Rice & Biryani",
            food_category_slug="biryani",
            price=Decimal("269.00"),
            image_url="https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=600&q=80",
            is_veg=True,
            is_popular=False,
            rating=Decimal("4.60"),
        ),
        # Spice Garden
        MenuItem(
            restaurant_id=r_spice.id,
            name="Smoky Tandoori Platter",
            description="Assorted char-grilled skewers served with mint chutney and pickled onions.",
            category_section="Starters",
            food_category_slug="north-indian",
            price=Decimal("420.00"),
            image_url="https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=600&q=80",
            is_veg=False,
            is_popular=True,
            rating=Decimal("4.70"),
        ),
        # The Food Studio
        MenuItem(
            restaurant_id=r_studio.id,
            name="Salted Caramel Hazelnut Tart",
            description="Warm dark chocolate ganache tart topped with toasted hazelnuts and sea salt.",
            category_section="Desserts",
            food_category_slug="desserts",
            price=Decimal("220.00"),
            image_url="https://images.unsplash.com/photo-1551024601-bec78aea704b?auto=format&fit=crop&w=600&q=80",
            is_veg=True,
            is_popular=True,
            rating=Decimal("4.90"),
        ),
        MenuItem(
            restaurant_id=r_studio.id,
            name="Iced Vanilla Cold Brew",
            description="18-hour slow steeped artisanal coffee over ice with Madagascar vanilla cream.",
            category_section="Beverages",
            food_category_slug="beverages",
            price=Decimal("180.00"),
            image_url="https://images.unsplash.com/photo-1461023058943-07fcbe16d735?auto=format&fit=crop&w=600&q=80",
            is_veg=True,
            is_popular=True,
            rating=Decimal("4.80"),
        ),
        # Madras Kitchen
        MenuItem(
            restaurant_id=r_madras.id,
            name="Crispy Schezwan Hakka Noodles",
            description="Wok-tossed noodles with crisp bell peppers, scallions, and house chili garlic sauce.",
            category_section="Main Course",
            food_category_slug="chinese",
            price=Decimal("210.00"),
            image_url="https://images.unsplash.com/photo-1585032226651-759b368d7246?auto=format&fit=crop&w=600&q=80",
            is_veg=True,
            is_popular=True,
            rating=Decimal("4.60"),
        ),
    ]
    db.add_all(menu_items)

    # Coupons
    db.add_all([
        Coupon(
            code="REVON40",
            title="Weekend Special 40% Off",
            description="Get 40% off up to ₹150 on orders above ₹249.",
            discount_type="PERCENT",
            discount_value=Decimal("40.00"),
            min_order_amount=Decimal("249.00"),
            max_discount=Decimal("150.00"),
        ),
        Coupon(
            code="WELCOME75",
            title="Flat ₹75 Off First Order",
            description="Instant ₹75 savings on your order above ₹199.",
            discount_type="FLAT",
            discount_value=Decimal("75.00"),
            min_order_amount=Decimal("199.00"),
            max_discount=Decimal("75.00"),
        ),
        Coupon(
            code="FEAST20",
            title="20% Off Family Feasts",
            description="Save 20% up to ₹200 on orders above ₹499.",
            discount_type="PERCENT",
            discount_value=Decimal("20.00"),
            min_order_amount=Decimal("499.00"),
            max_discount=Decimal("200.00"),
        ),
    ])

    # Sample order for immediate tracking & dashboard metrics
    sample_order = Order(
        order_number="RVN-100248",
        customer_id=customer.id,
        restaurant_id=r_curry.id,
        delivery_partner_id=rider.id,
        status="OUT_FOR_DELIVERY",
        delivery_address="42, Grand Southern Trunk Rd, East Tambaram, Chennai - 600045",
        contact_phone="+91 98765 43210",
        payment_method="UPI",
        payment_status="PAID",
        coupon_code="WELCOME75",
        subtotal=Decimal("549.00"),
        delivery_fee=Decimal("25.00"),
        platform_fee=Decimal("12.00"),
        tax_amount=Decimal("27.45"),
        discount_amount=Decimal("75.00"),
        total_amount=Decimal("538.45"),
        estimated_minutes=14,
    )
    db.add(sample_order)
    db.flush()

    db.add_all([
        OrderItem(
            order_id=sample_order.id,
            menu_item_id=menu_items[0].id,
            name=menu_items[0].name,
            quantity=1,
            unit_price=Decimal("289.00"),
            total_price=Decimal("289.00"),
        ),
        OrderItem(
            order_id=sample_order.id,
            menu_item_id=menu_items[1].id,
            name=menu_items[1].name,
            quantity=1,
            unit_price=Decimal("260.00"),
            total_price=Decimal("260.00"),
        ),
    ])

    db.add(
        SupportTicket(
            ticket_number="TKT-5012",
            user_id=customer.id,
            order_id=sample_order.id,
            subject="Request for extra cutlery with order",
            category="ORDER_ISSUE",
            priority="LOW",
            status="OPEN",
            description="Could you please include wooden cutlery and tissues with RVN-100248?",
        )
    )

    db.add(
        Notification(
            user_id=customer.id,
            title="Order RVN-100248 is on the way!",
            message="Karthik Raja has picked up your order from The Curry House.",
        )
    )

    db.commit()

