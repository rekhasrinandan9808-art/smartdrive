"""Part A (road safety): hazards (RoadShadow), CarFit risk, pothole detection."""
import io, math, os, time
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
import store

router = APIRouter(prefix="/api")
DEPTH = {"small": 40, "medium": 80, "large": 120}          # assumed: a camera cannot measure depth
MODEL_PATH = os.path.join(os.path.dirname(__file__), "models", "pothole.pt")
_models = {}
SIGN_PATH = os.path.join(os.path.dirname(__file__), "models", "signs.pt")


class Report(BaseModel):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    size: str = "medium"
    reporter: str = "anonymous"


def metres(a_lat, a_lng, b_lat, b_lng):
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(math.radians(b_lng - a_lng) / 2) ** 2
    return 2 * 6371000 * math.asin(math.sqrt(h))


@router.get("/hazards")
def hazards():
    return store.all_docs("hazard")


@router.post("/hazards")
def report(r: Report):
    if r.size not in DEPTH:
        raise HTTPException(422, "size must be small, medium or large")
    near = next((h for h in store.all_docs("hazard")
                 if h["status"] == "open" and metres(r.lat, r.lng, h["lat"], h["lng"]) <= 15), None)
    h = near or {"lat": r.lat, "lng": r.lng, "size": r.size, "reporters": [], "status": "open", "created": time.time()}
    if r.reporter not in h["reporters"]:          # one device cannot raise confidence by itself
        h["reporters"].append(r.reporter)
    h["size"] = max(h["size"], r.size, key=DEPTH.get)
    h["confidence"] = round(min(1, len(h["reporters"]) / 3), 2)
    return store.put("hazard", h)


@router.post("/hazards/{id}/resolve")
def resolve(id: str):
    h = store.get("hazard", id)
    if not h:
        raise HTTPException(404, "hazard not found")
    h["status"] = "resolved"
    return store.put("hazard", h)


class RiskIn(BaseModel):
    clearance: int = Field(ge=80, le=350)     # ground clearance of the driver's car, in mm
    size: str
    speed: float = Field(ge=0, le=200)
    limit: float = Field(default=50, gt=0, le=120)


@router.post("/risk")
def risk(q: RiskIn):
    """CarFit (experimental): depth / clearance * speed / 30."""
    if q.size not in DEPTH:
        raise HTTPException(422, "unknown size")
    ratio = DEPTH[q.size] / q.clearance
    score = ratio * q.speed / 30
    level = "low" if score < 0.4 else "medium" if score <= 0.7 else "high"
    safe = int(0.4 * 30 / ratio // 5 * 5)          # speed that brings the score to 0.4
    return {"score": round(score, 2), "level": level, "advisory": min(safe, int(q.limit))}


async def predict(request, path):
    """Run one JPEG frame through a YOLO model. Returns (boxes, names, image size)."""
    data = await request.body()
    if not data or len(data) > 5_000_000:
        raise HTTPException(413, "send one JPEG under 5 MB")
    from PIL import Image
    from ultralytics import YOLO
    model = _models.get(path) or _models.setdefault(path, YOLO(path))
    img = Image.open(io.BytesIO(data)).convert("RGB")
    return model.predict(img, conf=0.4, verbose=False)[0].boxes, model.names, img.size


@router.post("/detect")
async def detect(request: Request):
    """Potholes. Needs api/models/pothole.pt."""
    if not os.path.exists(MODEL_PATH):
        return {"model": False, "potholes": []}
    boxes, _, (w, h) = await predict(request, MODEL_PATH)
    out = []
    for b in boxes:
        x1, y1, x2, y2 = b.xyxy[0].tolist()
        area = (x2 - x1) * (y2 - y1) / (w * h)
        size = "small" if area < 0.05 else "medium" if area < 0.15 else "large"   # rough guess
        out.append({"size": size, "confidence": round(float(b.conf[0]), 2)})
    return {"model": True, "potholes": out}


@router.post("/detect-signs")
async def detect_signs(request: Request):
    """Traffic signs. Needs api/models/signs.pt. Returns the class names it sees."""
    if not os.path.exists(SIGN_PATH):
        return {"model": False, "signs": []}
    boxes, names, _ = await predict(request, SIGN_PATH)
    return {"model": True, "signs": [names[int(b.cls[0])] for b in boxes]}
