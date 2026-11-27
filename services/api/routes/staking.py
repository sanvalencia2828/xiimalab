"""
routes/staking.py
─────────────────────────────────────────────────────────────────────────────
Proof of Skill — Endpoints de recompensas

POST /staking/hotmart-webhook    → Recibe compra de Hotmart, crea escrow
POST /staking/aura-milestone     → Registra imagen procesada en AURA   (X-Internal-Token)
POST /staking/hackathon-apply    → Registra aplicación a hackatón      (X-Internal-Token)
GET  /staking/status/{user_id}   → Estado de escrows y progreso
─────────────────────────────────────────────────────────────────────────────
"""
from __future__ import annotations

import hashlib
import hmac
import logging
import os
from decimal import Decimal

import re

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import select, text
from sqlalchemy.ext.asyncio import AsyncSession

from db import get_db

# Importamos el motor de staking
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).parents[3] / "engine"))
from staking_manager import (
    create_staking_escrow,
    record_aura_image,
    record_hackathon_application,
    get_user_escrow_status,
)

log = logging.getLogger("xiima.routes.staking")
router = APIRouter()

HOTMART_WEBHOOK_SECRET: str = os.environ.get("HOTMART_WEBHOOK_SECRET", "")
# Token compartido entre servicios internos (Next.js / workers) y esta API.
INTERNAL_API_TOKEN: str = os.environ.get("INTERNAL_API_TOKEN", "")
# Tope por escrow para que un payload manipulado no pueda pedir montos arbitrarios.
STAKING_MAX_XLM: float = float(os.environ.get("STAKING_MAX_XLM", "100"))
# Lista de productos de Hotmart permitidos (separados por coma). Vacía = todos.
HOTMART_ALLOWED_PRODUCT_IDS: set[str] = {
    p.strip() for p in os.environ.get("HOTMART_ALLOWED_PRODUCT_IDS", "").split(",") if p.strip()
}
STELLAR_PUBKEY_RE = re.compile(r"^G[A-Z2-7]{55}$")


# ─────────────────────────────────────────────
# Schemas de entrada
# ─────────────────────────────────────────────
class HotmartWebhookPayload(BaseModel):
    """Payload simplificado del webhook de Hotmart."""
    order_id: str = Field(..., description="ID único de la orden")
    product_id: str = Field(..., description="ID del producto en Hotmart")
    buyer_email: str
    buyer_name: str
    stellar_pubkey: str = Field(..., description="Clave pública Stellar del estudiante")
    amount_xlm: float = Field(..., gt=0, description="Monto de reembolso en XLM")
    course_id: str | None = None


class AuraMilestonePayload(BaseModel):
    user_id: str
    images_processed: int = Field(default=1, ge=1)


class HackathonApplyPayload(BaseModel):
    user_id: str
    hackathon_id: str
    hackathon_title: str
    source: str = "dorahacks"


# ─────────────────────────────────────────────
# Verificación de firma Hotmart (HMAC-SHA256)
# ─────────────────────────────────────────────
def _verify_hotmart_request(raw_body: bytes, hottok: str | None, signature: str | None) -> bool:
    """
    Verifica que el webhook viene de Hotmart. Acepta:
      - X-HOTMART-HOTTOK igual al token de la cuenta (método oficial de Hotmart), o
      - X-Hotmart-Signature = HMAC-SHA256 hex del cuerpo crudo con el mismo secreto.
    Sin secreto configurado o sin cabecera, se rechaza (nunca se omite la verificación).
    """
    if not HOTMART_WEBHOOK_SECRET:
        return False
    if hottok and hmac.compare_digest(hottok.encode(), HOTMART_WEBHOOK_SECRET.encode()):
        return True
    if signature:
        expected = hmac.new(HOTMART_WEBHOOK_SECRET.encode(), raw_body, hashlib.sha256).hexdigest()
        return hmac.compare_digest(expected, signature)
    return False


