class CaixaEvento < ApplicationRecord
  self.table_name = "caixa_eventos"
  TIPOS = %w[tocou pausou terminou erro].freeze
  belongs_to :caixa
  belongs_to :audio, class_name: "CaixaAudio", foreign_key: :caixa_audio_id, optional: true
  validates :tipo, inclusion: { in: TIPOS }
end
