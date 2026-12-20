-- ============================================================================
-- DEVNAJI Platform — Site Settings Table (002_site_settings.sql)
-- Engine: InnoDB | Charset: utf8mb4_unicode_ci
-- ============================================================================

CREATE TABLE IF NOT EXISTS site_settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  setting_value TEXT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO site_settings (setting_key, setting_value) VALUES
  ('site_name', 'DevNaji'),
  ('hero_available', 'true'),
  ('contact_email', 'hello@devnaji.com'),
  ('notify_email', 'hello@devnaji.com'),
  ('whatsapp_number', '905355255446'),
  ('github_url', 'https://github.com/Ahmed-AL-Ghanmi'),
  ('linkedin_url', 'https://www.linkedin.com/in/ahmed-al-ghanmi-31b21b3b9/'),
  ('twitter_url', 'https://x.com/dev_naji'),
  ('instagram_url', 'https://www.instagram.com/dev.naji/'),
  ('facebook_url', 'https://www.facebook.com/profile.php?id=100079937750350'),
  ('stat_satisfaction', '98'),
  ('stat_projects', '10'),
  ('stat_experience', '5');
