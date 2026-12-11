import { PerseusStudent, EnrollmentStatus } from '../types/index.js';
import { logger } from '../lib/logger.js';

// Academic data source (replaces Lyceum). Talks to the FMC middleware, which
// proxies the Perseus public API under /api/v2 and handles Perseus auth itself.
const BASE_URL = (process.env.PERSEUS_BASE_URL || 'http://localhost:4000/api/v2').replace(/\/+$/, '');
const API_KEY = process.env.PERSEUS_API_KEY || '';
const API_KEY_HEADER = process.env.PERSEUS_API_KEY_HEADER || 'x-api-key';
const TIMEOUT_MS = Number(process.env.PERSEUS_TIMEOUT_MS) || 8000;

// Enrollment statuses (Perseus status.codigo) that allow printing.
// MAT = Matriculado, PMA = Pré-Matrícula.
export const ALLOWED_ENROLLMENT_CODES = new Set(['MAT', 'PMA']);

// Synthetic status for a student profile that has no enrollment at all.
// Keeps the "Sem Matrícula" admin toggle meaningful after the Lyceum migration.
export const NO_ENROLLMENT: EnrollmentStatus = { code: 'NONE', name: 'Sem Matrícula' };

interface PerseusEnvelope<T> {
  success?: boolean;
  message?: string;
  data?: T;
}

interface RawStudentProfile {
  codigo: string;
  codigoPessoa: number;
  nome?: string;
}

interface RawEnrollment {
  codigo: number;
  codigoAluno?: string;
  dataInicial?: string;
  status?: { codigo?: string; nome?: string } | null;
  periodo?: { codigo?: string; nome?: string } | null;
  curso?: { codigo?: string; nome?: string } | null;
}

interface RawPerson {
  codigo: number;
  nome?: string;
  nomeCivil?: string;
  matriculas?: RawEnrollment[];
}

function authHeaders(): Record<string, string> {
  return API_KEY ? { [API_KEY_HEADER]: API_KEY } : {};
}

async function request(path: string): Promise<Response> {
  const url = `${BASE_URL}${path}`;
  let res: Response;
  try {
    res = await fetch(url, { headers: authHeaders(), signal: AbortSignal.timeout(TIMEOUT_MS) });
  } catch (err) {
    logger.warn({ url, err }, 'Perseus: connection failed');
    throw new Error('PERSEUS_UNAVAILABLE');
  }
  if (res.status === 404) throw new Error('STUDENT_NOT_FOUND');
  if (!res.ok) {
    // 400 = validation, 502 = upstream/auth error, 503 = Perseus offline, 504 = timeout
    logger.warn({ url, status: res.status }, 'Perseus: non-OK HTTP status');
    throw new Error('PERSEUS_UNAVAILABLE');
  }
  return res;
}

async function fetchData<T>(path: string): Promise<T> {
  const res = await request(path);
  const body = (await res.json()) as PerseusEnvelope<T>;
  // Perseus answers "no results" with HTTP 200 + success:false
  if (body.success === false || body.data == null) throw new Error('STUDENT_NOT_FOUND');
  return body.data;
}

function clean(value: string | null | undefined): string {
  return (value ?? '').replace(/\s+/g, ' ').trim();
}

// A person may hold several enrollments (and the middleware sometimes repeats
// the same one). Prefer an enrollment that allows printing, then the most recent.
function pickCurrentEnrollment(enrollments: RawEnrollment[]): RawEnrollment | null {
  if (enrollments.length === 0) return null;
  const byRecency = [...enrollments].sort(
    (a, b) => Date.parse(b.dataInicial ?? '') - Date.parse(a.dataInicial ?? '') || b.codigo - a.codigo,
  );
  return byRecency.find((e) => ALLOWED_ENROLLMENT_CODES.has(e.status?.codigo ?? '')) ?? byRecency[0];
}

// Accepts both the legacy registration format (e.g. 2025202067) and the new
// AAAASSS format (e.g. 2027106): Perseus resolves either through the same endpoint.
export async function getStudentByRegistration(registrationNumber: string): Promise<PerseusStudent> {
  const reg = encodeURIComponent(registrationNumber);
  const profile = await fetchData<RawStudentProfile>(`/pessoas/alunos/obter-por-codigo?codigo=${reg}`);
  const person = await fetchData<RawPerson>(
    `/pessoas/obter-por-codigo?codigo=${encodeURIComponent(String(profile.codigoPessoa))}&perfil=A`,
  );

  const enrollments = (person.matriculas ?? []).filter((e) => e.codigoAluno === profile.codigo);
  const current = pickCurrentEnrollment(enrollments);

  return {
    registration_number: profile.codigo,
    person_code: String(profile.codigoPessoa),
    name: clean(person.nome) || clean(person.nomeCivil) || clean(profile.nome),
    course: clean(current?.curso?.nome),
    period: clean(current?.periodo?.nome),
    enrollment_status: current
      ? { code: current.status?.codigo ?? '', name: clean(current.status?.nome) }
      : NO_ENROLLMENT,
  };
}

