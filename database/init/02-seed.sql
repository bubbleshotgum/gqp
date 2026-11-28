-- =====================================================================
-- Начальные данные сервиса телемедицины (MVP)
--
-- Учетные данные демонстрационной записи:
--   пациент  patient@example.com      пароль Demo1234!
--   врач     doctor@example.com       пароль Demo1234!
--
-- Соль и хэш пароля соответствуют алгоритму scrypt (N=16384, r=8, p=1),
-- используемому в сервисе аутентификации.
-- =====================================================================

SET NAMES utf8mb4;

USE telemedicine;

-- ---------------------------------------------------------------------
-- Тарифные планы
-- ---------------------------------------------------------------------
INSERT INTO subscription_plans (code, name, price, duration_days, consultations_quota, is_active) VALUES
  ('month',   'Подписка на 1 месяц',   199.00,  30,  2, 1),
  ('quarter', 'Подписка на 3 месяца',  499.00,  90,  6, 1),
  ('half',    'Подписка на 6 месяцев', 799.00, 180, 12, 1),
  ('year',    'Годовая подписка',     1299.00, 365, 24, 1)
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  price = VALUES(price),
  duration_days = VALUES(duration_days),
  consultations_quota = VALUES(consultations_quota);

-- ---------------------------------------------------------------------
-- Номенклатура специальностей
-- ---------------------------------------------------------------------
INSERT INTO specialties (code, name, profile, description) VALUES
  ('01', 'Терапевт',        'Общая врачебная практика', 'Диагностика и лечение заболеваний внутренних органов, первичная диагностика.'),
  ('02', 'Кардиолог',       'Кардиология',              'Заболевания сердечно-сосудистой системы, функциональная диагностика.'),
  ('03', 'Невролог',        'Неврология',               'Заболевания центральной и периферической нервной системы.'),
  ('04', 'Эндокринолог',    'Эндокринология',           'Нарушения обмена веществ, заболевания щитовидной железы.'),
  ('05', 'Гинеколог',       'Гинекология',              'Женское здоровье, гинекология и акушерство.'),
  ('06', 'Педиатр',         'Педиатрия',                'Детские заболевания, наблюдение и развитие ребенка.'),
  ('07', 'Офтальмолог',     'Офтальмология',            'Заболевания органа зрения, зрительные функции.'),
  ('08', 'Психотерапевт',   'Психотерапия',             'Психологическая помощь, психотерапевтические сессии.'),
  ('09', 'Дерматолог',      'Дерматовенерология',       'Заболевания кожи, волос и ногтей.'),
  ('10', 'Уролог',          'Урология',                 'Заболевания органов мочевыделительной системы.')
ON DUPLICATE KEY UPDATE
  name = VALUES(name),
  profile = VALUES(profile),
  description = VALUES(description);

-- ---------------------------------------------------------------------
-- Пользователи
-- ---------------------------------------------------------------------
SET @salt = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
SET @hash = '11cb710a2168f42597cd2e406e108295e6fee1c344eed22fdcee39c5c42e3ea068ebcaea3182953e807b7ee55c3c338832518343394a79c68910e934b0ef2d33';

-- Пациент
INSERT INTO users (first_name, last_name, email, password_salt, password_hash, subscription_expires_at, role) VALUES
  ('Иван', 'Петров', 'patient@example.com', @salt, @hash, DATE_ADD(NOW(), INTERVAL 30 DAY), 'patient')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name);

-- Врачи
INSERT INTO users (first_name, last_name, email, password_salt, password_hash, subscription_expires_at, role) VALUES
  ('Анна', 'Соколова',   'doctor@example.com',    @salt, @hash, NULL, 'doctor'),
  ('Дмитрий', 'Волков',  'a.volkov@example.com',  @salt, @hash, NULL, 'doctor'),
  ('Ольга', 'Морозова',  'o.morozova@example.com',@salt, @hash, NULL, 'doctor'),
  ('Сергей', 'Кузнецов', 's.kuznetsov@example.com',@salt, @hash, NULL, 'doctor'),
  ('Елена', 'Новикова',  'e.novikova@example.com',@salt, @hash, NULL, 'doctor'),
  ('Павел', 'Орлов',     'p.orlov@example.com',   @salt, @hash, NULL, 'doctor'),
  ('Мария', 'Белова',    'm.belova@example.com',  @salt, @hash, NULL, 'doctor'),
  ('Игорь', 'Комаров',   'i.komarov@example.com', @salt, @hash, NULL, 'doctor'),
  ('Наталья', 'Зайцева', 'n.zaytseva@example.com',@salt, @hash, NULL, 'doctor'),
  ('Андрей', 'Гусев',    'a.gusev@example.com',   @salt, @hash, NULL, 'doctor'),
  ('Татьяна', 'Фомина',  't.fomina@example.com',  @salt, @hash, NULL, 'doctor')
