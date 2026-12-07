
export async function onRequestGet(context: any) {
  const { env } = context;

  try {
    const databaseBound = Boolean(env.DB);

    const sessionConfigured =
      typeof env.SESSION_SECRET === "string" &&
      env.SESSION_SECRET.length >= 32;

    if (!databaseBound || !sessionConfigured) {
      return Response.json(
        {
          ok: false,
          databaseBound,
          sessionConfigured
        },
        { status: 503 }
      );
    }

    const result = await env.DB.prepare(
      "SELECT COUNT(*) AS total FROM members"
    ).first();

    return Response.json(
      {
        ok: true,
        engine: "cloudflare-d1-sqlite",
        databaseBound: true,
        databaseConnected: result !== null,
        sessionConfigured: true
      },
      {
        headers: {
          "Cache-Control": "no-store"
        }
      }
    );

  } catch (error) {
    console.error("InkPages health check:", error);

    return Response.json(
      {
        ok: false,
        error: "Database connection failed"
      },
      { status: 500 }
    );
  }
}
