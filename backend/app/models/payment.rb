class Payment < ApplicationRecord
  ORIGENS = %w[admin gateway].freeze
  belongs_to :account
  validates :valor_centavos, numericality: { only_integer: true, greater_than: 0 }
  validates :origem, inclusion: { in: ORIGENS }
  validates :pago_em, presence: true

  def view = { id: id, plano: plan_slug, valor: valor_centavos / 100.0, pago_em: pago_em, origem: origem, observacao: observacao, cpf: cpf }
end
