from fastapi import FastAPI, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
import sqlite3
import base64
import hashlib
import hmac
import json
import time
import os

app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

DATABASE = "car_wash.db"
SECRET_KEY = os.getenv("SECRET_KEY", "car_wash_secret_key")
ACCESS_TOKEN_EXPIRE_SECONDS = 86400
security = HTTPBearer()


def init_db():
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()

    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS owner (
            id INTEGER PRIMARY KEY,
            username TEXT UNIQUE,
            email TEXT,
            hashed_password TEXT
        )
        """
    )

    cursor.execute(
        """
        CREATE TABLE IF NOT EXISTS bookings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT,
            customer_name TEXT,
            vehicle_type TEXT,
            address TEXT,
            phone TEXT,
            amount REAL,
            payment_status TEXT,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        )
        """
    )

    conn.commit()

    try:
        hashed_pwd = get_password_hash("admin123")
        cursor.execute(
            "INSERT INTO owner (username, email, hashed_password) VALUES (?, ?, ?)",
            ("admin", "admin@carwash.com", hashed_pwd),
        )
        conn.commit()
    except sqlite3.IntegrityError:
        pass

    conn.close()



def get_password_hash(password: str) -> str:
    digest = hashlib.pbkdf2_hmac("sha256", password.encode(), SECRET_KEY.encode(), 100000)
    return base64.urlsafe_b64encode(digest).decode()


def verify_password(plain_password: str, hashed_password: str) -> bool:
    return hmac.compare_digest(get_password_hash(plain_password), hashed_password)


init_db()


def create_access_token(data: dict):
    payload = data.copy()
    payload["exp"] = int(time.time()) + ACCESS_TOKEN_EXPIRE_SECONDS
    payload_json = json.dumps(payload, separators=(",", ":"), sort_keys=True)
    payload_b64 = base64.urlsafe_b64encode(payload_json.encode()).rstrip(b"=").decode()
    signature = base64.urlsafe_b64encode(
        hmac.new(SECRET_KEY.encode(), payload_b64.encode(), hashlib.sha256).digest()
    ).rstrip(b"=").decode()
    return f"{payload_b64}.{signature}"


def decode_access_token(token: str):
    try:
        payload_b64, signature = token.split(".")
    except ValueError:
        raise HTTPException(status_code=401, detail="Invalid token")

    expected_sig = base64.urlsafe_b64encode(
        hmac.new(SECRET_KEY.encode(), payload_b64.encode(), hashlib.sha256).digest()
    ).rstrip(b"=").decode()

    if not hmac.compare_digest(expected_sig, signature):
        raise HTTPException(status_code=401, detail="Invalid token")

    padding = "=" * (-len(payload_b64) % 4)
    payload_json = base64.urlsafe_b64decode(payload_b64 + padding).decode()
    payload = json.loads(payload_json)

    if payload.get("exp", 0) < time.time():
        raise HTTPException(status_code=401, detail="Token expired")

    return payload


def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security)):
    token = credentials.credentials
    payload = decode_access_token(token)
    username = payload.get("sub")
    if not username:
        raise HTTPException(status_code=401, detail="Invalid token")
    return username


class LoginRequest(BaseModel):
    username: str
    password: str


class BookingRequest(BaseModel):
    date: str
    customer_name: str
    vehicle_type: str
    address: str
    phone: str
    amount: float
    payment_status: str


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/login")
async def login(body: LoginRequest):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    cursor.execute("SELECT username, hashed_password FROM owner WHERE username = ?", (body.username,))
    row = cursor.fetchone()
    conn.close()

    if not row or not verify_password(body.password, row[1]):
        raise HTTPException(status_code=401, detail="Incorrect username or password")

    token = create_access_token({"sub": row[0]})
    return {"access_token": token, "token_type": "bearer"}


@app.post("/bookings")
async def create_booking(body: BookingRequest, current_user: str = Depends(get_current_user)):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    cursor.execute(
        "INSERT INTO bookings (date, customer_name, vehicle_type, address, phone, amount, payment_status) VALUES (?, ?, ?, ?, ?, ?, ?)",
        (body.date, body.customer_name, body.vehicle_type, body.address, body.phone, body.amount, body.payment_status),
    )
    conn.commit()
    booking_id = cursor.lastrowid
    conn.close()
    return {"id": booking_id, "status": "created"}


@app.get("/bookings")
async def list_bookings(current_user: str = Depends(get_current_user)):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    cursor.execute("SELECT id, date, customer_name, vehicle_type, address, phone, amount, payment_status FROM bookings ORDER BY date DESC")
    rows = cursor.fetchall()
    conn.close()

    bookings = [
        {
            "id": row[0],
            "date": row[1],
            "customer_name": row[2],
            "vehicle_type": row[3],
            "address": row[4],
            "phone": row[5],
            "amount": row[6],
            "payment_status": row[7],
        }
        for row in rows
    ]

    return {"bookings": bookings}


@app.put("/bookings/{booking_id}")
async def update_booking(booking_id: int, body: BookingRequest, current_user: str = Depends(get_current_user)):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    cursor.execute(
        "UPDATE bookings SET date = ?, customer_name = ?, vehicle_type = ?, address = ?, phone = ?, amount = ?, payment_status = ? WHERE id = ?",
        (body.date, body.customer_name, body.vehicle_type, body.address, body.phone, body.amount, body.payment_status, booking_id),
    )
    conn.commit()
    conn.close()
    return {"status": "updated"}


@app.delete("/bookings/{booking_id}")
async def delete_booking(booking_id: int, current_user: str = Depends(get_current_user)):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    cursor.execute("DELETE FROM bookings WHERE id = ?", (booking_id,))
    conn.commit()
    conn.close()
    return {"status": "deleted"}


@app.get("/dashboard")
async def dashboard(current_user: str = Depends(get_current_user)):
    conn = sqlite3.connect(DATABASE)
    cursor = conn.cursor()
    cursor.execute('SELECT SUM(amount) FROM bookings WHERE payment_status = "Paid"')
    total_paid = cursor.fetchone()[0] or 0
    cursor.execute('SELECT SUM(amount) FROM bookings WHERE payment_status = "Pending"')
    total_pending = cursor.fetchone()[0] or 0
    cursor.execute('SELECT COUNT(*) FROM bookings')
    total_bookings = cursor.fetchone()[0] or 0
    conn.close()
    return {"total_bookings": total_bookings, "total_paid": total_paid, "total_pending": total_pending}
