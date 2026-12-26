import { agentBoard } from "../../i18n/texts/agent";

/**
 * Bundled MEMORY excerpt. Docker often drops `*.md` and `.cursor/`.
 * Keep this free of secrets. Update when durable facts change.
 */
export const SHIPPED_MEMORY = `${agentBoard.sv.memory}\n`;
