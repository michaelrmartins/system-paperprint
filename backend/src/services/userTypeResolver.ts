import { db } from '../db/knex.js';
import * as perseusClient from '../clients/perseusClient.js';
import { UserType, isAmbiguousDocument, guessUserType } from '../lib/documentUtils.js';
import { logger } from '../lib/logger.js';

// Decides whether a document belongs to a student or an employee.
// Perseus is checked first; only when it does not know the code is the
// document treated as an employee (Nasajon).
export async function resolveUserType(doc: string): Promise<UserType> {
  if (!isAmbiguousDocument(doc)) return 'student';

  const inPerseus = await perseusClient.studentExists(doc);
  if (inPerseus === true) return 'student';

  const [localStudent, localEmployee] = await Promise.all([
    db('students').where('registration_number', doc).first('id'),
    db('employees').where('employee_code', doc).first('id'),
  ]);

  if (inPerseus === false) {
    // A student forced in contingency earlier may not exist in Perseus
    return localStudent && !localEmployee ? 'student' : 'employee';
  }

  // Perseus unreachable: trust what we already know, then fall back to the format
  if (localStudent) return 'student';
  if (localEmployee) return 'employee';
  const guess = guessUserType(doc);
  logger.warn({ doc, guess }, 'Perseus unavailable — user type guessed from document format');
  return guess;
}
