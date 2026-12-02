# Números do painel da administração. Datas no fuso de São Paulo.
# Receita = pagamentos registrados (sem gateway, o admin registra). MRR = soma do valor mensal
# equivalente das assinaturas ativas pagas (códigos de loja ficam de fora: o valor não passa por aqui).
# Churn do mês = cancelamentos no mês / assinantes ativos no início do mês.
class Painel
  Z = "America/Sao_Paulo".freeze

  def initialize(mes = nil)
    @agora = Time.current.in_time_zone(Z)
    @mes = (mes.present? ? Time.zone.parse("#{mes}-01").in_time_zone(Z) : @agora).beginning_of_month
  end

  def to_h
    pais = Account.pais
    pag = Payment.all
    fim_mes = @mes.end_of_month
    planos = Plan.por_slug
    ativas = Subscription.where(status: "active").where("current_period_end > ?", @agora).joins(:account).merge(Account.pais)
    pagas = ativas.where.not(source: "codigo")
    mrr = pagas.sum { |s| planos[s.plan]&.mensal_centavos.to_i } / 100.0
    base = Subscription.joins(:account).merge(Account.pais).where("subscriptions.created_at < ?", @mes).where("current_period_end >= ?", @mes).count
    cancel_mes = Cancellation.where(reverted_at: nil, created_at: @mes..fim_mes)
    {
      mes: @mes.strftime("%Y-%m"),
      receita: {
        hoje: soma(pag.where(pago_em: @agora.beginning_of_day..@agora.end_of_day)),
        mes: soma(pag.where(pago_em: @mes..fim_mes)),
        ano: soma(pag.where(pago_em: @agora.beginning_of_year..@agora)),
        ultimos_12: soma(pag.where(pago_em: (@agora.beginning_of_month - 11.months)..@agora))
      },
      mrr: mrr,
      churn: base.zero? ? nil : (cancel_mes.count.to_f / base * 100).round(2),
      base_churn: base,
      assinantes: {
        ativos: ativas.count,
        pagos: pagas.count,
        por_codigo: ativas.where(source: "codigo").count,
        por_plano: ativas.group(:plan).count,
        liberados: pais.where(access_status: "liberado").where("access_from <= :t AND access_until >= :t", t: @agora).count,
        renovacao_cancelada: pais.where.not(renewal_canceled_at: nil).joins(:subscription).merge(ativas).count
      },
      no_mes: {
        cadastros: pais.where(created_at: @mes..fim_mes).count,
        novas_assinaturas: Subscription.joins(:account).merge(Account.pais).where(created_at: @mes..fim_mes).count,
        cancelamentos: cancel_mes.count,
        vencidas: Subscription.joins(:account).merge(Account.pais).where(current_period_end: @mes..[fim_mes, @agora].min).count,
        motivos: cancel_mes.group(:reason).count
      },
      total_pais: pais.count,
      dias: (1..@mes.end_of_month.day).map { |d| dia(@mes + (d - 1).days) },
      meses: (0..11).map { |i| mes_resumo(@agora.beginning_of_month - (11 - i).months) }
    }
  end

  private

  def soma(rel) = rel.sum(:valor_centavos) / 100.0

  def dia(d)
    r = d.beginning_of_day..d.end_of_day
    { dia: d.day, receita: soma(Payment.where(pago_em: r)), cadastros: Account.pais.where(created_at: r).count,
      novas: Subscription.where(created_at: r).count, cancelamentos: Cancellation.where(reverted_at: nil, created_at: r).count }
  end

  def mes_resumo(m)
    r = m..m.end_of_month
    { mes: m.strftime("%Y-%m"), receita: soma(Payment.where(pago_em: r)), cadastros: Account.pais.where(created_at: r).count,
      novas: Subscription.where(created_at: r).count, cancelamentos: Cancellation.where(reverted_at: nil, created_at: r).count }
  end
end
