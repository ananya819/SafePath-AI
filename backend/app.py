import os
import math
import shutil
import secrets
import uuid
from datetime import datetime

from fastapi import (
    FastAPI,
    Depends,
    HTTPException,
    UploadFile,
    File,
    Form,
    Header,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from sqlalchemy.orm import Session
from passlib.context import CryptContext
from pydantic import BaseModel, EmailStr

from database import engine, SessionLocal
from models import Base, Hazard, User

app = FastAPI(title="SafePath AI Backend")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

Base.metadata.create_all(bind=engine)

UPLOAD_DIR = "uploads"
os.makedirs(UPLOAD_DIR, exist_ok=True)

app.mount(
    "/uploads",
    StaticFiles(directory=UPLOAD_DIR),
    name="uploads",
)

pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto")


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def save_upload(file: UploadFile):
    if file is None or not file.filename:
        return ""

    extension = os.path.splitext(file.filename)[1]
    filename = f"{uuid.uuid4().hex}{extension}"
    filepath = os.path.join(UPLOAD_DIR, filename)

    with open(filepath, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    return f"/uploads/{filename}"


def calculate_repair_quality(image_before: str, image_after: str):
    if not image_before or not image_after:
        return None
    return 75


def hazard_to_dict(hazard: Hazard):
    return {
        "id": hazard.id,
        "type": hazard.type,
        "severity": hazard.severity,
        "latitude": hazard.latitude,
        "longitude": hazard.longitude,
        "description": hazard.description,
        "image_before": hazard.image_before,
        "image_after": hazard.image_after,
        "status": hazard.status,
        "repair_quality": hazard.repair_quality,
        "verified": hazard.status == "resolved",
        "user_id": hazard.user_id,
        "created_at": hazard.created_at.isoformat() if hazard.created_at else None,
        "updated_at": hazard.updated_at.isoformat() if hazard.updated_at else None,
    }


def haversine_distance(lat1, lon1, lat2, lon2):
    R = 6371000
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    dphi = math.radians(lat2 - lat1)
    dlambda = math.radians(lon2 - lon1)

    a = (
        math.sin(dphi / 2) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(dlambda / 2) ** 2
    )

    return R * 2 * math.asin(math.sqrt(a))


def hash_password(password: str) -> str:
    return pwd_context.hash(password)


def verify_password(password: str, hashed: str) -> bool:
    return pwd_context.verify(password, hashed)


def generate_token() -> str:
    return secrets.token_hex(32)


def user_to_dict(user: User):
    return {
        "id": user.id,
        "name": user.name,
        "email": user.email,
        "points": user.points,
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def get_current_user(
    authorization: str | None = Header(None), db: Session = Depends(get_db)
):
    if not authorization or not authorization.startswith("Bearer "):
        return None
    token = authorization.split(" ", 1)[1]
    return db.query(User).filter(User.auth_token == token).first()


def require_user(user: User | None = Depends(get_current_user)):
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


class SignupRequest(BaseModel):
    name: str
    email: EmailStr
    password: str


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


@app.post("/auth/signup")
def signup(payload: SignupRequest, db: Session = Depends(get_db)):
    if db.query(User).filter(User.email == payload.email).first():
        raise HTTPException(status_code=400, detail="Email already registered")

    user = User(
        name=payload.name,
        email=payload.email,
        hashed_password=hash_password(payload.password),
        auth_token=generate_token(),
    )
    db.add(user)
    db.commit()
    db.refresh(user)

    return {"token": user.auth_token, "user": user_to_dict(user)}


@app.post("/auth/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not user.auth_token:
        user.auth_token = generate_token()
        db.commit()
        db.refresh(user)

    return {"token": user.auth_token, "user": user_to_dict(user)}


@app.get("/auth/me")
def me(user: User = Depends(require_user)):
    return user_to_dict(user)


@app.get("/users/me/stats")
def my_stats(user: User = Depends(require_user), db: Session = Depends(get_db)):
    reports = db.query(Hazard).filter(Hazard.user_id == user.id).all()
    return {
        "total_reports": len(reports),
        "reports_verified": len([h for h in reports if h.status == "repaired"]),
        "points": user.points,
    }


@app.get("/")
def home():
    return {"message": "SafePath AI Backend Running"}


@app.post("/report")
def report_hazard(
    type: str = Form(...),
    severity: str = Form(...),
    latitude: str = Form(...),
    longitude: str = Form(...),
    description: str = Form(""),
    image: UploadFile = File(None),
    db: Session = Depends(get_db),
    current_user: User | None = Depends(get_current_user),
):
    if not type.strip():
        raise HTTPException(status_code=400, detail="Hazard type is required")

    if not severity.strip():
        raise HTTPException(status_code=400, detail="Severity is required")

    try:
        lat_value = float(latitude)
        lon_value = float(longitude)
    except (TypeError, ValueError):
        raise HTTPException(status_code=400, detail="Invalid latitude/longitude")

    image_path = save_upload(image)

    hazard = Hazard(
        type=type,
        severity=severity,
        latitude=lat_value,
        longitude=lon_value,
        description=description,
        image_before=image_path,
        image_after="",
        status="active",
        repair_quality=None,
        user_id=current_user.id if current_user else None,
        created_at=datetime.utcnow(),
        updated_at=datetime.utcnow(),
    )

    db.add(hazard)

    if current_user:
        current_user.points += 10

    db.commit()
    db.refresh(hazard)

    return {
        "success": True,
        "message": "Hazard reported successfully.",
        "hazard": hazard_to_dict(hazard),
    }


@app.get("/hazards")
def list_hazards(status: str | None = None, db: Session = Depends(get_db)):
    query = db.query(Hazard)

    if status:
        query = query.filter(Hazard.status == status)

    hazards = query.order_by(Hazard.id.desc()).all()

    return [hazard_to_dict(h) for h in hazards]


@app.get("/hazards/{hazard_id}")
def get_hazard(hazard_id: int, db: Session = Depends(get_db)):
    hazard = db.query(Hazard).filter(Hazard.id == hazard_id).first()

    if not hazard:
        raise HTTPException(status_code=404, detail="Hazard not found")

    return hazard_to_dict(hazard)


@app.get("/hazards/nearby")
def nearby_hazards(
    lat: float, lon: float, radius: int = 500, db: Session = Depends(get_db)
):
    hazards = db.query(Hazard).filter(Hazard.status == "active").all()

    nearby = []

    for hazard in hazards:
        distance = haversine_distance(lat, lon, hazard.latitude, hazard.longitude)

        if distance <= radius:
            data = hazard_to_dict(hazard)
            data["distance_meters"] = round(distance, 1)
            nearby.append(data)

    nearby.sort(key=lambda x: x["distance_meters"])

    return nearby


@app.put("/hazards/{hazard_id}/repair")
def repair_hazard(
    hazard_id: int,
    image_after: UploadFile = File(...),
    repair_quality: int | None = Form(None),
    db: Session = Depends(get_db),
):
    hazard = db.query(Hazard).filter(Hazard.id == hazard_id).first()

    if not hazard:
        raise HTTPException(status_code=404, detail="Hazard not found")

    after_image_path = save_upload(image_after)

    hazard.image_after = after_image_path
    hazard.status = "repaired"
    hazard.repair_quality = (
        repair_quality
        if repair_quality is not None
        else calculate_repair_quality(hazard.image_before, after_image_path)
    )
    hazard.updated_at = datetime.utcnow()

    if hazard.reporter:
        hazard.reporter.points += 50

    db.commit()
    db.refresh(hazard)

    return {
        "success": True,
        "message": "Hazard repaired successfully.",
        "repair_quality": hazard.repair_quality,
        "hazard": hazard_to_dict(hazard),
    }


@app.get("/dashboard")
def dashboard(db: Session = Depends(get_db)):
    total = db.query(Hazard).count()
    active = db.query(Hazard).filter(Hazard.status == "active").count()
    repaired = db.query(Hazard).filter(Hazard.status == "repaired").count()
    high = db.query(Hazard).filter(Hazard.severity == "High").count()
    medium = db.query(Hazard).filter(Hazard.severity == "Medium").count()
    low = db.query(Hazard).filter(Hazard.severity == "Low").count()

    return {
        "total_hazards": total,
        "active_hazards": active,
        "repaired_hazards": repaired,
        "severity": {"high": high, "medium": medium, "low": low},
    }