# Etiqueta NFC: o UID de fábrica (hexadecimal, maiúsculas, sem separadores) ligado a uma obra.
# Cada boneco vendido tem a sua etiqueta; uma obra tem muitas. Sem obra = lida por uma caixa e ainda sem cadastro.
class CaixaEtiqueta < ApplicationRecord
  self.table_name = "caixa_etiquetas"
  belongs_to :title, optional: true
  belongs_to :ultima_caixa, class_name: "Caixa", optional: true

  FORMATO = /\A[0-9A-F]{8}([0-9A-F]{6})?([0-9A-F]{6})?\z/  # UID de 4, 7 ou 10 bytes

  scope :sem_cadastro, -> { where(title_id: nil) }

  def self.normalizar(uid) = uid.to_s.upcase.gsub(/[^0-9A-Z]/, "")

  def registrar_leitura!(caixa)
    update!(leituras: leituras + 1, ultima_leitura_em: Time.current, ultima_caixa: caixa)
  end

  def audio = title_id && CaixaAudio.da_obra(title_id)
end
