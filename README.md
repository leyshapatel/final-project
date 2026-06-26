# Final Project

Local MVP of the Adaptive AI Simulation Tutor.

## Current Features

- diagnostic question generation
- answer grading with a local tutor engine
- weak/strong concept detection
- targeted lessons
- Anki-style revision dates
- memory dashboard
- notes-to-flashcards
- Newton's second law simulation
- local whiteboard workspace

This version is intentionally local-first and does not require an API key yet.
The tutor logic is rule-based so the product can run immediately on this machine.

## Run

```powershell
.\.venv\Scripts\python.exe -m uvicorn server:app --host 127.0.0.1 --port 8790
```

Then open:

```text
http://127.0.0.1:8790
```

## First Test Topic

```text
Subject: Physics
Topic: Newton's Laws
Level: Beginner
```
