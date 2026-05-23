# Car Wash Management App

This repository contains a React + FastAPI application for managing car wash bookings.

## Project Structure

- `backend/` - FastAPI backend and SQLite database
- `frontend/` - React/Vite frontend app
- `vite.config.js` - Vite configuration

## Setup

### Backend

```powershell
cd C:\Users\velan\Downloads\Python\car-wash-app\backend
python -m venv venv
venv\Scripts\activate.bat
pip install -r requirements.txt
uvicorn api:app --reload
```

The backend will run on `http://127.0.0.1:8000`.

### Frontend

```powershell
cd C:\Users\velan\Downloads\Python\car-wash-app\frontend
npm install
npm run dev
```

Open the frontend app in your browser at the Vite URL shown in the terminal (usually `http://localhost:5173`).

## Login

Use the default owner credentials:

- username: `admin`
- password: `admin123`

## Functionality

- Add a booking with date, customer name, vehicle type, address, phone, amount, and payment status.
- View, edit, and delete bookings.
- Dashboard shows total bookings, total paid, and total pending amounts.
