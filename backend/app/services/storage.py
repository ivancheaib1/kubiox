from io import BytesIO

from minio import Minio
from minio.error import S3Error

from app.config import settings

_client = Minio(
    settings.MINIO_ENDPOINT,
    access_key=settings.MINIO_ACCESS_KEY,
    secret_key=settings.MINIO_SECRET_KEY,
    secure=False,  # tráfico interno del compose, sin TLS
)


def ensure_bucket():
    """Idempotente — se llama en el lifespan, igual que el seed del admin."""
    if not _client.bucket_exists(settings.MINIO_BUCKET):
        _client.make_bucket(settings.MINIO_BUCKET)


def upload_logo(user_id: str, data: bytes, content_type: str, ext: str) -> str:
    key = f"logos/{user_id}.{ext}"
    _client.put_object(
        settings.MINIO_BUCKET, key, BytesIO(data), length=len(data), content_type=content_type,
    )
    return key


def upload_payment_proof(payment_id: str, data: bytes, content_type: str, ext: str) -> str:
    key = f"payment-proofs/{payment_id}.{ext}"
    _client.put_object(
        settings.MINIO_BUCKET, key, BytesIO(data), length=len(data), content_type=content_type,
    )
    return key


def delete_object(key: str) -> None:
    """Borra un objeto de MinIO. Idempotente: si ya no existe, no falla."""
    try:
        _client.remove_object(settings.MINIO_BUCKET, key)
    except S3Error as e:
        if e.code != "NoSuchKey":
            raise


def get_object(key: str):
    """Devuelve (bytes, content_type) o None si no existe."""
    try:
        resp = _client.get_object(settings.MINIO_BUCKET, key)
        data = resp.read()
        content_type = resp.headers.get("Content-Type", "application/octet-stream")
        return data, content_type
    except S3Error as e:
        if e.code == "NoSuchKey":
            return None
        raise
    finally:
        try:
            resp.close()
            resp.release_conn()
        except Exception:
            pass


def upload_model(owner_id: str, asset_id: str, data: bytes) -> str:
    """Modelo 3D importado (decoración), ya convertido a .glb por la app."""
    key = f"models/{owner_id}/{asset_id}.glb"
    _client.put_object(
        settings.MINIO_BUCKET, key, BytesIO(data), length=len(data), content_type="model/gltf-binary",
    )
    return key


def upload_partner_logo(partner_id: str, data: bytes, content_type: str, ext: str) -> str:
    key = f"partners/{partner_id}.{ext}"
    _client.put_object(
        settings.MINIO_BUCKET, key, BytesIO(data), length=len(data), content_type=content_type,
    )
    return key


def upload_order_file(order_id: str, name: str, data: bytes, content_type: str) -> str:
    """Archivos de un pedido a proveedor (CSV de corte/mecanizado, PDF)."""
    key = f"orders/{order_id}/{name}"
    _client.put_object(
        settings.MINIO_BUCKET, key, BytesIO(data), length=len(data), content_type=content_type,
    )
    return key
