# Fileira (categoria) do catálogo: um nome, o que ela é, uma regra que sugere os livros sozinha
# e os ajustes do admin (livros incluídos ou tirados à mão).
class Fileira < ApplicationRecord
  REGRAS = {
    "nenhuma" => "Sem regra: só os livros escolhidos à mão.",
    "obra_tipo" => "Pelo tipo da obra semente",
    "valor" => "Pelo valor",
    "caminho" => "Pela jornada",
    "grupo" => "Pela coleção ou box",
  }.freeze
  OBRA_TIPOS = { "livro" => "livro", "filme" => "filme", "serie" => "série", "filme_serie" => "filme ou série" }.freeze

  validates :slug, :nome, presence: true
  validates :slug, uniqueness: true

  def self.casa?(regra, obra_mae, valores, caminhos, grupos)
    v = regra["valor"].to_s
    case regra["tipo"]
    when "obra_tipo"
      tipo = obra_mae.is_a?(Hash) ? obra_mae["tipo"].to_s.unicode_normalize(:nfkd).gsub(/\p{Mn}/, "").downcase : ""
      v == "filme_serie" ? %w[filme serie].include?(tipo) : tipo == v
    when "valor" then valores.include?(v)
    when "caminho" then caminhos.include?(v)
    when "grupo" then grupos.include?(v)
    else false
    end
  end

  # Livros que a regra sugere, entre os títulos dados. `grupos_por_slug` = slug do livro -> slugs dos grupos dele.
  def automaticos(titulos, grupos_por_slug)
    titulos.select { |t| Fileira.casa?(regra, t.obra_mae, t.valores, t.caminhos, grupos_por_slug[t.slug] || []) }.map(&:slug)
  end

  def membros(titulos, grupos_por_slug)
    (automaticos(titulos, grupos_por_slug) | incluidos) - excluidos
  end

  def regra_texto(grupos = {})
    v = regra["valor"].to_s
    case regra["tipo"]
    when "obra_tipo" then "Entram sozinhas as histórias cuja obra semente é #{OBRA_TIPOS[v] || v}."
    when "valor" then "Entram sozinhas as histórias com o valor #{v}."
    when "caminho" then "Entram sozinhas as histórias da jornada #{v}."
    when "grupo" then "Entram sozinhas as histórias de #{grupos[v] || v}."
    else "Sem regra automática: só entram os livros escolhidos à mão."
    end
  end
end
