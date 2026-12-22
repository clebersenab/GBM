# Etiquetas da caixa de áudio ligadas a uma obra. Cada boneco vendido tem uma etiqueta; a obra tem a lista.
module Admin
  class CaixaEtiquetasController < ApplicationController
    before_action :require_admin
    before_action { @title = Title.find(params[:title_id]) }

    def index = render(json: view)

    # POST /admin/titles/:title_id/etiquetas { uid }  liga (ou move) a etiqueta para esta obra
    def create
      uid = CaixaEtiqueta.normalizar(params.require(:uid))
      return render(json: { error: "Código inválido: use o código que a caixa mostra (8 ou 14 letras e números)." }, status: :unprocessable_entity) unless uid.match?(CaixaEtiqueta::FORMATO)
      e = CaixaEtiqueta.find_or_initialize_by(uid: uid)
      outra = e.title_id && e.title_id != @title.id ? e.title&.title : nil
      e.update!(title: @title, bloqueada: false)
      render json: view.merge(aviso: outra && "Essa etiqueta estava em “#{outra}” e passou para esta obra.")
    end

    # DELETE /admin/titles/:title_id/etiquetas/:uid  desliga da obra (a etiqueta volta para “sem cadastro”)
    def destroy
      e = @title.caixa_etiquetas.find_by!(uid: CaixaEtiqueta.normalizar(params[:id]))
      e.update!(title: nil)
      render json: view
    end

    private

    def view
      audio = CaixaAudio.da_obra(@title.id)
      {
        etiquetas: @title.caixa_etiquetas.order(:created_at).map { |e| linha(e) },
        sem_cadastro: CaixaEtiqueta.sem_cadastro.where.not(ultima_leitura_em: nil).order(ultima_leitura_em: :desc).limit(10).map { |e| linha(e) },
        audio: audio && { duracao_s: audio.duracao_s, versao: audio.versao, url: audio.url }
      }
    end

    def linha(e) = { uid: e.uid, leituras: e.leituras, ultima_leitura_em: e.ultima_leitura_em&.iso8601, bloqueada: e.bloqueada }
  end
end
