-- Synthetic seed data for testing
-- All names and amounts are fictional
-- Designed to cover acceptance criteria across FIN-51, FIN-47, FIN-50, FIN-14, FIN-49

-- Students (created_at reflects when they enrolled)
INSERT INTO students (id, name, course, status, created_at) VALUES
  (1, 'Aarav Mehta',    'SAT',       'active',  '2026-09-15 10:00:00'),
  (2, 'Priya Sharma',   'SAT',       'active',  '2026-09-20 11:30:00'),
  (3, 'Omkar Desai',    'IB Math',   'active',  '2026-10-01 09:15:00'),
  (4, 'Riya Shetty',    'SAT',       'active',  '2026-10-05 14:00:00'),  -- twin
  (5, 'Rohan Shetty',   'IB English','active',  '2026-10-05 14:00:00'),  -- twin
  (6, 'Neha Gupta',     'SAT',       'active',  '2026-11-10 16:45:00'),
  (7, 'Arjun Patel',    'IB Math',   'active',  '2026-12-01 10:30:00'),
  (8, 'Zara Khan',      'SAT',       'active',  '2026-12-18 09:00:00');

-- Parents / Payers (the family map)
INSERT INTO parents (id, name, relationship, student_id, is_payer, notes) VALUES
  (1,  'Rajesh Mehta',    'father',  1, 1, NULL),
  (2,  'Sunita Mehta',    'mother',  1, 0, NULL),
  (3,  'Vikram Sharma',   'father',  2, 1, NULL),
  (4,  'Rajat Agarwal',   'father',  3, 1, NULL),     -- known payer for Omkar
  (5,  'K S Trading Co',  'company', 4, 1, 'Pays for both Shetty twins'),
  (6,  'K S Trading Co',  'company', 5, 1, 'Pays for both Shetty twins'),
  (7,  'Amit Gupta',      'father',  6, 1, NULL),
  (8,  'Deepak Patel',    'father',  7, 1, NULL),
  (9,  'Farhan Khan',     'father',  8, 1, NULL);

-- Fee plans
-- Aarav: SAT package ₹278,480 (₹236,000 + 18% GST = ₹278,480), 2 installments
INSERT INTO fee_plans (id, student_id, course, total_paise, currency, gst_rate, is_standard_fee) VALUES
  (1, 1, 'SAT',       27848000, 'INR', 18, 1),
  (2, 2, 'SAT',       27848000, 'INR', 18, 1),
  (3, 3, 'IB Math',   22420000, 'INR', 18, 1),
  (4, 4, 'SAT',       27848000, 'INR', 18, 1),
  (5, 5, 'IB English',22420000, 'INR', 18, 1),
  (6, 6, 'SAT',       27848000, 'INR', 18, 0),   -- non-standard fee
  (7, 7, 'IB Math',   22420000, 'INR', 18, 1),
  (8, 8, 'SAT',       27848000, 'INR', 18, 1);

-- Update Neha's plan to show standard vs agreed
UPDATE fee_plans SET standard_paise = 27848000, total_paise = 23600000 WHERE id = 6;

