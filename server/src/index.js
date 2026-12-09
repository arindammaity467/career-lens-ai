import { randomBytes, timingSafeEqual } from "node:crypto";
import { existsSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import express from "express";
import { rateLimit } from "express-rate-limit";
import mongoose from "mongoose";
import Analysis from "./models/Analysis.js";
import { analyzeResume } from "./analyzer.js";
import { generateInsights } from "./generator.js";

const app = express();
const port = Number(process.env.PORT) || 3001;
const host = process.env.HOST || "127.0.0.1";
const accessToken = process.env.API_ACCESS_TOKEN;
const memoryHistory = [];
const sessionCookie = "career-lens-session";
const distDirectory = resolve(dirname(fileURLToPath(import.meta.url)), "../../dist");
const analysisRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 5,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Please wait a few minutes before requesting another analysis." },
});
const serviceRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "The service is busy. Please try again later." },
});
const historyRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 120,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Please wait before refreshing analysis history." },
});
const staticAssetRateLimit = rateLimit({
  windowMs: 10 * 60 * 1000,
  limit: 600,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  message: { error: "Too many requests. Please try again later." },
});

if (!["127.0.0.1", "::1", "localhost"].includes(host) && !accessToken) {
  throw new Error("Set API_ACCESS_TOKEN before binding the API to a public interface.");
}

app.use(express.json({ limit: "100kb" }));

function requireAccessToken(request, response, next) {
  if (!accessToken) return next();
  const authorization = request.get("authorization") || "";
  const separator = authorization.indexOf(" ");
  const supplied = separator > 0 && authorization.slice(0, separator).toLowerCase() === "bearer"
    ? authorization.slice(separator + 1)
    : "";
  const expectedBuffer = Buffer.from(accessToken);
  const suppliedBuffer = Buffer.from(supplied);
  if (expectedBuffer.length !== suppliedBuffer.length || !timingSafeEqual(expectedBuffer, suppliedBuffer)) {
    response.set("WWW-Authenticate", "Bearer");
    return response.status(401).json({ error: "A valid workspace access token is required." });
  }
  return next();
}

function getSessionId(request, response) {
  const existing = request.headers.cookie
    ?.split(";")
    .map((cookie) => cookie.trim())
    .find((cookie) => cookie.startsWith(`${sessionCookie}=`))
    ?.slice(sessionCookie.length + 1);
  if (existing && /^[A-Za-z0-9_-]{40,50}$/.test(existing)) return existing;

  const sessionId = randomBytes(32).toString("base64url");
  const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
  response.append(
    "Set-Cookie",
    `${sessionCookie}=${sessionId}; HttpOnly; SameSite=Strict; Path=/; Max-Age=31536000${secure}`,
  );
  return sessionId;
}

app.get("/api/health", (_request, response) => {
  response.json({
    status: "ok",
    database: mongoose.connection.readyState === 1 ? "connected" : "memory",
    aiProvider: process.env.OPENAI_API_KEY ? "openai" : "local",
    authRequired: Boolean(accessToken),
  });
});

app.post("/api/analyze", requireAccessToken, serviceRateLimit, analysisRateLimit, async (request, response) => {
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
  const ownerId = getSessionId(request, response);

  const result = await generateInsights(analyzeResume({ resumeText, jobDescription }));
  const entry = {
    ownerId,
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
    return response.status(201).json({
      id: entry.id,
      candidateName: entry.candidateName,
      result: entry.result,
      createdAt: entry.createdAt,
    });
  } catch {
    return response.status(500).json({ error: "The analysis could not be saved." });
  }
});

app.get("/api/analyses", requireAccessToken, historyRateLimit, async (_request, response) => {
  try {
    const ownerId = getSessionId(_request, response);
    const entries = mongoose.connection.readyState === 1
      ? await Analysis.find({ ownerId }).sort({ createdAt: -1 }).limit(20).select("candidateName result createdAt").lean()
      : memoryHistory.filter((entry) => entry.ownerId === ownerId);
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

if (existsSync(distDirectory)) {
  app.use(staticAssetRateLimit);
  app.use(express.static(distDirectory));
  app.use((request, response, next) => {
    if (request.method !== "GET" || request.path.startsWith("/api/")) return next();
    response.sendFile(resolve(distDirectory, "index.html"), (error) => {
      if (error) next();
    });
  });
}

if (process.env.MONGO_URI) {
  mongoose.connect(process.env.MONGO_URI).catch((error) => {
    console.error("MongoDB connection failed:", error.message);
    process.exitCode = 1;
  });
}

app.listen(port, host, () => {
  console.log(`Career Lens API listening on http://${host}:${port}`);
});
