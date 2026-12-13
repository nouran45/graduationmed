from dotenv import load_dotenv

# Load .env BEFORE importing routers/services, because modules such as
# database.py read MONGO_URI at import time.
load_dotenv()

import importlib
import logging
import os
import tempfile
import traceback
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Dict, List

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware
from passlib.context import CryptContext
from pymongo.mongo_client import MongoClient
from pymongo.server_api import ServerApi

from models import (
    AnemiaInput,
    AnemiaResponse,
    DiabetesInput,
    HeartDiseaseInput,
    HeartDiseaseResponse,
    KidneyDiseaseInput,
    MedicalHistory,
)
from routers.admin import create_admin_router
from routers.auth import router as auth_router
from routers.cart import router as cart_router
from routers.checkout import router as checkout_router
from routers.orders import router as orders_router
from routers.pharmacy_applications import router as pharmacy_applications_router
from routers.pharmacy_catalogue import router as pharmacy_catalogue_router
from routers.prescriptions import router as prescriptions_router
from routers.saved_products import router as saved_products_router
from security.identity import get_current_principal

# ── Predictors ───────────────────────────────────────────────────────────────
# predict.py:              base ViT model  → /predict  (clean images)
# predict_skin_defense.py: Phase F pipeline → /predict-skin-defense (any image)
from utils.normalize import normalize_prediction_response
from utils.predict import predict_skin_disease
from utils.predict_anemia import generate_anemia_recommendations, predict_anemia
from utils.predict_diabetes import predict_diabetes
from utils.predict_fracture import predict_fracture
from utils.predict_heart import predict_heart_disease
from utils.predict_kidney import predict_kidney_disease
from utils.predict_skin_defense import get_pipeline_status, predict_skin_defense

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

app = FastAPI()

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")

uri = os.getenv("MONGO_URI")
client = MongoClient(uri, server_api=ServerApi("1"), serverSelectionTimeoutMS=5000)
db = client["database"]
users = db["users"]
history_collection = db["history"]
try:
    client.admin.command("ping")
    print("✅ MongoDB Atlas connection established.")
except Exception as e:
    print(f"❌ Failed to connect to MongoDB Atlas: {e}")

# CORS Configuration
# Extra origins can be added without editing code:
#   EXTRA_CORS_ORIGINS=http://localhost:5173,https://my-site.com
_extra_origins = [
    o.strip() for o in os.getenv("EXTRA_CORS_ORIGINS", "").split(",") if o.strip()
]
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "http://localhost:3001",
        "http://127.0.0.1:3001",
        "https://medical-symptom-checker-five.vercel.app",
        *_extra_origins,
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# Password helpers (also handed to the admin router)
def verify_password(plain_password: str, hashed_password: str):
    return pwd_context.verify(plain_password, hashed_password)


def get_password_hash(password: str):
    return pwd_context.hash(password)


# =============================================================================
# Super Admin bootstrap
# =============================================================================
def create_initial_super_admin():
    """
    Create the initial Super Admin account if it does not already exist.
    Never overwrites or promotes an existing account automatically.
    """
    email = os.getenv("SUPERADMIN_EMAIL", "").strip().lower()
    password = os.getenv("SUPERADMIN_PASSWORD", "")

    if not email or not password:
        logger.warning(
            "Super Admin bootstrap skipped: "
            "SUPERADMIN_EMAIL or SUPERADMIN_PASSWORD is missing."
        )
        return

    password_bytes = len(password.encode("utf-8"))
    if password_bytes < 12:
        raise RuntimeError("SUPERADMIN_PASSWORD must contain at least 12 bytes.")
    if password_bytes > 72:
        # bcrypt only uses the first 72 bytes
        raise RuntimeError("SUPERADMIN_PASSWORD must not exceed 72 bytes (bcrypt limit).")

    try:
        client.admin.command("ping")
    except Exception as e:
        logger.error(f"Super Admin bootstrap skipped: MongoDB unavailable ({e})")
        return

    existing_user = users.find_one({"email": email})
    if existing_user:
        if existing_user.get("role") == "super_admin":
            logger.info("Initial Super Admin account already exists.")
        else:
            logger.error(
                "The configured Super Admin email already belongs "
                "to a non-Super Admin account. No role was changed."
            )
        return

    now = datetime.now(timezone.utc)
    users.insert_one(
        {
            "firstName": "Super",
            "lastName": "Admin",
            "email": email,
            "hashed_password": get_password_hash(password),
            "role": "super_admin",
            "account_status": "active",
            "created_at": now,
            "updated_at": now,
        }
    )
    logger.info("Initial Super Admin account created.")


