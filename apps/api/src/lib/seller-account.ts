/**
 * Raderat konto, eller en säljare vars vårdnadshavare nekat: syns och räknas
 * inte längre hos laget eller föreningen. En pausad säljare räknas.
 */
export function sellerAccountClosed(s: {
  status: string;
  deletedAt: Date | null;
  scheduledDeletionAt: Date | null;
}): boolean {
  return !!s.deletedAt || (s.status === "INACTIVE" && !!s.scheduledDeletionAt);
}
