# Narração de uma obra no admin: guardar o roteiro, gerar a audição (as vozes candidatas) e o livro, aprovar.
# Aprovar põe a narração no leitor (um áudio por página) e cria a versão nova do áudio da caixa (o livro corrido).
module Admin
  class NarracoesController < ApplicationController
    before_action :require_admin
    before_action do
      @title = Title.find(params[:title_id])
      idioma = Idiomas.valido?(params[:idioma]) ? params[:idioma] : Idiomas::ORIGEM
      @n = Narracao.find_or_initialize_by(title: @title, idioma: idioma)
    end

    # GET /admin/titles/:title_id/narracao
    def show = render(json: view)

    # PUT /admin/titles/:title_id/narracao { roteiro, voz }
    def update
      if params.key?(:roteiro)
        roteiro = params[:roteiro].is_a?(String) ? JSON.parse(params[:roteiro]) : params[:roteiro].to_unsafe_h
        @n.roteiro = roteiro
        @n.modelo = roteiro["modelo"].presence || @n.modelo
        @n.voz ||= roteiro["voz"]
        erros = @n.conferir
        return render(json: { error: "O roteiro não bate com o texto do livro: #{erros.first(3).join('; ')}" }, status: :unprocessable_entity) if erros.any?
      end
      @n.voz = params[:voz] if params[:voz].present?
      @n.save!
      render json: view
    rescue JSON::ParserError
      render json: { error: "O roteiro não é um JSON válido." }, status: :unprocessable_entity
    end

    # POST /admin/titles/:title_id/narracao/gerar { tarefa: audicao|livro, voz }
    def gerar
      if params[:tarefa] == "alinhar" # só escuta os MP3 já guardados: não chama o Gemini
        return render(json: { error: "Gere o livro antes de marcar as palavras." }, status: :unprocessable_entity) if @n.paginas.blank?
        return render(json: { error: "Já há uma tarefa em andamento." }, status: :conflict) if @n.tarefa.present? && @n.updated_at > 20.minutes.ago
        @n.update!(tarefa: "alinhar", erro: nil)
        NarrarJob.perform_later(@n.id, "alinhar")
        return render(json: view)
      end
      return render(json: { error: "Falta a chave do Gemini no servidor (segredo GEMINI_API_KEY)." }, status: :unprocessable_entity) unless Narrador.configurado?
      return render(json: { error: "Ainda não há roteiro para esta obra." }, status: :unprocessable_entity) if @n.roteiro.blank?
      return render(json: { error: "Este idioma ainda não tem a tradução publicada." }, status: :unprocessable_entity) if @n.textos_do_livro.empty?
      erros = @n.conferir
      return render(json: { error: "O texto do livro mudou depois do roteiro: #{erros.first(3).join('; ')}" }, status: :unprocessable_entity) if erros.any?
      return render(json: { error: "Já há uma geração em andamento." }, status: :conflict) if @n.status == "gerando" && @n.updated_at > 20.minutes.ago
      tarefa = params[:tarefa] == "audicao" ? "audicao" : "livro"
      # A narração é gerada uma vez por história e fica guardada: gerar de novo só com pedido explícito (refazer).
      if @n.livro_url.present? && tarefa == "livro" && params[:refazer].to_s != "1"
        return render(json: { error: "Esta história já tem a narração gerada. Para gerar de novo, confirme que quer refazer.", code: "ja_gerada" }, status: :conflict)
      end
      @n.update!(status: "gerando", tarefa: tarefa, progresso: 0, erro: nil)
      NarrarJob.perform_later(@n.id, tarefa, params[:voz].presence)
      render json: view
    end

    # POST /admin/titles/:title_id/narracao/aprovar
    def aprovar
      return render(json: { error: "Gere o livro antes de aprovar." }, status: :unprocessable_entity) unless @n.status == "pronta" && @n.livro_url.present? && @n.paginas.present?
      return render(json: { error: "A sincronização com as palavras do leitor ainda não terminou. Aprove quando ela acabar." }, status: :unprocessable_entity) unless @n.sincronizada?
      Narracao.transaction do
        @n.update!(status: "aprovada", aprovada_em: Time.current)
        if @n.idioma == Idiomas::ORIGEM && CaixaAudio.where(title_id: @title.id, url: @n.livro_url).none?
          versao = (CaixaAudio.where(title_id: @title.id).maximum(:versao) || 0) + 1
          CaixaAudio.create!(title: @title, titulo: @title.title, url: @n.livro_url, bytes: @n.livro_bytes,
                             sha256: @n.livro_sha256, duracao_s: @n.livro_duracao_s, versao: versao)
        end
      end
      render json: view
    end

    private

    def view = { configurado: Narrador.configurado?, narracao: @n.persisted? ? @n.admin_view : nil }
  end
end
