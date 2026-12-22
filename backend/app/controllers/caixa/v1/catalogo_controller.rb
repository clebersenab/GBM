module Caixa::V1
  class CatalogoController < BaseController
    # GET /caixa/v1/catalogo?desde=<versao>
    # versao = instante da última mudança (segundos desde 1970). Sem "desde", vem tudo.
    def show
      desde = params[:desde].presence && Time.zone.at(params[:desde].to_i)
      etiquetas = CaixaEtiqueta.where.not(title_id: nil)
      etiquetas = etiquetas.where("caixa_etiquetas.updated_at > ?", desde) if desde
      bloqueadas, ativas = etiquetas.partition(&:bloqueada?)

      audios = CaixaAudio.where(demo: false, title_id: ativas.map(&:title_id).uniq).group_by(&:title_id)
                         .transform_values { |l| l.max_by { |a| [a.versao, a.id] } }
      com_audio = ativas.select { |e| audios[e.title_id] }
      lista = audios.values
      if caixa.demo? && (demo = CaixaAudio.demonstracao) && (!desde || demo.updated_at > desde)
        lista << demo
      end

      render json: {
        versao: versao_atual,
        etiquetas: com_audio.map { |e| { uid: e.uid, audio_id: audios[e.title_id].id } },
        audios: lista.uniq(&:id).map(&:como_json),
        removidos: { etiquetas: bloqueadas.map(&:uid), audios: [] }
      }
    end

    private

    def versao_atual
      [CaixaEtiqueta.maximum(:updated_at), CaixaAudio.maximum(:updated_at)].compact.max.to_i
    end
  end
end
