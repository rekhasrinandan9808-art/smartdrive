"""App login with Supabase Auth. ON only when SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY are both set."""
import hashlib, os, time, urllib.error, urllib.request
from fastapi import APIRouter
from starlette.concurrency import run_in_threadpool
from starlette.middleware.base import BaseHTTPMiddleware
from starlette.responses import JSONResponse

URL, KEY = os.environ.get("SUPABASE_URL"), os.environ.get("SUPABASE_PUBLISHABLE_KEY")
router = APIRouter(prefix="/api")
_checked = {}                                  # hash of a token -> time until which we trust it


@router.get("/config")
def config():
    """Tells the app whether to show the login screen. The publishable key is meant to be public."""
    return {"login": bool(URL and KEY), "url": URL if KEY else None, "key": KEY if URL else None}


def valid(token):
    """Ask Supabase who this token belongs to. Remembered for one minute."""
    mark, now = hashlib.sha256(token.encode()).hexdigest(), time.time()
    if _checked.get(mark, 0) > now:
        return True
    req = urllib.request.Request(f"{URL}/auth/v1/user", headers={"apikey": KEY, "Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=10):
            pass
    except urllib.error.HTTPError as e:
        if e.code in (400, 401, 403):
            return False
        raise
    if len(_checked) > 1000:
        _checked.clear()
    _checked[mark] = now + 60
    return True


class RequireAccount(BaseHTTPMiddleware):
    async def dispatch(self, request, call_next):
        path = request.url.path
        if URL and KEY and request.method != "OPTIONS" and path.startswith("/api/") and path != "/api/config":
            token = request.headers.get("x-account", "")
            try:
                ok = bool(token) and await run_in_threadpool(valid, token)
            except (OSError, ValueError):
                return JSONResponse({"detail": "cannot check your login right now"}, 503)
            if not ok:
                return JSONResponse({"detail": "sign in required"}, 401)
        return await call_next(request)
