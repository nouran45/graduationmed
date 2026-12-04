<<<<<<< Updated upstream
import logging
import os
import tempfile
import traceback
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from typing import Any, Dict, List
=======
from dotenv import load_dotenv

# Load .env BEFORE importing routers/services, because modules such as
# database.py read MONGO_URI at import time.
load_dotenv()

from pymongo.mongo_client import MongoClient
from pymongo.server_api import ServerApi
from models import UserSignup, MedicalHistory, UserLogin, UserWithHistoryResponse, UserWithHistoryResponse
>>>>>>> Stashed changes

from dotenv import load_dotenv
from fastapi import Depends, FastAPI, File, HTTPException, UploadFile, status
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

# ── Database: ONE shared client (database.py) ───────────────────────────────
from database import client, history_collection, users

# ── Security layer (Grad 2 / Phase 1) ───────────────────────────────────────
from security.authorization import memberships_summary, require_admin
from security.config import get_settings
from security.identity import get_current_user
from security import audit_events as audit
from security.event_sink import get_sink
from security.indexes import ensure_indexes
from security.logging_middleware import SecurityLoggingMiddleware
from security.request_context import add_detail
from security.middleware import RequestContextMiddleware, unhandled_exception_handler
from security.rate_limit import rate_limit
from security.uploads import read_upload_limited, safe_display_filename, validate_image_bytes

# ── Routers ─────────────────────────────────────────────────────────────────
from routers.admin_users import router as admin_users_router
from routers.auth import router as auth_router
from routers.inventory import router as inventory_router
from routers.pharmacies import router as pharmacies_router
from routers.pharmacy_catalogue import router as pharmacy_catalogue_router
<<<<<<< Updated upstream
from routers.prescriptions import router as prescriptions_router
from routers.security_events import router as security_events_router
from routers.cart import router as cart_router
from routers.checkout import router as checkout_router
from routers.orders import router as orders_router
from routers.pharmacy_orders import router as pharmacy_orders_router
=======
from routers.admin import create_admin_router, write_audit
>>>>>>> Stashed changes

# ── Models ──────────────────────────────────────────────────────────────────
from models import (
    AnemiaInput,
    AnemiaResponse,
    DiabetesInput,
    HeartDiseaseInput,
    HeartDiseaseResponse,
    KidneyDiseaseInput,
    MedicalHistory,
)

<<<<<<< Updated upstream
# ── Skin disease predictors ────────────────────────────────────────────────
=======
import os
import logging
import tempfile

# ── Skin disease predictors ──────────────────────────────────────────────────
>>>>>>> Stashed changes
# predict.py:              base ViT model  → /predict  (clean images)
# predict_skin_defense.py: Phase F pipeline → /predict-skin-defense (any image)
from utils.predict import predict_skin_disease
from utils.predict_skin_defense import predict_skin_defense, get_pipeline_status
<<<<<<< Updated upstream
=======
# ─────────────────────────────────────────────────────────────────────────────

import requests
from typing import Optional
import tempfile
from fastapi import UploadFile, File, Depends, HTTPException
from datetime import datetime, timezone
from fastapi import FastAPI, Request
from pydantic import BaseModel
from fastapi import APIRouter, Depends, HTTPException, status
from models import DiabetesInput
>>>>>>> Stashed changes
from utils.predict_diabetes import predict_diabetes
from utils.predict_kidney import predict_kidney_disease
from utils.predict_fracture import predict_fracture
from utils.predict_heart import predict_heart_disease
from utils.predict_anemia import predict_anemia, generate_anemia_recommendations
from utils.normalize import normalize_prediction_response

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

settings = get_settings()          # raises at start-up if SECRET_KEY is weak/missing

INTERNAL_ERROR = "Internal server error."


@asynccontextmanager
async def lifespan(_app: FastAPI):
    try:
        client.admin.command("ping")
        logger.info("MongoDB connection established.")
    except Exception as exc:  # noqa: BLE001
        logger.error("Failed to connect to MongoDB: %s", exc)
    problems = ensure_indexes()
    if problems:
        logger.error(
            "%d index(es) could not be created. Run scripts/migrate_phase1.py. %s",
            len(problems), problems,
        )
    sink = get_sink()
    sink.start()                      # security event writer (replays any spilled events first)
    yield
    sink.stop(timeout=5.0)            # flush queued events on shutdown


