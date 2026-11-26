export function requireAdmin(req, res, next) {
  const key = req.header("x-admin-key");
  if (!key || key !== process.env.ADMIN_API_KEY) {
    return res.status(401).json({ error: "未授權：缺少或錯誤的管理金鑰" });
  }
  next();
}
