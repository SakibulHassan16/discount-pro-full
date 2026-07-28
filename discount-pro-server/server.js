import express from "express";
import cors from "cors";
import dotenv from "dotenv";
import pool from "./db.js";

dotenv.config();

const app = express();
app.use(cors({ origin: process.env.CLIENT_URL }));
app.use(express.json());

// Reshape a flat coupon row back into the shape the React app expects
const formatCoupon = (row) => ({
  id: row.id,
  coupon_code: row.coupon_code,
  description: row.description,
  expiry_date: row.expiry_date,
  condition: row.condition_text,
  coupon_type: row.coupon_type,
});

// Reshape a brand row (+ its coupons) into the original brand.json shape
const formatBrand = (brand, coupons) => ({
  _id: brand.id,
  brand_name: brand.brand_name,
  rating: Number(brand.rating),
  description: brand.description,
  brand_logo: brand.brand_logo,
  shop_link: brand.shop_link,
  category: brand.category,
  isSaleOn: !!brand.is_sale_on,
  coupons: coupons.map(formatCoupon),
});

// Simple admin check: the frontend sends the logged-in user's Firebase UID
// in a header, we look them up and confirm is_admin = true before allowing
// access to any /admin/* route.
const requireAdmin = async (req, res, next) => {
  try {
    const uid = req.headers["x-firebase-uid"];
    if (!uid) {
      return res.status(401).json({ message: "Missing user identity" });
    }
    const [rows] = await pool.query(
      "SELECT is_admin FROM users WHERE firebase_uid = ?",
      [uid]
    );
    if (rows.length === 0 || !rows[0].is_admin) {
      return res.status(403).json({ message: "Admin access only" });
    }
    next();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to verify admin access" });
  }
};

// GET /admin/stats - top-level numbers for the dashboard
app.get("/admin/stats", requireAdmin, async (req, res) => {
  try {
    const [[{ totalUsers }]] = await pool.query(
      "SELECT COUNT(*) AS totalUsers FROM users"
    );
    const [[{ totalBrands }]] = await pool.query(
      "SELECT COUNT(*) AS totalBrands FROM brands"
    );
    const [[{ totalCoupons }]] = await pool.query(
      "SELECT COUNT(*) AS totalCoupons FROM coupons"
    );
    const [[{ totalClicks }]] = await pool.query(
      "SELECT COALESCE(SUM(click_count), 0) AS totalClicks FROM coupons"
    );
    const [[{ totalFavorites }]] = await pool.query(
      "SELECT COUNT(*) AS totalFavorites FROM favorites"
    );
    const [[{ totalReviews }]] = await pool.query(
      "SELECT COUNT(*) AS totalReviews FROM reviews"
    );

    const [topCoupons] = await pool.query(
      `SELECT c.coupon_code, c.click_count, b.brand_name
       FROM coupons c
       JOIN brands b ON b.id = c.brand_id
       ORDER BY c.click_count DESC
       LIMIT 5`
    );

    const [recentUsers] = await pool.query(
      "SELECT name, email, created_at FROM users ORDER BY created_at DESC LIMIT 5"
    );

    res.json({
      totalUsers,
      totalBrands,
      totalCoupons,
      totalClicks,
      totalFavorites,
      totalReviews,
      topCoupons,
      recentUsers,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch stats" });
  }
});

// GET /admin/users - full user list
app.get("/admin/users", requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, firebase_uid, name, email, created_at, is_admin, is_blocked FROM users ORDER BY created_at DESC"
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch users" });
  }
});

// PATCH /admin/users/:uid/block - block or unblock a user
app.patch("/admin/users/:uid/block", requireAdmin, async (req, res) => {
  try {
    const requestingUid = req.headers["x-firebase-uid"];
    if (req.params.uid === requestingUid) {
      return res.status(400).json({ message: "You can't block your own account" });
    }

    const { blocked } = req.body;
    await pool.query(
      "UPDATE users SET is_blocked = ? WHERE firebase_uid = ?",
      [!!blocked, req.params.uid]
    );
    res.json({ message: blocked ? "User blocked" : "User unblocked" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to update user" });
  }
});

// DELETE /admin/users/:uid - remove a user's data from MySQL
// Note: this does NOT delete their Firebase login (that needs the Firebase
// Admin SDK, a separate setup) - it removes their MySQL profile, favorites,
// and reviews, and blocks them so they can no longer use the site even
// though their Firebase account can still technically log in.
app.delete("/admin/users/:uid", requireAdmin, async (req, res) => {
  try {
    const requestingUid = req.headers["x-firebase-uid"];
    if (req.params.uid === requestingUid) {
      return res.status(400).json({ message: "You can't delete your own account" });
    }

    await pool.query("DELETE FROM favorites WHERE firebase_uid = ?", [req.params.uid]);
    await pool.query("DELETE FROM reviews WHERE firebase_uid = ?", [req.params.uid]);
    await pool.query("DELETE FROM users WHERE firebase_uid = ?", [req.params.uid]);

    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to delete user" });
  }
});


// PATCH /admin/users/:uid/role - promote or demote a user to/from admin
app.patch("/admin/users/:uid/role", requireAdmin, async (req, res) => {
  try {
    const requestingUid = req.headers["x-firebase-uid"];
    if (req.params.uid === requestingUid) {
      return res.status(400).json({ message: "You can't change your own admin role" });
    }

    const { isAdmin } = req.body;
    await pool.query(
      "UPDATE users SET is_admin = ? WHERE firebase_uid = ?",
      [!!isAdmin, req.params.uid]
    );
    res.json({ message: isAdmin ? "User promoted to admin" : "Admin access removed" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to update role" });
  }
});

// GET /admin/coupons - every coupon across every brand, for the management table
app.get("/admin/coupons", requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT c.*, b.brand_name
       FROM coupons c
       JOIN brands b ON b.id = c.brand_id
       ORDER BY c.id DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch coupons" });
  }
});

// PUT /coupons/:id - edit a coupon
app.put("/coupons/:id", requireAdmin, async (req, res) => {
  try {
    const { coupon_code, description, expiry_date, condition, coupon_type } = req.body;
    await pool.query(
      `UPDATE coupons SET coupon_code = ?, description = ?, expiry_date = ?, condition_text = ?, coupon_type = ?
       WHERE id = ?`,
      [coupon_code, description, expiry_date, condition, coupon_type, req.params.id]
    );
    res.json({ message: "Coupon updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to update coupon" });
  }
});

// DELETE /coupons/:id - remove a coupon
app.delete("/coupons/:id", requireAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM coupons WHERE id = ?", [req.params.id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to delete coupon" });
  }
});