<<<<<<< Updated upstream
app = FastAPI(
    lifespan=lifespan,
    docs_url="/docs" if settings.docs_enabled else None,
    redoc_url=None,
    openapi_url="/openapi.json" if settings.docs_enabled else None,
)

# Middleware order: the LAST one added is the OUTERMOST.
#   CORS  >  SecurityLoggingMiddleware  >  RequestContextMiddleware  >  routes
# Logging sits OUTSIDE RequestContext so early rejections (413) are logged too;
# CORS is outermost so even 413/429 responses carry CORS headers.
app.add_middleware(RequestContextMiddleware)
app.add_middleware(SecurityLoggingMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Branch-ID"],
    expose_headers=["X-Request-ID", "Retry-After"],
)
app.add_exception_handler(Exception, unhandled_exception_handler)
=======
uri = os.getenv("MONGO_URI")
client = MongoClient(uri, server_api=ServerApi('1'), serverSelectionTimeoutMS=5000)
db = client["database"]
users = db["users"]
history_collection = db["history"]
try:
    client.admin.command('ping')
    print("✅ MongoDB Atlas connection established.")
except Exception as e:
    print(f"❌ Failed to connect to MongoDB Atlas: {e}")

# CORS Configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://medical-symptom-checker-five.vercel.app"
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Password and Token Functions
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
        raise RuntimeError(
            "SUPERADMIN_PASSWORD must contain at least 12 bytes."
        )
    if password_bytes > 72:
        # bcrypt only uses the first 72 bytes
        raise RuntimeError(
            "SUPERADMIN_PASSWORD must not exceed 72 bytes (bcrypt limit)."
        )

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
    admin_document = {
        "firstName": "Super",
        "lastName": "Admin",
        "email": email,
        "hashed_password": get_password_hash(password),
        "role": "super_admin",
        "account_status": "active",
        "created_at": now,
        "updated_at": now,
    }
    users.insert_one(admin_document)
    logger.info("Initial Super Admin account created.")


@app.on_event("startup")
async def initialize_super_admin():
    create_initial_super_admin()


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None):
    to_encode = data.copy()
    if expires_delta:
        expire = datetime.now(timezone.utc) + expires_delta
    else:
        expire = datetime.now(timezone.utc) + timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    to_encode.update({"exp": expire})
    return jwt.encode(to_encode, SECRET_KEY, algorithm=ALGORITHM)

async def get_current_user(token: str = Depends(oauth2_scheme)):
    credentials_exception = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail="Could not validate credentials",
        headers={"WWW-Authenticate": "Bearer"},
    )
    try:
        payload = jwt.decode(token, SECRET_KEY, algorithms=[ALGORITHM])
        email: str = payload.get("sub")
        if email is None:
            logger.error("Token payload missing 'sub' field")
            raise credentials_exception
    except JWTError as e:
        logger.error(f"JWT decode error: {str(e)}")
        raise credentials_exception
    
    user = users.find_one({"email": email})
    if user is None:
        logger.error(f"User not found in database: {email}")
        raise credentials_exception
    
    logger.info(f"User authenticated: {email}")
    return user

>>>>>>> Stashed changes

# Routes
app.include_router(auth_router)
app.include_router(prescriptions_router)
<<<<<<< Updated upstream
app.include_router(pharmacies_router)   # now authenticated; safe to register
app.include_router(inventory_router)    # now authenticated; safe to register
app.include_router(security_events_router)   # admin-only READ access to security events (Phase 2)
app.include_router(pharmacy_catalogue_router)  # public product catalogue (teammate); admin-only sync
app.include_router(admin_users_router)          # admin: create users with a role, change roles
app.include_router(cart_router)                 # customer cart management
app.include_router(checkout_router)
app.include_router(orders_router)
app.include_router(pharmacy_orders_router)

_predict_limit = rate_limit("predict", "predict_per_minute", 60)
_heavy_limit = rate_limit("predict_heavy", "heavy_predict_per_minute", 60)

=======
app.include_router(pharmacy_catalogue_router)
app.include_router(
    create_admin_router(
        get_current_user=get_current_user,
        db=db,
        get_ai_pipeline_status=get_pipeline_status,
        hash_password=get_password_hash,
        verify_password=verify_password,
    )
)
>>>>>>> Stashed changes

@app.get("/")
def home():
    return {"message": "Skin Disease Detection API is running!"}

