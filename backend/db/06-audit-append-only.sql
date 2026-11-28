-- =====================================================================
-- Tugas 5 - Audit Log System
-- AUDIT_LOGS dibuat append-only + index untuk filter & pagination.
-- Aman dijalankan ulang (idempoten).
-- Jalankan sebagai sa (admin), BUKAN sebagai praktikum_user.
-- =====================================================================
USE review_kantin;
GO

-- 0) Penyesuaian kolom: created_at disimpan dalam UTC (seperti Hands-on Pertemuan 9).
--    API mengirim waktu dalam format ISO UTC (akhiran Z), frontend menampilkannya dalam WIB.
IF EXISTS (
    SELECT 1 FROM sys.default_constraints
    WHERE name = N'DF_AUDIT_LOGS_created_at'
      AND parent_object_id = OBJECT_ID(N'dbo.AUDIT_LOGS')
)
BEGIN
    ALTER TABLE dbo.AUDIT_LOGS DROP CONSTRAINT DF_AUDIT_LOGS_created_at;
END
GO

ALTER TABLE dbo.AUDIT_LOGS
    ADD CONSTRAINT DF_AUDIT_LOGS_created_at DEFAULT SYSUTCDATETIME() FOR created_at;
GO

-- 1) Trigger: setiap UPDATE / DELETE ke AUDIT_LOGS selalu ditolak.
CREATE OR ALTER TRIGGER dbo.TR_AUDIT_LOGS_AppendOnly
ON dbo.AUDIT_LOGS
INSTEAD OF UPDATE, DELETE
AS
BEGIN
    THROW 50010, 'AUDIT_LOGS bersifat append-only.', 1;
END;
GO

-- 2) Permission: user aplikasi hanya boleh INSERT dan SELECT.
GRANT INSERT, SELECT ON dbo.AUDIT_LOGS TO praktikum_user;
DENY UPDATE, DELETE ON dbo.AUDIT_LOGS TO praktikum_user;
GO

-- 3) Index untuk urutan default, filter user, dan filter aksi/tabel.
IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_created_id')
    CREATE INDEX IX_AUDIT_LOGS_created_id
        ON dbo.AUDIT_LOGS (created_at DESC, id DESC);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_user_created')
    CREATE INDEX IX_AUDIT_LOGS_user_created
        ON dbo.AUDIT_LOGS (user_id, created_at DESC);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_target')
    CREATE INDEX IX_AUDIT_LOGS_target
        ON dbo.AUDIT_LOGS (target_table, target_id, created_at DESC);

IF NOT EXISTS (SELECT 1 FROM sys.indexes WHERE name = 'IX_AUDIT_LOGS_action_table')
    CREATE INDEX IX_AUDIT_LOGS_action_table
        ON dbo.AUDIT_LOGS (action, target_table, created_at DESC);
GO

-- 4) Verifikasi: trigger aktif & izin praktikum_user di AUDIT_LOGS.
SELECT name AS trigger_name, is_disabled
FROM sys.triggers
WHERE parent_id = OBJECT_ID('dbo.AUDIT_LOGS');

SELECT pr.name AS principal, pe.permission_name, pe.state_desc
FROM sys.database_permissions pe
JOIN sys.database_principals pr ON pr.principal_id = pe.grantee_principal_id
WHERE pe.major_id = OBJECT_ID('dbo.AUDIT_LOGS');
GO