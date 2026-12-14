import stripe

from app.config import settings
from app.models.plan import Plan


def is_configured() -> bool:
    return bool(settings.STRIPE_SECRET_KEY)


def create_checkout_session(user, plan: Plan, success_url: str, cancel_url: str) -> str:
    stripe.api_key = settings.STRIPE_SECRET_KEY
    session_kwargs = dict(
        mode="subscription",
        customer_email=user.email,
        line_items=[{
            "price_data": {
                "currency": "usd",
                "product_data": {"name": f"Kubapp — Plan {plan.name}"},
                "unit_amount": int(plan.price_usd * 100),
                "recurring": {"interval": "month"},
            },
            "quantity": 1,
        }],
        metadata={"user_id": str(user.id), "plan": plan.code},
        success_url=success_url,
        cancel_url=cancel_url,
    )
    if plan.trial_days > 0:
        session_kwargs["subscription_data"] = {"trial_period_days": plan.trial_days}
    session = stripe.checkout.Session.create(**session_kwargs)
    return session.url


def verify_webhook(payload: bytes, signature: str):
    return stripe.Webhook.construct_event(payload, signature, settings.STRIPE_WEBHOOK_SECRET)


def cancel_remote_subscription(stripe_subscription_id: str) -> None:
    stripe.api_key = settings.STRIPE_SECRET_KEY
    stripe.Subscription.cancel(stripe_subscription_id)
