# Ajustes do catálogo guardados como chave e valor (hoje: a vitrine da landing).
class Ajuste < ApplicationRecord
  validates :chave, presence: true, uniqueness: true

  def self.[](chave) = find_by(chave: chave)&.valor || {}
  def self.[]=(chave, valor)
    a = find_or_initialize_by(chave: chave)
    a.update!(valor: valor)
  end

  # Vitrine: entram sozinhos os livros do catálogo (publicados ou "em breve") que têm capa; o admin inclui ou tira à mão.
  def self.vitrine_membros(titulos, base)
    v = self["vitrine"]
    auto = titulos.select { |t| t.capa_url(base).present? }.map(&:slug)
    (auto | Array(v["incluidos"])) - Array(v["excluidos"])
  end
end
