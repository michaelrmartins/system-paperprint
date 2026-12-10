import { db } from '../db/knex.js';
import * as perseusClient from '../clients/perseusClient.js';
import { Student, IdentifyResult } from '../types/index.js';
import { logger } from '../lib/logger.js';
import { getAvailableBalance, getDailyConsumed } from './quotaService.js';

interface FindOptions {
  /**
   * strict=true: Perseus MUST return the student. If unreachable or not found → throws.
   * strict=false (default): if Perseus is unreachable, creates student in contingency.
   */
  strict?: boolean;
  /**
   * force=true: when Perseus is available but returns 404, proceed in contingency
   * instead of throwing STUDENT_NOT_IN_PERSEUS. Requires explicit operator confirmation.
   */
  force?: boolean;
}

export async function findOrCreateStudent(
  registrationNumber: string,
  options: FindOptions = {}
): Promise<IdentifyResult> {
  const { strict = false } = options;

  let perseusData = null;
  // perseusOnline: Perseus middleware responded (even if student not found — 404 counts as online)
  let perseusOnline = false;
  // perseusSynced: we actually received student data from Perseus
  let perseusSynced = false;

  try {
    perseusData = await perseusClient.getStudentByRegistration(registrationNumber);
    perseusOnline = true;
    perseusSynced = true;
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';

    if (msg === 'STUDENT_NOT_FOUND') {
      // API is reachable, student simply doesn't exist in Perseus
      perseusOnline = true;
      if (!options.force) throw new Error('STUDENT_NOT_IN_PERSEUS');
      logger.warn({ registrationNumber }, 'Student not in Perseus — proceeding in contingency (forced)');
    } else {
      // 502/503/504 or network error — middleware/upstream is unreachable
      logger.warn({ err, registrationNumber }, 'Perseus unavailable');
    }
  }

  let student = await db('students').where('registration_number', registrationNumber).first() as Student | undefined;

  // Strict mode: block NEW students only when Perseus is truly unreachable (not just "student not found")
  if (!perseusOnline && strict && !student) {
    throw new Error('PERSEUS_UNAVAILABLE');
  }

  if (!student) {
    const [inserted] = await db('students')
      .insert({
        registration_number: registrationNumber,
        name: perseusData?.name || registrationNumber,
        course: perseusData?.course || '',
        period: perseusData?.period || '',
        person_code: perseusData?.person_code || null,
        // 'synced' = Perseus confirmed, 'attention' = Perseus online but student not found (forced),
        // 'pending' = Perseus was offline, will sync when it comes back
        sync_status: perseusSynced ? 'synced' : perseusOnline ? 'attention' : 'pending',
      })
      .returning('*');
    student = inserted as Student;
  } else if (perseusSynced && perseusData) {
    const [updated] = await db('students')
      .where('id', student.id)
      .update({
        name: perseusData.name || student.name,
        course: perseusData.course,
        period: perseusData.period,
        person_code: perseusData.person_code,
        sync_status: 'synced',
        updated_at: db.fn.now(),
      })
      .returning('*');
    student = updated as Student;
  }

  const [available_balance, daily_consumed] = await Promise.all([
    getAvailableBalance(student.id, 'student'),
    getDailyConsumed(student.id, 'student'),
  ]);

  // The photo is loaded separately (GET /students/:id/photo) so identification never waits on it
  return { user: student, user_type: 'student', photo: null, available_balance, daily_consumed, source_active: perseusOnline };
}
