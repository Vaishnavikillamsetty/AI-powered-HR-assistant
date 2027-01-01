updated by Harshitha

## Hosting on Render

`render.yaml` runs the website and the API on one free Render server.

1. In the Render dashboard, choose **New > Blueprint** and connect this repository.
2. Enter a new `GEMINI_API_KEY` when asked. `SESSION_SECRET` is created for you.
3. Click **Deploy Blueprint**, then open `/api/health` on the new address. It should show `ok`.

The free server sleeps after 15 idle minutes and loses saved chats when it restarts. `render.yaml` explains how to add a disk.
