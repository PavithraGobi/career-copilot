# CareerCopilot

CareerCopilot helps students see where they fit, what skills to learn next, and how to prepare with confidence.

**Live demo:** https://career-copilot-five-lyart.vercel.app/

Students choose a target role, rate their skills, and get a readiness score, best-fit role cards, a skill-gap view, and a personalized 12-week roadmap.

## Features

- Email and Google sign-in
- Five target roles, including Full-Stack Developer and AI/ML Integration Engineer
- Readiness score and skill-gap analysis
- Best-fit role cards with “learn next” guidance
- Gemini-powered 12-week roadmap with progress tracking
- Resume PDF upload and job-description match
- GitHub skill evidence from public repositories
- Company eligibility check using CGPA, backlogs, batch, and skills
- Mock interview practice
- Simple-words explanations and a “How it works” guide
- Campus cohort page (sample data is clearly labelled)

Eligibility results use positive wording such as “Eligible” or “Innum idhu venum” instead of rejection-focused language. Sample company criteria are clearly labelled as sample data; students can also paste a job description to check its criteria.

## Screenshots

![Readiness report](docs/screenshots/readiness-report.png)

![Skill gap](docs/screenshots/skill-gap.png)

![Eligibility check](docs/screenshots/eligibility.png)

![Mock interview](docs/screenshots/mock-interview.png)

## Tech stack

### Frontend
- Next.js 14.2.35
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
- Google Gemini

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

The application is deployed on Vercel (frontend) and Render (backend) and works end to end. Campus real-data integration is in progress.

## Future work

- Add a short demo video
- Expand automated tests and CI
- Replace campus sample data with real cohort data
- Select and add a license
