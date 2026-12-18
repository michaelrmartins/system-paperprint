// Shared by the Today page and the print flow's "Últimas operações" header,
// so both always show the same day summary.
export interface TodayTotals {
  users: number;
  printed: number;
}

export function computeTodayTotals(users: { total_printed: number }[], internalSheets = 0): TodayTotals {
  return {
    users: users.filter((u) => u.total_printed > 0).length,
    printed: users.reduce((sum, u) => sum + u.total_printed, 0) + internalSheets,
  };
}

export function formatTodayCoreSummary(totals: TodayTotals): string {
  return [
    `${totals.users} usuário${totals.users !== 1 ? 's' : ''}`,
    `${totals.printed} folha${totals.printed !== 1 ? 's' : ''} impressa${totals.printed !== 1 ? 's' : ''}`,
  ].join(' · ');
}

export function formatTodaySummary(
  totals: TodayTotals,
  waste: { error_sheets: number; blank_sheets: number },
  internalSheets = 0,
): string {
  const internalDetail = internalSheets > 0
    ? ` (${internalSheets} interna${internalSheets !== 1 ? 's' : ''})`
    : '';
  const parts = [
    `${totals.users} usuário${totals.users !== 1 ? 's' : ''}`,
    `${totals.printed} folha${totals.printed !== 1 ? 's' : ''} impressa${totals.printed !== 1 ? 's' : ''}${internalDetail}`,
  ];
  if (waste.error_sheets > 0) parts.push(`${waste.error_sheets} erros`);
  if (waste.blank_sheets > 0) parts.push(`${waste.blank_sheets} em branco`);
  return parts.join(' · ');
}