ON DUPLICATE KEY UPDATE first_name = VALUES(first_name), last_name = VALUES(last_name), role = VALUES(role);

-- ---------------------------------------------------------------------
-- Профили врачей
-- ---------------------------------------------------------------------
-- Профили врачей заполняются отдельным запросом по соответствию email и кода специальности
INSERT INTO doctors (user_id, specialty_id, position, experience_years, education, license_number, about)
SELECT u.id, s.id, v.position, v.experience_years, v.education, v.license_number, v.about
FROM (
  SELECT 'doctor@example.com' AS email, '01' AS specialty_code, 'Врач общей практики' AS position, 12 AS experience_years,
         'НИУ МЭИ, лечебный факультет' AS education, 'Л-000112233' AS license_number,
         'Кандидат медицинских наук, стаж 12 лет. Прием взрослых пациентов с заболеваниями внутренних органов.' AS about
  UNION ALL SELECT 'a.volkov@example.com', '02', 'Кардиолог', 17, 'Российский медицинский университет', 'Л-000112234', 'Врач-кардиолог высшей категории, функциональная диагностика сердца.'
  UNION ALL SELECT 'o.morozova@example.com', '03', 'Невролог', 9, 'НИУ МЭИ, лечебный факультет', 'Л-000112235', 'Невролог, специализация по заболеваниям позвоночника.'
  UNION ALL SELECT 's.kuznetsov@example.com', '04', 'Эндокринолог', 14, 'Сеченовский университет', 'Л-000112236', 'Эндокринолог, диагностика и лечение сахарного диабета.'
  UNION ALL SELECT 'e.novikova@example.com', '05', 'Гинеколог', 11, 'НИУ МЭИ, лечебный факультет', 'Л-000112237', 'Врач акушер-гинеколог, наблюдение беременных.'
  UNION ALL SELECT 'p.orlov@example.com', '06', 'Педиатр', 8, 'Российский медицинский университет', 'Л-000112238', 'Педиатр, заболевания детей раннего возраста.'
  UNION ALL SELECT 'm.belova@example.com', '07', 'Офтальмолог', 15, 'НИУ МЭИ, лечебный факультет', 'Л-000112239', 'Офтальмолог, диагностика зрительных функций.'
  UNION ALL SELECT 'i.komarov@example.com', '08', 'Психотерапевт', 10, 'Московский институт психотерапии', 'Л-000112240', 'Психотерапевт, когнитивно-поведенческая терапия.'
  UNION ALL SELECT 'n.zaytseva@example.com', '09', 'Дерматолог', 7, 'Сеченовский университет', 'Л-000112241', 'Дерматолог, дерматогистология.'
  UNION ALL SELECT 'a.gusev@example.com', '10', 'Уролог', 13, 'Российский медицинский университет', 'Л-000112242', 'Уролог, андрология и уродинамика.'
  UNION ALL SELECT 't.fomina@example.com', '01', 'Терапевт', 6, 'НИУ МЭИ, лечебный факультет', 'Л-000112243', 'Терапевт, семейная медицина.'
) AS v
JOIN users u ON u.email = v.email
JOIN specialties s ON s.code = v.specialty_code
ON DUPLICATE KEY UPDATE position = VALUES(position), about = VALUES(about);

-- ---------------------------------------------------------------------
-- Демонстрационная подписка пациента
-- ---------------------------------------------------------------------
INSERT INTO subscriptions (user_id, plan_code, amount, started_at, expires_at, status)
SELECT u.id, 'month', 199.00, NOW(), DATE_ADD(NOW(), INTERVAL 30 DAY), 'active'
FROM users u WHERE u.email = 'patient@example.com'
AND NOT EXISTS (SELECT 1 FROM subscriptions s WHERE s.user_id = u.id AND s.status = 'active');

INSERT INTO payments (user_id, subscription_id, amount, currency, provider, external_id, status, paid_at)
SELECT u.id, s.id, s.amount, 'RUB', 'mock', CONCAT('mock-seed-', u.id), 'paid', NOW()
FROM users u
JOIN subscriptions s ON s.user_id = u.id
WHERE u.email = 'patient@example.com' AND s.status = 'active'
AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.subscription_id = s.id);
