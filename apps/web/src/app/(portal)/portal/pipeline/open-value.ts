/** Pipelinevärdet: offerter som ännu kan bli en affär. Samma urval som Översikt och Offerter. */
export function openQuoteTotalOre(
  stages: Record<string, { totalOre: number }>
): number {
  return (stages.DRAFT?.totalOre ?? 0) + (stages.SENT?.totalOre ?? 0);
}
