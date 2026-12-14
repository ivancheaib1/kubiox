from datetime import datetime, timedelta
from types import SimpleNamespace

from app.services.plan_service import add_months, is_expired


def test_add_months_mismo_dia_mes_siguiente():
    assert add_months(datetime(2026, 9, 24, 10, 0)) == datetime(2026, 10, 24, 10, 0)
    assert add_months(datetime(2026, 12, 15)) == datetime(2027, 1, 15)


def test_add_months_fin_de_mes():
    assert add_months(datetime(2026, 1, 31)) == datetime(2026, 2, 28)
    assert add_months(datetime(2028, 1, 31)) == datetime(2028, 2, 29)


def test_is_expired():
    now = datetime(2026, 10, 1)
    sub = lambda ends, stripe=None: SimpleNamespace(ends_at=ends, stripe_subscription_id=stripe, status="active", grace_until=None)
    assert not is_expired(sub(None), now)
    assert not is_expired(sub(now + timedelta(days=1)), now)
    assert is_expired(sub(now - timedelta(minutes=1)), now)
    # Stripe: 3 días de margen por si el webhook de renovación se demora
    assert not is_expired(sub(now - timedelta(days=2), "sub_123"), now)
    assert is_expired(sub(now - timedelta(days=4), "sub_123"), now)


def test_is_expired_pago_vencido_con_margen():
    """past_due: venció el período pero tiene acceso hasta grace_until (3 días)."""
    now = datetime(2026, 10, 10)
    ends = now - timedelta(days=1)
    past_due = lambda grace: SimpleNamespace(ends_at=ends, stripe_subscription_id=None, status="past_due", grace_until=grace)
    assert not is_expired(past_due(now + timedelta(days=2)), now)
    assert is_expired(past_due(now - timedelta(minutes=1)), now)
    # sin grace_until guardado: se calcula con GRACE_DAYS desde el vencimiento
    assert not is_expired(past_due(None), now)
    assert is_expired(past_due(None), now + timedelta(days=3))
