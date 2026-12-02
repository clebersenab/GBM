class Contato < ApplicationRecord
  CANAIS = %w[whatsapp ligacao email outro].freeze
  belongs_to :account
  belongs_to :autor, class_name: "Account", optional: true
  validates :texto, presence: true
  validates :canal, inclusion: { in: CANAIS }
end
