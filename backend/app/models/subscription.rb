# Sem gateway por enquanto: quem altera é o admin ou um código de ativação.
class Subscription < ApplicationRecord
  PLANS = %w[mensal anual].freeze
  STATUSES = %w[active canceled].freeze
  SOURCES = %w[admin codigo gateway].freeze

  belongs_to :account

  # Paga de verdade: veio do pagamento online ou a família tem pagamento registrado pelo admin.
  # Assinatura ativada pelo admin sem pagamento não é assinatura: é acesso liberado, como os outros.
  scope :pagas, -> { where(source: "gateway").or(where(source: "admin", account_id: Payment.select(:account_id))) }
  scope :liberadas_pelo_admin, -> { where(source: "admin").where.not(account_id: Payment.select(:account_id)) }
  # O que conta como assinatura no painel: paga ou por código de loja.
  scope :reais, -> { pagas.or(where(source: "codigo")) }

  validate :plano_existe
  validates :status, inclusion: { in: STATUSES }
  validates :source, inclusion: { in: SOURCES }
  validates :current_period_end, presence: true

  def plano = Plan.find_by(slug: plan)

  # Ativa = status ativo e período pago ainda em curso.
  def active? = status == "active" && current_period_end > Time.current

  def cancel! = update!(status: "canceled", canceled_at: Time.current)

  # Soma meses a partir do fim do período, se ainda ativo, ou a partir de agora.
  def extend_by!(months, source:)
    base = active? ? current_period_end : Time.current
    update!(status: "active", canceled_at: nil, source: source,
            plan: months >= 12 ? "anual" : plan, current_period_end: base + months.months)
  end

  private

  def plano_existe
    errors.add(:plan, "não existe") unless PLANS.include?(plan) || Plan.exists?(slug: plan)
  end
end
