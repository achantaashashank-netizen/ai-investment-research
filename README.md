# AI-Powered Investment Research Assistant

A full-stack multi-agent financial analysis system powered by Claude AI. Ask any stock market question — get either a quick conversational answer or a full deep-analysis report from 5 specialized AI agents working in parallel.

## Features

- **5 Specialized AI Agents** — News, Financial, Technical, Sentiment, and Portfolio agents collaborate via a coordinator
- **Smart Routing** — Detects your intent automatically: quick Q&A (chat with live data) or deep analysis (full 5-agent pipeline)
- **Real-Time Streaming** — Watch agents work live via Server-Sent Events (SSE)
- **Stock Comparison** — Analyze two stocks side-by-side (e.g. "Compare Apple vs Microsoft")
- **Live Data** — Prices, fundamentals, technicals, and news via yfinance
- **Report History** — All analyses stored in PostgreSQL

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | FastAPI (Python 3.12) |
| AI | Claude claude-sonnet-4-6 via Anthropic SDK + LangChain |
| Data | yfinance, ta (technical indicators) |
| Frontend | React 18 + TypeScript + TailwindCSS + Vite |
| Database | PostgreSQL 15 |
| Deployment | Docker Compose |

## Architecture

```
User Query
    │
    ▼
Smart Router (detects intent)
    │
    ├── Quick Q&A ──► Chat Agent (Claude + live tools)
    │
    └── Deep Analysis
            │
            ▼
        Coordinator
            │
    ┌───────┼───────┐
    ▼       ▼       ▼   (parallel)
  News  Financial Technical
    └───────┼───────┘
            ▼
        Sentiment
            ▼
        Portfolio  ──► Final Report
```

## Getting Started

### Prerequisites
- Docker & Docker Compose
- Anthropic API key

### Setup

1. Clone the repo:
```bash
git clone https://github.com/YOUR_USERNAME/stock-predictor.git
cd stock-predictor
```

2. Create `.env` in the project root:
```
ANTHROPIC_API_KEY=your_key_here
```

3. Start everything:
```bash
docker compose up --build
```

4. Open [http://localhost:3000](http://localhost:3000)

## Usage Examples

| Query | Mode | What happens |
|---|---|---|
| "Should I buy NVDA?" | Deep Analysis | 5 agents run, full report with BUY/SELL/HOLD |
| "Compare Apple vs Microsoft" | Deep Analysis | Side-by-side comparison with winner highlights |
| "What is P/E ratio?" | Quick Q&A | Instant explanation |
| "What's Tesla's current RSI?" | Quick Q&A | Fetches live technical data |
| "Latest news for Amazon" | Quick Q&A | Pulls recent headlines |

## Disclaimer

This tool is for educational and research purposes only. It is not financial advice. Always do your own research before making investment decisions.