@app.on_event("startup")
async def initialize_super_admin():
    create_initial_super_admin()


async def get_current_user(principal=Depends(get_current_principal)):
    return principal.user


# =============================================================================
# Routers
# /register, /login, /verify-token, /users/me, /logout, /logout-all and
# /auth/change-password all live in routers/auth.py (session-based).
# The old app-level copies were removed: they were shadowed by the auth router
# and the old /login issued tokens the new session system rejects.
# =============================================================================
app.include_router(auth_router)
app.include_router(prescriptions_router)
app.include_router(pharmacy_catalogue_router)
app.include_router(cart_router)
app.include_router(checkout_router)
app.include_router(orders_router)
app.include_router(pharmacy_applications_router)
app.include_router(saved_products_router)
app.include_router(
    create_admin_router(
        get_current_user=get_current_user,
        db=db,
        get_ai_pipeline_status=get_pipeline_status,
        hash_password=get_password_hash,
        verify_password=verify_password,
    )
)


# =============================================================================
# ADDED (from the newer app layout) - purely additive, nothing above/below changed.
# Each router is included only if its module exists and imports cleanly, and it is
# added AFTER the original routers, so on any path conflict the original wins.
# =============================================================================
_ADDED_ROUTERS = (
    "routers.diabetes",            # Diabetes Health Center
    "routers.medical_documents",
    "routers.security_events",
    "routers.admin_users",
    "routers.pharmacies",
    "routers.pharmacy_portal",
    "routers.inventory",
    "routers.pharmacy_orders",
)
for _module_name in _ADDED_ROUTERS:
    try:
        _added_router = getattr(importlib.import_module(_module_name), "router", None)
        if _added_router is not None:
            app.include_router(_added_router)
            logger.info("Registered added router: %s", _module_name)
    except Exception as exc:  # noqa: BLE001
        logger.warning("Added router not loaded (%s): %s", _module_name, exc)


# Background pieces the added security_events / audit routers rely on.
# Extra startup/shutdown hooks only; the existing Super Admin startup hook is untouched.
@app.on_event("startup")
async def _start_added_services():
    try:
        from security.indexes import ensure_indexes

        problems = ensure_indexes()
        if problems:
            logger.error("%d index(es) could not be created: %s", len(problems), problems)
    except ImportError:
        pass
    except Exception:  # noqa: BLE001
        logger.exception("ensure_indexes failed")
    try:
        from security.event_sink import get_sink

        get_sink().start()
    except ImportError:
        pass
    except Exception:  # noqa: BLE001
        logger.exception("Security event sink failed to start")


@app.on_event("shutdown")
async def _stop_added_services():
    try:
        from security.event_sink import get_sink

        get_sink().stop(timeout=5.0)
    except ImportError:
        pass
    except Exception:  # noqa: BLE001
        logger.exception("Security event sink failed to stop")


# =============================================================================
# Remaining pharmacy routers (owner dashboard: /api/pharmacy-portal, /api/pharmacy)
# Finds router files in this project and registers any whose routes are missing.
# =============================================================================
def register_missing_pharmacy_routers():
    root = Path(__file__).resolve().parent
    skip = {"venv", ".venv", "env", "node_modules", "site-packages",
            "__pycache__", ".git", "tests", "scripts"}

    def registered():
        app.openapi_schema = None
        found = {(path, method.upper())
                 for path, operations in app.openapi()["paths"].items()
                 for method in operations}
        app.openapi_schema = None
        return found

    for file in sorted(root.rglob("*.py")):
        relative = file.relative_to(root)
        if file == Path(__file__).resolve() or skip & set(relative.parts):
            continue
        source = file.read_text(encoding="utf-8-sig", errors="ignore")
        if "APIRouter(" not in source:
            continue
        if "pharmacy-portal" not in source and "/api/pharmacy" not in source:
            continue
        name = ".".join(relative.with_suffix("").parts)
        try:
            router = getattr(importlib.import_module(name), "router", None)
            if router is None:
                continue
            wanted = {(route.path, method)
                      for route in router.routes
                      for method in (getattr(route, "methods", None) or [])
                      if route.path.startswith("/api/pharmacy")}
            if wanted and not wanted & registered():
                app.include_router(router)
                logger.info("Registered pharmacy router: %s", name)
        except Exception:
            logger.exception("Could not load pharmacy router: %s", name)

    paths = {path for path, _ in registered()}
    for required in ("/api/pharmacy-portal/inventory",
                     "/api/pharmacy-portal/categories",
                     "/api/pharmacy-portal/sync-status",
                     "/api/pharmacy/orders"):
        if required not in paths:
            logger.error("MISSING ROUTE: %s", required)


