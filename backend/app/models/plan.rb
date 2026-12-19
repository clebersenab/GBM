# Plano de assinatura: periodicidade em meses e valor. O valor mensal equivalente entra no MRR.
class Plan < ApplicationRecord
  validates :slug, presence: true, uniqueness: true, format: { with: /\A[a-z0-9-]+\z/ }
  validates :nome, presence: true
  validates :meses, numericality: { only_integer: true, greater_than: 0, less_than_or_equal_to: 36 }
  validates :preco_centavos, numericality: { only_integer: true, greater_than_or_equal_to: 0 }

  def preco = preco_centavos / 100.0
  def mensal_centavos = (preco_centavos.to_f / meses).round
  def periodicidade = { 1 => "mensal", 3 => "trimestral", 6 => "semestral", 12 => "anual" }[meses] || "a cada #{meses} meses"
  def em_uso = Subscription.where(plan: slug).count

  def view = { id: id, slug: slug, nome: nome, meses: meses, periodicidade: periodicidade, preco: preco, recorrente: recorrente, ativo: ativo, idiomas: idiomas, assinantes: em_uso }

  def self.por_slug = all.index_by(&:slug)
end
