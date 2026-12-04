module Admin
  # Migração das imagens do banco para o Cloudflare R2, em lotes pequenos chamados pelo admin.
  # Nada é apagado do banco aqui: a limpeza é um passo separado, depois de tudo conferido no site.
  class R2Controller < ApplicationController
    before_action :require_admin

    # GET /admin/r2 -> situação (sem mostrar valores das variáveis). ?teste=1 envia, confere e apaga um arquivo.
    def show
      base = StoredImage.unscoped
      out = {
        configurado: R2.configurado?, servir: R2.servir?,
        variaveis: R2::VARS.index_with { |v| ENV[v].present? },
        imagens: base.count, no_r2: base.where.not(r2_key: nil).count,
        bytes_total: base.sum(:byte_size), bytes_faltam: base.where(r2_key: nil).sum(:byte_size)
      }
      out[:teste] = teste if params[:teste].present? && R2.configurado?
      render json: out
    end

    # POST /admin/r2/migrar { limite: 10 } -> copia as próximas imagens que ainda não estão no R2.
    def migrar
      return render(json: { error: "R2 não configurado" }, status: :unprocessable_entity) unless R2.configurado?
      limite = params[:limite].to_i.clamp(1, 50)
      feitas, erros = [], []
      StoredImage.where(r2_key: nil).order(:id).limit(limite).each do |img|
        feitas << { id: img.id, bytes: img.enviar_para_r2! }
      rescue StandardError => e
        erros << { id: img.id, erro: "#{e.class}: #{e.message}" }
      end
      render json: { feitas: feitas, erros: erros, faltam: StoredImage.unscoped.where(r2_key: nil).count }
    end

    private

    def teste
      chave = "teste/#{SecureRandom.hex(6)}.txt"
      R2.enviar(chave, "gbm", "text/plain")
      ok = R2.tamanho(chave) == 3
      R2.apagar(chave)
      { ok: ok, apagado: R2.tamanho(chave).nil? }
    rescue StandardError => e
      { ok: false, erro: "#{e.class}: #{e.message}" }
    end
  end
end
