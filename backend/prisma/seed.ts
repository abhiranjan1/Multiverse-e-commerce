import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  const plans = await Promise.all([
    prisma.subscriptionPlan.upsert({
      where: { id: "plan_basic" },
      update: {},
      create: {
        id: "plan_basic",
        name: "Basic",
        price: 999,
        billingCycle: "monthly",
        maxProducts: 50,
        maxOrdersPerMonth: 200,
        commissionPercent: 12,
      },
    }),
    prisma.subscriptionPlan.upsert({
      where: { id: "plan_standard" },
      update: {},
      create: {
        id: "plan_standard",
        name: "Standard",
        price: 2999,
        billingCycle: "monthly",
        maxProducts: 500,
        maxOrdersPerMonth: 2000,
        commissionPercent: 8,
      },
    }),
    prisma.subscriptionPlan.upsert({
      where: { id: "plan_premium" },
      update: {},
      create: {
        id: "plan_premium",
        name: "Premium",
        price: 7999,
        billingCycle: "monthly",
        maxProducts: null,
        maxOrdersPerMonth: null,
        commissionPercent: 5,
      },
    }),
  ]);

  const categories = await Promise.all([
    prisma.category.upsert({
      where: { id: "cat_fashion" },
      update: {},
      create: { id: "cat_fashion", name: "Fashion" },
    }),
    prisma.category.upsert({
      where: { id: "cat_grocery" },
      update: {},
      create: { id: "cat_grocery", name: "Grocery" },
    }),
    prisma.category.upsert({
      where: { id: "cat_electronics" },
      update: {},
      create: { id: "cat_electronics", name: "Electronics" },
    }),
  ]);

  const adminPasswordHash = await bcrypt.hash("ChangeMe123!", 10);
  const admin = await prisma.user.upsert({
    where: { email: "admin@example.com" },
    update: {},
    create: {
      id: "user_admin",
      name: "Platform Admin",
      email: "admin@example.com",
      passwordHash: adminPasswordHash,
      role: "admin",
    },
  });

  const vendorOwnerPasswordHash = await bcrypt.hash("ChangeMe123!", 10);
  const vendorOwner = await prisma.user.upsert({
    where: { email: "priya@freshmart.example" },
    update: {},
    create: {
      name: "Priya Sharma",
      email: "priya@freshmart.example",
      passwordHash: vendorOwnerPasswordHash,
      role: "vendor_owner",
    },
  });

  // The seed script runs on every deploy/restart (start:prod), but Vendor
  // has no unique field to upsert on and Variant.sku is unique, so a plain
  // create() here would duplicate the vendor every restart and then crash
  // with a P2002 unique-constraint error on the second run. Guard on the
  // product's own sku instead: only seed the demo vendor/product once.
  const existingVariant = await prisma.variant.findUnique({ where: { sku: "RICE-1KG" } });
  if (!existingVariant) {
    const vendor = await prisma.vendor.create({
      data: {
        ownerUserId: vendorOwner.id,
        storeName: "FreshMart Grocery",
        category: "grocery",
        status: "active",
        subscription: {
          create: {
            planId: plans[1].id, // Standard
            status: "active",
            nextBillingDate: new Date(Date.now() + 30 * 86400000),
          },
        },
      },
    });

    await prisma.product.create({
      data: {
        vendorId: vendor.id,
        categoryId: categories[1].id, // Grocery
        title: "Basmati Rice",
        description: "Premium long-grain basmati rice.",
        status: "published",
        variants: {
          create: [
            { sku: "RICE-1KG", attributesJson: JSON.stringify({ weight: "1kg" }), price: 180, stockQty: 120 },
            { sku: "RICE-5KG", attributesJson: JSON.stringify({ weight: "5kg" }), price: 850, stockQty: 40 },
          ],
        },
      },
    });
  }

  console.log("Seed complete.");
  console.log(`Admin login: admin@example.com / ChangeMe123! (user id: ${admin.id})`);
  console.log(`Vendor owner login: priya@freshmart.example / ChangeMe123!`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