<<<<<<< Updated upstream
=======
@app.post("/register")
async def register(user_data: UserSignup):


    if users.find_one({"email": user_data.email}):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Email already registered"
        )
    
    # Create user document
    user_dict = user_data.dict()
    user_dict["hashed_password"] = get_password_hash(user_data.password)
    user_dict.pop("confirmPassword", None)
    user_dict["created_at"] = datetime.now(timezone.utc)
    user_dict["updated_at"] = datetime.now(timezone.utc)
    user_dict["role"] = "patient" 


    result = users.insert_one(user_dict)
    return {
        "message": "User registered successfully",
        "user_id": str(result.inserted_id)
    }

@app.get("/verify-token")
async def verify_token(current_user: dict = Depends(get_current_user)):
    """Verify JWT token validity"""
    logger.info(f"Token verified for user: {current_user['email']}")
    return {
        "valid": True,
        "user": current_user["email"],
        "userId": str(current_user["_id"])
    }

@app.post("/login")
async def login(credentials: UserLogin):
    """Login endpoint - returns access_token"""
    logger.info(f"Login attempt for: {credentials.email}")
    
    user = users.find_one({"email": credentials.email})
    if not user:
        logger.warning(f"Login failed - user not found: {credentials.email}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    if not verify_password(credentials.password, user["hashed_password"]):
        logger.warning(f"Login failed - incorrect password: {credentials.email}")
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Incorrect email or password",
            headers={"WWW-Authenticate": "Bearer"},
        )
    
    account_status = user.get("account_status", "active")
    if account_status != "active":
        logger.warning(f"Login blocked - account not active: {credentials.email}")
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Your account is not active."
        )

    access_token_expires = timedelta(minutes=ACCESS_TOKEN_EXPIRE_MINUTES)
    access_token = create_access_token(
        data={"sub": user["email"]},
        expires_delta=access_token_expires
    )
    
    logger.info(f"Login successful for: {credentials.email}")

    role = user.get("role", "patient")

    if role in {"admin", "super_admin"}:
        write_audit(
            db, user, "admin.login",
            target_type="user", target_id=str(user["_id"]), target_label=user["email"],
        )

    redirect_routes = {
        "super_admin": "/admin",
        "admin": "/admin",
        "pharmacist": "/pharmacy",
        "physician": "/physician",
        "patient": "/dashboard",
    }

    return {
        "access_token": access_token,
        "token_type": "bearer",
        "expires_in": ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        "user": {
            "id": str(user["_id"]),
            "firstName": user.get("firstName", ""),
            "lastName": user.get("lastName", ""),
            "email": user["email"],
            "role": role,
        },
        "redirectTo": redirect_routes.get(role, "/dashboard"),
    }

@app.get("/users/me")
async def read_users_me(current_user: Dict[str, Any] = Depends(get_current_user)):
    return {
        "id": str(current_user["_id"]),
        "email": current_user["email"],
        "firstName": current_user.get("firstName", ""),
        "lastName": current_user.get("lastName", ""),
        "role": current_user.get("role", "patient")
    }

>>>>>>> Stashed changes

# =============================================================================
# /predict  — Base ViT skin disease endpoint (clean images)
# =============================================================================
@app.post("/predict", dependencies=[Depends(_predict_limit)])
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
        content = await read_upload_limited(file, settings.max_image_bytes)
        kind = validate_image_bytes(content)          # magic bytes + Pillow header check
        file_ext = ".jpg" if kind == "jpeg" else ".png"

<<<<<<< Updated upstream
        logger.info(f"🔬 Skin prediction (base ViT) from user: {current_user['_id']}")
=======
        logger.info(f"🔬 Skin prediction (base ViT) from user: {current_user['email']}")
>>>>>>> Stashed changes

        with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as temp_file:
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
            "filename": safe_display_filename(file.filename),
            "created_at": datetime.now(timezone.utc)
        }
        history_collection.insert_one(history_record)
        logger.info(f"✅ Base ViT prediction: {result.get('disease')} ({result.get('confidence', 0):.2%})")

        return result

    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Skin prediction error: {str(e)}")
<<<<<<< Updated upstream
        raise HTTPException(status_code=500, detail=INTERNAL_ERROR)
=======
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")
>>>>>>> Stashed changes
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)


