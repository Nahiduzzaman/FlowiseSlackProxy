const express = require('express');
const app = express();

// Enable CORS for all origins
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE, OPTIONS');
  res.header('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  
  // Handle preflight requests
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  
  next();
});

app.use(express.json());

const FLOWISE_URL = process.env.FLOWISE_URL; // e.g. https://your-flowise.com/api/v1/prediction/<chatflow-id>
const SLACK_BOT_TOKEN = process.env.SLACK_BOT_TOKEN; // xoxb-...
const PORT = process.env.PORT || 3000;

// Track processed event IDs to avoid duplicate replies
const processedEvents = new Set();

app.post('/slack', async (req, res) => {
  const body = req.body;

  // Step 1: Handle Slack URL verification challenge
  if (body.type === 'url_verification') {
    console.log('✅ Slack verification challenge received');
    return res.json({ challenge: body.challenge });
  }

  // Step 2: Acknowledge Slack immediately (Slack requires response within 3 seconds)
  res.sendStatus(200);

  // Step 3: Process the message event
  const event = body.event;
  if (!event) return;

  // Only handle actual messages (ignore bot messages, edits, etc.)
  if (event.type !== 'message' && event.type !== 'app_mention') return;
  if (event.bot_id) return; // Ignore messages from bots (bot_id present)
  if (event.app_id) return; // Ignore messages from apps (our own replies)
  if (event.subtype === 'bot_message') return; // Ignore bot_message subtype
  if (event.subtype) return; // Ignore edited/deleted messages

  // Deduplicate events
  const eventId = body.event_id;
  if (processedEvents.has(eventId)) return;
  processedEvents.add(eventId);
  setTimeout(() => processedEvents.delete(eventId), 60000); // Cleanup after 1 min

  const userMessage = event.text?.replace(/<@[A-Z0-9]+>/g, '').trim(); // Remove @mentions
  const channelId = event.channel;

  if (!userMessage || !channelId) return;

  console.log(`📨 Message from channel ${channelId}: ${userMessage}`);

  try {
    // Step 4: Send message to Flowise
    const flowiseRes = await fetch(FLOWISE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: userMessage }),
    });

    const flowiseData = await flowiseRes.json();
    const botReply = flowiseData.text || flowiseData.answer || JSON.stringify(flowiseData);

    console.log(`🤖 Flowise reply: ${botReply}`);

    // Step 5: Send reply back to Slack
    await fetch('https://slack.com/api/chat.postMessage', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SLACK_BOT_TOKEN}`,
      },
      body: JSON.stringify({
        channel: channelId,
        text: botReply,
      }),
    });

    console.log(`✅ Reply sent to Slack channel ${channelId}`);
  } catch (err) {
    console.error('❌ Error:', err.message);
  }
});

// VAPI Flowise endpoint
app.post('/ask-flowise', async (req, res) => {
  try {
    // 1. Extract toolCallId and the question argument from VAPI's request
    const toolCall = req.body.message?.toolCallList?.[0];
    const toolCallId = toolCall?.id;
    const question = toolCall?.function?.arguments?.question || '';

    console.log(`📞 VAPI request - toolCallId: ${toolCallId}, question: ${question}`);

    if (!question) {
      return res.json({
        results: [
          {
            toolCallId: toolCallId,
            result: 'No question provided'
          }
        ]
      });
    }

    // 2. Call Flowise
    const flowiseRes = await fetch(FLOWISE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question })
    });

    const data = await flowiseRes.json();
    const answer = data.text || data.answer || data.output || '';

    console.log(`🤖 Flowise response: ${answer}`);

    // 3. Return in VAPI's required format
    res.json({
      results: [
        {
          toolCallId: toolCallId,
          result: answer
        }
      ]
    });
  } catch (err) {
    console.error('❌ VAPI endpoint error:', err.message);
    res.status(500).json({
      results: [
        {
          toolCallId: req.body.message?.toolCallList?.[0]?.id,
          result: 'An error occurred processing your request'
        }
      ]
    });
  }
});

// Health check
app.get('/', (req, res) => {
  res.json({ status: 'Slack-Flowise Proxy is running 🚀' });
});

app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
});
