# Narração de uma obra para a caixa: MP3 CBR 96 kbps, 44,1 kHz, mono (ver a especificação).
# O áudio de demonstração não tem obra (demo = true).
class CaixaAudio < ApplicationRecord
  self.table_name = "caixa_audios"
  belongs_to :title, optional: true

  def self.demonstracao = find_by(demo: true)
  def self.da_obra(title_id) = where(title_id: title_id, demo: false).order(versao: :desc, id: :desc).first

  def como_json
    { id: id, versao: versao, url: url, bytes: bytes, sha256: sha256, duracao_s: duracao_s }
  end
end
