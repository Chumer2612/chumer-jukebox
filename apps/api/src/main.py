from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="Chumer Jukebox API",
    description="API for Chumer Jukebox platform",
    version="1.0.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"], # To be configured properly via env vars
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health/live")
def health_live():
    return {"status": "ok"}

@app.get("/health/ready")
def health_ready():
    # TODO: Check DB and Redis connections
    return {"status": "ok"}

from src.api.routes import admin, public, websocket
from fastapi.responses import JSONResponse
import logging

logger = logging.getLogger(__name__)

@app.exception_handler(Exception)
async def global_exception_handler(request, exc: Exception):
    logger.error(f"Global exception: {exc}")
    return JSONResponse(
        status_code=500,
        content={"detail": "Erro interno do servidor. Nossa equipe já foi notificada."},
    )

app.include_router(admin.router)
app.include_router(public.router)
app.include_router(websocket.router)
