// pages/api/sessions.js
// Upstash Redis를 사용한 영구 데이터 저장
// 환경변수: UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN

const SESSIONS_KEY = "reflection-sessions";

async function redisRequest(method, args) {
  const url = process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN;
  
  if (!url || !token) {
    throw new Error("UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN must be set");
  }

  const response = await fetch(`${url}`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify([method, ...args]),
  });

  if (!response.ok) {
    throw new Error(`Redis error: ${response.status}`);
  }

  const data = await response.json();
  return data.result;
}

async function getAllSessions() {
  try {
    const raw = await redisRequest("GET", [SESSIONS_KEY]);
    return raw ? JSON.parse(raw) : [];
  } catch (e) {
    return [];
  }
}

async function saveSessions(sessions) {
  await redisRequest("SET", [SESSIONS_KEY, JSON.stringify(sessions)]);
}

export default async function handler(req, res) {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "GET, POST, DELETE, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.status(200).end();

  try {
    // GET: 모든 세션 조회 (관리자)
    if (req.method === "GET") {
      const adminPw = process.env.ADMIN_PASSWORD || "admin2026";
      if (req.query.password !== adminPw) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      const sessions = await getAllSessions();
      return res.status(200).json({ sessions });
    }

    // POST: 세션 저장/업데이트
    if (req.method === "POST") {
      const d = req.body;
      if (!d.studentCode || !d.scenarioNum) {
        return res.status(400).json({ error: "Missing fields" });
      }

      const sessions = await getAllSessions();
      const idx = sessions.findIndex(
        (s) => s.studentCode === d.studentCode && s.scenarioNum === d.scenarioNum
      );
      if (idx >= 0) {
        sessions[idx] = d;
      } else {
        sessions.push(d);
      }
      await saveSessions(sessions);
      return res.status(200).json({ success: true, count: sessions.length });
    }

    // DELETE: 모든 세션 초기화
    if (req.method === "DELETE") {
      const adminPw = process.env.ADMIN_PASSWORD || "admin2026";
      if (req.query.password !== adminPw) {
        return res.status(401).json({ error: "Unauthorized" });
      }
      await saveSessions([]);
      return res.status(200).json({ success: true });
    }

    return res.status(405).json({ error: "Method not allowed" });
  } catch (error) {
    console.error("Sessions API error:", error);
    return res.status(500).json({ error: error.message || "Internal server error" });
  }
}
