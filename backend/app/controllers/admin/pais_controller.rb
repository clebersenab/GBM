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
      # Último acesso: o uso mais recente de qualquer sessão da família (o app atualiza a cada pedido).
      acessos = Session.where(account_id: contas.map(&:id)).group(:account_id).maximum(:last_used_at)
      render json: { contagem: contagem, pagina: pagina, por_pagina: POR_PAGINA,
                     pais: contas.map { |a| linha(a, planos).merge(ultimo_acesso: acessos[a.id]) } }
    end

    # GET /admin/pais/:id
    def show
      a = Account.pais.find(params[:id])
      render json: ficha(a)
    end

    # GET /admin/pais/:id/perfis/:perfil_id/atividade
    # O comportamento de um perfil de criança: cada obra (situação, página, datas, avaliação e quiz), o quiz
    # por tipo de pergunta e o interesse em valores e jornadas. O diário da família não vem: é dela.
    def atividade
      a = Account.pais.find(params[:id])
      p = a.child_profiles.find(params[:perfil_id])
      # Cada idioma tem a sua atividade: leitura e quiz em inglês medem outra coisa que em português.
      idioma = Idiomas.valido?(params[:idioma]) ? params[:idioma] : Idiomas::ORIGEM
      entradas = p.leituras(idioma).includes(:title).order(updated_at: :desc)
      tentativas = p.tentativas(idioma).includes(:title).order(:created_at).to_a
      por_titulo = tentativas.group_by(&:title_id)
      obras = entradas.map do |e|
        ts = por_titulo[e.title_id] || []
        prim = ts.find { |t| t.numero == 1 }
        ult = ts.last
        { slug: e.title.slug, titulo: e.title.title, status: e.status, pagina: e.page, paginas: e.pages_total,
          comecou: e.started_at, terminou: e.finished_at, atualizado: e.updated_at,
          avaliacao: e.liked.nil? ? nil : (e.liked ? "gostou" : "nao_gostou"),
          quiz_primeira: prim && { acertos: prim.acertos, total: prim.total, em: prim.created_at },
          quiz_ultima: ult && ult != prim ? { acertos: ult.acertos, total: ult.total, em: ult.created_at } : nil,
          tentativas: ts.size }
      end
      # Quiz feito sem a leitura registrada na estante (leituras de antes do registro de progresso): o quiz fica
      # no fim do livro, então a obra conta como lida, com a data do quiz como término.
      so_quiz = por_titulo.keys - entradas.map(&:title_id)
      so_quiz.each do |tid|
        ts = por_titulo[tid]; prim = ts.find { |t| t.numero == 1 } || ts.first
        obras << { slug: prim.title.slug, titulo: prim.title.title, status: "lido", pelo_quiz: true, terminou: prim.created_at,
                   atualizado: ts.last.created_at, avaliacao: nil, tentativas: ts.size,
                   quiz_primeira: { acertos: prim.acertos, total: prim.total, em: prim.created_at },
                   quiz_ultima: ts.last != prim ? { acertos: ts.last.acertos, total: ts.last.total, em: ts.last.created_at } : nil }
      end
      respostas = tentativas.flat_map { |t| Array(t.detalhes).map { |d| d.merge("primeira" => t.numero == 1) } }.reject { |d| d["resposta"].nil? }
      prim = respostas.select { |d| d["primeira"] }
      conta = ->(lista) { { respondidas: lista.size, acertos: lista.count { |d| d["acertou"] }, erros: lista.count { |d| !d["acertou"] } } }
      render json: {
        familia: { id: a.id, nome: a.name.presence || a.email },
        perfil: uso_crianca(a, p),
        idioma: idioma, idiomas: idiomas_usados(p),
        resumo: { lidos: entradas.count { |e| e.status == "lido" } + so_quiz.size, lendo: entradas.count { |e| e.status == "lendo" },
                  quero_ler: entradas.count { |e| e.status == "quero_ler" },
                  gostou: entradas.count { |e| e.liked == true }, nao_gostou: entradas.count { |e| e.liked == false },
                  lidos_sem_avaliacao: entradas.count { |e| e.status == "lido" && e.liked.nil? } + so_quiz.size,
                  noites: p.reading_nights.count, primeira_noite: p.reading_nights.minimum(:noite), ultima_noite: p.reading_nights.maximum(:noite),
                  quizzes: tentativas.count { |t| t.numero == 1 }, refeitos: tentativas.count { |t| t.numero > 1 },
                  palavras: idioma == p.lingua_nativa ? nil : p.palavras.where(idioma: idioma).count },
        perguntas: { primeira: conta.(prim), todas: conta.(respostas),
                     por_tipo: Title::TIPOS_QUIZ.to_h { |tp| [tp, conta.(prim.select { |d| d["tipo"] == tp })] } },
        interesses: p.profile_signals.order(count: :desc).map { |s| { tipo: s.kind, chave: s.key, vezes: s.count, ultima: s.last_at } },
        foco: { valores: p.focus_valores, caminhos: p.focus_caminhos },
        obras: obras
      }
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

    # POST /admin/pais { first_name, last_name, email, phone, cpf, password } -> o admin cadastra uma família
    def create
      a = Account.new(conta_params.merge(password: params.require(:password)))
      a.save!
      render json: ficha(a), status: :created
    rescue ActiveRecord::RecordInvalid => e
      erro(e.record.errors.full_messages.first || "dados inválidos")
    end

    # PATCH /admin/pais/:id { nome, email, telefone, cpf, password? }
    def update
      a = Account.pais.find(params[:id])
      attrs = conta_params
      attrs[:password] = params[:password] if params[:password].present?
      a.update!(attrs)
      render json: ficha(a)
    rescue ActiveRecord::RecordInvalid => e
      erro(e.record.errors.full_messages.first || "dados inválidos")
    end

    # POST /admin/pais/:id/assinatura { acao, plano?, ate? }
    #   cancelar_renovacao -> segue com acesso até o fim do período e não renova
    #   retomar_renovacao  -> desfaz o cancelamento da renovação
    #   encerrar           -> corta agora o acesso que vem da assinatura
    #   ajustar { plano, ate } -> ativa (ou muda) o plano até a data escolhida
    def assinatura_acao
      a = Account.pais.find(params[:id])
      sub = a.subscription
      case params.require(:acao)
      when "cancelar_renovacao"
        return erro("não há assinatura ativa") unless sub&.active?
        a.update!(renewal_canceled_at: Time.current)
      when "retomar_renovacao"
        a.update!(renewal_canceled_at: nil)
      when "encerrar"
        return erro("não há assinatura") unless sub
        Account.transaction do
          sub.update!(status: "canceled", canceled_at: Time.current, current_period_end: [sub.current_period_end, Time.current].min)
          a.update!(renewal_canceled_at: nil)
        end
      when "ajustar"
        plano = Plan.find_by(slug: params[:plano])
        return erro("escolha o plano") unless plano
        ate = Time.zone.parse(params[:ate].to_s) rescue nil
        return erro("escolha uma data futura") unless ate && ate > Time.current
        sub ||= a.build_subscription
        sub.update!(plan: plano.slug, status: "active", canceled_at: nil, source: "admin", current_period_end: ate)
      else
        return erro("ação desconhecida")
      end
      render json: ficha(a.reload)
    end

    # POST /admin/pais/:id/contatos { canal, texto } -> registra um atendimento
    def contato
      a = Account.pais.find(params[:id])
      a.contatos.create!(autor: current_account, canal: params[:canal].presence_in(Contato::CANAIS) || "outro", texto: params.require(:texto))
      render json: ficha(a), status: :created
    rescue ActiveRecord::RecordInvalid => e
      erro(e.record.errors.full_messages.first)
    end

    # PATCH /admin/pais/:id/perfis/:perfil_id { nome, nascimento }
    def perfil
      a = Account.pais.find(params[:id])
      p = a.child_profiles.find(params[:perfil_id])
      attrs = {}
      attrs[:name] = params[:nome].to_s.strip if params[:nome].present?
      if params[:nascimento].present?
        d = (Date.parse(params[:nascimento].to_s) rescue nil)
        return erro("data de nascimento inválida") unless d
        attrs.merge!(birth_date: d, birth_year: d.year)
      end
      p.update!(attrs)
      render json: ficha(a)
    rescue ActiveRecord::RecordInvalid => e
      erro(e.record.errors.full_messages.first)
    end

    private

    def uso_crianca(a, p)
      e = p.reading_entries
      q = p.quiz_attempts.where(numero: 1)
      so_quiz = p.quiz_attempts.where.not(title_id: e.select(:title_id)).distinct.count(:title_id)
      { id: p.id, nome: p.name, avatar: p.avatar, nascimento: p.birth_date, ano: p.birth_year,
        lidos: e.where(status: "lido").count + so_quiz, lendo: e.where(status: "lendo").count, quero_ler: e.where(status: "quero_ler").count,
        quizzes: q.count, acerto: (q.sum(:total).positive? ? (100.0 * q.sum(:acertos) / q.sum(:total)).round : nil),
        gostou: e.where(liked: true).count, nao_gostou: e.where(liked: false).count,
        sem_avaliacao: e.where(status: "lido", liked: nil).count + so_quiz,
        noites: a.reading_nights.where(child_profile_id: p.id).count, ultima_leitura: e.maximum(:updated_at) }
    end

    # Idiomas em que a criança tem alguma atividade (o nativo sempre aparece), com o resumo de cada um.
    def idiomas_usados(p)
      Idiomas::TODOS.filter_map do |i|
        l = p.leituras(i); q = p.tentativas(i)
        next unless i == p.lingua_nativa || l.exists? || q.exists? || p.palavras.where(idioma: i).exists?
        { idioma: i, lidos: l.where(status: "lido").count, lendo: l.where(status: "lendo").count, quizzes: q.where(numero: 1).count }
      end
    end

    def erro(msg) = render(json: { error: msg }, status: :unprocessable_entity)

    def conta_params
      h = {}
      if params.key?(:first_name) || params.key?(:last_name)
        h[:name] = [params[:first_name], params[:last_name]].map { |x| x.to_s.strip }.reject(&:blank?).join(" ").presence
      end
      h[:name] = params[:nome].to_s.strip.presence if params.key?(:nome)
      h[:email] = params[:email] if params.key?(:email)
      h[:phone] = params[:phone].to_s.strip.presence if params.key?(:phone)
      h[:phone] = params[:telefone].to_s.strip.presence if params.key?(:telefone)
      h[:cpf] = params[:cpf] if params.key?(:cpf)
      h[:observacoes] = params[:observacoes].to_s.strip.presence if params.key?(:observacoes)
      h
    end

    # Busca por nome, e-mail, telefone ou CPF (telefone e CPF comparados só pelos dígitos).
    def buscar(rel, q)
      cond = "accounts.email ILIKE :t OR accounts.name ILIKE :t"
      digitos = q.gsub(/\D/, "")
      cond += " OR regexp_replace(coalesce(accounts.phone, ''), '\\D', '', 'g') LIKE :d OR coalesce(accounts.cpf, '') LIKE :d" if digitos.length >= 3
      rel.where(cond, t: "%#{Account.sanitize_sql_like(q)}%", d: "%#{digitos}%")
    end

    def filtrar(rel, f, ativa, agora)
      case f
      when "pagantes" then rel.where(ativa, t: agora).merge(Subscription.pagas)
      when "codigo" then rel.where(ativa, t: agora).where(subscriptions: { source: "codigo" })
      when "liberados"
        rel.where(access_status: "liberado").where("access_from <= :t AND access_until >= :t", t: agora)
           .or(rel.where(ativa, t: agora).merge(Subscription.liberadas_pelo_admin))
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
      return { motivo: "excluida", acesso: false, cancelando: false } if a.excluida_em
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
        excluida_em: a.excluida_em,
        pagamentos: a.payments.order(pago_em: :desc).map(&:view),
        total_pago: a.payments.sum(:valor_centavos) / 100.0,
        cancelamentos: a.cancellations.order(created_at: :desc).map { |c| { em: c.created_at, nota: c.nps_score, motivo: c.reason, comentario: c.comment, desfeito_em: c.reverted_at } },
        perfis: a.child_profiles.order(:created_at).map { |p| uso_crianca(a, p) },
        uso: { logins: a.sessions.count, aparelhos_ativos: a.sessions.where(revoked_at: nil).where("expires_at > ?", Time.current).count,
               # Visão da família: cada obra e cada noite contam uma vez, mesmo quando mais de uma criança leu
               # (as noites batem com as estrelas do céu). O detalhe por criança fica na atividade de cada perfil.
               noites: a.reading_nights.distinct.count(:noite), ultima_noite: a.reading_nights.maximum(:noite),
               lidos: ReadingEntry.where(child_profile_id: a.child_profile_ids, status: "lido").distinct.count(:title_id),
               quizzes: QuizAttempt.where(child_profile_id: a.child_profile_ids).distinct.count(:title_id) },
        google: a.google_sub.present?, observacoes: a.observacoes,
        cadastro_completo: [a.name, a.phone, a.terms_accepted_at].all?(&:present?) && a.child_profiles.any?,
        contatos: a.contatos.includes(:autor).map { |c| { id: c.id, em: c.created_at, canal: c.canal, texto: c.texto, por: c.autor&.name.presence || c.autor&.email } },
        pdfs_baixados: a.downloads.count,
        planos: Plan.order(:meses).map { |p| { slug: p.slug, nome: p.nome, preco: p.preco, meses: p.meses } } }
    end
  end
end
