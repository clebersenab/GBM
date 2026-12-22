# Áudio que a caixa baixa: MP3 CBR 96 kbps, 44,1 kHz, mono (ver a especificação).
class CaixaAudio < ApplicationRecord
  self.table_name = "caixa_audios"
  has_many :bonecos, class_name: "CaixaBoneco", dependent: :restrict_with_error

  def como_json
    { id: id, versao: versao, url: url, bytes: bytes, sha256: sha256, duracao_s: duracao_s }
  end
end
