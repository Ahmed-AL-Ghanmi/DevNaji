-- ============================================================================
-- DEVNAJI Platform — Quotations & Proposals (004_quotations.sql)
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci
-- ============================================================================

CREATE TABLE IF NOT EXISTS quotations (
  id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  quote_number VARCHAR(40) NOT NULL,
  client_id INT UNSIGNED NULL,
  inquiry_id INT UNSIGNED NULL,
  client_name VARCHAR(150) NOT NULL,
  client_email VARCHAR(190) NULL,
  project_title VARCHAR(200) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'USD',
  items JSON NOT NULL COMMENT 'Array of {title, qty, unit_price}',
  subtotal DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  discount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(12,2) NOT NULL DEFAULT 0.00,
  valid_until DATE NULL,
  status ENUM('draft', 'sent', 'accepted', 'rejected', 'expired') NOT NULL DEFAULT 'draft',
  notes TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_quotations_number (quote_number),
  KEY idx_quotations_status (status),
  CONSTRAINT fk_quotations_client FOREIGN KEY (client_id) REFERENCES clients(id) ON DELETE SET NULL,
  CONSTRAINT fk_quotations_inquiry FOREIGN KEY (inquiry_id) REFERENCES inquiries(id) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
