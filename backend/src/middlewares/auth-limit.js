// Limite simples em memória para a demonstração pública em uma única instância.
const attempts = new Map();
export function authLimit(req, res, next) {
  if (req.method !== "POST") return next();
  const now = Date.now();
  for (const [key, value] of attempts)
    if (value.until < now) attempts.delete(key);
  const key = req.ip;
  const value = attempts.get(key) || { count: 0, until: now + 60000 };
  if (++value.count > 30)
    return res.status(429).json({
      message: "Muitas tentativas. Aguarde um minuto e tente novamente.",
    });
  attempts.set(key, value);
  next();
}
