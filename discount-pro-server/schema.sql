-- Run this in phpMyAdmin's SQL tab after creating the `discount_pro` database.

CREATE TABLE IF NOT EXISTS brands (
  id INT AUTO_INCREMENT PRIMARY KEY,
  brand_name VARCHAR(100) NOT NULL,
  rating DECIMAL(2,1) DEFAULT 0,
  description TEXT,
  brand_logo VARCHAR(255),
  shop_link VARCHAR(255),
  category VARCHAR(50),
  is_sale_on BOOLEAN DEFAULT FALSE
);

CREATE TABLE IF NOT EXISTS coupons (
  id INT AUTO_INCREMENT PRIMARY KEY,
  brand_id INT NOT NULL,
  coupon_code VARCHAR(50),
  description TEXT,
  expiry_date DATE,
  condition_text VARCHAR(255),
  coupon_type VARCHAR(50),
  click_count INT DEFAULT 0,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);

-- Registered users (linked to Firebase by firebase_uid, not a password store)
CREATE TABLE IF NOT EXISTS users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  firebase_uid VARCHAR(128) NOT NULL UNIQUE,
  name VARCHAR(100),
  email VARCHAR(150),
  photo_url VARCHAR(255),
  is_admin BOOLEAN DEFAULT FALSE,
  is_blocked BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Which brands a user has bookmarked
CREATE TABLE IF NOT EXISTS favorites (
  id INT AUTO_INCREMENT PRIMARY KEY,
  firebase_uid VARCHAR(128) NOT NULL,
  brand_id INT NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE,
  UNIQUE KEY unique_favorite (firebase_uid, brand_id)
);

-- User-submitted brand reviews
CREATE TABLE IF NOT EXISTS reviews (
  id INT AUTO_INCREMENT PRIMARY KEY,
  brand_id INT NOT NULL,
  firebase_uid VARCHAR(128) NOT NULL,
  user_name VARCHAR(100),
  rating INT NOT NULL,
  comment TEXT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (brand_id) REFERENCES brands(id) ON DELETE CASCADE
);
