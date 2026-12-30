from fastapi import APIRouter

from app.modules.auth_router import router as auth_router
from app.modules.customer_router import router as customer_router
from app.modules.delivery_router import router as delivery_router
from app.modules.orders_router import router as orders_router
from app.modules.payments_router import router as payments_router
from app.modules.portal_router import router as portal_router
from app.modules.restaurant_router import router as restaurant_router
from app.modules.support_admin_router import router as support_admin_router

api_router = APIRouter()
api_router.include_router(auth_router)
api_router.include_router(customer_router)
api_router.include_router(orders_router)
api_router.include_router(payments_router)
api_router.include_router(restaurant_router)
api_router.include_router(delivery_router)
api_router.include_router(support_admin_router)
api_router.include_router(portal_router)