register_missing_pharmacy_routers()


@app.get("/")
def home():
    return {"message": "Skin Disease Detection API is running!"}


@app.get("/public/pharmacies")
def get_public_pharmacies():
    collection = db["pharmacy_integrations"]

    records = collection.find(
        {"status": "active"},
        {
            "_id": 0,
            "pharmacy_name": 1,
            "pharmasync_pharmacy_id": 1,
            "pharmasync_store_id": 1,
            "pharmacy_address": 1,
            "address": 1,
            "city": 1,
            "logo_url": 1,
        },
    ).sort("pharmacy_name", 1)

    pharmacies = []
    seen_ids = set()

    for record in records:
        pharmacy_id = record.get("pharmasync_pharmacy_id") or record.get("pharmasync_store_id")
        if pharmacy_id is None:
            continue

        pharmacy_id = str(pharmacy_id)
        if pharmacy_id in seen_ids:
            continue
        seen_ids.add(pharmacy_id)

        pharmacies.append({
            "id": pharmacy_id,
            "name": record.get("pharmacy_name") or "Pharmacy",
            "address": record.get("pharmacy_address") or record.get("address"),
            "city": record.get("city"),
            "logo_url": record.get("logo_url"),
        })

    return {"pharmacies": pharmacies, "total": len(pharmacies)}


# =============================================================================
# /predict  — Base ViT skin disease endpoint (clean images)
# =============================================================================
@app.post("/predict")
async def predict(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    """
    Predict skin disease from a clean image using the base ViT model.
    Use /predict-skin-defense for images that may have been adversarially attacked.
    """
    temp_path = None
    try:
        file_ext = os.path.splitext(file.filename)[1].lower()
        if file_ext not in {".jpg", ".jpeg", ".png"}:
            raise HTTPException(
                status_code=400,
                detail="Invalid file format. Supported: .jpg, .jpeg, .png"
            )

        logger.info(f"🔬 Skin prediction (base ViT) from user: {current_user['email']}")

        with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as temp_file:
            content = await file.read()
            temp_file.write(content)
            temp_path = temp_file.name

        result = predict_skin_disease(temp_path)

        if not result.get("success", False):
            raise HTTPException(
                status_code=400,
                detail=result.get("error", "Prediction failed")
            )

        history_record = {
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "skin_disease",
            "filename": file.filename,
            "created_at": datetime.now(timezone.utc)
        }
        history_collection.insert_one(history_record)
        logger.info(f"✅ Base ViT prediction: {result.get('disease')} ({result.get('confidence', 0):.2%})")

        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Skin prediction error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)