# =============================================================================
# /predict-skin-defense  — Phase F complete adversarial defense pipeline
# =============================================================================
@app.post("/predict-skin-defense", dependencies=[Depends(_heavy_limit)])
async def predict_skin_defense_endpoint(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    """
    Full Phase F adversarial defense pipeline.

    Automatically detects whether the image has been attacked (clean, sparse,
    or dense adversarial attack), routes it to the correct denoiser, then
    classifies the denoised image with the ViT.

    Pipeline: DenseNet121 detector → [skip | SUNet v1 sparse | SUNet v3] → ViT

    Response includes:
      - disease / diagnosis / confidence: classification result
      - route_used: which denoiser was applied
      - detector_class: 0=Clean, 1=Sparse, 2=Dense
      - detector_confidence: DenseNet121 routing confidence
      - pipeline_version: phase_f_v1
    """
    temp_path = None
    try:
        content = await read_upload_limited(file, settings.max_image_bytes)
        kind = validate_image_bytes(content)          # magic bytes + Pillow header check
        file_ext = ".jpg" if kind == "jpeg" else ".png"

<<<<<<< Updated upstream
        logger.info(f"🛡️  Phase F defense request from user: {current_user['_id']}")
=======
        logger.info(f"🛡️  Phase F defense request from user: {current_user['email']}")
>>>>>>> Stashed changes
        logger.info(f"📁 File: {file.filename}")

        with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as temp_file:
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

        # Operational category of the Grad 1 defence pipeline: clean | sparse | dense.
        # Recorded in the security event for context, but it is NOT a cybersecurity
        # attack label (that comes from the scenario runner in Phase 3).
        add_detail(
            "model_route",
            "sparse" if "sparse" in route_used or detector_class_int == 1
            else "dense" if "sunet_v3" in route_used or "dense" in route_used or detector_class_int == 2
            else "clean",
        )

        history_record = {
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "skin_disease",
            "filename": safe_display_filename(file.filename),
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
<<<<<<< Updated upstream
        raise HTTPException(status_code=500, detail=INTERNAL_ERROR)
=======
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")
>>>>>>> Stashed changes
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)


@app.get("/predict-skin-defense/health")
async def skin_defense_health(_admin: dict = Depends(require_admin)):
    """
    Health check for the Phase F pipeline.
    Does NOT load models — safe to call at any time.
    Returns model file paths and whether models are currently loaded.
    """
    status_info = get_pipeline_status()
    return {
        "status": "ok",
        "pipeline": "phase_f_v1",
        **status_info
    }


# =============================================================================
# Remaining existing endpoints (unchanged)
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
        audit.emit(
            "history.write.allowed", outcome="success", resource_type="medical_history",
            target_relation="self", authorization_result="allowed", rule_id=audit.RULE_HISTORY,
        )
        return {"message": "History saved successfully"}
    except Exception as e:
        logger.error("save-history failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=INTERNAL_ERROR
        )

@app.get("/history")
async def get_history(current_user: Dict[str, Any] = Depends(get_current_user)):
    try:
        user_history = history_collection.find({"user_id": current_user["_id"]})
        history_list = []
        for h in user_history:
            history_item = {
                "id": str(h.get("_id")),
                "user_id": str(h.get("user_id")),
                "prediction": h.get("prediction"),
                "created_at": h.get("created_at").isoformat() if h.get("created_at") else None
            }
            history_list.append(history_item)
        audit.emit(
            "history.read.allowed", outcome="success", resource_type="medical_history",
            target_relation="self", authorization_result="allowed", rule_id=audit.RULE_HISTORY,
            details={"record_count": len(history_list)},
        )
        return history_list
    except Exception as e:
        logger.error("history failed: %s", e)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=INTERNAL_ERROR
        )


from datetime import datetime  # add this at the top of app.py

# helper: safe date formatting from dt or ISO string
def _fmt_date(dt) -> str:
    if not dt:
        return "Unknown date"
    if isinstance(dt, datetime):
        return dt.strftime("%B %d, %Y")
    try:
        # try ISO 8601 string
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

    audit.emit(
        "history.read.allowed", outcome="success", resource_type="medical_history",
        target_relation="self", authorization_result="allowed", rule_id=audit.RULE_HISTORY,
        details={"record_count": len(formatted)},
    )
    return formatted




@app.get("/users")
<<<<<<< Updated upstream
async def get_all_users(_admin: dict = Depends(require_admin)):
=======
async def get_all_users(current_user: Dict[str, Any] = Depends(get_current_user)):
    if current_user.get("role") not in {"admin", "super_admin"}:
        raise HTTPException(
            status_code=403,
            detail="Not authorized"
        )
