-- =====================================================================
-- Схема БД сервиса телемедицины (MVP)
-- Проект ВКР: Есаян Микич Романович, группа ИЭоз-61-23
-- Кафедра БИТ, ИнЭИ, НИУ МЭИ
--
-- Подход к моделированию: структура данных повторяет принципы ЕМИАС:
--   * единая медицинская карта (ЕМК) пациента как агрегат записей;
--   * номенклатура специальностей врачей;
--   * диагнозы по МКБ-10;
--   * разделение ролей пациента и врача в справочнике пользователей.
-- =====================================================================

SET NAMES utf8mb4;

CREATE DATABASE IF NOT EXISTS telemedicine
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE telemedicine;

-- ---------------------------------------------------------------------
-- 1. Пользователи
-- Состав полей соответствует требованию к ВКР: идентификатор, имя,
--    фамилия, адрес электронной почты, соль и хэш пароля, срок
--    окончания подписки (по умолчанию NULL).
-- Дополнительно введены служебные поля role, created_at, updated_at,
--    необходимые для разграничения ролей и аудита.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS users (
  id                     INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  first_name             VARCHAR(64)     NOT NULL,
  last_name              VARCHAR(64)     NOT NULL,
  email                  VARCHAR(255)    NOT NULL,
  password_salt          CHAR(64)        NOT NULL,
  password_hash          CHAR(128)       NOT NULL,
  subscription_expires_at DATETIME(3)        NULL DEFAULT NULL,
  role                   ENUM('patient', 'doctor', 'admin')
                                           NOT NULL DEFAULT 'patient',
  created_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at             TIMESTAMP       NOT NULL DEFAULT CURRENT_TIMESTAMP
                                           ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_users_email (email)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 2. Сессии (refresh-токены). Основной токен доступа - JWT.
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id         INT UNSIGNED NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED NOT NULL,
  token_hash CHAR(64)     NOT NULL,
  expires_at DATETIME(3)         NOT NULL,
  revoked_at DATETIME(3)     NULL DEFAULT NULL,
  created_at TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_refresh_hash (token_hash),
  KEY idx_refresh_user (user_id),
  CONSTRAINT fk_refresh_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 3. Номенклатура специальностей врачей (аналог справочника ЕМИАС)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS specialties (
  id          INT UNSIGNED NOT NULL AUTO_INCREMENT,
  code        VARCHAR(16)  NOT NULL,
  name        VARCHAR(255) NOT NULL,
  profile     VARCHAR(255) NOT NULL,
  description TEXT         NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_specialty_code (code)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 4. Профили врачей
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS doctors (
  id               INT UNSIGNED    NOT NULL AUTO_INCREMENT,
  user_id          INT UNSIGNED    NOT NULL,
  specialty_id     INT UNSIGNED    NOT NULL,
  position         VARCHAR(128)    NOT NULL,
  experience_years SMALLINT UNSIGNED NOT NULL DEFAULT 0,
  education        VARCHAR(255)    NOT NULL,
  license_number   VARCHAR(64)     NOT NULL,
  about            TEXT            NULL,
  PRIMARY KEY (id),
  UNIQUE KEY uk_doctor_user (user_id),
  CONSTRAINT fk_doctor_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_doctor_specialty FOREIGN KEY (specialty_id)
    REFERENCES specialties (id)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 5. Тарифные планы подписки
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscription_plans (
  code                 VARCHAR(16)      NOT NULL,
  name                 VARCHAR(128)     NOT NULL,
  price                DECIMAL(10, 2)   NOT NULL,
  duration_days        INT UNSIGNED     NOT NULL,
  consultations_quota  INT UNSIGNED     NOT NULL,
  is_active            TINYINT(1)       NOT NULL DEFAULT 1,
  PRIMARY KEY (code)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 6. Подписки пользователей
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS subscriptions (
  id         INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  user_id    INT UNSIGNED      NOT NULL,
  plan_code  VARCHAR(16)       NOT NULL,
  amount     DECIMAL(10, 2)    NOT NULL,
  started_at DATETIME(3)         NOT NULL,
  expires_at DATETIME(3)         NOT NULL,
  status     ENUM('active', 'expired', 'cancelled')
                              NOT NULL DEFAULT 'active',
  created_at TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_sub_user (user_id),
  CONSTRAINT fk_sub_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_sub_plan FOREIGN KEY (plan_code)
    REFERENCES subscription_plans (code)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 7. Записи на прием
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS appointments (
  id               INT UNSIGNED      NOT NULL AUTO_INCREMENT,
  patient_id       INT UNSIGNED      NOT NULL,
  subscription_id  INT UNSIGNED      NULL,
  doctor_id        INT UNSIGNED      NOT NULL,
  specialty_id     INT UNSIGNED      NOT NULL,
  scheduled_at     DATETIME(3)         NOT NULL,
  duration_minutes SMALLINT UNSIGNED NOT NULL DEFAULT 30,
  reason           TEXT              NULL,
  status           ENUM('scheduled', 'in_progress', 'completed', 'cancelled', 'no_show')
                                   NOT NULL DEFAULT 'scheduled',
  video_session_id CHAR(36)          NULL DEFAULT NULL,
  created_at       TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at       TIMESTAMP         NOT NULL DEFAULT CURRENT_TIMESTAMP
                                   ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_appt_patient (patient_id),
  KEY idx_appt_doctor (doctor_id),
  KEY idx_appt_time (scheduled_at),
  CONSTRAINT fk_appt_patient FOREIGN KEY (patient_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_appt_sub FOREIGN KEY (subscription_id)
    REFERENCES subscriptions (id) ON DELETE SET NULL,
  CONSTRAINT fk_appt_doctor FOREIGN KEY (doctor_id)
    REFERENCES doctors (id) ON DELETE CASCADE,
  CONSTRAINT fk_appt_specialty FOREIGN KEY (specialty_id)
    REFERENCES specialties (id)
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 8. Платежи (в MVP используется имитация платежного шлюза)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS payments (
  id              INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  user_id         INT UNSIGNED   NOT NULL,
  subscription_id INT UNSIGNED   NULL,
  appointment_id  INT UNSIGNED   NULL,
  amount          DECIMAL(10, 2) NOT NULL,
  currency        CHAR(3)        NOT NULL DEFAULT 'RUB',
  provider        VARCHAR(32)    NOT NULL DEFAULT 'mock',
  external_id     VARCHAR(64)    NOT NULL,
  status          ENUM('pending', 'paid', 'failed', 'refunded')
                                 NOT NULL DEFAULT 'pending',
  paid_at         DATETIME(3)       NULL DEFAULT NULL,
  created_at      TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_payment_external (external_id),
  CONSTRAINT fk_payment_user FOREIGN KEY (user_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_payment_sub FOREIGN KEY (subscription_id)
    REFERENCES subscriptions (id) ON DELETE SET NULL,
  CONSTRAINT fk_payment_appt FOREIGN KEY (appointment_id)
    REFERENCES appointments (id) ON DELETE SET NULL
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 9. Медицинская карта пациента (ЕМК)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_records (
  id               INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  appointment_id   INT UNSIGNED   NOT NULL,
  patient_id       INT UNSIGNED   NOT NULL,
  doctor_id        INT UNSIGNED   NOT NULL,
  complaints        TEXT           NULL,
  anamnesis         TEXT           NULL,
  objective_exam    TEXT           NULL,
  diagnosis_code    VARCHAR(16)    NULL,
  diagnosis_name    VARCHAR(255)   NULL,
  treatment_plan    TEXT           NULL,
  recommendations   TEXT           NULL,
  prescriptions     TEXT           NULL,
  created_at        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at        TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP
                                  ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_record_appointment (appointment_id),
  KEY idx_record_patient (patient_id),
  CONSTRAINT fk_record_appt FOREIGN KEY (appointment_id)
    REFERENCES appointments (id) ON DELETE CASCADE,
  CONSTRAINT fk_record_patient FOREIGN KEY (patient_id)
    REFERENCES users (id) ON DELETE CASCADE,
  CONSTRAINT fk_record_doctor FOREIGN KEY (doctor_id)
    REFERENCES doctors (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 10. Записи в журнале ЕМК (история обращений)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS medical_record_entries (
  id                INT UNSIGNED NOT NULL AUTO_INCREMENT,
  medical_record_id INT UNSIGNED NOT NULL,
  appointment_id    INT UNSIGNED NOT NULL,
  entry_type        ENUM('admission', 'consultation', 'procedure', 'observation')
                                  NOT NULL DEFAULT 'consultation',
  content           TEXT         NOT NULL,
  author_id         INT UNSIGNED NOT NULL,
  created_at        TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_entry_record (medical_record_id),
  CONSTRAINT fk_entry_record FOREIGN KEY (medical_record_id)
    REFERENCES medical_records (id) ON DELETE CASCADE,
  CONSTRAINT fk_entry_appt FOREIGN KEY (appointment_id)
    REFERENCES appointments (id) ON DELETE CASCADE,
  CONSTRAINT fk_entry_author FOREIGN KEY (author_id)
    REFERENCES users (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 11. Видеосессии консультаций
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS video_sessions (
  id             CHAR(36)     NOT NULL,
  appointment_id INT UNSIGNED NOT NULL,
  doctor_id      INT UNSIGNED NOT NULL,
  patient_id     INT UNSIGNED NOT NULL,
  status         ENUM('created', 'active', 'finished')
                             NOT NULL DEFAULT 'created',
  started_at     DATETIME(3)     NULL DEFAULT NULL,
  ended_at       DATETIME(3)     NULL DEFAULT NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_video_appt (appointment_id),
  CONSTRAINT fk_video_appt FOREIGN KEY (appointment_id)
    REFERENCES appointments (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 12. Отзывы пациентов о консультации
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS reviews (
  id             INT UNSIGNED NOT NULL AUTO_INCREMENT,
  appointment_id INT UNSIGNED NOT NULL,
  doctor_id      INT UNSIGNED NOT NULL,
  patient_id     INT UNSIGNED NOT NULL,
  rating         TINYINT UNSIGNED NOT NULL,
  text           TEXT         NULL,
  created_at     TIMESTAMP    NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_review_appt (appointment_id),
  CONSTRAINT fk_review_appt FOREIGN KEY (appointment_id)
    REFERENCES appointments (id) ON DELETE CASCADE
) ENGINE = InnoDB;

-- ---------------------------------------------------------------------
-- 13. Начисления гонорара врачам
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS doctor_payouts (
  id             INT UNSIGNED   NOT NULL AUTO_INCREMENT,
  doctor_id      INT UNSIGNED   NOT NULL,
  appointment_id INT UNSIGNED   NOT NULL,
  amount         DECIMAL(10, 2) NOT NULL,
  plan_code      VARCHAR(16)    NOT NULL,
  created_at     TIMESTAMP      NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_payout_appt (appointment_id),
  CONSTRAINT fk_payout_doctor FOREIGN KEY (doctor_id)
    REFERENCES doctors (id) ON DELETE CASCADE,
  CONSTRAINT fk_payout_appt FOREIGN KEY (appointment_id)
    REFERENCES appointments (id) ON DELETE CASCADE
) ENGINE = InnoDB;