# =============================================================================
# /predict-skin-defense  — Phase F complete adversarial defense pipeline
# =============================================================================
@app.post("/predict-skin-defense")
async def predict_skin_defense_endpoint(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    """
    Full Phase F adversarial defense pipeline.

    Pipeline: DenseNet121 detector → [skip | SUNet v1 sparse | SUNet v3] → ViT

    Response includes disease / diagnosis / confidence, route_used,
    detector_class (0=Clean, 1=Sparse, 2=Dense), detector_confidence and
    pipeline_version (phase_f_v1).
    """
    temp_path = None
    try:
        file_ext = os.path.splitext(file.filename)[1].lower()
        if file_ext not in {".jpg", ".jpeg", ".png"}:
            raise HTTPException(
                status_code=400,
                detail="Invalid file format. Supported: .jpg, .jpeg, .png"
            )

        logger.info(f"🛡️  Phase F defense request from user: {current_user['email']}")
        logger.info(f"📁 File: {file.filename}")

        with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as temp_file:
            content = await file.read()
            temp_file.write(content)
            temp_path = temp_file.name

        result = predict_skin_defense(temp_path)

        if not result.get("success", False):
            raise HTTPException(
                status_code=400,
                detail=result.get("error", "Defense pipeline prediction failed")
            )

        # Hide confidence only for sparse/dense routed images.
        # detector_class: 0 = clean, 1 = sparse, 2 = dense
        detector_class = result.get("detector_class")

        try:
            detector_class_int = int(detector_class)
        except Exception:
            detector_class_int = None

        route_used = str(result.get("route_used") or "").lower()

        hide_confidence = (
            detector_class_int in [1, 2]
            or "sparse" in route_used
            or "dense" in route_used
        )

        result["hide_confidence"] = hide_confidence
        result["hideConfidence"] = hide_confidence

        history_record = {
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "skin_disease",
            "filename": file.filename,
            "pipeline": "phase_f",
            "created_at": datetime.now(timezone.utc)
        }
        history_collection.insert_one(history_record)

        logger.info(
            f"✅ Phase F prediction: {result.get('disease')} | "
            f"route={result.get('route_used')} | "
            f"confidence={result.get('confidence', 0):.2%}"
        )

        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Phase F prediction error: {str(e)}\n{traceback.format_exc()}")
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)


@app.get("/predict-skin-defense/health")
async def skin_defense_health():
    """
    Health check for the Phase F pipeline.
    Does NOT load models — safe to call at any time.
    """
    status_info = get_pipeline_status()
    return {"status": "ok", "pipeline": "phase_f_v1", **status_info}


# =============================================================================
# History
# =============================================================================
@app.post("/save-history")
async def save_history(
    history: MedicalHistory,
    current_user: Dict[str, Any] = Depends(get_current_user)
):
    try:
        history_dict = history.dict()
        history_dict["user_id"] = current_user["_id"]
        history_dict["created_at"] = datetime.now(timezone.utc)
        history_collection.insert_one(history_dict)
        return {"message": "History saved successfully"}
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


@app.get("/history")
async def get_history(current_user: Dict[str, Any] = Depends(get_current_user)):
    try:
        user_history = history_collection.find({"user_id": current_user["_id"]})
        history_list = []
        for h in user_history:
            history_list.append({
                "id": str(h.get("_id")),
                "user_id": str(h.get("user_id")),
                "prediction": h.get("prediction"),
                "created_at": h.get("created_at").isoformat() if h.get("created_at") else None
            })
        return history_list
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=str(e)
        )


# helper: safe date formatting from dt or ISO string
def _fmt_date(dt) -> str:
    if not dt:
        return "Unknown date"
    if isinstance(dt, datetime):
        return dt.strftime("%B %d, %Y")
    try:
        return datetime.fromisoformat(str(dt).replace("Z", "+00:00")).strftime("%B %d, %Y")
    except Exception:
        return "Unknown date"


