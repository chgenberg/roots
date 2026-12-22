import { Hono } from "hono";
import { eq, and, sql, inArray, getTableColumns } from "drizzle-orm";
import {
  LOCKED_MARGIN_PERCENT,
  REVENUE_ORDER_STATUSES,
  isHomeDeliveryAvailable,
  publicSellerName,
} from "@roots/contracts";
import { db } from "@roots/db";
import {
  sellers,
  teams,
  campaigns,
  organizations,
  customerOrders,
  products,
  users,
  bundles,
  bundleProducts,
} from "@roots/db/schema";
import { childLogger } from "../lib/logger";
import { goodsSumSql } from "../lib/order-money";
import { resolveCampaignCatalog, catalogToList } from "../lib/campaign-catalog";
import { resolveUiLocale, uiError } from "../lib/ui-locale";
import { loadOrgBrand } from "../lib/club-brand";
import { getShippingSettings } from "../lib/platform-settings";
import { isOrgApprovedForPublicSales } from "../lib/org-approval";
import { shopOrderAvailability } from "../lib/shop-availability";
import { guardianApprovalPendingSql } from "../lib/guardian-approval";
import { stockholmDateIso } from "../lib/date";
import {
  localizedProductDescription,
  localizedProductName,
} from "../lib/product-i18n";
import {
  localizeDemoCampaignFields,
  localizeDemoOrgName,
  localizeDemoTeamName,
} from "../lib/demo-i18n";

const log = childLogger("shop");

export const shop = new Hono();

