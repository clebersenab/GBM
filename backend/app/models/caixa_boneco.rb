class CaixaBoneco < ApplicationRecord
  self.table_name = "caixa_bonecos"
  belongs_to :audio, class_name: "CaixaAudio", foreign_key: :caixa_audio_id
  belongs_to :title, optional: true
  has_many :etiquetas, class_name: "CaixaEtiqueta", dependent: :nullify

  DEMONSTRACAO = "Boneco de demonstração".freeze
  def self.demonstracao = find_by(nome: DEMONSTRACAO)
end