async def require_internal_token(x_internal_token: str | None = Header(default=None)) -> None:
    """Protege endpoints que liberan fondos: solo los llaman servicios internos."""
    if not INTERNAL_API_TOKEN:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="INTERNAL_API_TOKEN no configurado",
        )
    if not x_internal_token or not hmac.compare_digest(
        x_internal_token.encode(), INTERNAL_API_TOKEN.encode()
    ):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="No autorizado")


# ─────────────────────────────────────────────
# Endpoints
# ─────────────────────────────────────────────
@router.post("/hotmart-webhook", status_code=status.HTTP_201_CREATED)
async def hotmart_webhook(
    request: Request,
    x_hotmart_hottok: str | None = Header(default=None),
    x_hotmart_signature: str | None = Header(default=None),
):
    """
    Recibe una notificación de compra de Hotmart y crea el Claimable
    Balance en Stellar para el estudiante.
    """
    if not HOTMART_WEBHOOK_SECRET:
        log.error("HOTMART_WEBHOOK_SECRET no configurado — webhook rechazado")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Webhook no configurado",
        )

    raw_body = await request.body()
    if not _verify_hotmart_request(raw_body, x_hotmart_hottok, x_hotmart_signature):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Firma de webhook inválida o ausente",
        )

    try:
        payload = HotmartWebhookPayload.model_validate_json(raw_body)
    except ValidationError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=exc.errors())

    if HOTMART_ALLOWED_PRODUCT_IDS and payload.product_id not in HOTMART_ALLOWED_PRODUCT_IDS:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Producto no permitido")
    if payload.amount_xlm > STAKING_MAX_XLM:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"amount_xlm supera el máximo permitido ({STAKING_MAX_XLM})",
        )
    if not STELLAR_PUBKEY_RE.match(payload.stellar_pubkey):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="stellar_pubkey inválida")

    try:
        result = await create_staking_escrow(
            user_id=payload.buyer_email,
            user_stellar_pubkey=payload.stellar_pubkey,
            hotmart_order_id=payload.order_id,
            amount_xlm=Decimal(str(payload.amount_xlm)),
            course_id=payload.course_id,
        )
        log.info(
            f"✨ Escrow creado — order={payload.order_id} "
            f"student={payload.buyer_email} escrow_id={result['escrow_id']}"
        )
        return {"success": True, **result}

    except ValueError as exc:
        log.error(f"Validation error creating escrow: {exc}")
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Invalid escrow data: {exc}",
        )
    except Exception as exc:
        log.error(f"Error creando escrow: {exc}", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Error creando Claimable Balance: {exc}",
        )


@router.post("/aura-milestone", dependencies=[Depends(require_internal_token)])
async def aura_milestone(payload: AuraMilestonePayload):
    """
    Notifica que el usuario procesó N imágenes en AURA.
    Si acumula >= 10 imágenes, libera automáticamente el staking.
    """
    try:
        result = await record_aura_image(
            user_id=payload.user_id,
            image_count=payload.images_processed,
        )
        return {"success": True, **result}
    except Exception as exc:
        log.error(f"Error en milestone AURA: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        )


@router.post("/hackathon-apply", dependencies=[Depends(require_internal_token)])
async def hackathon_apply(payload: HackathonApplyPayload):
    """
    Registra que el usuario aplicó a una hackatón (scraped de DoraHacks/Devpost).
    Esto libera el staking como Proof of Skill de portafolio.
    """
    try:
        result = await record_hackathon_application(
            user_id=payload.user_id,
            hackathon_id=payload.hackathon_id,
            hackathon_title=payload.hackathon_title,
            source=payload.source,
        )
        return {"success": True, **result}
    except Exception as exc:
        log.error(f"Error en hackathon apply: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        )


@router.get("/status/{user_id}")
async def escrow_status(user_id: str):
    """
    Devuelve el estado de todos los escrows y el progreso de habilidades
    del usuario (imágenes AURA + hackatones aplicados).
    """
    try:
        return await get_user_escrow_status(user_id)
    except Exception as exc:
        log.error(f"Error consultando estado: {exc}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(exc),
        )
