# Cadastros das famílias (pais): lista com filtros, ficha completa e registro de pagamento.
module Admin
  class PaisController < ApplicationController
    before_action :require_admin
    POR_PAGINA = 20
    FILTROS = %w[todos pagantes liberados codigo sem_acesso cancelando bloqueados].freeze

    # GET /admin/pais?q=&filtro=&pagina=
    def index
      agora = Time.current
      ativa = "subscriptions.status = 'active' AND subscriptions.current_period_end > :t"
      rel = Account.pais.left_joins(:subscription)
      rel = buscar(rel, params[:q].to_s.strip) if params[:q].present?
      contagem = FILTROS.to_h { |f| [f, filtrar(rel, f, ativa, agora).count] }
      rel = filtrar(rel, params[:filtro].presence_in(FILTROS) || "todos", ativa, agora)
      pagina = [params[:pagina].to_i, 1].max
      contas = rel.includes(:subscription, :child_profiles).order("accounts.created_at DESC").offset((pagina - 1) * POR_PAGINA).limit(POR_PAGINA)
      planos = Plan.por_slug
      render json: { contagem: contagem, pagina: pagina, por_pagina: POR_PAGINA,
                     pais: contas.map { |a| linha(a, planos) } }
    end

    # GET /admin/pais/:id
    def show
      a = Account.pais.find(params[:id])
      render json: ficha(a)
    end

    # POST /admin/pais/:id/pagamentos { plano, valor, pago_em, observacao, estender }
    # Registra o pagamento e, se pedido, estende a assinatura pela periodicidade do plano.
    def pagamento
      a = Account.pais.find(params[:id])
      plano = Plan.find_by!(slug: params.require(:plano))
      valor = params[:valor].present? ? (params[:valor].to_s.tr(",", ".").to_d * 100).round : plano.preco_centavos
      Account.transaction do
        a.payments.create!(plan_slug: plano.slug, valor_centavos: valor, pago_em: params[:pago_em].presence || Time.current,
                           origem: "admin", observacao: params[:observacao].presence)
        if ActiveModel::Type::Boolean.new.cast(params.fetch(:estender, true))
          sub = a.subscription || a.build_subscription(plan: plano.slug, current_period_end: Time.current)
          base = sub.persisted? && sub.active? ? sub.current_period_end : Time.current
          sub.update!(plan: plano.slug, status: "active", canceled_at: nil, source: "admin", current_period_end: base + plano.meses.months)
        end
      end
      render json: ficha(a.reload), status: :created
    end

    private

    # Busca por nome, e-mail, telefone ou CPF (telefone e CPF comparados só pelos dígitos).
    def buscar(rel, q)
      cond = "accounts.email ILIKE :t OR accounts.name ILIKE :t"
      digitos = q.gsub(/\D/, "")
      cond += " OR regexp_replace(coalesce(accounts.phone, ''), '\\D', '', 'g') LIKE :d OR coalesce(accounts.cpf, '') LIKE :d" if digitos.length >= 3
      rel.where(cond, t: "%#{Account.sanitize_sql_like(q)}%", d: "%#{digitos}%")
    end

    def filtrar(rel, f, ativa, agora)
      case f
      when "pagantes" then rel.where(ativa, t: agora).where.not(subscriptions: { source: "codigo" })
      when "codigo" then rel.where(ativa, t: agora).where(subscriptions: { source: "codigo" })
      when "liberados" then rel.where(access_status: "liberado").where("access_from <= :t AND access_until >= :t", t: agora)
      when "cancelando" then rel.where.not(renewal_canceled_at: nil).where(ativa, t: agora)
      when "bloqueados" then rel.where(access_status: "bloqueado")
      when "sem_acesso"
        rel.where.not(access_status: "bloqueado")
           .where.not("(accounts.access_status = 'liberado' AND accounts.access_from <= :t AND accounts.access_until >= :t)", t: agora)
           .where("subscriptions.id IS NULL OR NOT (#{ativa})", t: agora)
      else rel
      end
    end

    def situacao(a)
      s = a.access_summary
      { motivo: s[:reason], acesso: s[:full_access], cancelando: a.renewal_canceled? && s[:reason] == "assinatura" }
    end

    def linha(a, planos)
      sub = a.subscription
      { id: a.id, nome: a.name, email: a.email, telefone: a.phone, cadastro: a.created_at, perfis: a.child_profiles.size,
        situacao: situacao(a), plano: sub && (planos[sub.plan]&.nome || sub.plan), origem: sub&.source,
        vence_em: a.released? ? a.access_until : sub&.current_period_end }
    end

    def assinatura(a)
      sub = a.subscription
      return nil unless sub
      plano = sub.plano
      ativa = sub.active?
      renova = ativa && plano&.recorrente && sub.source != "codigo" && !a.renewal_canceled?
      { plano: plano&.nome || sub.plan, slug: sub.plan, periodicidade: plano&.periodicidade, preco: plano&.preco,
        recorrente: plano&.recorrente, origem: sub.source, status: ativa ? "ativa" : (sub.status == "canceled" ? "cancelada" : "vencida"),
        inicio: sub.created_at, fim_periodo: sub.current_period_end,
        renova_em: (sub.current_period_end if renova), expira_em: (sub.current_period_end unless renova),
        renovacao_cancelada_em: a.renewal_canceled_at }
    end

    def ficha(a)
      ultima = a.sessions.where(revoked_at: nil).maximum(:last_used_at)
      { id: a.id, nome: a.name, email: a.email, telefone: a.phone, cpf: a.cpf, cadastro: a.created_at, termos_em: a.terms_accepted_at,
        marketing: a.marketing_opt_in, ultimo_acesso: ultima, situacao: situacao(a),
        assinatura: assinatura(a),
        liberacao: (a.access_status == "liberado" ? { de: a.access_from, ate: a.access_until, vigente: a.released? } : nil),
        bloqueado: a.access_status == "bloqueado",
        pagamentos: a.payments.order(pago_em: :desc).map(&:view),
        total_pago: a.payments.sum(:valor_centavos) / 100.0,
        cancelamentos: a.cancellations.order(created_at: :desc).map { |c| { em: c.created_at, nota: c.nps_score, motivo: c.reason, comentario: c.comment, desfeito_em: c.reverted_at } },
        perfis: a.child_profiles.order(:created_at).map { |p| { id: p.id, nome: p.name, avatar: p.avatar, nascimento: p.birth_date, ano: p.birth_year, lidos: p.reading_entries.where(status: "lido").count } },
        pdfs_baixados: a.downloads.count,
        planos: Plan.order(:meses).map { |p| { slug: p.slug, nome: p.nome, preco: p.preco, meses: p.meses } } }
    end
  end
end
