const JSON_HEADERS = { "content-type": "application/json; charset=utf-8" };

function response(data, status = 200, origin = "*") {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...JSON_HEADERS, "access-control-allow-origin": origin, "access-control-allow-methods": "GET,POST,DELETE,OPTIONS", "access-control-allow-headers": "content-type,authorization" }
  });
}
function cors(request, env) {
  const allowed = env.ALLOWED_ORIGIN || "*";
  const origin = request.headers.get("Origin") || "";
  return allowed === "*" || origin === allowed ? (allowed === "*" ? "*" : origin) : null;
}
function safeName(s) {
  return String(s || "").normalize("NFKC").replace(/[^\p{L}\p{N}._-]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 90) || "file";
}
async function authorized(request, env) {
  const header = request.headers.get("Authorization") || "";
  return !!env.ADMIN_SECRET && header === "Bearer " + env.ADMIN_SECRET;
}
export default {
  async fetch(request, env) {
    const origin = cors(request, env);
    if (!origin) return response({ error: "Origin not allowed" }, 403);
    if (request.method === "OPTIONS") return new Response(null, { headers: {
      "access-control-allow-origin": origin,
      "access-control-allow-methods": "GET,POST,DELETE,OPTIONS",
      "access-control-allow-headers": "content-type,authorization",
      "access-control-max-age": "86400"
    }});
    const url = new URL(request.url);
    try {
      if (url.pathname === "/api/health" && request.method === "GET") return response({ ok: true, service: "SYNORA Movies API" }, 200, origin);
      if (url.pathname.startsWith("/media/") && request.method === "GET") {
        const key = decodeURIComponent(url.pathname.slice(7));
        if (!key || key.includes("..")) return response({ error: "Invalid media key" }, 400, origin);
        const obj = await env.MOVIE_MEDIA.get(key);
        if (!obj) return response({ error: "Not found" }, 404, origin);
        const headers = new Headers();
        obj.writeHttpMetadata(headers);
        headers.set("etag", obj.httpEtag);
        headers.set("cache-control", "public, max-age=3600");
        headers.set("access-control-allow-origin", origin);
        headers.set("accept-ranges", "bytes");
        return new Response(obj.body, { headers });
      }
      if (url.pathname === "/api/movies" && request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT id,title,category,year,country,language,poster_key,video_key,created_at FROM movies WHERE status='published' ORDER BY created_at DESC LIMIT 200").all();
        return response({ movies: results.map(m => ({ ...m, poster: m.poster_key ? url.origin + "/media/" + encodeURIComponent(m.poster_key) : "", video: url.origin + "/media/" + encodeURIComponent(m.video_key) })) }, 200, origin);
      }
      if (url.pathname === "/api/movies" && request.method === "POST") {
        if (!(await authorized(request, env))) return response({ error: "Admin authorization required" }, 401, origin);
        const form = await request.formData();
        const title = String(form.get("title") || "").trim().slice(0, 100);
        const category = String(form.get("category") || "other");
        const year = String(form.get("year") || "").slice(0, 4);
        const country = String(form.get("country") || "").slice(0, 60);
        const language = String(form.get("language") || "").slice(0, 60);
        const video = form.get("video"), poster = form.get("poster");
        if (!title || !video || typeof video.arrayBuffer !== "function") return response({ error: "Title and video are required" }, 400, origin);
        if (video.size > 300 * 1024 * 1024 || !["video/mp4", "video/webm"].includes(video.type)) return response({ error: "Video must be MP4/WebM and at most 300 MB" }, 400, origin);
        if (poster && poster.size && (poster.size > 8 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(poster.type))) return response({ error: "Poster must be JPG/PNG/WebP and at most 8 MB" }, 400, origin);
        if (form.get("rights") !== "yes") return response({ error: "Confirm media rights before publishing" }, 400, origin);
        const id = crypto.randomUUID();
        const videoKey = "movies/" + id + "/" + safeName(video.name || "video.mp4");
        const posterKey = poster && poster.size ? "posters/" + id + "/" + safeName(poster.name || "poster.jpg") : null;
        await env.MOVIE_MEDIA.put(videoKey, video.stream(), { httpMetadata: { contentType: video.type } });
        try {
          if (posterKey) await env.MOVIE_MEDIA.put(posterKey, poster.stream(), { httpMetadata: { contentType: poster.type } });
          await env.DB.prepare("INSERT INTO movies (id,title,category,year,country,language,poster_key,video_key,status,created_at) VALUES (?,?,?,?,?,?,?,?, 'published',?)")
            .bind(id,title,category,year,country,language,posterKey,videoKey,Date.now()).run();
        } catch (err) {
          await env.MOVIE_MEDIA.delete(videoKey);
          if (posterKey) await env.MOVIE_MEDIA.delete(posterKey);
          throw err;
        }
        return response({ ok: true, id }, 201, origin);
      }
      const likeMatch = url.pathname.match(/^\/api\/movies\/([\w-]+)\/like$/);
      if (likeMatch && request.method === "POST") {
        const body = await request.json();
        const client = String(body.clientId || "").slice(0, 80);
        if (!client) return response({ error: "clientId required" }, 400, origin);
        await env.DB.prepare("INSERT OR IGNORE INTO movie_likes(movie_id,client_id,created_at) VALUES(?,?,?)").bind(likeMatch[1],client,Date.now()).run();
        const row = await env.DB.prepare("SELECT COUNT(*) AS count FROM movie_likes WHERE movie_id=?").bind(likeMatch[1]).first();
        return response({ likes: row?.count || 0 }, 200, origin);
      }
      const commentsMatch = url.pathname.match(/^\/api\/movies\/([\w-]+)\/comments$/);
      if (commentsMatch && request.method === "GET") {
        const { results } = await env.DB.prepare("SELECT id,display_name,body,created_at FROM movie_comments WHERE movie_id=? ORDER BY created_at DESC LIMIT 50").bind(commentsMatch[1]).all();
        return response({ comments: results }, 200, origin);
      }
      if (commentsMatch && request.method === "POST") {
        const body = await request.json();
        const display = String(body.displayName || "Viewer").trim().slice(0, 32) || "Viewer";
        const comment = String(body.comment || "").trim().slice(0, 500);
        if (!comment) return response({ error: "Comment is empty" }, 400, origin);
        const id = crypto.randomUUID();
        await env.DB.prepare("INSERT INTO movie_comments(id,movie_id,display_name,body,created_at) VALUES(?,?,?,?,?)").bind(id,commentsMatch[1],display,comment,Date.now()).run();
        return response({ ok: true, id }, 201, origin);
      }
      const deleteMatch = url.pathname.match(/^\/api\/movies\/([\w-]+)$/);
      if (deleteMatch && request.method === "DELETE") {
        if (!(await authorized(request, env))) return response({ error: "Admin authorization required" }, 401, origin);
        const row = await env.DB.prepare("SELECT poster_key,video_key FROM movies WHERE id=?").bind(deleteMatch[1]).first();
        if (!row) return response({ error: "Not found" }, 404, origin);
        await env.DB.prepare("DELETE FROM movies WHERE id=?").bind(deleteMatch[1]).run();
        await env.DB.prepare("DELETE FROM movie_likes WHERE movie_id=?").bind(deleteMatch[1]).run();
        await env.DB.prepare("DELETE FROM movie_comments WHERE movie_id=?").bind(deleteMatch[1]).run();
        await env.MOVIE_MEDIA.delete(row.video_key);
        if (row.poster_key) await env.MOVIE_MEDIA.delete(row.poster_key);
        return response({ ok: true }, 200, origin);
      }
      return response({ error: "Not found" }, 404, origin);
    } catch (error) {
      return response({ error: "Server error", detail: env.DEBUG === "true" ? String(error.message || error) : undefined }, 500, origin);
    }
  }
};