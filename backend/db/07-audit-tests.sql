-- =====================================================================
-- Tugas 5 - Skrip uji audit log (jalankan per blok di DBeaver sebagai sa)
-- =====================================================================
USE review_kantin;
GO

-- A) Bukti data tersimpan di DB: 10 audit terbaru + nama user (JOIN).
SELECT TOP 10 a.id, a.user_id, u.name, a.action, a.target_table, a.target_id,
       a.metadata, a.created_at
FROM dbo.AUDIT_LOGS a
LEFT JOIN dbo.USERS u ON u.id = a.user_id
ORDER BY a.created_at DESC, a.id DESC;
GO

-- B) Trigger menolak UPDATE (harus error 50010).
UPDATE dbo.AUDIT_LOGS SET action = 'HACK' WHERE id = (SELECT MAX(id) FROM dbo.AUDIT_LOGS);
GO

-- C) Trigger menolak DELETE (harus error 50010).
DELETE FROM dbo.AUDIT_LOGS WHERE id = (SELECT MAX(id) FROM dbo.AUDIT_LOGS);
GO

-- D) Permission: coba UPDATE sebagai praktikum_user (harus error 229 - permission denied).
EXECUTE AS USER = 'praktikum_user';
UPDATE dbo.AUDIT_LOGS SET action = 'HACK' WHERE id = (SELECT MAX(id) FROM dbo.AUDIT_LOGS);
GO
REVERT;
GO

-- E) Simulasi audit gagal (untuk uji "logout tetap berhasil"):
--    1. Jalankan DENY di bawah.
--    2. Logout dari aplikasi -> tetap 200, terminal backend menampilkan "Audit LOGOUT gagal dicatat".
--    3. Jalankan REVOKE supaya audit normal lagi.
DENY INSERT ON dbo.AUDIT_LOGS TO praktikum_user;
GO

REVOKE INSERT ON dbo.AUDIT_LOGS TO praktikum_user;
GRANT INSERT ON dbo.AUDIT_LOGS TO praktikum_user;
GO