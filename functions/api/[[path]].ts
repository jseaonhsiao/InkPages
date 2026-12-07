
import { handleWorkshopApi } from '../../shared/workshopHandler.ts';
import type { SqlExecutor, SqlValue } from '../../shared/sql.ts';

interface D1Statement {
  bind(...values: SqlValue[]): D1Statement;
  all<T>(): Promise<{ results: T[] }>;
  first<T>(): Promise<T | null>;
  run(): Promise<unknown>;
}

interface D1Database {
  prepare(query: string): D1Statement;
}

interface Env {
  DB: D1Database;
  SESSION_SECRET: string;
  ADMIN_SETUP_TOKEN?: string;
}

interface PagesContext {
  request: Request;
  env: Env;
}

function createD1Executor(db: D1Database): SqlExecutor {
  function statement(sql: string, params: SqlValue[] = []) {
    const prepared = db.prepare(sql);

    return params.length
      ? prepared.bind(...params)
      : prepared;
  }

  return {
    async all<T = Record<string, unknown>>(
      sql: string,
      params: SqlValue[] = []
    ): Promise<T[]> {
      const result = await statement(sql, params).all<T>();
      return result.results ?? [];
    },

    async first<T = Record<string, unknown>>(
      sql: string,
      params: SqlValue[] = []
    ): Promise<T | null> {
      return statement(sql, params).first<T>();
    },

    async run(
      sql: string,
      params: SqlValue[] = []
    ): Promise<void> {
      await statement(sql, params).run();
    }
  };
}

function jsonError(message: string, status = 500): Response {
  return Response.json(
    { error: message },
    {
      status,
      headers: {
        'Cache-Control': 'no-store'
      }
    }
  );
}

export async function onRequest(
  context: PagesContext
): Promise<Response> {

  const { request, env } = context;

  try {
    if (!env.DB) {
      return jsonError('数据库尚未绑定。', 503);
    }

    if (
      !env.SESSION_SECRET ||
      env.SESSION_SECRET.trim().length < 32
    ) {
      return jsonError('服务端会话配置不完整。', 503);
    }

    const db = createD1Executor(env.DB);

    const url = new URL(request.url);
    const pathname =
      url.pathname.replace(/\/+$/, '') || '/';

    // Protect initial administrator registration
    if (
      pathname === '/api/auth/register' &&
      request.method === 'POST'
    ) {
      const setupToken =
        request.headers.get('X-Admin-Setup-Token');

      if (
        !env.ADMIN_SETUP_TOKEN ||
        env.ADMIN_SETUP_TOKEN.length < 32 ||
        setupToken !== env.ADMIN_SETUP_TOKEN
      ) {
        return jsonError(
          '当前暂未开放公开注册。',
          403
        );
      }

      const count = await db.first<{ c: number }>(
        'SELECT COUNT(*) AS c FROM members'
      );

      if (!count || count.c !== 0) {
        return jsonError(
          '管理员初始化已完成，暂不开放新用户注册。',
          403
        );
      }
    }

    // Reuse existing application backend
    return await handleWorkshopApi(request, {
      db,
      sessionSecret: env.SESSION_SECRET.trim(),
      isHttps: url.protocol === 'https:'
    });

  } catch (error) {
    console.error('InkPages API error:', error);

    return jsonError(
      '服务端处理请求时发生异常，请稍后重试。'
    );
  }
}
