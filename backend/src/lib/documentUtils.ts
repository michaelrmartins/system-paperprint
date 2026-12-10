export type UserType = 'student' | 'employee';

// Codes with 9+ digits only exist in the legacy (Lyceum) student format.
// Shorter codes are ambiguous: the new AAAASSS student format (e.g. 2027106)
// may collide with Nasajon employee codes, so they must be resolved against
// Perseus (see services/userTypeResolver.ts).
export function isAmbiguousDocument(doc: string): boolean {
  return doc.length <= 8;
}

// Offline-only guess, used when neither the local database nor Perseus can
// tell: 7 digits starting with a 20xx year looks like the new student format.
export function guessUserType(doc: string): UserType {
  if (!isAmbiguousDocument(doc)) return 'student';
  return /^20\d{5}$/.test(doc) ? 'student' : 'employee';
}
