# FoundIt! — AI-Powered Applicant Tracking & Resume Match Platform

**Live Demo:** [foundit-coral.vercel.app](https://foundit-coral.vercel.app/)

FoundIt! is a full-stack applicant tracking system (ATS) and AI resume matching platform designed to streamline recruiter pipelines and give candidates instant, actionable skill-gap feedback.

## Key Features
- **AI Resume Scoring & Skill Extraction:** Parses uploaded PDF resumes or raw resume text against job descriptions to generate a structured match score, matched skills, missing skills, candidate summary, and tailored interview questions.
- **Role-Based Recruiter Workspace:** Authenticated recruiter dashboard powered by Firebase Authentication for posting jobs, filtering applicants by match score or skill, and managing hiring stages (`Applied`, `Shortlisted`, `Interview`, `Hired`, `Rejected`).
- **Real-Time Candidate Pipeline & Messaging:** Instant status synchronization in Firebase Firestore with built-in candidate-recruiter messaging threads and direct Gmail compose integration.
- **Kinetic Dark-Mode Interface:** Built with a high-contrast Void Black (`#050507`), Cerulean Blue, and Neon Rose design system.

## Tech Stack
- **Frontend:** React, TypeScript, Tailwind CSS, Vite
- **Backend & Database:** Firebase Authentication, Cloud Firestore
- **AI Analysis:** Structured JSON Schema Resume Evaluation SDK
- **Deployment:** Vercel (CI/CD synced with GitHub)

## Architecture Overview
1. **Ingestion:** Candidates submit PDF resumes (encoded client-side via `FileReader`) or plain text alongside target job requirements.
2. **Structured Evaluation:** The AI pipeline evaluates experience alignment and skill overlap against a strict JSON schema so scores and skill badges render deterministically.
3. **Persistence & State Sync:** Application records, stage transitions, and message threads persist in Cloud Firestore with real-time updates across Recruiter and Candidate views.