shop.get("/by-slug/:slug", async (c) => {
  const slug = c.req.param("slug");
  const locale = resolveUiLocale(c);

  try {
    const [seller] = await db
      .select({
        ...getTableColumns(sellers),
        guardianApprovalPending: guardianApprovalPendingSql(sellers.userId),
      })
      .from(sellers)
      .where(eq(sellers.shopSlug, slug))
      .limit(1);

    // En webbläsare får spara 404 och 410 om inget annat sägs. Då hade en
    // butik som öppnats igen fortsatt att se stängd ut.
    c.header("Cache-Control", "no-store");
    if (!seller) {
      return c.json({ error: uiError(locale, "shopNotFound") }, 404);
    }

    // En pausad säljare visar inget ur butiken men svarar 410, som kassan, så
    // att köparen får veta att länken är rätt. Är kontot på väg att raderas
    // finns butiken inte längre.
    if (seller.status !== "ACTIVE") {
      const [account] = await db
        .select({ deletedAt: users.deletedAt, scheduledDeletionAt: users.scheduledDeletionAt })
        .from(users)
        .where(eq(users.id, seller.userId))
        .limit(1);
      if (!account || account.deletedAt || account.scheduledDeletionAt) {
        return c.json({ error: uiError(locale, "shopNotFound") }, 404);
      }
      return c.json({ error: uiError(locale, "shopPaused") }, 410);
    }

    // Under 18 år och vårdnadshavaren har inte godkänt: bara lag och
    // förening, inget om barnet (namn, bild, mål, meddelande) och inga
    // produkter.
    if (seller.guardianApprovalPending) {
      const [pendingTeam] = await db
        .select({ name: teams.name, orgId: teams.orgId })
        .from(teams)
        .where(eq(teams.id, seller.teamId))
        .limit(1);
      const [pendingOrg] = pendingTeam
        ? await db
            .select({ name: organizations.name })
            .from(organizations)
            .where(eq(organizations.id, pendingTeam.orgId))
            .limit(1)
        : [];
      return c.json({
        guardianApprovalPending: true,
        acceptsOrders: false,
        reason: "GUARDIAN_APPROVAL_PENDING",
        teamName: pendingTeam ? localizeDemoTeamName(locale, pendingTeam.name) : null,
        associationName: pendingOrg ? localizeDemoOrgName(locale, pendingOrg.name) : null,
      });
    }

    const [team] = await db
      .select()
      .from(teams)
      .where(eq(teams.id, seller.teamId))
      .limit(1);

    const [campaign] = await db
      .select()
      .from(campaigns)
      .where(eq(campaigns.id, seller.campaignId))
      .limit(1);

    const [org] = team
      ? await db
          .select({ name: organizations.name })
          .from(organizations)
          .where(eq(organizations.id, team.orgId))
          .limit(1)
      : [null];

    // Butiken visar kampanjens katalog med kampanjens priser, så att det
    // kunden ser är exakt det kassan sedan tar betalt för.
    const rawProducts = campaign
      ? catalogToList(await resolveCampaignCatalog(campaign.id)).map(
          // effectivePriceOre och sortOrder är interna för katalogupp-
          // slagningen. Butikens svarsform ska se ut som en produkt, inte
          // som en kampanjrad, så priset skrivs in i priceOre och hjälp-
          // fälten faller bort.
          ({ effectivePriceOre, sortOrder: _sortOrder, ...product }) => ({
            ...product,
            priceOre: effectivePriceOre,
          })
        )
      : await db.select().from(products).where(eq(products.active, true));
    const productList = rawProducts.map((p) => ({
      ...p,
      name: localizedProductName(locale, {
        slug: p.slug,
        sku: p.sku,
        fallback: p.name,
      }),
      description: localizedProductDescription(locale, {
        slug: p.slug,
        sku: p.sku,
        fallback: p.description ?? "",
      }),
    }));
    const bundleList = await db.select().from(bundles);
    const bundleProductLinks = await db.select().from(bundleProducts);

    // Målprogressen supportern ser ska matcha säljarens/dashboardens
    // siffror och avräkningen: alla betalda ordrar, även utanför säljperioden.
    const soldResult = await db
      .select({ total: goodsSumSql })
      .from(customerOrders)
      .where(
        and(
          eq(customerOrders.sellerId, seller.id),
          inArray(customerOrders.status, REVENUE_ORDER_STATUSES)
        )
      );

    const totalSoldOre = Number(soldResult[0]?.total || 0);

    const orderCountResult = await db
      .select({ count: sql<number>`COUNT(*)` })
      .from(customerOrders)
      .where(
        and(
          eq(customerOrders.sellerId, seller.id),
          inArray(customerOrders.status, REVENUE_ORDER_STATUSES)
        )
      );

    const orderCount = Number(orderCountResult[0]?.count || 0);

    const demoCampaign = campaign
      ? localizeDemoCampaignFields(locale, campaign)
      : null;

    const shippingSettings = await getShippingSettings();
    const ordering = shopOrderAvailability({
      campaign: team && campaign ? campaign : null,
      orgApproved: team ? await isOrgApprovedForPublicSales(team.orgId) : false,
      shipping: shippingSettings,
      today: stockholmDateIso(),
    });

    return c.json({
      seller: {
        id: seller.id,
        // Publikt svar: bara förnamn och efternamnets initial.
        displayName: publicSellerName(seller.displayName),
        shopSlug: seller.shopSlug,
        individualGoal: seller.individualGoal,
      },
      team: team
        ? { id: team.id, name: localizeDemoTeamName(locale, team.name) }
        : null,
      campaign: campaign
        ? {
            id: campaign.id,
            name: demoCampaign!.name,
            story: demoCampaign!.story,
            description: demoCampaign!.description,
            startDate: campaign.startDate,
            endDate: campaign.endDate,
            deliveryDate: campaign.deliveryDate ?? null,
            goalType: campaign.goalType,
            goalValue: campaign.goalValue,
            deliveryType: campaign.deliveryType,
            status: campaign.status,
          }
        : null,
      // Kassans spärrar räknade i förväg, så att shoppen bara visar köpknappar
      // när köpet går igenom. Skälet är en kod som webben översätter.
      acceptsOrders: ordering.acceptsOrders,
      closedReason: ordering.reason,
      // Föreningens andel av varupriset, samma procent som kassan låser på
      // ordern. Bara för visning.
      clubSharePercent: LOCKED_MARGIN_PERCENT,
      // Frakten vid hemleverans är Roots inställning och samma för alla
      // kampanjer. Kassan räknar med de här värdena, och API:t räknar om
      // med samma funktion när ordern skapas.
      shipping: {
        homeDeliveryAvailable: isHomeDeliveryAvailable(shippingSettings),
        homeDeliveryFeeOre: shippingSettings.homeDeliveryFeeOre,
        freeShippingThresholdOre: shippingSettings.freeShippingThresholdOre,
      },
      organization: org
        ? {
            name: localizeDemoOrgName(locale, org.name),
            brand: await loadOrgBrand(team?.orgId).catch(() => null),
          }
        : null,
      products: productList,
      bundles: bundleList.map((b) => ({
        ...b,
        productIds: bundleProductLinks
          .filter((bp) => bp.bundleId === b.id)
          .map((bp) => bp.productId),
      })),
      stats: {
        totalSoldOre,
        orderCount,
      },
    });
  } catch (err) {
    log.error({ err }, "Failed to fetch shop by slug");
    return c.json({ error: uiError(locale, "somethingWrong") }, 500);
  }
});

shop.get("/products", async (c) => {
  const locale = resolveUiLocale(c);
  try {
    const productList = await db
      .select()
      .from(products)
      .where(eq(products.active, true));

    const bundleList = await db.select().from(bundles);

    return c.json({
      products: productList.map((p) => ({
        ...p,
        name: localizedProductName(locale, {
          slug: p.slug,
          sku: p.sku,
          fallback: p.name,
        }),
        description: localizedProductDescription(locale, {
          slug: p.slug,
          sku: p.sku,
          fallback: p.description ?? "",
        }),
      })),
      bundles: bundleList,
    });
  } catch {
    return c.json({ products: [], bundles: [] });
  }
});
