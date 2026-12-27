"""App login with Supabase Auth. ON only when SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are both set."""
import hashlib, os, time, urllib.error, urllib.request
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field
import json
import store
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

URL, KEY = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_PUBLISHABLE_KEY")
router = APIRouter(prefix="/api")
_checked = {}                                  # hash of a token -> (trusted until, user id)


@router.get("/config")
def config():
    """Tells the app whether to show the login screen. The publishable key is meant to be public."""
    return {"login": bool(URL and KEY), "google": bool(os.environ.get("GOOGLE_LOGIN")), "url": URL if KEY else None, "key": KEY if URL else None}


def user_of(token):
    """Ask Supabase who this token belongs to (None if nobody). Remembered for one minute."""
    mark, now = hashlib.sha256(token.encode()).hexdigest(), time.time()
    if _checked.get(mark, (0, None))[0] > now:
        return _checked[mark][1]
    req = urllib.request.Request(f"{URL}/auth/v1/user", headers={"apikey": KEY, "Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=10) as res:
            user = json.loads(res.read())["id"]
    except urllib.error.HTTPError as e:
        if e.code in (400, 401, 403):
            return None
        raise
    if len(_checked) > 1000:
        _checked.clear()
    _checked[mark] = (now + 60, user)
    return user


class Vehicle(BaseModel):
    plate: str = Field(default="", max_length=15)
    make: str = Field(default="", max_length=40)
    model: str = Field(default="", max_length=40)
    year: int | None = Field(default=None, ge=1950, le=2027)
    body: str = Field(default="", max_length=20)
    clearance: int | None = Field(default=None, ge=80, le=350)


def me(request):
    """Each person can only reach their own record: the id comes from their verified login."""
    user = getattr(request.state, "user", None)
    if not user:
        raise HTTPException(400, "login is switched off")
    return user


@router.get("/profile")
def read_profile(request: Request):
    doc = store.get("profile", me(request))
    return {"vehicle": doc and doc["vehicle"]}


@router.post("/profile")
def save_profile(v: Vehicle, request: Request):
    store.put("profile", {"id": me(request), "vehicle": v.model_dump()})
    return {"vehicle": v.model_dump()}


class RequireAccount(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        path = request.url.path
        if URL and KEY and request.method != "OPTIONS" and path.startswith("/api/") and path != "/api/config":
            token = request.headers.get("x-account", "")
            try:
                user = await run_in_threadpool(user_of, token) if token else None
            except (OSError, ValueError, KeyError):
                return JSONResponse({"detail": "cannot check your login right now"}, 503)
            if not user:
                return JSONResponse({"detail": "sign in required"}, 401)
            request.state.user = user
        return await call_next(request)
