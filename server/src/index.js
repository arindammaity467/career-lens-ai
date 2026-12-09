import express from "express";
import mongoose from "mongoose";
import Analysis from "./models/Analysis.js";
import { analyzeResume } from "./analyzer.js";
import { generateInsights } from "./generator.js";

const app = express();
const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST || "127.0.0.1";
const memoryHistory = [];

app.use(express.json({ limit: "100kb" }));

app.get("/api/health", (_request, response) => {
  response.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "memory",
    aiProvider: process.env.OPENAI_API_KEY ? "openai" : "local",
  });
});

app.post("/api/analyze", async (request, response) => {
  const { candidateName = "", resumeText, jobDescription } = request.body || {};
  if (typeof resumeText !== "string" || typeof jobDescription !== "string") {
    return response.status(400).json({ error: "Resume and job description text are required." });
  }
  if (resumeText.trim().length < 40 || jobDescription.trim().length < 40) {
    return response.status(400).json({ error: "Each document must contain at least 40 characters." });
  }
  if (resumeText.length > 50000 || jobDescription.length > 30000) {
    return response.status(413).json({ error: "Resume or job description exceeds the supported size." });
  }

  const result = await generateInsights(analyzeResume({ resumeText, jobDescription }));
  const entry = {
    candidateName: String(candidateName).trim().slice(0, 120),
    result,
    createdAt: new Date().toISOString(),
  };
  try {
    if (mongoose.connection.readyState === 1) {
      const saved = await Analysis.create({ ...entry, resumeText, jobDescription });
      entry.id = saved.id;
      entry.createdAt = saved.createdAt.toISOString();
    } else {
      entry.id = `${Date.now()}-${Math.random().toString(36).slice(2)}`;
      memoryHistory.unshift(entry);
      memoryHistory.splice(20);
    }
    return response.status(201).json(entry);
  } catch {
    return response.status(500).json({ error: "The analysis could not be saved." });
  }
});

app.get("/api/analyses", async (_request, response) => {
  try {
    const entries = mongoose.connection.readyState === 1
      ? await Analysis.find().sort({ createdAt: -1 }).limit(20).select("candidateName result createdAt").lean()
      : memoryHistory;
    response.json(entries.map((entry) => ({
      id: entry.id || entry._id?.toString(),
      candidateName: entry.candidateName,
      result: entry.result,
      createdAt: entry.createdAt,
    })));
  } catch {
    response.status(500).json({ error: "Analysis history is unavailable." });
  }
});

if (process.env.MONGO_URI) {
  mongoose.connect(process.env.MONGO_URI).catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    process.exitCode = 1;
  });
}

app.listen(port, host, () => {
  console.log(`Career Lens API listening on http://${host}:${port}`);
});
