# Jewellery Sales Automation

[![Node.js](https://img.shields.io/badge/Node.js-ES_Modules-339933?logo=nodedotjs&logoColor=white)](https://nodejs.org/)
[![LangGraph.js](https://img.shields.io/badge/Orchestration-LangGraph.js-1C3C3C)](https://docs.langchain.com/oss/javascript/langgraph/overview)
[![Google Gemini](https://img.shields.io/badge/LLM-Google_Gemini-8E75B2?logo=googlegemini&logoColor=white)](https://ai.google.dev/)
[![MongoDB Atlas](https://img.shields.io/badge/Database-MongoDB_Atlas-47A248?logo=mongodb&logoColor=white)](https://www.mongodb.com/atlas)
[![Redis and BullMQ](https://img.shields.io/badge/Queue-Redis%20%2B%20BullMQ-DC382D?logo=redis&logoColor=white)](https://docs.bullmq.io/)
[![Telegram and grammY](https://img.shields.io/badge/Channel-Telegram%20%2B%20grammY-26A5E4?logo=telegram&logoColor=white)](https://grammy.dev/)
[![PDFKit](https://img.shields.io/badge/PDF-PDFKit-red)](https://pdfkit.org/)

## Overview

The **Multi-Agent Jewellery Enquiry-to-Sale Automation System** turns a customer's jewellery enquiry into product recommendations, an illustrative quotation, and a timely follow-up. Customers interact through Telegram; LangGraph routes work between focused agents, MongoDB stores each enquiry and conversation, and BullMQ schedules follow-up jobs.

AI is used where language understanding and recommendations benefit from it. Catalogue lookup and quotation arithmetic remain deterministic: recommendations are selected only from real entries in `src/data/catalogue.json`, and prices are computed by `src/tools/pricing.tool.js` from configured sample rates. This separation helps prevent invented products or prices; generated estimates are explicitly illustrative, not official invoices.

## Architecture & Flow

```mermaid
graph TD
    Customer[Telegram Customer] --> Handlers[grammY Handlers]
    Handlers --> Session[(MongoDB Enquiry / Session)]
    Handlers --> Router[LangGraph Router]

    Router --> Agent1[Agent 1: Understanding]
    Agent1 --> Agent2[Agent 2: Research]
    CatalogueTool[Deterministic catalogue tool] --> Catalogue[catalogue.json]
    Agent2 --> CatalogueTool
    Agent2 --> Select[Customer selects a recommended design]
    Select --> Router
    Router --> Agent3[Agent 3: Sales]
    Agent3 --> PricingTool[pricing.tool.js: deterministic pricing]
    Agent3 --> PDF[PDFKit: quotation PDF]
    Agent3 --> DelayedJob[BullMQ: delayed 24h job]

    Router --> Agent4[Agent 4: Relationship]
    Agent4 --> Cancel[Cancel pending BullMQ job]
    Agent4 --> Status[Update enquiry status]
    Status --> Session
    Cancel --> DelayedJob

    DelayedJob --> Worker[BullMQ Worker]
    Worker --> Idempotency[Idempotency check: status is QUOTATION_SENT]
    Idempotency --> Gemini[Gemini follow-up text]
    Gemini --> Telegram[Send message via Telegram]
    Telegram --> Customer
```

The worker checks the enquiry's persisted status before sending a reminder. If the customer has already responded or changed the quotation status, the follow-up is skipped.

## Live Architecture Visualizer

With the service running, open [http://localhost:3000/visualizer](http://localhost:3000/visualizer) to see workflow events streamed over Server-Sent Events (SSE). The visualizer highlights active and completed nodes and edges and shows an execution trace as Telegram messages move through the system.

## Project Structure

```text
src/
├── agents/
│   ├── relationship.agent.js
│   ├── research.agent.js
│   ├── sales.agent.js
│   └── understanding.agent.js
├── config/
│   ├── db.js
│   ├── env.js
│   ├── pricing.config.js
│   └── redis.js
├── data/
│   └── catalogue.json
├── graph/
│   ├── edges.js
│   ├── nodes.js
│   ├── state.js
│   └── workflow.js
├── jobs/
│   ├── followup.queue.js
│   └── followup.worker.js
├── models/
│   └── Enquiry.js
├── public/
│   └── visualizer/
│       ├── app.js
│       ├── index.html
│       └── styles.css
├── queues/
├── services/
│   ├── enquiry.service.js
│   ├── gemini.service.js
│   └── pdf.service.js
├── telegram/
│   ├── bot.js
│   ├── handlers.js
│   └── keyboards.js
├── tools/
│   ├── catalogue.tool.js
│   └── pricing.tool.js
├── utils/
│   ├── deduplicator.js
│   ├── flowEmitter.js
│   ├── inspect-enquiries.js
│   ├── logger.js
│   ├── test-phase1.js
│   ├── test-phase2.js
│   ├── test-phase4.js
│   ├── test-phase5.js
│   ├── test-phase6.js
│   ├── test-phase8.js
│   └── test-phase10.js
├── index.js
└── server.js
```

The `queues/` directory currently contains no files.

## Tech Stack

| Layer | Technology | Purpose |
|---|---|---|
| Runtime | Node.js, ES Modules | JavaScript runtime and native `import`/`export` modules |
| Workflow orchestration | LangGraph.js | Routes enquiry, product selection, and status-update actions to graph nodes |
| Language model | Google Gemini (`@google/genai`) | Extracts customer requirements, ranks verified catalogue candidates, and writes follow-up text |
| Customer channel | Telegram, grammY | Receives text/callbacks and sends product options, quotation PDFs, and follow-ups |
| Persistence | MongoDB Atlas, Mongoose | Stores enquiries, requirements, product selections, quotation details, status, and conversation history |
| Delayed jobs | Redis, BullMQ, ioredis | Schedules and processes quotation follow-up jobs |
| Product data | JSON catalogue and deterministic JavaScript tools | Searches real product records and calculates illustrative prices |
| Quotation documents | PDFKit | Creates itemized quotation PDFs |
| HTTP and visualization | Express, Server-Sent Events | Serves the visualizer, workflow events, and health endpoint |
| Validation | Zod | Validates environment configuration and structured agent output |

## Prerequisites & Setup (Windows PowerShell)

You will need Node.js (use a current LTS release), npm, Docker Desktop, a MongoDB Atlas connection, a Telegram bot token, and a Google Gemini API key.

1. **Clone the repository and install dependencies.** Enter the clone URL for your GitHub repository when prompted.

   ```powershell
   $repoUrl = Read-Host "Repository clone URL"
   git clone $repoUrl
   Set-Location .\jewellery-sales-automation
   npm install
   ```

2. **Start Redis with a no-eviction policy.** BullMQ needs Redis available on `127.0.0.1:6379` with no password for this local setup.

   ```powershell
   docker run --name jewellery-redis -p 6379:6379 -d redis:7-alpine redis-server --maxmemory-policy noeviction
   ```

   To start the same container again after a restart, run `docker start jewellery-redis`.

3. **Configure environment variables.** Copy the safe template and edit `.env` with your own credentials. Never commit or share the populated `.env` file.

   ```powershell
   Copy-Item .env.example .env
   notepad .env
   ```

   Set `TELEGRAM_BOT_TOKEN`, `GEMINI_API_KEY`, and `MONGODB_URI` to valid values. For MongoDB Atlas, ensure your database user and network access settings permit this machine to connect. `.env.example` contains placeholders only.

4. **Start the application.**

   ```powershell
   npm start
   ```

   On startup, the app connects to MongoDB, starts the Express server, Telegram polling, and the BullMQ worker. Verify the HTTP health endpoint at [http://localhost:3000/health](http://localhost:3000/health); the service reports `ok` when MongoDB is connected.

## Environment Variables

Values below match the Zod schema in `src/config/env.js`. Defaults apply when a variable is omitted; the three required credentials have no defaults.

| Variable | Required | Default | Description |
|---|---:|---|---|
| `NODE_ENV` | No | `development` | Runtime mode: `development`, `production`, or `test`. |
| `PORT` | No | `3000` | HTTP port for health and visualizer endpoints. |
| `TELEGRAM_BOT_TOKEN` | Yes | — | Telegram bot token issued by BotFather. |
| `GEMINI_API_KEY` | Yes | — | API key used by the Google Gemini client. |
| `GEMINI_MODEL` | No | `gemini-2.5-flash` | Gemini model name used for generation. |
| `MONGODB_URI` | Yes | — | MongoDB connection URI; typically your Atlas connection string. |
| `REDIS_HOST` | No | `127.0.0.1` | Redis host for BullMQ and Redis connections. |
| `REDIS_PORT` | No | `6379` | Redis port. |
| `REDIS_PASSWORD` | No | Empty string | Optional Redis password. |
| `REDIS_TLS` | No | `false` | Set to the exact string `true` to enable Redis TLS. |
| `FOLLOWUP_DELAY_MS` | No | `86400000` | Delayed follow-up interval in milliseconds (24 hours by default). |

## Available Scripts & Verification

| Command | What it does |
|---|---|
| `npm start` | Starts the application with `node src/index.js`. |
| `npm run dev` | Starts `src/index.js` with Node's watch mode. |
| `npm run inspect:db` | Connects to MongoDB and prints up to five recently updated enquiries. |
| `npm run test:phase1` | Runs the phase 1 configuration check. |
| `npm run test:phase2` | Checks Redis and MongoDB connectivity and the enquiry model. |
| `npm run test:phase4` | Checks catalogue loading, search, and product lookup. |
| `npm run test:phase5` | Runs the phase 5 verification script. |
| `npm run test:phase6` | Runs the phase 6 verification script. |
| `npm run test:phase8` | Runs the phase 8 verification script. |
| `npm run test:phase10` | Exercises delayed follow-up scheduling, worker processing, and cancellation. |

The repository currently defines phase scripts for phases **1, 2, 4, 5, 6, 8, and 10**; scripts for phases 3, 7, and 9 are not present. The generic `npm test` script is still the default placeholder and exits with an error; use the phase-specific commands above. Tests that connect to external services require the relevant `.env` configuration and running Redis/MongoDB services.

## Production Readiness & Real-World Adaptation

The LangGraph agents operate on normalized enquiry state rather than Telegram message objects. An integration can replace the current Telegram/grammY transport with WhatsApp Cloud API webhooks, WebSockets for live web chat, or a showroom CRM dashboard while keeping the agent implementations unchanged. The new adapter and orchestration boundary must map the channel's customer identifiers and actions into the workflow state, then deliver workflow responses and queued follow-ups through that channel's outbound API. Production use should also replace the demonstration catalogue and sample pricing configuration with maintained business data and validated pricing rules.

## License & Author

This project is released under the [MIT License](./LICENSE).

**Author:** [Vasanth6116](https://github.com/Vasanth6116)
