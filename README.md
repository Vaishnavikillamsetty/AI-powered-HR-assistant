# AI-Powered HR Assistant

A chat assistant that answers new employees' questions about leave, attendance, benefits and onboarding, using company policy text.

![React](https://img.shields.io/badge/React-20232A?style=flat&logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat&logo=typescript&logoColor=white)
![Node.js](https://img.shields.io/badge/Node.js-5FA04E?style=flat&logo=nodedotjs&logoColor=white)
![Express](https://img.shields.io/badge/Express-000000?style=flat&logo=express&logoColor=white)
![SQLite](https://img.shields.io/badge/SQLite-003B57?style=flat&logo=sqlite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind%20CSS-06B6D4?style=flat&logo=tailwindcss&logoColor=white)
![Gemini API](https://img.shields.io/badge/Gemini%20API-4285F4?style=flat&logo=googlegemini&logoColor=white)

**Live page:** https://ai-powered-hr-assistant.vercel.app
Sign in with one of the sample people on the page. The server is on a free plan and sleeps when nobody uses it, so the first sign-in can take about a minute. Saved chats are cleared when it sleeps.

## How it works

```mermaid
flowchart LR
    E["Employee"] --> UI["React chat"]
    UI -- "question + login token" --> API["Express server"]
    API -- "find matching policies" --> P["Policy texts"]
    P --> API
    API -- "question + policy text, if a key is set" --> G["Gemini"]
    G -- "answer" --> API
    API -- "save chat" --> DB[("SQLite")]
    API --> UI
```

The server looks up matching policies first and gives that text to Gemini, so answers are based on the policies. The API key stays on the server. Without a key, or when Gemini does not respond, the app shows the matching policy text itself, so it always answers.

## Features

- Sign-in with a work email and employee ID
- Answers based on a small policy knowledge base, with the policies used shown under each answer
- Works without an AI key
- A 3D cube that turns to the topic you point at
- At most 20 wrong sign-ins per visitor every 15 minutes
- Employees can ask about their own salary and joining date
- Saved chats that only their owner can open

The company, employees and policies are sample data.

## Run it locally

You need [Node.js](https://nodejs.org/) (tested with version 22). A Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey) is optional.

```bash
git clone https://github.com/Vaishnavikillamsetty/AI-powered-HR-assistant.git
cd AI-powered-HR-assistant
npm install
cp .env.example .env
```

For AI-written answers, add your key to `.env` as `GEMINI_API_KEY`. Then start the app:

```bash
npm run dev
```

Open http://localhost:3000 and sign in as the sample employee `john.doe@vcube.com` with ID `VC-1001`.

## Settings

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Optional. Turns on AI-written answers |
| `SESSION_SECRET` | Signs login tokens. Set a long random value when hosting |
| `GEMINI_MODEL` | Optional. Default: `gemini-flash-latest` |
| `DATABASE_PATH` | Optional. Where the SQLite file is stored |
| `PORT` | Optional. Default: `3000` |

## Hosting on Render

`render.yaml` runs the website and the API on one free Render server.

1. In the Render dashboard, choose **New > Blueprint** and connect this repository.
2. Enter a new `GEMINI_API_KEY` when asked, or leave it empty. `SESSION_SECRET` is created for you.
3. Click **Deploy Blueprint**, then open `/api/health` on the new address. It should show `ok`.
4. Put that address in `vercel.json`, so the Vercel page sends its `/api` calls there.

The free server sleeps after 15 idle minutes and loses saved chats when it restarts. `render.yaml` explains how to add a disk.

## Current limits

Sign-in checks only an email and ID, without a password, so use it with sample data only.

## Credits

Built by [Vaishnavi Killamsetty](https://github.com/Vaishnavikillamsetty). Updated by Harshitha.
