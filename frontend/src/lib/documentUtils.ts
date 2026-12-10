import api from './api';

export type UserType = 'student' | 'employee';

// Codes with 9+ digits only exist in the legacy student format. Shorter codes
// are ambiguous: the new AAAASSS registration (e.g. 2027106) may collide with
// employee codes, so the backend resolves them against Perseus.
export function isAmbiguousDocument(doc: string): boolean {
  return doc.length <= 8;
}

export async function resolveUserType(doc: string): Promise<UserType> {
  if (!isAmbiguousDocument(doc)) return 'student';
  const res = await api.get<{ user_type: UserType }>('/identify/user-type', { params: { document: doc } });
  return res.data.user_type;
}
