# Fluxo editorial (veja Edicao).
#   admin: propõe, preenche o rascunho da IA, indica pessoas, envia, devolve, publica e cancela
#   escritor: cria histórias do zero (já com ele, na escrita), pega da fila de escrita, ajusta título, sinopse,
#             obra semente, valores e jornadas enquanto escreve, e envia para ilustração (aí o trabalho dele termina)
#   ilustrador: pega da fila de ilustração, anexa imagens e capa e envia para aprovação
#   toda a equipe vê todas as edições e a prévia
module Admin
  class EdicoesController < ApplicationController
    wrap_parameters false
    before_action :require_staff
    before_action :load_edicao, except: %i[index create ordenar]

    # GET /admin/edicoes?etapa=&minhas=1&q=
    def index
      rows = Edicao.includes(:title, :escritor, :ilustrador)
      rows = params[:etapa].present? ? rows.where(etapa: params[:etapa]) : rows.abertas
      rows = rows.where("edicoes.escritor_id = :me OR edicoes.ilustrador_id = :me", me: current_account.id) if params[:minhas] == "1"
      rows = rows.where("edicoes.titulo ILIKE ?", "%#{Edicao.sanitize_sql_like(params[:q].to_s.strip)}%") if params[:q].present?
      rows = rows.order(Arel.sql("edicoes.prioridade ASC NULLS LAST"), updated_at: :desc).limit(200)
      render json: {
        contagem: Edicao.abertas.group(:etapa).count,
        **desfechos,
        publicadas_recentes: Edicao.where(etapa: "publicada").order(publicada_em: :desc).limit(5).includes(:title).map { |e| { id: e.id, titulo: e.titulo, publicada_em: e.publicada_em } },
        items: rows.map { |e| e.view(request.base_url) }
      }
    end

    def show = render(json: @e.view(request.base_url, completo: true))

    # POST /admin/edicoes { titulo, obra_mae, valores, caminhos, briefing, escritor_id, ilustrador_id }  -> história nova
    # POST /admin/edicoes { title_id }                                                                   -> nova versão de uma que já existe
    def create
      return criar_do_escritor if !admin? && current_account.escritor? && params[:title_id].blank?
      return forbid unless admin?
      e = if params[:title_id].present?
        t = Title.find(params[:title_id])
        return forbid("esta história já está no fluxo") if Edicao.abertas.exists?(title: t)
        Edicao.a_partir_de(t)
      else
        nome = params.require(:titulo).to_s.strip
        slug = nome.parameterize
        slug = "#{slug}-#{SecureRandom.hex(2)}" if Title.exists?(slug: slug)
        Edicao.new(title: Title.create!(title: nome, slug: slug, pdf_path: "#{slug}.pdf", status: "rascunho"), titulo: nome)
      end
      atribuir_proposta(e)
      e.registrar(current_account, "propôs")
      # Obra aprovada levada de volta ao fluxo pelo quadro: entra na etapa escolhida (Proposta por padrão).
      if params[:title_id].present? && Edicao::ABERTAS.include?(params[:para].to_s) && params[:para] != "proposta"
        e.etapa = params[:para]
        e.registrar(current_account, "levou para #{nome_etapa(e.etapa)}")
      end
      e.save!
      render json: e.view(request.base_url, completo: true), status: :created
    end

    # DELETE /admin/edicoes/:id -> só a proposta que ainda não foi escrita nem ilustrada.
    # Se a obra nasceu nesta proposta (rascunho sem outra versão), o título vai junto.
    def destroy
      return forbid unless admin?
      return forbid("esta proposta já passou pela escrita ou pela ilustração; reprove em vez de excluir") unless @e.excluivel?
      t = @e.title
      Edicao.transaction do
        @e.destroy!
        t.destroy! if t.status == "rascunho" && !t.published? && !Edicao.exists?(title_id: t.id)
      end
      head :no_content
    end

    # POST /admin/edicoes/:id/arquivo?tipo=digital|miolo|capa (multipart: file) -> PDF desta versão, no R2.
    # Só na etapa Para aprovação; o PDF digital é obrigatório para aprovar.
    PDF_MAX = 80.megabytes
    def arquivo
      return forbid unless admin?
      # Na etapa Para aprovação ou depois de publicada (para corrigir o PDF de um livro que já está no ar)
      return forbid("os PDFs são enviados na etapa Para aprovação") unless %w[aprovacao publicada].include?(@e.etapa)
      tipo = params[:tipo].to_s
      return forbid("tipo de arquivo desconhecido") unless Title::ARQUIVOS.include?(tipo)
      file = params.require(:file)
      return forbid("o arquivo passa de 80 MB") if file.size > PDF_MAX
      dados = file.read
      return forbid("o arquivo não é um PDF") unless dados.start_with?("%PDF")
      return render(json: { error: "o armazenamento de arquivos (R2) não está configurado" }, status: :service_unavailable) unless R2.configurado?
      chave = "arquivos/#{@e.title.slug}/#{tipo}-#{SecureRandom.hex(4)}.pdf"
      R2.enviar(chave, dados, "application/pdf")
      return render(json: { error: "o envio para o armazenamento falhou; tente de novo" }, status: :bad_gateway) unless R2.tamanho(chave) == dados.bytesize
      @e.arquivos = @e.arquivos.to_h.merge(tipo => R2.url(chave))
      @e.registrar(current_account, "enviou o #{NOMES_ARQUIVO[tipo]}")
      Edicao.transaction do
        @e.save!
        # Livro já publicado: o arquivo novo vai direto para o que está no ar
        @e.title.update!(arquivos: @e.title.arquivos.to_h.merge(tipo => @e.arquivos[tipo])) if @e.etapa == "publicada"
      end
      render json: @e.view(request.base_url, completo: true)
    end
    NOMES_ARQUIVO = { "digital" => "PDF digital", "miolo" => "miolo para gráfica", "capa" => "capa para gráfica" }.freeze

    # POST /admin/edicoes/ordenar { ids: [...] } -> a ordem de uma coluna do quadro (o primeiro tem prioridade)
    def ordenar
      return forbid unless admin?
      ids = Array(params[:ids]).map(&:to_i)
      Edicao.transaction { ids.each_with_index { |id, i| Edicao.where(id: id).update_all(prioridade: i) } }
      head :no_content
    end

    # PATCH /admin/edicoes/:id -> cada perfil só altera a sua parte, na sua etapa
    def update
      if admin?
        atribuir_proposta(e = @e)
        @e.sinopse = params[:sinopse].to_s.strip.presence if params.key?(:sinopse)
        @e.ia = params[:ia].respond_to?(:to_unsafe_h) ? params[:ia].to_unsafe_h : {} if params.key?(:ia)
        @e.quiz = Array(params[:quiz]).map { |q| q.respond_to?(:to_unsafe_h) ? q.to_unsafe_h : q } if params.key?(:quiz)
        @e.vocabulario = Array(params[:vocabulario]).map { |v| v.permit(:palavra, :significado).to_h } if params.key?(:vocabulario)
        @e.capa_image_id = params[:capa_image_id].presence if params.key?(:capa_image_id)
        @e.paginas = limpar_paginas(texto: true, imagem: true) if params.key?(:paginas)
      elsif escrevendo?
        atribuir_dados(@e)
        @e.sinopse = params[:sinopse].to_s.strip.presence if params.key?(:sinopse)
        @e.paginas = limpar_paginas(texto: true, imagem: false) if params.key?(:paginas)
      elsif ilustrando?
        @e.capa_image_id = params[:capa_image_id].presence if params.key?(:capa_image_id)
        @e.paginas = limpar_paginas(texto: false, imagem: true) if params.key?(:paginas)
      else
        return forbid("esta história não está com você nesta etapa")
      end
      validar_quiz!
      @e.save!
      render json: @e.view(request.base_url, completo: true)
    rescue ArgumentError => err
      render json: { error: err.message }, status: :unprocessable_entity
    end

    # POST /admin/edicoes/:id/acao { acao, nota?, para? }
    #   enviar  -> próxima etapa (com as conferências da etapa)
    #   pegar   -> quem tem a função assume a história na fila
    #   soltar  -> devolve para a fila
    #   devolver { para: escrita|ilustracao, nota } -> admin (ou ilustrador, para a escrita)
    #   publicar, cancelar -> admin
    def acao
      a = params.require(:acao)
      nota = params[:nota].to_s.strip
      case a
      when "pegar"
        if @e.etapa == "escrita" && current_account.escritor? && @e.escritor_id.nil? then @e.escritor = current_account
        elsif @e.etapa == "ilustracao" && current_account.ilustrador? && @e.ilustrador_id.nil? then @e.ilustrador = current_account
        else return forbid("não dá para pegar esta história")
        end
        @e.registrar(current_account, "pegou a #{nome_etapa(@e.etapa)}")
      when "soltar"
        if escrevendo? then @e.escritor = nil
        elsif ilustrando? then @e.ilustrador = nil
        else return forbid("esta história não está com você")
        end
        @e.registrar(current_account, "devolveu para a fila de #{nome_etapa(@e.etapa)}", nota)
      when "enviar"
        proxima, faltas = case @e.etapa
                          when "proposta" then admin? ? ["escrita", []] : nil
                          when "escrita" then (admin? || escrevendo?) ? ["ilustracao", @e.problemas_texto] : nil
                          when "ilustracao" then (admin? || ilustrando?) ? ["aprovacao", @e.problemas_imagens] : nil
                          end
        return forbid("você não pode enviar esta história agora") unless proxima
        return falta(faltas) if faltas.any?
        if proxima == "escrita" && @e.paginas.empty? && @e.ia["paginas"].is_a?(Array)
          @e.paginas = @e.ia["paginas"].map { {} }
        end
        @e.etapa = proxima
        @e.devolucao = nil
        @e.registrar(current_account, "enviou para #{nome_etapa(proxima)}", nota)
      when "devolver"
        para = params[:para].to_s
        ok = (admin? && %w[escrita ilustracao].include?(para) && Edicao::ETAPAS.index(para) < Edicao::ETAPAS.index(@e.etapa)) ||
             (ilustrando? && para == "escrita")
        return forbid("não dá para devolver para essa etapa") unless ok
        return render(json: { error: "Escreva o que precisa mudar." }, status: :unprocessable_entity) if nota.blank?
        @e.etapa = para
        @e.devolucao = nota
        @e.registrar(current_account, "devolveu para #{nome_etapa(para)}", nota)
      when "publicar"
        return forbid unless admin? && @e.etapa == "aprovacao"
        return falta(@e.problemas_publicar) if @e.problemas_publicar.any?
        @e.registrar(current_account, "publicou")
        @e.publicar!
      when "cancelar"
        return forbid unless admin? && Edicao::ABERTAS.include?(@e.etapa)
        @e.etapa = "cancelada"
        @e.registrar(current_account, "reprovou", nota)
      when "mover"
        # O administrador arrasta a obra no quadro para qualquer etapa de trabalho. Aprovar e reprovar têm ações próprias.
        para = params[:para].to_s
        return forbid unless admin? && Edicao::ABERTAS.include?(@e.etapa) && Edicao::ABERTAS.include?(para) && para != @e.etapa
        @e.etapa = para
        @e.registrar(current_account, "moveu para #{nome_etapa(para)}", nota)
      when "reabrir"
        para = params[:para].to_s
        return forbid unless admin? && @e.etapa == "cancelada" && Edicao::ABERTAS.include?(para)
        return forbid("esta obra já tem outra versão no fluxo") if Edicao.abertas.where(title_id: @e.title_id).exists?
        @e.etapa = para
        @e.devolucao = nota.presence
        @e.registrar(current_account, "devolveu ao fluxo, em #{nome_etapa(para)}", nota)
      else
        return forbid("ação desconhecida")
      end
      @e.save!
      render json: @e.reload.view(request.base_url, completo: true)
    end

    # GET /admin/edicoes/:id/preview -> no formato do leitor
    def preview = render(json: @e.reader_view(request.base_url))

    private

    # As duas colunas de desfecho do quadro, uma obra por cartão:
    # - aprovadas: obras no ar que não estão no fluxo agora (uma versão nova em andamento aparece na etapa dela);
    # - reprovadas: a última versão de cada obra foi reprovada e a obra não voltou ao fluxo.
    def desfechos
      no_fluxo = Edicao.abertas.pluck(:title_id)
      busca = params[:q].present? ? "%#{Edicao.sanitize_sql_like(params[:q].to_s.strip)}%" : nil
      titulos = Title.published.where.not(id: no_fluxo).includes(:cover_image)
      titulos = titulos.where("titles.title ILIKE ?", busca) if busca
      ultimas = Edicao.where.not(title_id: no_fluxo).select("DISTINCT ON (title_id) edicoes.*").order(:title_id, updated_at: :desc)
      reprovadas = Edicao.from(ultimas, :edicoes).where(etapa: "cancelada").includes(:title)
      reprovadas = reprovadas.where("edicoes.titulo ILIKE ?", busca) if busca
      publicada = Edicao.where(etapa: "publicada", title_id: titulos.map(&:id)).group(:title_id).maximum(:publicada_em)
      {
        aprovadas: titulos.sort_by { |t| -(publicada[t.id] || t.created_at).to_i }.map { |t|
          { title_id: t.id, slug: t.slug, titulo: t.title, obra_mae: t.obra_mae, capa: t.capa_url(request.base_url),
            aprovada_em: publicada[t.id] || t.created_at }
        },
        reprovadas: reprovadas.sort_by { |e| -e.updated_at.to_i }.map { |e|
          e.view(request.base_url).merge(reprovada_em: e.etapa_desde || e.updated_at, motivo: e.historico&.reverse&.find { |h| h["acao"] == "reprovou" || h["acao"] == "cancelou" }&.dig("nota"))
        }
      }
    end

    def admin? = current_account.admin?
    def escrevendo? = @e.etapa == "escrita" && @e.escritor_id == current_account.id
    def ilustrando? = @e.etapa == "ilustracao" && @e.ilustrador_id == current_account.id
    def forbid(msg = "acesso restrito") = render(json: { error: msg }, status: :forbidden)
    def nome_etapa(e) = { "proposta" => "proposta", "escrita" => "escrita", "ilustracao" => "ilustração", "aprovacao" => "aprovação" }[e] || e

    def falta(lista)
      render json: { error: "Falta: #{lista.to_sentence(words_connector: '; ', two_words_connector: ' e ', last_word_connector: ' e ')}", missing: lista }, status: :unprocessable_entity
    end

    def load_edicao
      @e = Edicao.find(params[:id])
    end

    # História criada do zero pelo escritor: com os dados obrigatórios, nasce na escrita, já com ele.
    def criar_do_escritor
      faltas = []
      faltas << "título" if params[:titulo].to_s.strip.blank?
      faltas << "sinopse" if params[:sinopse].to_s.strip.blank?
      o = params[:obra_mae].respond_to?(:permit) ? params[:obra_mae].permit(:titulo, :autor, :tipo, :direitos).to_h : {}
      faltas << "obra semente" if o["titulo"].to_s.strip.blank?
      faltas << "autor ou diretor da obra semente" if o["autor"].to_s.strip.blank?
      faltas << "direitos da obra semente" if o["direitos"].to_s.strip.blank?
      faltas << "pelo menos um valor ou uma jornada" if Array(params[:valores]).reject(&:blank?).empty? && Array(params[:caminhos]).reject(&:blank?).empty?
      return falta(faltas) if faltas.any?

      nome = params[:titulo].to_s.strip
      slug = nome.parameterize
      slug = "#{slug}-#{SecureRandom.hex(2)}" if Title.exists?(slug: slug)
      e = Edicao.new(title: Title.create!(title: nome, slug: slug, pdf_path: "#{slug}.pdf", status: "rascunho"), titulo: nome)
      atribuir_dados(e)
      e.sinopse = params[:sinopse].to_s.strip
      e.briefing = params[:briefing].to_s.strip.presence
      e.escritor = current_account
      e.etapa = "escrita"
      e.registrar(current_account, "criou a história e começou a escrita")
      e.save!
      render json: e.view(request.base_url, completo: true), status: :created
    end

    def atribuir_proposta(e)
      atribuir_dados(e)
      e.briefing = params[:briefing].to_s.strip.presence if params.key?(:briefing)
      e.escritor = params[:escritor_id].presence && Account.find_by(id: params[:escritor_id], escritor: true) if params.key?(:escritor_id)
      e.ilustrador = params[:ilustrador_id].presence && Account.find_by(id: params[:ilustrador_id], ilustrador: true) if params.key?(:ilustrador_id)
    end

    # Título, obra semente, valores e jornadas: admin na proposta, escritor enquanto a história está com ele.
    def atribuir_dados(e)
      e.titulo = params[:titulo].to_s.strip if params.key?(:titulo) && params[:titulo].present?
      if params.key?(:obra_mae)
        o = params[:obra_mae].respond_to?(:permit) ? params[:obra_mae].permit(:titulo, :autor, :tipo, :idade, :sobre, :imagem_id, :direitos).to_h : {}
        e.obra_mae = o.transform_values { |v| v.to_s.strip }.reject { |_, v| v.blank? }
      end
      %i[valores caminhos].each { |k| e[k] = Array(params[k]).map(&:to_s).map(&:strip).reject(&:blank?).uniq if params.key?(k) }
    end

    # O escritor só mexe em texto e pergunta (e pode criar, tirar e mudar páginas de lugar);
    # o ilustrador só troca a imagem de páginas que já existem.
    def limpar_paginas(texto:, imagem:)
      novas = Array(params[:paginas]).map { |p| p.respond_to?(:permit) ? p.permit(:texto, :pergunta, :image_id, :ref).to_h : {} }
      if !texto
        raise ArgumentError, "o número de páginas só muda na escrita" if novas.size != @e.paginas.size
        return @e.paginas.each_with_index.map { |p, i| p.merge("image_id" => novas[i]["image_id"].presence&.to_i).compact }
      end
      atuais = @e.paginas
      novas.map do |p|
        # "ref" = posição da página antes da edição, para a imagem acompanhar a página quando ela muda de lugar
        antes = p["ref"].to_s.match?(/\A\d+\z/) ? atuais[p["ref"].to_i] : nil
        img = imagem ? p["image_id"].presence&.to_i : antes&.dig("image_id")
        # a pergunta para conversar vem da IA: o escritor não manda, e ela acompanha a página
        pergunta = p.key?("pergunta") ? p["pergunta"].to_s : antes&.dig("pergunta").to_s
        { "texto" => p["texto"].to_s, "pergunta" => pergunta, "image_id" => img }.compact
      end
    end

    def validar_quiz!
      tmp = Title.new(quiz: @e.quiz, vocabulario: @e.vocabulario)
      tmp.valid?
      erros = tmp.errors[:quiz] + tmp.errors[:vocabulario]
      raise ArgumentError, erros.first if erros.any?
    end
  end
end