// GET /admin/reviews - every review across every brand, for moderation
app.get("/admin/reviews", requireAdmin, async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT r.*, b.brand_name
       FROM reviews r
       JOIN brands b ON b.id = r.brand_id
       ORDER BY r.created_at DESC`
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
});

// DELETE /admin/reviews/:id - remove an inappropriate review
app.delete("/admin/reviews/:id", requireAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM reviews WHERE id = ?", [req.params.id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to delete review" });
  }
});


app.get("/brands", async (req, res) => {
  try {
    const [brands] = await pool.query("SELECT * FROM brands ORDER BY id");
    const [coupons] = await pool.query("SELECT * FROM coupons");

    const result = brands.map((brand) =>
      formatBrand(
        brand,
        coupons.filter((c) => c.brand_id === brand.id)
      )
    );

    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch brands" });
  }
});

// GET /brands/:id - a single brand with its coupons
app.get("/brands/:id", async (req, res) => {
  try {
    const [brands] = await pool.query("SELECT * FROM brands WHERE id = ?", [
      req.params.id,
    ]);
    if (brands.length === 0) {
      return res.status(404).json({ message: "Brand not found" });
    }
    const [coupons] = await pool.query(
      "SELECT * FROM coupons WHERE brand_id = ?",
      [req.params.id]
    );
    res.json(formatBrand(brands[0], coupons));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch brand" });
  }
});

// POST /brands - add a new brand (coupons can be added separately)
app.post("/brands", requireAdmin, async (req, res) => {
  try {
    const {
      brand_name,
      rating,
      description,
      brand_logo,
      shop_link,
      category,
      isSaleOn,
    } = req.body;

    const [result] = await pool.query(
      `INSERT INTO brands (brand_name, rating, description, brand_logo, shop_link, category, is_sale_on)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [brand_name, rating, description, brand_logo, shop_link, category, !!isSaleOn]
    );

    res.status(201).json({ id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to create brand" });
  }
});

