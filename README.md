# Career Lens AI

An evidence-based resume and job description intelligence platform built with React, Express, Node.js, and MongoDB. Career Lens compares the skills and statements in a resume with a role, retrieves the closest resume passages for each requirement, and produces a fit snapshot with strengths, gaps, and practical next steps.

## Run locally

1. Install Node.js 22.12 or newer and MongoDB (MongoDB is optional for local, in-memory use).
2. Install dependencies with `npm install`.
3. Copy `.env.example` to `.env` and set `MONGO_URI` to your MongoDB connection string to persist analyses. Without it, the API keeps the latest 20 analyses in memory.
4. Start the API with `npm run server`.
5. In another terminal, start the React app with `npm run dev`, then open the URL printed by Vite.

The API is available at `http://localhost:3001` by default; set `HOST=0.0.0.0` when deploying behind an appropriately secured platform. Vite proxies `/api` requests to it. Run `npm run build` for a production client bundle and `npm test` for analyzer tests.

## Analysis and privacy

Analysis first uses local skill detection and text retrieval to match job requirements with resume evidence. With `OPENAI_API_KEY` configured, only the retrieved resume excerpts and skill-match results are sent to OpenAI to generate a grounded summary and recommendations; the full documents are not sent to the model. Without the key, locally generated feedback is used and no external AI provider receives document text. A configured MongoDB stores submitted documents and generated analysis; the in-memory mode retains analysis results only until the API process stops. The fit score is an informational match indicator, not a hiring recommendation.
