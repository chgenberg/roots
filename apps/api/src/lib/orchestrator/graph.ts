/**
 * Roots graph — shared by Cursor (orchestrator skill) and /portal/agenten.
 * Coordinates are percent of the SVG viewBox (0–100).
 */

import { agentGraph } from "../../i18n/texts/agent-graph";
import type { UiLocale } from "../ui-locale";

export type DomainId =
  | "public"
  | "auth"
  | "shop"
  | "fundraising"
  | "portal"
  | "admin"
  | "email"
  | "money";

export const DOMAIN_IDS: DomainId[] = [
  "public",
  "auth",
  "shop",
  "fundraising",
  "portal",
  "admin",
  "email",
  "money",
];

export function isDomainId(value: string): value is DomainId {
  return (DOMAIN_IDS as string[]).includes(value);
}

export type LayerId = "ingress" | "brain" | "roles" | "spine" | "outbound";

type DomainNode = {
  id: DomainId;
  layer: LayerId;
  x: number;
  y: number;
  files: string[];
  apis: string[];
  pulseKey?: string;
};

type EdgeId = keyof typeof agentGraph.edges;

type GraphEdge = {
  id: EdgeId;
  from: DomainId;
  to: DomainId;
};

type PlaybookStep = {
  edgeId: EdgeId;
  nodeId: DomainId;
};

type Playbook = {
  id: keyof typeof agentGraph.playbooks;
  steps: PlaybookStep[];
};

const LAYERS: LayerId[] = ["ingress", "brain", "roles", "spine", "outbound"];

export const NODES: DomainNode[] = [
  {
    id: "public",
    layer: "ingress",
    x: 14,
    y: 16,
    files: [
      "apps/web/src/app/(marketing)/page.tsx",
      "apps/web/src/app/(marketing)/foreningsliv/page.tsx",
    ],
    apis: [],
  },
  {
    id: "auth",
    layer: "ingress",
    x: 38,
    y: 16,
    files: [
      "apps/api/src/routes/auth.ts",
      "apps/web/src/middleware.ts",
    ],
    apis: ["/v1/auth"],
  },
  {
    id: "shop",
    layer: "spine",
    x: 66,
    y: 16,
    files: [
      "apps/api/src/routes/shop.ts",
      "apps/api/src/routes/checkout.ts",
      "apps/web/src/app/(marketing)/produkter/page.tsx",
    ],
    apis: ["/v1/shop", "/v1/checkout"],
  },
  {
    id: "fundraising",
    layer: "roles",
    x: 16,
    y: 44,
    files: [
      "apps/api/src/routes/dashboard.ts",
      "apps/api/src/routes/association.ts",
      "apps/web/src/app/(fundraising)/forening/page.tsx",
    ],
    apis: ["/v1/dashboard", "/v1/association"],
  },
  {
    id: "portal",
    layer: "roles",
    x: 42,
    y: 44,
    files: [
      "apps/api/src/routes/portal.ts",
      "apps/api/src/routes/sales.ts",
      "apps/web/src/app/(portal)/portal/portal-shell.tsx",
    ],
    apis: ["/v1/portal", "/v1/sales"],
  },
  {
    id: "admin",
    layer: "roles",
    x: 72,
    y: 44,
    files: [
      "apps/api/src/lib/orchestrator/graph.ts",
      "apps/api/src/routes/admin.ts",
      "apps/web/src/app/(portal)/portal/agenten/page.tsx",
    ],
    apis: ["/v1/admin/orchestrator"],
    pulseKey: "pending-orgs",
  },
  {
    id: "email",
    layer: "outbound",
    x: 28,
    y: 74,
    files: ["apps/api/src/lib/email/index.ts"],
    apis: [],
    pulseKey: "email-paused",
  },
  {
    id: "money",
    layer: "outbound",
    x: 64,
    y: 74,
    files: [
      "apps/api/src/routes/payouts.ts",
      "apps/api/src/routes/settlement.ts",
      "packages/db/src/schema/payouts.ts",
    ],
    apis: ["/v1/payouts", "/v1/settlement"],
    pulseKey: "pending-payouts",
  },
];

export const EDGES: GraphEdge[] = [
  { id: "public-auth", from: "public", to: "auth" },
  { id: "public-shop", from: "public", to: "shop" },
  { id: "auth-fundraising", from: "auth", to: "fundraising" },
  { id: "auth-portal", from: "auth", to: "portal" },
  { id: "auth-admin", from: "auth", to: "admin" },
  { id: "fundraising-email", from: "fundraising", to: "email" },
  { id: "fundraising-money", from: "fundraising", to: "money" },
  { id: "shop-money", from: "shop", to: "money" },
  { id: "admin-email", from: "admin", to: "email" },
  { id: "admin-money", from: "admin", to: "money" },
];

export const PLAYBOOKS: Playbook[] = [
  {
    id: "supporter-buy",
    steps: [
      { edgeId: "public-shop", nodeId: "public" },
      { edgeId: "shop-money", nodeId: "shop" },
      { edgeId: "shop-money", nodeId: "money" },
    ],
  },
  {
    id: "club-campaign",
    steps: [
      { edgeId: "public-auth", nodeId: "public" },
      { edgeId: "auth-fundraising", nodeId: "auth" },
      { edgeId: "fundraising-email", nodeId: "fundraising" },
      { edgeId: "fundraising-money", nodeId: "money" },
    ],
  },
  {
    id: "payout",
    steps: [
      { edgeId: "fundraising-money", nodeId: "fundraising" },
      { edgeId: "admin-money", nodeId: "admin" },
      { edgeId: "admin-money", nodeId: "money" },
    ],
  },
];

export const NODE_BY_ID: Record<DomainId, DomainNode> = Object.fromEntries(
  NODES.map((n) => [n.id, n])
) as Record<DomainId, DomainNode>;

export const EDGE_BY_ID: Record<string, GraphEdge> = Object.fromEntries(
  EDGES.map((e) => [e.id, e])
);

export function publicGraph(locale: UiLocale = "sv") {
  return {
    layers: LAYERS.map((id) => ({ id, label: agentGraph.layers[id][locale] })),
    nodes: NODES.map((node) => ({ ...node, ...agentGraph.nodes[node.id][locale] })),
    edges: EDGES.map((edge) => ({ ...edge, label: agentGraph.edges[edge.id][locale] })),
    playbooks: PLAYBOOKS.map((book) => {
      const { title, blurb, steps } = agentGraph.playbooks[book.id][locale];
      return {
        ...book,
        title,
        blurb,
        steps: book.steps.map((step, i) => ({ ...step, note: steps[i] })),
      };
    }),
  };
}
