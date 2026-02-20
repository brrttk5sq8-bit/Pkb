import type { Express } from "express";
import { type Server } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { randomBytes } from "crypto";
import { log } from "./index";

interface Session {
  code: string;
  pcSocket: WebSocket;
  phoneSocket: WebSocket | null;
  text: string;
  createdAt: number;
}

const sessions = new Map<string, Session>();

function generateCode(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code = "";
  const bytes = randomBytes(6);
  for (let i = 0; i < 6; i++) {
    code += chars[bytes[i] % chars.length];
  }
  return code;
}

function cleanupSessions() {
  const now = Date.now();
  const maxAge = 24 * 60 * 60 * 1000;
  for (const [code, session] of sessions) {
    if (now - session.createdAt > maxAge) {
      sessions.delete(code);
    }
  }
}

setInterval(cleanupSessions, 60 * 60 * 1000);

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {
  const wss = new WebSocketServer({ server: httpServer, path: "/ws" });

  wss.on("connection", (ws) => {
    let currentSession: Session | null = null;
    let role: "pc" | "phone" | null = null;

    ws.on("message", (raw) => {
      try {
        const data = JSON.parse(raw.toString());

        if (data.type === "create_session") {
          if (data.code && sessions.has(data.code)) {
            const existing = sessions.get(data.code)!;
            existing.pcSocket = ws;
            currentSession = existing;
            role = "pc";
            ws.send(JSON.stringify({ type: "session_created", code: data.code }));
            if (existing.text) {
              ws.send(JSON.stringify({ type: "text_update", text: existing.text }));
            }
            if (existing.phoneSocket?.readyState === WebSocket.OPEN) {
              ws.send(JSON.stringify({ type: "phone_connected" }));
            }
            log(`PC reconnected to session: ${data.code}`, "ws");
          } else {
            let code = generateCode();
            while (sessions.has(code)) {
              code = generateCode();
            }

            const session: Session = {
              code,
              pcSocket: ws,
              phoneSocket: null,
              text: "",
              createdAt: Date.now(),
            };

            sessions.set(code, session);
            currentSession = session;
            role = "pc";

            ws.send(JSON.stringify({ type: "session_created", code }));
            log(`Session created: ${code}`, "ws");
          }
        }

        if (data.type === "join_session") {
          const session = sessions.get(data.code);
          if (!session) {
            ws.send(JSON.stringify({ type: "error", message: "Codice sessione non trovato. Controlla e riprova." }));
            return;
          }

          if (session.phoneSocket && session.phoneSocket.readyState === WebSocket.OPEN) {
            session.phoneSocket.close();
          }

          session.phoneSocket = ws;
          currentSession = session;
          role = "phone";

          ws.send(JSON.stringify({ type: "joined_session", code: data.code }));

          if (session.pcSocket.readyState === WebSocket.OPEN) {
            session.pcSocket.send(JSON.stringify({ type: "phone_connected" }));
          }

          if (session.text) {
            ws.send(JSON.stringify({ type: "text_clear" }));
          }

          log(`Phone joined session: ${data.code}`, "ws");
        }

        if (data.type === "text_input" && currentSession && role === "phone") {
          currentSession.text = data.text;
          if (currentSession.pcSocket.readyState === WebSocket.OPEN) {
            currentSession.pcSocket.send(JSON.stringify({ type: "text_update", text: data.text }));
          }
        }

        if (data.type === "clear_text" && currentSession) {
          currentSession.text = "";
          if (role === "pc" && currentSession.phoneSocket?.readyState === WebSocket.OPEN) {
            currentSession.phoneSocket.send(JSON.stringify({ type: "text_clear" }));
          }
          if (role === "phone" && currentSession.pcSocket.readyState === WebSocket.OPEN) {
            currentSession.pcSocket.send(JSON.stringify({ type: "text_clear" }));
          }
        }
      } catch (e) {
        log(`WebSocket error: ${e}`, "ws");
      }
    });

    ws.on("close", () => {
      if (currentSession && role === "phone") {
        currentSession.phoneSocket = null;
        if (currentSession.pcSocket.readyState === WebSocket.OPEN) {
          currentSession.pcSocket.send(JSON.stringify({ type: "phone_disconnected" }));
        }
        log(`Phone disconnected from session: ${currentSession.code}`, "ws");
      }

      if (currentSession && role === "pc") {
        log(`PC disconnected from session: ${currentSession.code} (session kept for reconnect)`, "ws");
      }
    });
  });

  return httpServer;
}
