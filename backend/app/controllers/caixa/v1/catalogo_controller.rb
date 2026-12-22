module Caixa::V1
  class CatalogoController < BaseController
    # GET /caixa/v1/catalogo?desde=<versao>
    # versao = instante da última mudança (segundos desde 1970). Sem "desde", vem tudo.
    def show
      desde = params[:desde].presence && Time.zone.at(params[:desde].to_i)
      etiquetas = CaixaEtiqueta.includes(boneco: :audio).where.not(caixa_boneco_id: nil)
      etiquetas = etiquetas.where("caixa_etiquetas.updated_at > ?", desde) if desde
      ativas = etiquetas.reject(&:bloqueada?)
      bloqueadas = etiquetas.select(&:bloqueada?)

      audios = ativas.map { |e| e.boneco.audio }
      if caixa.demo? && (demo = CaixaBoneco.demonstracao) && (!desde || demo.audio.updated_at > desde)
        audios << demo.audio
      end
      audios = audios.uniq(&:id)

      render json: {
        versao: versao_atual,
        etiquetas: ativas.map { |e| { uid: e.uid, audio_id: e.boneco.caixa_audio_id } },
        audios: audios.map(&:como_json),
        removidos: { etiquetas: bloqueadas.map(&:uid), audios: [] }
      }
    end

    private

    def versao_atual
      [CaixaEtiqueta.maximum(:updated_at), CaixaAudio.maximum(:updated_at), CaixaBoneco.maximum(:updated_at)]
        .compact.max.to_i
    end
  end
end