>>>>>>> Stashed changes

    all_users = users.find()
    user_list = []
    for user in all_users:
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
            # used by the admin role-management screen
            "role": user.get("role", "patient"),
            "isDisabled": bool(user.get("is_disabled", False)),
            "memberships": memberships_summary(user["_id"]),
            "histories": formatted_histories
        })
    audit.emit(
        "admin.users.listed", outcome="success", resource_type="user_directory",
        details={"record_count": len(user_list)},
    )
    return user_list

@app.post("/predict-diabetes", dependencies=[Depends(_predict_limit)])
async def predict_diabetes_endpoint(
    data: DiabetesInput, 
    current_user: dict = Depends(get_current_user)
):
    print("🔍 Diabetes prediction request received")
    
    try:
        input_data = data.dict()
        result = predict_diabetes(input_data)
        
        if not result.get("success", False):
            raise HTTPException(
                status_code=400,
                detail=result.get("error", "Diabetes prediction failed")
            )
        
        history_record = {
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "diabetes",
            "created_at": datetime.now(timezone.utc)
        }
        history_collection.insert_one(history_record)
        
        return result
        
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=INTERNAL_ERROR
        )
    
@app.post("/predict-kidney", dependencies=[Depends(_predict_limit)])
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
        history_record = {
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "kidney",
            "created_at": datetime.now(timezone.utc)
        }
        history_collection.insert_one(history_record)
        
        return result
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"Kidney prediction error: {str(e)}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=INTERNAL_ERROR
        )
    
@app.post("/predict-fracture", dependencies=[Depends(_predict_limit)])
async def predict_fracture_endpoint(
    file: UploadFile = File(...),
    current_user: dict = Depends(get_current_user)
):
    """
    Predict fracture from X-ray image
    Accepts: .jpg, .jpeg, .png, .JPG, .JPEG, .PNG
    """
    temp_path = None
    try:
<<<<<<< Updated upstream
        content = await read_upload_limited(file, settings.max_image_bytes)
        kind = validate_image_bytes(content)
        file_ext = ".jpg" if kind == "jpeg" else ".png"

        logger.info(f"🩻 Fracture detection request from user: {current_user['_id']}")
=======
        valid_extensions = ['.jpg', '.jpeg', '.png', '.JPG', '.JPEG', '.PNG']
        file_ext = os.path.splitext(file.filename)[1]
        
        if file_ext not in valid_extensions:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid file format. Supported formats: {', '.join(valid_extensions)}"
            )
        
        logger.info(f"🩻 Fracture detection request from user: {current_user['email']}")
>>>>>>> Stashed changes
        logger.info(f"📁 File: {file.filename}, Type: {file.content_type}")
        
        with tempfile.NamedTemporaryFile(delete=False, suffix=file_ext) as temp_file:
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
        
        history_record = {
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "fracture",
            "filename": safe_display_filename(file.filename),
            "created_at": datetime.now(timezone.utc)
        }
        history_collection.insert_one(history_record)
        logger.info("💾 Saved to history")
        
        return result
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Fracture prediction error: {str(e)}")
        raise HTTPException(
            status_code=500,
            detail=INTERNAL_ERROR
        )
    finally:
        if temp_path and os.path.exists(temp_path):
            os.unlink(temp_path)
            logger.info(f"🗑️ Cleaned up temp file")



@app.post("/predict-heart", response_model=HeartDiseaseResponse, dependencies=[Depends(_predict_limit)])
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
 
        history_record = {
            "user_id":    current_user["_id"],
            "prediction": result,
            "type":       "heart",
            "created_at": datetime.now(timezone.utc)
        }
        history_collection.insert_one(history_record)
        logger.info("💾 Saved to history")
 
        return result
 
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Heart disease prediction error: {str(e)}\n{traceback.format_exc()}")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail=INTERNAL_ERROR
        )
    

@app.post("/predict-anemia", dependencies=[Depends(_predict_limit)])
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
        
        recommendations = generate_anemia_recommendations(result['has_anemia'], input_data)
        result['recommendations'] = recommendations
        
        history_record = {
            "user_id": current_user["_id"],
            "prediction": result,
            "type": "anemia",
            "created_at": datetime.now(timezone.utc)
        }
        history_collection.insert_one(history_record)
        
        return result
        
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f"❌ Anemia prediction error: {str(e)}")
<<<<<<< Updated upstream
        raise HTTPException(status_code=500, detail=INTERNAL_ERROR)
=======
        raise HTTPException(status_code=500, detail=f"Server error: {str(e)}")
>>>>>>> Stashed changes
