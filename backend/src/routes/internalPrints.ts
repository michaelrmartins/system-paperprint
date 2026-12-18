import { FastifyInstance } from 'fastify';
import { requireAuth } from '../middleware/auth.js';
import { db } from '../db/knex.js';
import { JwtPayload } from '../types/index.js';
import { broadcast } from '../lib/sseEmitter.js';
import { logger } from '../lib/logger.js';

export async function internalPrintRoutes(app: FastifyInstance) {
  // Register an internal print (no user identifier, counts toward daily printed sheets)
  app.post('/internal-prints', { preHandler: requireAuth(['operator', 'admin']) }, async (req, reply) => {
    const { sheets, note } = req.body as {
      sheets?: number;
      note?: string;
    };

    if (!sheets || !Number.isInteger(sheets) || sheets < 1) {
      return reply.status(400).send({ error: 'INVALID_REQUEST' });
    }

    const operator_id = (req.user as JwtPayload).sub;
    const cleanNote = note?.trim() ? note.trim().slice(0, 255) : null;

    const [record] = await db('internal_prints')
      .insert({ sheets, operator_id, note: cleanNote })
      .returning('*');

    broadcast('print_registered', { internal_print_id: record.id });
    logger.info({ internal_print_id: record.id, sheets, operator_id }, 'Internal print registered');
    return record;
  });

  // Adjust sheets on an internal print record (operator/admin, audited)
  app.patch('/internal-prints/:id', { preHandler: requireAuth(['operator', 'admin']) }, async (req, reply) => {
    const operator = req.user as JwtPayload;
    const { id } = req.params as { id: string };
    const { sheets, reason } = req.body as { sheets?: number; reason?: string };

    if (sheets == null || !Number.isInteger(sheets) || sheets < 0 || !reason?.trim()) {
      return reply.status(400).send({ error: 'MISSING_FIELDS' });
    }

    const parsedId = parseInt(id, 10);
    if (Number.isNaN(parsedId)) {
      return reply.status(400).send({ error: 'INVALID_REQUEST' });
    }

    try {
      await db.transaction(async (trx) => {
        const record = await trx('internal_prints').where('id', parsedId).forUpdate().first();
        if (!record) throw new Error('NOT_FOUND');

        await trx('internal_prints').where('id', parsedId).update({ sheets });
        await trx('audit_log').insert({
          internal_print_id: parsedId,
          operator_id: operator.sub,
          previous_value: record.sheets,
          new_value: sheets,
          reason: reason.trim(),
        });
        logger.info({ internal_print_id: parsedId, previous_value: record.sheets, new_value: sheets }, 'Internal print adjusted');
      });
    } catch (err: unknown) {
      if (err instanceof Error && err.message === 'NOT_FOUND') {
        return reply.status(404).send({ error: 'NOT_FOUND' });
      }
      throw err;
    }

    broadcast('print_registered', { internal_print_id: parsedId });
    return { ok: true };
  });

  // Today's internal prints — used by PrintFlowPage and TodayPage
  app.get('/internal-prints/today', { preHandler: requireAuth(['operator', 'auditor', 'admin']) }, async () => {
    const events = await db('internal_prints')
      .join('system_users', 'internal_prints.operator_id', 'system_users.id')
      .whereRaw(`DATE(internal_prints.created_at AT TIME ZONE 'America/Sao_Paulo') = (CURRENT_TIMESTAMP AT TIME ZONE 'America/Sao_Paulo')::date`)
      .select('internal_prints.*', 'system_users.login as operator_login')
      .orderBy('internal_prints.created_at', 'desc');

    const total_sheets = (events as Array<{ sheets: number }>).reduce((sum, e) => sum + e.sheets, 0);
    return {
      total_sheets,
      total_events: events.length,
      events,
    };
  });

  // Recent internal prints — used by AdjustEntryPage
  app.get('/internal-prints/recent', { preHandler: requireAuth(['operator', 'auditor', 'admin']) }, async (req) => {
    const { limit: limitParam } = req.query as { limit?: string };
    const limit = Math.max(1, Math.min(parseInt(limitParam ?? '20', 10) || 20, 100));

    const events = await db('internal_prints')
      .join('system_users', 'internal_prints.operator_id', 'system_users.id')
      .orderBy('internal_prints.created_at', 'desc')
      .limit(limit)
      .select('internal_prints.*', 'system_users.login as operator_login');

    return { events };
  });

  // Date-range summary — used by ReportsPage
  app.get('/internal-prints/summary', { preHandler: requireAuth(['operator', 'auditor', 'admin']) }, async (req) => {
    const { start, end } = req.query as { start?: string; end?: string };

    const applyDateRange = (q: ReturnType<typeof db>) => {
      if (start) q.whereRaw(`DATE(internal_prints.created_at AT TIME ZONE 'America/Sao_Paulo') >= ?`, [start]);
      if (end) q.whereRaw(`DATE(internal_prints.created_at AT TIME ZONE 'America/Sao_Paulo') <= ?`, [end]);
    };

    const events = await db('internal_prints')
      .join('system_users', 'internal_prints.operator_id', 'system_users.id')
      .modify(applyDateRange)
      .select('internal_prints.*', 'system_users.login as operator_login')
      .orderBy('internal_prints.created_at', 'desc');

    const byDate = await db('internal_prints')
      .modify(applyDateRange)
      .groupByRaw(`DATE(internal_prints.created_at AT TIME ZONE 'America/Sao_Paulo')`)
      .select(
        db.raw(`DATE(internal_prints.created_at AT TIME ZONE 'America/Sao_Paulo')::text as day`),
        db.raw('SUM(internal_prints.sheets)::int as total_sheets'),
        db.raw('COUNT(*)::int as total_events'),
      )
      .orderBy('day', 'asc');

    const byOperator = await db('internal_prints')
      .join('system_users', 'internal_prints.operator_id', 'system_users.id')
      .modify(applyDateRange)
      .groupBy('system_users.id', 'system_users.login')
      .select(
        'system_users.login as operator',
        db.raw('SUM(internal_prints.sheets)::int as total_sheets'),
        db.raw('COUNT(*)::int as total_events'),
      )
      .orderBy('total_sheets', 'desc');

    const total_sheets = (events as Array<{ sheets: number }>).reduce((sum, e) => sum + e.sheets, 0);
    return {
      total_sheets,
      total_events: events.length,
      events,
      by_date: byDate,
      by_operator: byOperator,
    };
  });
}
