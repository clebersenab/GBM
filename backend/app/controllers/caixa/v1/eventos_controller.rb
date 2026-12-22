module Caixa::V1
  class EventosController < BaseController
    MAXIMO = 100

    # POST /caixa/v1/eventos  { eventos: [ { tipo, uid, audio_id, em, segundos } ] }
    def create
      lista = Array(params.require(:eventos))
      return erro(:payload_too_large, "eventos_demais", "até #{MAXIMO} por chamada") if lista.size > MAXIMO

      aceitos = 0
      lista.each do |ev|
        ev = ev.permit(:tipo, :uid, :audio_id, :em, :segundos)
        next unless CaixaEvento::TIPOS.include?(ev[:tipo])
        audio_id = CaixaAudio.exists?(ev[:audio_id]) ? ev[:audio_id] : nil
        em = (Time.zone.parse(ev[:em].to_s) rescue nil) || Time.current
        caixa.eventos.create!(tipo: ev[:tipo], uid: CaixaEtiqueta.normalizar(ev[:uid]).presence,
                              caixa_audio_id: audio_id, em: em, segundos: ev[:segundos])
        aceitos += 1
      end
      render json: { recebidos: aceitos, ignorados: lista.size - aceitos }, status: :accepted
    end
  end
end