// Returns null when the status cannot be determined (Perseus offline or student
// not found): the identify flow then falls back to contingency rules.
export async function getStudentEnrollmentStatus(registrationNumber: string): Promise<EnrollmentStatus | null> {
  try {
    const student = await getStudentByRegistration(registrationNumber);
    return student.enrollment_status;
  } catch {
    return null;
  }
}

// true = student exists, false = Perseus answered and it does not, null = Perseus unreachable.
export async function studentExists(registrationNumber: string): Promise<boolean | null> {
  try {
    await fetchData<RawStudentProfile>(`/pessoas/alunos/obter-por-codigo?codigo=${encodeURIComponent(registrationNumber)}`);
    return true;
  } catch (err) {
    return err instanceof Error && err.message === 'STUDENT_NOT_FOUND' ? false : null;
  }
}

// The middleware downloads the image from Perseus and returns the raw bytes.
export async function getStudentPhoto(personCode: string): Promise<string> {
  const res = await request(`/pessoas/foto?codigo=${encodeURIComponent(personCode)}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (bytes.length === 0) throw new Error('Perseus photo response is empty');
  return bytes.toString('base64');
}

// ok       = middleware and Perseus API reachable, cache working
// degraded = Redis down: middleware answers without cache (slower)
// down     = middleware up, but it cannot reach Perseus (or its credentials are invalid)
// offline  = middleware itself unreachable
export type PerseusHealthStatus = 'ok' | 'degraded' | 'down' | 'offline';

export interface PerseusHealth {
  status: PerseusHealthStatus;
  checked_at: string | null;
  api: { status: 'ok' | 'error'; latency_ms: number | null } | null;
  cache: { status: 'ok' | 'error'; latency_ms: number | null } | null;
  // Vendor status page: informative only, it never changes the overall status
  status_page: { status: 'ok' | 'error'; components: { name: string; status: string }[] } | null;
}

interface RawCheck {
  status?: 'ok' | 'error';
  latencyMs?: number;
  components?: { name: string; status: string }[];
}

interface RawDependencies {
  status?: 'ok' | 'degraded' | 'down';
  checkedAt?: string;
  checks?: { redis?: RawCheck; perseusApi?: RawCheck; perseusStatusPage?: RawCheck };
}

function toCheck(raw: RawCheck | undefined) {
  return raw?.status ? { status: raw.status, latency_ms: raw.latencyMs ?? null } : null;
}

// Uses GET /health/dependencies (200 = ok/degraded, 503 = down). The middleware
// checks each dependency with a 5s timeout and reuses the result for 30s.
export async function getHealth(): Promise<PerseusHealth> {
  const url = `${BASE_URL}/health/dependencies`;
  let res: Response;
  try {
    res = await fetch(url, { headers: authHeaders(), signal: AbortSignal.timeout(Math.max(TIMEOUT_MS, 7000)) });
  } catch (err) {
    logger.warn({ url, err }, 'Perseus middleware unreachable');
    return { status: 'offline', checked_at: null, api: null, cache: null, status_page: null };
  }

  // Older middleware without the health endpoint: fall back to a cheap lookup
  if (res.status === 404) {
    const reachable = (await studentExists('0')) !== null;
    return { status: reachable ? 'ok' : 'offline', checked_at: null, api: null, cache: null, status_page: null };
  }

  let body: RawDependencies;
  try {
    body = (await res.json()) as RawDependencies;
  } catch {
    logger.warn({ url, status: res.status }, 'Perseus health: unreadable response');
    return { status: 'offline', checked_at: null, api: null, cache: null, status_page: null };
  }

  const status: PerseusHealthStatus =
    body.status === 'ok' || body.status === 'degraded' || body.status === 'down' ? body.status : 'down';
  if (status !== 'ok') logger.warn({ status, checks: body.checks }, 'Perseus health not ok');

  const page = body.checks?.perseusStatusPage;
  return {
    status,
    checked_at: body.checkedAt ?? null,
    api: toCheck(body.checks?.perseusApi),
    cache: toCheck(body.checks?.redis),
    status_page: page?.status ? { status: page.status, components: page.components ?? [] } : null,
  };
}
