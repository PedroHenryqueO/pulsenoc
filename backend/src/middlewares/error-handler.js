import { HttpError } from "../errors.js";
export function errorHandler(error, _req, res, _next) {
  if (error instanceof HttpError)
    return res.status(error.status).json({ message: error.message });
  if (error.type === "entity.parse.failed")
    return res
      .status(400)
      .json({ message: "O corpo da requisição deve ser um JSON válido." });
  if (error.type === "entity.too.large")
    return res
      .status(413)
      .json({ message: "A requisição excedeu o tamanho permitido." });
  if (error.code === "P2002")
    return res.status(409).json({
      message: "Já existe um registro com esse e-mail ou endereço IP.",
    });
  if (error.code === "P2003")
    return res.status(409).json({
      message:
        "Este dispositivo possui alertas vinculados. Exclua os alertas primeiro.",
    });
  if (error.code === "P2025")
    return res.status(404).json({ message: "Registro não encontrado." });
  console.error("Falha interna:", error.name, error.code || "sem código");
  return res.status(500).json({
    message: "Não foi possível concluir a operação. Tente novamente.",
  });
}
