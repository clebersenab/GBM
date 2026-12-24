# Números do painel da administração. Datas no fuso de São Paulo.
# Receita = pagamentos registrados (sem gateway, o admin registra). MRR = soma do valor mensal
# equivalente das assinaturas ativas pagas: pagamento online ou com pagamento registrado (códigos de
# loja ficam de fora). Assinatura ativada pelo admin sem pagamento conta como acesso liberado.
# Churn do mês = cancelamentos no mês / assinantes ativos no início do mês.
# Uso: só famílias (sem a equipe). Famílias ativas pela última atividade do aparelho; leitura pelas
# noites de leitura, livros iniciados e lidos, quiz (primeira tentativa), avaliações, PDFs e palavras.
class Painel
  Z = "America/Sao_Paulo".freeze

  def initialize(mes = nil)
    @agora = Time.current.in_time_zone(Z)
    @mes = (mes.present? ? Time.zone.parse("#{mes}-01").in_time_zone(Z) : @agora).beginning_of_month
  end

  def ranking_h(tudo: false)
    rk = ranking(tudo: tudo)
    { itens: rk.itens, periodo: rk.periodo }
  end

  def to_h
    pais = Account.pais
    pag = Payment.all
    fim_mes = @mes.end_of_month
    planos = Plan.por_slug
    todas_ativas = Subscription.where(status: "active").where("current_period_end > ?", @agora).joins(:account).merge(Account.pais)
    ativas = todas_ativas.reais
    subs = Subscription.reais.joins(:account).merge(Account.pais)
    liberados = pais.where(access_status: "liberado").where("access_from <= :t AND access_until >= :t", t: @agora)
                    .or(pais.where(id: todas_ativas.liberadas_pelo_admin.select(:account_id)))
    pagas = ativas.pagas
    mrr = pagas.sum { |s| planos[s.plan]&.mensal_centavos.to_i } / 100.0
    base = subs.where("subscriptions.created_at < ?", @mes).where("current_period_end >= ?", @mes).count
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
        liberados: liberados.count,
        renovacao_cancelada: pais.where.not(renewal_canceled_at: nil).joins(:subscription).merge(ativas).count
      },
      no_mes: {
        cadastros: pais.where(created_at: @mes..fim_mes).count,
        novas_assinaturas: subs.where(created_at: @mes..fim_mes).count,
        cancelamentos: cancel_mes.count,
        vencidas: subs.where(current_period_end: @mes..[fim_mes, @agora].min).count,
        motivos: cancel_mes.group(:reason).count
      },
      uso: uso(fim_mes),
      total_pais: pais.count,
      dias: (1..@mes.end_of_month.day).map { |d| dia(@mes + (d - 1).days) },
      meses: (0..11).map { |i| mes_resumo(@agora.beginning_of_month - (11 - i).months) }
    }
  end

  private

  def soma(rel) = rel.sum(:valor_centavos) / 100.0

  def pais_ids = Account.pais.select(:id)
  def perfis_ids = ChildProfile.where(account_id: pais_ids).select(:id)
  def leituras = ReadingEntry.where(child_profile_id: perfis_ids)
  def noites = ReadingNight.where(account_id: pais_ids)
  def lidos(r) = leituras.where(status: "lido", finished_at: r)

  # Ranking dos mais lidos até hoje (mês atual) ou até o último dia do mês escolhido.
  def ranking(tudo: false) = Ranking.new(@mes.end_of_month < @agora ? @mes.end_of_month : @agora, janela: tudo ? nil : Ranking::JANELA)

  def uso(fim_mes)
    r = @mes..fim_mes
    sess = Session.where(account_id: pais_ids, revoked_at: nil)
    ativos = ->(desde) { sess.where("last_used_at >= ?", desde).distinct.count(:account_id) }
    noites_mes = noites.where(noite: @mes.to_date..fim_mes.to_date)
    familias_leram = noites_mes.distinct.count(:account_id)
    iniciados = leituras.where(started_at: r).count
    lidos_mes = lidos(r)
    quiz = QuizAttempt.where(child_profile_id: perfis_ids, numero: 1, created_at: r)
    q_total = quiz.sum(:total)
    aval = leituras.where.not(liked: nil).where(updated_at: r)
    rk = ranking
    {
      ativos: { hoje: ativos.(@agora.beginning_of_day), d7: ativos.(@agora - 7.days), d30: ativos.(@agora - 30.days) },
      familias_leram: familias_leram,
      criancas_leram: noites_mes.distinct.count(:child_profile_id),
      noites: noites_mes.count,
      noites_por_familia: familias_leram.zero? ? nil : (noites_mes.count.to_f / familias_leram).round(1),
      iniciados: iniciados,
      lidos: lidos_mes.count,
      conclusao: iniciados.zero? ? nil : (lidos_mes.count.to_f / iniciados * 100).round,
      quiz: { feitos: quiz.count, acerto: q_total.zero? ? nil : (quiz.sum(:acertos).to_f / q_total * 100).round },
      avaliacoes: { total: aval.count, gostou: aval.where(liked: true).count },
      pdfs: Download.where(account_id: pais_ids, first_downloaded_at: r).count,
      palavras: Palavra.where(child_profile_id: perfis_ids, created_at: r).count,
      outro_idioma: ChildProfile.where(account_id: pais_ids).where("idioma <> lingua_nativa").count,
      mais_lidos: rk.itens.select { |x| x[:posicao] }.first(5),
      ranking_periodo: rk.periodo
    }
  end

  def dia(d)
    r = d.beginning_of_day..d.end_of_day
    { dia: d.day, receita: soma(Payment.where(pago_em: r)), cadastros: Account.pais.where(created_at: r).count,
      novas: Subscription.reais.where(created_at: r).count, cancelamentos: Cancellation.where(reverted_at: nil, created_at: r).count,
      criancas: noites.where(noite: d.to_date).distinct.count(:child_profile_id), noites: noites.where(noite: d.to_date).count, lidos: lidos(r).count }
  end

  def mes_resumo(m)
    r = m..m.end_of_month
    { mes: m.strftime("%Y-%m"), receita: soma(Payment.where(pago_em: r)), cadastros: Account.pais.where(created_at: r).count,
      novas: Subscription.reais.where(created_at: r).count, cancelamentos: Cancellation.where(reverted_at: nil, created_at: r).count,
      criancas: noites.where(noite: m.to_date..m.end_of_month.to_date).distinct.count(:child_profile_id),
      noites: noites.where(noite: m.to_date..m.end_of_month.to_date).count, lidos: lidos(r).count }
  end
end