// PUT /brands/:id - edit an existing brand
app.put("/brands/:id", requireAdmin, async (req, res) => {
  try {
    const {
      brand_name,
      rating,
      description,
      brand_logo,
      shop_link,
      category,
      isSaleOn,
    } = req.body;

    await pool.query(
      `UPDATE brands SET brand_name = ?, rating = ?, description = ?, brand_logo = ?, shop_link = ?, category = ?, is_sale_on = ?
       WHERE id = ?`,
      [brand_name, rating, description, brand_logo, shop_link, category, !!isSaleOn, req.params.id]
    );

    res.json({ message: "Brand updated" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to update brand" });
  }
});

// POST /brands/:id/coupons - add a coupon to a brand
app.post("/brands/:id/coupons", requireAdmin, async (req, res) => {
  try {
    const { coupon_code, description, expiry_date, condition, coupon_type } =
      req.body;

    const [result] = await pool.query(
      `INSERT INTO coupons (brand_id, coupon_code, description, expiry_date, condition_text, coupon_type)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [req.params.id, coupon_code, description, expiry_date, condition, coupon_type]
    );

    res.status(201).json({ id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to create coupon" });
  }
});

// DELETE /brands/:id - remove a brand (coupons cascade automatically)
app.delete("/brands/:id", requireAdmin, async (req, res) => {
  try {
    await pool.query("DELETE FROM brands WHERE id = ?", [req.params.id]);
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to delete brand" });
  }
});

// ===================== ROOT =====================

// GET / - a tiny landing page so visiting http://localhost:5000 in a browser
// doesn't just say "Cannot GET /". Lists the available endpoints for
// quick reference while developing.
app.get("/", (req, res) => {
  res.json({
    name: "Discount PRO API",
    status: "running",
    message: "Welcome! The API is live. See the endpoints below.",
    endpoints: {
      brands: {
        list: "GET /brands",
        one: "GET /brands/:id",
        reviews: "GET /brands/:id/reviews",
        addReview: "POST /brands/:id/reviews",
        create: "POST /brands (admin)",
        update: "PUT /brands/:id (admin)",
        delete: "DELETE /brands/:id (admin)",
        addCoupon: "POST /brands/:id/coupons (admin)",
      },
      coupons: {
        click: "POST /coupons/:id/click",
        update: "PUT /coupons/:id (admin)",
        delete: "DELETE /coupons/:id (admin)",
        adminList: "GET /admin/coupons (admin)",
      },
      users: {
        create: "POST /users",
        get: "GET /users/:uid",
      },
      favorites: {
        list: "GET /favorites/:uid",
        add: "POST /favorites",
        remove: "DELETE /favorites/:uid/:brandId",
      },
      admin: {
        stats: "GET /admin/stats (admin)",
        users: "GET /admin/users (admin)",
        block: "PATCH /admin/users/:uid/block (admin)",
        role: "PATCH /admin/users/:uid/role (admin)",
        deleteUser: "DELETE /admin/users/:uid (admin)",
        reviews: "GET /admin/reviews (admin)",
        deleteReview: "DELETE /admin/reviews/:id (admin)",
      },
    },
  });
});

// ===================== USERS =====================

// POST /users - create a user profile after Firebase registration
// (upsert: if the firebase_uid already exists, just update their info)
app.post("/users", async (req, res) => {
  try {
    const { firebase_uid, name, email, photo_url } = req.body;
    if (!firebase_uid) {
      return res.status(400).json({ message: "firebase_uid is required" });
    }

    await pool.query(
      `INSERT INTO users (firebase_uid, name, email, photo_url)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE name = VALUES(name), email = VALUES(email), photo_url = VALUES(photo_url)`,
      [firebase_uid, name, email, photo_url]
    );

    res.status(201).json({ message: "User saved" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to save user" });
  }
});

// GET /users/:uid - fetch a stored user profile
app.get("/users/:uid", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM users WHERE firebase_uid = ?",
      [req.params.uid]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: "User not found" });
    }
    res.json(rows[0]);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch user" });
  }
});

// ===================== COUPON CLICKS =====================

// POST /coupons/:id/click - fires every time someone copies a coupon code
app.post("/coupons/:id/click", async (req, res) => {
  try {
    await pool.query(
      "UPDATE coupons SET click_count = click_count + 1 WHERE id = ?",
      [req.params.id]
    );
    const [rows] = await pool.query(
      "SELECT click_count FROM coupons WHERE id = ?",
      [req.params.id]
    );
    res.json({ click_count: rows[0]?.click_count ?? null });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to record click" });
  }
});

// ===================== FAVORITES =====================

// GET /favorites/:uid - all brand_ids a user has favorited
app.get("/favorites/:uid", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT brand_id FROM favorites WHERE firebase_uid = ?",
      [req.params.uid]
    );
    res.json(rows.map((r) => r.brand_id));
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch favorites" });
  }
});

// POST /favorites - bookmark a brand
app.post("/favorites", async (req, res) => {
  try {
    const { firebase_uid, brand_id } = req.body;
    await pool.query(
      "INSERT IGNORE INTO favorites (firebase_uid, brand_id) VALUES (?, ?)",
      [firebase_uid, brand_id]
    );
    res.status(201).json({ message: "Added to favorites" });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to add favorite" });
  }
});

// DELETE /favorites/:uid/:brandId - remove a bookmark
app.delete("/favorites/:uid/:brandId", async (req, res) => {
  try {
    await pool.query(
      "DELETE FROM favorites WHERE firebase_uid = ? AND brand_id = ?",
      [req.params.uid, req.params.brandId]
    );
    res.status(204).send();
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to remove favorite" });
  }
});

// ===================== REVIEWS =====================

// GET /brands/:id/reviews - all reviews for a brand
app.get("/brands/:id/reviews", async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM reviews WHERE brand_id = ? ORDER BY created_at DESC",
      [req.params.id]
    );
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to fetch reviews" });
  }
});

// POST /brands/:id/reviews - submit a review
app.post("/brands/:id/reviews", async (req, res) => {
  try {
    const { firebase_uid, user_name, rating, comment } = req.body;
    if (!firebase_uid || !rating) {
      return res.status(400).json({ message: "firebase_uid and rating are required" });
    }

    const [result] = await pool.query(
      `INSERT INTO reviews (brand_id, firebase_uid, user_name, rating, comment)
       VALUES (?, ?, ?, ?, ?)`,
      [req.params.id, firebase_uid, user_name, rating, comment]
    );

    res.status(201).json({ id: result.insertId });
  } catch (err) {
    console.error(err);
    res.status(500).json({ message: "Failed to submit review" });
  }
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`Discount PRO API running on http://localhost:${PORT}`);
});
