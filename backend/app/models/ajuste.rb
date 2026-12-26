# Ajustes do catálogo guardados como chave e valor (hoje: a vitrine da landing).
class Ajuste < ApplicationRecord
  validates :chave, presence: true, uniqueness: true

  def self.[](chave) = find_by(chave: chave)&.valor || {}
  def self.[]=(chave, valor)
    a = find_or_initialize_by(chave: chave)
    a.update!(valor: valor)
  end

  # Vitrine: todo livro do catálogo (publicado ou "em breve") que tem capa. O que a landing mostra é decidido nas
  # fileiras marcadas para a landing (cada uma mostra os 12 livros mais recentes, o resto em "Ver todas"); não há ajuste à parte.
  def self.vitrine_membros(titulos, base) = titulos.select { |t| t.capa_url(base).present? }.map(&:slug)
end
