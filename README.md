# Slack-Flowise Proxy

A lightweight Express proxy that connects Slack's Events API to a Flowise chatflow.

## How It Works

```
User DMs Bot → Slack Events API → This Proxy → Flowise → Slack Reply
```

## Environment Variables

| Variable | Description |
|---|---|
| `FLOWISE_URL` | Your Flowise prediction URL |
| `SLACK_BOT_TOKEN` | Your Slack bot token (xoxb-...) |
| `PORT` | Server port (auto-set by Railway) |

## Deploy to Railway

1. Push this repo to GitHub
2. Go to https://railway.app → New Project → Deploy from GitHub
3. Add environment variables in Railway dashboard
4. Copy the Railway URL and paste into Slack Event Subscriptions

## Slack Setup

1. Go to https://api.slack.com/apps → your app
2. Enable Event Subscriptions
3. Set Request URL to: `https://your-railway-url.up.railway.app/slack`
4. Subscribe to bot events: `message.im`, `app_mention`
5. Reinstall app to workspace
