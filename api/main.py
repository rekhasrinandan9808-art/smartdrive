from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import account
import car
import road
import esp32

app = FastAPI(title="SmartDrive AI")
app.add_middleware(account.RequireAccount)   # added before CORS, so CORS wraps it
# The Android app calls from http://localhost, a different origin than this server.
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost"], allow_methods=["*"], allow_headers=["*"])
app.include_router(account.router)
app.include_router(road.router)
app.include_router(car.router)
app.include_router(esp32.router)