@app.get("/dashboard-history")
async def get_dashboard_history(
    current_user: Dict[str, Any] = Depends(get_current_user)
) -> List[Dict[str, Any]]:
    uid = current_user.get("_id")
    uid_str = str(uid)
    query = {"user_id": {"$in": [uid, uid_str]}}

    user_history = list(
        history_collection.find(query, {"_id": 1, "prediction": 1, "type": 1, "created_at": 1})
        .sort("created_at", -1)
    )

    formatted: List[Dict[str, Any]] = []
    for record in user_history:
        pred = (record.get("prediction") or {})
        rtype = record.get("type") or "unknown"

        # unified primary name from model output
        primary_name = pred.get("disease") or pred.get("diagnosis") or pred.get("diagnosis_name")

        # condition per type with robust fallbacks
        if rtype == "diabetes":
            flag = pred.get("diabetes_prediction")
            risk_level = pred.get("risk_level")

            if risk_level:
                condition = f"Diabetes Risk: {risk_level}"
            elif flag is not None:
                condition = "Diabetes Risk: High" if bool(flag) else "Diabetes Risk: Low"
            else:
                condition = primary_name or "Diabetes Assessment"
        elif rtype == "fracture":
            condition = primary_name or "Fracture Assessment"
        elif rtype in {"kidney", "heart", "anemia", "skin_disease"}:
            pretty = {
                "kidney": "Kidney Disease Assessment",
                "heart": "Heart Disease Assessment",
                "anemia": "Anemia Assessment",
                "skin_disease": "Skin Disease Assessment",
            }
            condition = primary_name or pretty[rtype]
        else:
            condition = primary_name or (f"Medical Assessment (type: {rtype})" if rtype != "unknown" else "Medical Assessment")

        conf = pred.get("confidence")
        if conf is None:
            conf = (
                pred.get("probability")
                or pred.get("confidence_score")
                or pred.get("diabetes_probability")
                or pred.get("score")
                or 0
            )

        try:
            conf = float(conf)
            if 0 <= conf <= 1:
                conf *= 100.0
            elif conf > 100:
                conf = 100.0
            elif conf < 0:
                conf = 0.0
        except Exception:
            conf = 0.0

        risk_factors = pred.get("risk_factors") or []
        if rtype == "diabetes" and not risk_factors:
            risk_factors = []
            if pred.get("diabetes_prediction"):
                risk_factors.append("High diabetes prediction from model")

        recommendations = pred.get("recommendations") or []
        if rtype == "diabetes" and not recommendations:
            recommendations = ["Consult your healthcare provider"]

        # Hide confidence in dashboard only for sparse/dense skin-defense routes.
        detector_class = pred.get("detector_class")

        try:
            detector_class_int = int(detector_class)
        except Exception:
            detector_class_int = None

        route_used = str(pred.get("route_used") or "").lower()

        hide_confidence = (
            rtype == "skin_disease"
            and (
                detector_class_int in [1, 2]
                or "sparse" in route_used
                or "dense" in route_used
            )
        )

        formatted.append({
            "id": str(record.get("_id")),
            "type": rtype,
            "condition": condition,
            "confidence": round(conf, 2),
            "hide_confidence": hide_confidence,
            "hideConfidence": hide_confidence,
            "date": _fmt_date(record.get("created_at")),
            "symptoms": pred.get("symptoms") or [],
            "diagnosis": primary_name or "No diagnosis available",
            "treatment": pred.get("treatment") or "Consult your doctor",
            "notes": pred.get("notes") or "No additional notes",
            "risk_factors": risk_factors,
            "recommendations": recommendations,
        })

    return formatted


@app.get("/users")
async def get_all_users(current_user: Dict[str, Any] = Depends(get_current_user)):
    if current_user.get("role") not in {"admin", "super_admin"}:
        raise HTTPException(status_code=403, detail="Not authorized")

    user_list = []
    for user in users.find():
        user_histories = list(history_collection.find({"user_id": user["_id"]}))
        formatted_histories = []
        for h in user_histories:
            prediction = h.get("prediction", {})
            formatted_histories.append({
                "id": str(h["_id"]),
                "condition": prediction.get("disease", ""),
                "confidence": prediction.get("confidence", 0),
                "label": prediction.get("label"),
                "success": prediction.get("success", False),
                "created_at": h.get("created_at").strftime("%Y-%m-%d %H:%M:%S") if h.get("created_at") else None
            })

        user_list.append({
            "id": str(user["_id"]),
            "name": f"{user.get('firstName', '')} {user.get('lastName', '')}".strip(),
            "email": user.get("email", ""),
            "dateJoined": user.get("created_at").strftime("%b %d, %Y") if user.get("created_at") else "N/A",
            "histories": formatted_histories
        })
    return user_list


# =============================================================================
# Prediction endpoints
# =============================================================================
@app.post("/predict-diabetes")
async def predict_diabetes_endpoint(
    data: DiabetesInput,
    current_user: dict = Depends(get_current_user)
):
    logger.info("🔍 Diabetes prediction request received")

    try:
        input_data = data.dict()
        result = predict_diabetes(input_data)

        if not result.get("success", False):
            raise HTTPException(
                status_code=400,
                detail=result.get("error", "Diabetes prediction failed")
            )

        history_collection.insert_one({
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "diabetes",
            "created_at": datetime.now(timezone.utc)
        })

        return result

    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Server error: {str(e)}"
        )


