# CareerCopilot

CareerCopilot is a full-stack web application that helps students understand skill gaps for a target role and generate a structured learning roadmap.

Students rate their current skills, choose a target role, and receive a gap analysis with an 8–24 week roadmap, progress/catch-up support, evidence tracking, and PDF export.

## Features

- Skill assessment form
- Target-role gap dashboard
- Personalized roadmap timeline
- Catch-up planning when progress falls behind
- Evidence panel for completed work
- PDF export
- Campus-focused page

## Tech stack

### Frontend
- Next.js 14
- React 18
- TypeScript
- Tailwind CSS
- Recharts
- jsPDF and html2canvas

### Backend
- FastAPI
- SQLAlchemy with asyncpg
- Supabase/Postgres
- Pydantic
- Google Gemini integration

## Project structure

```txt
.
├── frontend/   # Next.js application
└── backend/    # FastAPI application
```

## Run locally

### Backend

```bash
cd backend
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
uvicorn main:app --reload --port 8000
```

On Windows, activate the virtual environment with `venv\Scripts\activate`.

Configure the required environment variables using `backend/.env.example` as a reference. Never commit real `.env` files or secrets.

### Frontend

```bash
cd frontend
npm install
npm run dev
```

Open the local Next.js URL shown in the terminal.

## Status

This project is under active development. Deployment, final backend-route verification, and production hardening are still in progress.

## Future work

- Add screenshots and a short demo video
- Deploy frontend and backend
- Add automated tests and CI
- Select and add a license
