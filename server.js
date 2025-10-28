// voice_agent_server.js
import https from "https";
import * as dotenv from "dotenv";
import express from "express";
import cors from "cors";
import path from "path";
import { fileURLToPath } from "url";
import { WebSocketServer } from "ws";
import http from "http";

dotenv.config();

const {
  ULTRAVOX_API_KEY,
  ULTRAVOX_AGENT_ID,
} = process.env;

// Create Express app
const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const PORT = process.env.PORT || 3002;

// Get __dirname equivalent in ES module
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Middleware
app.use(cors());
app.use(express.json());

// Serve static files from agent-ui build
app.use(express.static(path.join(__dirname, "agent-ui", "out")));

// Updated function to create a call that can be joined by the client SDK
function createCallForExistingAgent() {
  return new Promise((resolve, reject) => {
    const req = https.request(
      `https://api.ultravox.ai/api/agents/${ULTRAVOX_AGENT_ID}/calls`,
      {
        method: "POST",
        headers: {
          "X-API-Key": ULTRAVOX_API_KEY,
          "Content-Type": "application/json",
        },
      },
      (res) => {
        let buf = "";
        res.on("data", (d) => (buf += d));
        res.on("end", () => {
          if (res.statusCode && res.statusCode < 300) {
            return resolve(JSON.parse(buf));
          }
          reject(new Error(`Ultravox ${res.statusCode}: ${buf}`));
        });
      }
    );

    req.on("error", reject);

    req.write(
      JSON.stringify({
        // For client SDK usage, we don't specify a medium
        // The client SDK will handle the connection
        firstSpeakerSettings: { user: {} },
      })
    );
    req.end();
  });
}

// API endpoint to initiate call
app.post("/api/initiate-call", async (req, res) => {
  try {
    console.log("📞 Requesting Ultravox call for existing agent...");
    const result = await createCallForExistingAgent();
    console.log("✅ Call created:", result);

    res.json({ success: true, ...result });
  } catch (error) {
    console.error("❌ Error:", error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// Serve the frontend app
app.get("*", (req, res) => {
  res.sendFile(path.join(__dirname, "agent-ui", "out", "index.html"));
});

// Start the server
server.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📱 Access the app at http://localhost:${PORT}`);
});

export { app, server, wss };