-- Installments
-- Aarav: 2 x ₹139,240 — first paid, second due 01/04
INSERT INTO installments (id, fee_plan_id, number, amount_paise, due_date, status) VALUES
  (1,  1, 1, 13924000, '2027-02-01', 'paid'),
  (2,  1, 2, 13924000, '2027-04-01', 'unpaid'),
  -- Priya: 2 x ₹139,240 — both unpaid, first overdue
  (3,  2, 1, 13924000, '2026-12-01', 'unpaid'),
  (4,  2, 2, 13924000, '2027-03-01', 'unpaid'),
  -- Omkar: 2 x ₹112,100
  (5,  3, 1, 11210000, '2027-02-01', 'unpaid'),
  (6,  3, 2, 11210000, '2027-04-01', 'unpaid'),
  -- Riya Shetty: 2 x ₹139,240
  (7,  4, 1, 13924000, '2027-02-01', 'unpaid'),
  (8,  4, 2, 13924000, '2027-04-01', 'unpaid'),
  -- Rohan Shetty: 2 x ₹112,100
  (9,  5, 1, 11210000, '2027-02-01', 'unpaid'),
  (10, 5, 2, 11210000, '2027-04-01', 'unpaid'),
  -- Neha: overdue, 2 x ₹118,000 (discounted)
  (11, 6, 1, 11800000, '2026-12-03', 'unpaid'),
  (12, 6, 2, 11800000, '2027-03-01', 'unpaid'),
  -- Arjun: 2 x ₹112,100 — first has screenshot only
  (13, 7, 1, 11210000, '2027-01-15', 'unpaid'),
  (14, 7, 2, 11210000, '2027-04-01', 'unpaid'),
  -- Zara: 2 x ₹139,240 — both unpaid, first overdue
  (15, 8, 1, 13924000, '2026-11-15', 'unpaid'),
  (16, 8, 2, 13924000, '2027-03-01', 'unpaid');

-- Payments
-- Aarav's first installment: paid and in the bank
INSERT INTO payments (id, amount_paise, currency, payer_name, source, confirmation, installment_id, match_method, match_reason, received_at) VALUES
  (1, 13924000, 'INR', 'Rajesh Mehta', 'neft', 'in_the_bank', 1, 'auto_known_payer', 'Known payer for Aarav Mehta, exact amount match', '2027-01-28');

-- Arjun's first installment: screenshot only, not confirmed
INSERT INTO payments (id, amount_paise, currency, payer_name, source, confirmation, installment_id, match_method, match_reason, received_at) VALUES
  (2, 11210000, 'INR', 'Deepak Patel', 'screenshot', 'screenshot_only', 13, 'manual_hod', 'HOD confirmed from screenshot', '2027-01-14');

-- Unmatched payment: ambiguous payer "R Mehta" — could be Rajesh Mehta (Aarav) or someone else
INSERT INTO payments (id, amount_paise, currency, payer_name, source, confirmation, reference_id, installment_id, match_method, received_at) VALUES
  (3, 13924000, 'INR', 'R Mehta', 'stripe', 'seen_by_gateway', NULL, NULL, NULL, '2027-01-20');

-- Unmatched payment: no payer name
INSERT INTO payments (id, amount_paise, currency, payer_name, source, confirmation, reference_id, installment_id, match_method, received_at) VALUES
  (4, 5900000, 'INR', NULL, 'neft', 'in_the_bank', NULL, NULL, NULL, '2027-01-22');

-- Reminders: Priya has had 2 reminders sent (matches FIN-50 acceptance criteria)
INSERT INTO reminders (student_id, installment_id, tone, sent_by, created_at) VALUES
  (2, 3, 'gentle', 'hod', '2026-12-05'),
  (2, 3, 'firm',   'hod', '2026-12-15');

-- Overdue note: Zara's father promised to pay
INSERT INTO overdue_notes (student_id, note, promise_date, logged_by, created_at) VALUES
  (8, 'Spoke to Farhan Khan, he will pay by end of December', '2026-12-31', 'hod', '2026-12-10');

-- FIN-14 test: Payment with reference ID (Omkar's second installment)
INSERT INTO payments (id, amount_paise, currency, payer_name, source, confirmation, reference_id, installment_id, match_method, received_at) VALUES
  (5, 11210000, 'INR', 'Rajat Agarwal', 'stripe', 'in_the_bank', 'student_3_installment_6', NULL, NULL, '2027-03-28');

-- FIN-14 test: Known payer Rajat Agarwal for Omkar, exact amount, only student with this due
INSERT INTO payments (id, amount_paise, currency, payer_name, source, confirmation, reference_id, installment_id, match_method, received_at) VALUES
  (6, 11210000, 'INR', 'Rajat Agarwal', 'neft', 'in_the_bank', NULL, NULL, NULL, '2027-01-29');
