-- Migration: add owner-related columns to users table
-- Adds: initial_intent, active_role, is_owner, owner_status

ALTER TABLE users
  ADD COLUMN IF NOT EXISTS initial_intent ENUM('tenant','owner') DEFAULT 'tenant',
  ADD COLUMN IF NOT EXISTS active_role ENUM('tenant','owner','admin') DEFAULT 'tenant',
  ADD COLUMN IF NOT EXISTS is_owner BOOLEAN DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS owner_status ENUM('pending','approved','rejected') DEFAULT NULL;

-- Optional: set owner_status for existing owner_verifications
-- (No automatic changes performed here)