@app.post("/predict-kidney")
async def predict_kidney_endpoint(
    data: KidneyDiseaseInput,
    current_user: dict = Depends(get_current_user)
):
    """Predict chronic kidney disease based on patient data"""
    logger.info("🔍 Kidney disease prediction request received")

    try:
        input_data = data.dict()
        result = predict_kidney_disease(input_data)

        if not result.get("success", False):
            raise HTTPException(
                status_code=400,
                detail=result.get("error", "Kidney disease prediction failed")
            )

        result = normalize_prediction_response(result, "kidney")
        history_collection.insert_one({
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "kidney",
            "created_at": datetime.now(timezone.utc)
        })

        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Kidney prediction error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Server error: {str(e)}"
        )


@app.post("/predict-fracture")
async def predict_fracture_endpoint(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    """
    Predict fracture from X-ray image
    Accepts: .jpg, .jpeg, .png (any letter case)
    """
    temp_path = None
    try:
        file_ext = os.path.splitext(file.filename)[1].lower()

        if file_ext not in {".jpg", ".jpeg", ".png"}:
            raise HTTPException(
                status_code=400,
                detail="Invalid file format. Supported formats: .jpg, .jpeg, .png"
            )

        logger.info(f"🩻 Fracture detection request from user: {current_user['email']}")
        logger.info(f"📁 File: {file.filename}, Type: {file.content_type}")

        with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as temp_file:
            content = await file.read()
            temp_file.write(content)
            temp_path = temp_file.name

        logger.info(f"💾 Saved temp file: {temp_path}")

        result = predict_fracture(temp_path)

        if not result.get("success", False):
            raise HTTPException(
                status_code=400,
                detail=result.get("error", "Fracture prediction failed")
            )

        result = normalize_prediction_response(result, "fracture")

        conf_value = float(result.get("confidence", 0))
        conf_percent = conf_value * 100 if 0 <= conf_value <= 1 else conf_value
        logger.info(
            f"✅ Prediction successful: {result.get('diagnosis', 'Unknown')} "
            f"(confidence: {conf_percent:.1f}%)"
        )

        history_collection.insert_one({
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "fracture",
            "filename": file.filename,
            "created_at": datetime.now(timezone.utc)
        })
        logger.info("💾 Saved to history")

        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Fracture prediction error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)
            logger.info("🗑️ Cleaned up temp file")


@app.post("/predict-heart", response_model=HeartDiseaseResponse)
async def predict_heart_endpoint(
    data: HeartDiseaseInput,
    current_user: dict = Depends(get_current_user)
):
    logger.info("❤️ Heart disease prediction request received")

    try:
        input_data = data.dict()
        result = predict_heart_disease(input_data)

        if not result.get("success", False):
            raise HTTPException(
                status_code=400,
                detail=result.get("error", "Heart disease prediction failed")
            )

        logger.info(
            f"✅ Prediction: {result['disease']} "
            f"(confidence: {result['confidence']}% | "
            f"threshold: {result.get('threshold_used', 'N/A')})"
        )

        result = normalize_prediction_response(result, "heart")

        if "threshold_used" not in result:
            result["threshold_used"] = 0.415

        history_collection.insert_one({
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "heart",
            "created_at": datetime.now(timezone.utc)
        })
        logger.info("💾 Saved to history")

        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Heart disease prediction error: {str(e)}\n{traceback.format_exc()}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=f"Server error: {str(e)}"
        )


@app.post("/predict-anemia")
async def predict_anemia_endpoint(
    data: AnemiaInput,
    current_user: dict = Depends(get_current_user)
) -> AnemiaResponse:
    """Predict anemia based on blood work parameters"""
    logger.info("🩸 Anemia prediction request received")

    try:
        input_data = data.dict()
        result = predict_anemia(input_data)

        if not result.get("success", False):
            raise HTTPException(status_code=400, detail=result.get("error", "Anemia prediction failed"))

        logger.info(f"✅ Prediction successful: {result['disease']}")

        result["recommendations"] = generate_anemia_recommendations(result["has_anemia"], input_data)

        history_collection.insert_one({
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "anemia",
            "created_at": datetime.now(timezone.utc)
        })

        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Anemia prediction error: {str(e)}")
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")