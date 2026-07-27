// One-time migration: reads data/brand.json and inserts it into MySQL.
// Run once with: npm run migrate
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import pool from "./db.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const run = async () => {
  const raw = fs.readFileSync(path.join(__dirname, "data/brand.json"), "utf-8");
  const brands = JSON.parse(raw);

  console.log(`Found ${brands.length} brands in brand.json. Importing...`);

  for (const brand of brands) {
    const [result] = await pool.query(
      `INSERT INTO brands (brand_name, rating, description, brand_logo, shop_link, category, is_sale_on)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        brand.brand_name,
        brand.rating,
        brand.description,
        brand.brand_logo,
        brand.shop_link,
        brand.category,
        !!brand.isSaleOn,
      ]
    );

    const brandId = result.insertId;

    for (const coupon of brand.coupons || []) {
      await pool.query(
        `INSERT INTO coupons (brand_id, coupon_code, description, expiry_date, condition_text, coupon_type)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          brandId,
          coupon.coupon_code,
          coupon.description,
          coupon.expiry_date,
          coupon.condition,
          coupon.coupon_type,
        ]
      );
    }

    console.log(`  ✓ ${brand.brand_name} (${(brand.coupons || []).length} coupons)`);
  }

  console.log("Migration complete.");
  process.exit(0);
};

run().catch((err) => {
  console.error("Migration failed:", err);
  process.exit(1);
});
