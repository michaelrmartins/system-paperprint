// Shared by the Today page and the print flow's "Últimas operações" header,
// so both always show the same day summary.
export interface TodayTotals {
  users: number;
  printed: number;
}

export function computeTodayTotals(users: { total_printed: number }[]): TodayTotals {
  return {
    users: users.filter((u) => u.total_printed > 0).length,
    printed: users.reduce((sum, u) => sum + u.total_printed, 0),
  };
}

export function formatTodaySummary(totals: TodayTotals, waste: { error_sheets: number; blank_sheets: number }): string {
  const parts = [
    `${totals.users} usuário${totals.users !== 1 ? 's' : ''}`,
    `${totals.printed} folhas impressas`,
  ];
  if (waste.error_sheets > 0) parts.push(`${waste.error_sheets} erros`);
  if (waste.blank_sheets > 0) parts.push(`${waste.blank_sheets} em branco`);
  return parts.join(' · ');
}
